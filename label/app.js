'use strict';
// Label page: pictures come encrypted from GitHub (branch puppetry-label) and are decrypted on the phone with the password.
// The user paints parts + names the pose. Results stay on the phone (IndexedDB) and go back encrypted with their GitHub key.
// Part / pose names live inside the encrypted index, so this public page stays neutral.
const REPO = 'hyperkira1029/kotoba', BRANCH = 'puppetry-label';
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);   // local test: data/ next to the page
const RAW = LOCAL ? 'data/' : `https://raw.githubusercontent.com/${REPO}/${BRANCH}/`;
const APIR = `https://api.github.com/repos/${REPO}`;
const PWK = 'pLabel.pw', TOKK = 'pLabel.token';
const $ = id => document.getElementById(id);

let pw = '', KEY = null, IDX = null, THUMBS = {}, LAB = {}, filter = 'all', E = null, syncing = false;

/* ---------- base64 + crypto (AES-256-GCM, PBKDF2-SHA256 — same as the PC side) ---------- */
const b64d = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
function b64e(u) { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
async function deriveKey(salt, iter) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: b64d(salt), iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function decJSON(blob) { const p = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(blob.iv) }, KEY, b64d(blob.data)); return JSON.parse(new TextDecoder().decode(p)); }
async function encJSON(obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, KEY, new TextEncoder().encode(JSON.stringify(obj)));
  return { v: 1, iv: b64e(iv), data: b64e(new Uint8Array(c)) };
}
async function decBin(buf) { const u = new Uint8Array(buf); return crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, KEY, u.subarray(12)); }

/* ---------- IndexedDB: 'lab' = labels, 'cache' = index / thumbs / pictures ---------- */
let DBP = null;
function idb() {
  return DBP || (DBP = new Promise((ok, no) => {
    const r = indexedDB.open('pLabel', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('lab'); r.result.createObjectStore('cache'); };
    r.onsuccess = () => { const d = r.result; d.onclose = () => { DBP = null; }; d.onversionchange = () => { d.close(); DBP = null; }; ok(d); };
    r.onerror = () => { DBP = null; no(r.error); };
  }));
}
// iPhone Safari can lose the storage connection after the app was in the background: reconnect and retry
async function withDb(fn) {
  for (let i = 0; ; i++) {
    try { return await fn(await idb()); }
    catch (e) { DBP = null; if (i >= 2) throw e; await new Promise(r => setTimeout(r, 200)); }
  }
}
function dbGet(st, k) { return withDb(d => new Promise((ok, no) => { const r = d.transaction(st).objectStore(st).get(k); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); })); }
function dbPut(st, k, v) { return withDb(d => new Promise((ok, no) => { const t = d.transaction(st, 'readwrite'); t.objectStore(st).put(v, k); t.oncomplete = () => ok(); t.onerror = () => no(t.error); t.onabort = () => no(t.error || new Error('ยกเลิก')); })); }
function dbAll(st) {
  return withDb(d => new Promise((ok, no) => {
    const out = {}, r = d.transaction(st).objectStore(st).openCursor();
    r.onsuccess = () => { const c = r.result; if (c) { out[c.key] = c.value; c.continue(); } else ok(out); }; r.onerror = () => no(r.error);
  }));
}

/* ---------- small UI helpers ---------- */
let toastT = 0;
function toast(s, ms) { const t = $('toast'); t.textContent = s; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, ms || 2200); }
let hintT = 0;
function hint(s) { const h = $('hint'); h.textContent = s; h.classList.add('show'); clearTimeout(hintT); hintT = setTimeout(() => h.classList.remove('show'), 1800); }
const partOf = id => IDX.parts.find(p => p.id === id);
const poseName = id => { const p = IDX.poses.find(q => q.id === id); return p ? p.name : id; };

/* ---------- fetch ---------- */
async function raw(path, kind) {
  const r = await fetch(RAW + path, { cache: 'no-store', referrerPolicy: 'no-referrer' });
  if (!r.ok) throw new Error('โหลดไม่ได้ (' + r.status + ')');
  return kind === 'json' ? r.json() : r.arrayBuffer();
}
function gh(path, opt) {
  const tok = localStorage.getItem(TOKK);
  if (!tok) return Promise.reject(new Error('notoken'));
  opt = opt || {};
  return fetch(APIR + path, Object.assign({ cache: 'no-store', referrerPolicy: 'no-referrer' }, opt, {
    headers: Object.assign({ Authorization: 'Bearer ' + tok, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, opt.headers || {}),
  }));
}

function ghRead(path, accept) {   // reading needs no key (public repo): try the key first, fall back to no key
  const h = { Accept: accept || 'application/vnd.github+json' }, plain = () => fetch(APIR + path, { cache: 'no-store', referrerPolicy: 'no-referrer', headers: h });
  if (!localStorage.getItem(TOKK)) return plain();
  return gh(path, { headers: h }).then(r => (r.status === 401 || r.status === 403) ? plain() : r, plain);
}

/* ---------- lock / open ---------- */
function lock(msg) { $('lock').hidden = false; $('list').hidden = true; $('edit').hidden = true; $('lockMsg').textContent = msg || ''; if (msg === 'รหัสไม่ถูกต้อง') localStorage.removeItem(PWK); }
async function unlock(p, remember) {
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}   // ask the phone not to clear saved labels
  pw = p; $('lockMsg').textContent = 'กำลังเปิด…'; $('go').disabled = true;
  try {
    let blob = null;
    try { blob = await raw('index.json?t=' + Date.now(), 'json'); } catch (e) { blob = await dbGet('cache', 'index'); if (!blob) throw e; }
    try { KEY = await deriveKey(blob.salt, blob.iter); IDX = await decJSON(blob); }
    catch { return lock(remember === 'auto' ? '' : 'รหัสไม่ถูกต้อง'); }
    await dbPut('cache', 'index', blob);
    if (remember === true) localStorage.setItem(PWK, pw); else if (remember === false) localStorage.removeItem(PWK);
    else if (remember === 'auto') localStorage.setItem(PWK, pw);
    THUMBS = await dbGet('cache', 'thumbs:' + IDX.ver);
    if (!THUMBS) { try { THUMBS = JSON.parse(new TextDecoder().decode(await decBin(await raw('t.bin?v=' + IDX.ver)))); await dbPut('cache', 'thumbs:' + IDX.ver, THUMBS); } catch { THUMBS = {}; } }
    LAB = await dbAll('lab');
    showList();
    sync();
  } catch (e) { lock(String(e.message || e)); }
  finally { $('go').disabled = false; }
}
$('go').onclick = () => { const p = $('pw').value.trim(); if (p) unlock(p, $('remember').checked); };
$('pw').addEventListener('keydown', e => { if (e.key === 'Enter') $('go').click(); });

/* ---------- list ---------- */
function stateOf(id) {
  const l = LAB[id]; if (!l) return 'todo';
  if (l.skip) return 'skip';
  return (l.pose && l.pose.length) || (l.note && l.note.trim()) || Object.keys(l.masks || {}).length || Object.keys(l.joints || {}).length ? 'done' : 'todo';
}
function showList() { $('lock').hidden = true; $('edit').hidden = true; $('list').hidden = false; renderGrid(); }
function renderGrid() {
  const g = $('grid'); g.textContent = '';
  let done = 0, wait = 0;
  for (const it of IDX.items) {
    const st = stateOf(it.id); if (st !== 'todo') done++; if (LAB[it.id] && LAB[it.id].dirty) wait++;
    if (filter !== 'all' && filter !== st) continue;
    const c = document.createElement('div'); c.className = 'cell ' + st;
    const im = document.createElement('img'); im.alt = ''; im.loading = 'lazy'; if (THUMBS[it.id]) im.src = THUMBS[it.id]; c.appendChild(im);
    const cap = document.createElement('div'); cap.className = 'cap';
    const l = LAB[it.id]; cap.textContent = (l && l.pose && l.pose.length ? l.pose.map(poseName).join(' · ') : it.code + (it.n > 1 ? ' #' + it.n : ''));
    c.appendChild(cap);
    if (l && (l.dirty || l.updated)) { const b = document.createElement('span'); b.className = 'badge'; b.textContent = l.dirty ? '💾' : '☁ ✏️'; b.title = l.dirty ? 'บันทึกในมือถือแล้ว ยังไม่ได้ส่ง' : 'ส่งถึง Claude แล้ว — แตะเพื่อแก้ต่อ'; c.appendChild(b); }
    c.onclick = () => openItem(it.id);
    g.appendChild(c);
  }
  $('prog').textContent = ` ทำแล้ว ${done}/${IDX.items.length}` + (wait ? ` · 💾 ในมือถือ ${wait}` : '');
  $('bSync').style.color = wait ? '#ffb020' : '';
}
$('filters').onclick = e => { const b = e.target.closest('button'); if (!b) return; filter = b.dataset.f; for (const x of $('filters').children) x.classList.toggle('on', x === b); renderGrid(); };

/* ---------- sync with GitHub (needs the user's key) ---------- */
function payload(r) { return { id: r.id, pose: r.pose, note: r.note, skip: r.skip, masks: r.masks, joints: r.joints || {}, updated: r.updated, w: r.w, h: r.h }; }
async function putLabel(r) {
  const content = b64e(new TextEncoder().encode(JSON.stringify(await encJSON(payload(r)))));
  for (let n = 0; n < 3; n++) {
    const body = { message: 'label ' + r.id, content, branch: BRANCH }; if (r.sha) body.sha = r.sha;
    const res = await gh('/contents/l/' + r.id + '.json', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (res.ok) { const j = await res.json(); r.sha = j.content.sha; r.dirty = false; await dbPut('lab', r.id, r); return; }
    if (res.status === 409 || res.status === 422) {   // sha out of date: ask for the current one, try again
      const g = await gh('/contents/l/' + r.id + '.json?ref=' + BRANCH);
      if (g.ok) { r.sha = (await g.json()).sha; continue; }
      if (g.status === 404) { r.sha = null; continue; }
    }
    if (res.status === 401) throw new Error('กุญแจ GitHub ผิดหรือหมดอายุ (401) — ใส่ใหม่ที่ ⚙');
    if (res.status === 403 || res.status === 404) throw new Error('กุญแจยังเขียน kotoba ไม่ได้ (' + res.status + ') — ที่ GitHub ตั้ง repo kotoba + Contents = Read and write');
    throw new Error('ส่งไม่ได้ (' + res.status + ')');
  }
  throw new Error('ส่งไม่ได้ (ชนกัน)');
}
async function pullLabels() {   // labels made on another device / before the phone was cleaned
  const res = await ghRead('/contents/l?ref=' + BRANCH);
  if (res.status === 404) return 0;
  if (!res.ok) throw new Error('อ่านจาก GitHub ไม่ได้ (' + res.status + ')');
  let n = 0;
  for (const f of await res.json()) {
    const id = f.name.replace(/\.json$/, ''), loc = LAB[id];
    if (loc && (loc.dirty || loc.sha === f.sha)) continue;
    const g = await ghRead('/contents/l/' + f.name + '?ref=' + BRANCH, 'application/vnd.github.raw+json');
    if (!g.ok) continue;
    try { const r = await decJSON(await g.json()); r.sha = f.sha; r.dirty = false; LAB[id] = r; await dbPut('lab', id, r); n++; } catch {}
  }
  return n;
}
const onPage = id => !!(IDX && IDX.items.some(i => i.id === id));
async function sync(manual) {
  if (syncing) return; syncing = true;
  const m = $('syncMsg');
  try {
    m.textContent = 'กำลังเช็กกับ GitHub…';
    let got = 0; try { got = await pullLabels(); } catch (e) {}   // sent work comes back even without the key
    if (got && !$('list').hidden) renderGrid();
    if (!localStorage.getItem(TOKK)) { const w = Object.values(LAB).filter(l => l.dirty && onPage(l.id)).length; m.textContent = w ? `💾 บันทึกในมือถือแล้ว ${w} ภาพ (ไม่หาย) — พร้อมส่งให้ Claude เมื่อใส่กุญแจ GitHub (⚙) แล้วกด ☁` : 'ระบายได้เลย กด 💾 บันทึก ได้ทุกเมื่อ — ส่งให้ Claude ทีหลังได้ (ใส่กุญแจ GitHub ที่ ⚙)'; return; }
    m.textContent = 'กำลังเช็กกับ GitHub…';
    const wait = Object.values(LAB).filter(l => l.dirty && onPage(l.id) && !(E && E.rec.id === l.id && E.saveT));   // pictures taken off the page are not sent
    let sent = 0;
    for (const r of wait) { m.textContent = `กำลังส่ง ${sent + 1}/${wait.length}…`; await putLabel(r); sent++; }
    m.textContent = (sent ? `ส่งแล้ว ${sent} ภาพ ✓` : 'ส่งครบแล้ว ✓') + (got ? ` · ได้จาก GitHub ${got}` : '');
    if (manual) toast(m.textContent);
  } catch (e) { m.textContent = (e.message === 'notoken' ? 'ยังไม่ได้ใส่กุญแจ GitHub' : e.message) + ' — เก็บในเครื่องไว้ก่อน'; if (manual) toast(m.textContent, 3500); }
  finally { syncing = false; if (!$('list').hidden) renderGrid(); }
}
$('bSync').onclick = () => sync(true);

/* ---------- settings ---------- */
$('bSet').onclick = () => { $('token').value = localStorage.getItem(TOKK) || ''; $('tokMsg').textContent = localStorage.getItem(TOKK) ? 'มีกุญแจแล้ว' : ''; $('settings').hidden = false; };
$('setClose').onclick = () => { $('settings').hidden = true; };
$('settings').onclick = e => { if (e.target === $('settings')) $('settings').hidden = true; };
$('tokSave').onclick = async () => {
  const t = $('token').value.replace(/\s+/g, ''); if (!t) return;
  $('token').value = t;
  localStorage.setItem(TOKK, t); const m = $('tokMsg'); m.textContent = 'กำลังทดสอบ…';
  if (!/^(github_pat_|ghp_)/.test(t)) { m.textContent = '❌ กุญแจต้องขึ้นต้นด้วย github_pat_ — ก๊อปมาไม่ครบหรือเปล่า'; return; }
  try {
    // real write test that changes nothing: a loose blob in the repo needs Contents = Read and write
    const r = await gh('/git/blobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: 'label key test', encoding: 'utf-8' }) });
    let why = ''; try { why = (await r.json()).message || ''; } catch {}
    if (r.status === 201) { m.textContent = '✓ ใช้ได้ — ส่งผลให้ Claude ได้แล้ว'; sync(true); return; }
    if (r.status === 401) { m.textContent = '❌ กุญแจผิดหรือหมดอายุ (GitHub: ' + why + ') — ก๊อปมาไม่ครบ หรือกุญแจถูกลบไปแล้ว'; return; }
    if (r.status === 403 || r.status === 404) { m.textContent = '❌ กุญแจนี้ยังเขียน kotoba ไม่ได้ (' + r.status + ': ' + why + ') — แก้ที่ GitHub: กดชื่อกุญแจ → Repository access = Only select repositories → kotoba และ Permissions → Contents = Read and write → Save (ไม่ต้องสร้างใหม่)'; return; }
    m.textContent = '❌ ทดสอบไม่ผ่าน (' + r.status + ': ' + why + ')';
  } catch (e) { m.textContent = '❌ ต่อ GitHub ไม่ได้: ' + e.message + ' — เช็กเน็ตแล้วลองใหม่'; }
};
$('tokDel').onclick = () => { localStorage.removeItem(TOKK); $('token').value = ''; $('tokMsg').textContent = 'ลบแล้ว'; };
$('bReload').onclick = () => location.reload();
$('bLogout').onclick = () => { localStorage.removeItem(PWK); location.reload(); };

/* ---------- editor ---------- */
const view = $('view');
function mask(id) {
  if (!E.masks[id]) { const c = document.createElement('canvas'); c.width = E.W; c.height = E.H; E.masks[id] = c; }
  return E.masks[id];
}
async function imageOf(it) {
  const k = 'img:' + IDX.ver + ':' + it.id;
  let buf = await dbGet('cache', k);
  if (!buf) { buf = await decBin(await raw('i/' + it.id + '.bin?v=' + IDX.ver)); dbPut('cache', k, buf).catch(() => {}); }
  const url = URL.createObjectURL(new Blob([buf], { type: 'image/jpeg' }));
  const im = new Image(); im.src = url; await im.decode(); URL.revokeObjectURL(url); return im;
}
async function openItem(id) {
  const it = IDX.items.find(i => i.id === id);
  $('list').hidden = true; $('edit').hidden = false; $('eTitle').textContent = it.code + (it.n > 1 ? ' #' + it.n : ''); $('eSave').textContent = ' กำลังโหลด…';
  let img;
  try { img = await imageOf(it); } catch (e) { toast('โหลดภาพไม่ได้: ' + e.message, 3500); return showList(); }
  if (!LAB[id]) {   // sent from another phone / before the phone was cleaned: bring it back to edit
    try { const g = await ghRead('/contents/l/' + id + '.json?ref=' + BRANCH, 'application/vnd.github.raw+json');
      if (g.ok) { const r = await decJSON(await g.json()); r.dirty = false; r.sha = null; LAB[id] = r; await dbPut('lab', id, r); } } catch (e) {}
  }
  const rec = LAB[id] ? JSON.parse(JSON.stringify(LAB[id])) : { id, pose: [], note: '', skip: false, masks: {}, joints: {}, updated: 0, dirty: false, sha: null };
  rec.joints = rec.joints || {};
  rec.w = img.naturalWidth; rec.h = img.naturalHeight;
  E = { it, rec, img, W: img.naturalWidth, H: img.naturalHeight, masks: {}, has: {}, part: E ? E.part : IDX.parts[0].id, tool: 'brush', only: false,
    s: 1, tx: 0, ty: 0, fitS: 1, undo: [], touched: new Set(), joint: (IDX.joints || [{ id: '' }])[0].id, jdrag: null, pre: document.createElement('canvas'), saveT: 0, ring: 0 };
  E.pre.width = E.W; E.pre.height = E.H;
  if (!partOf(E.part)) E.part = IDX.parts[0].id;
  for (const [pid, src] of Object.entries(rec.masks || {})) {
    const p = partOf(pid); if (!p || !src) continue;
    const mi = new Image(); mi.src = src; try { await mi.decode(); } catch { continue; }
    const x = mask(pid).getContext('2d'); x.drawImage(mi, 0, 0, E.W, E.H);
    x.globalCompositeOperation = 'source-in'; x.fillStyle = p.color; x.fillRect(0, 0, E.W, E.H); x.globalCompositeOperation = 'source-over';
    E.has[pid] = true;
  }
  $('eSave').textContent = rec.dirty ? ' 💾 บันทึกแล้ว' : rec.updated ? ' ✏️ แก้งานที่ส่งแล้ว' : '';
  $('tJoint').hidden = !IDX.joints;
  buildParts(); setTool('brush'); fit(); fillInfo();
  requestAnimationFrame(() => requestAnimationFrame(() => { if (E && !E.moved) fit(); }));   // again once the page has settled (iPhone bars)
  if (!rec.updated) hint('นิ้วเดียว = ระบาย · สองนิ้ว = ซูม/เลื่อน');
  else if (!rec.dirty) hint('งานเดิมที่ส่งแล้ว — แก้ต่อได้เลย กด 💾 = ส่งทับของเก่า');
}
function buildParts() {
  const box = $('parts'); box.textContent = '';
  if (E.tool === 'joint') {   // joint chips instead of parts
    for (const j of IDX.joints) {
      const b = document.createElement('button'); b.dataset.id = j.id;
      const i = document.createElement('i'); i.style.background = j.color; b.appendChild(i); b.appendChild(document.createTextNode(j.name));
      b.className = (j.id === E.joint ? 'on ' : '') + (E.rec.joints[j.id] ? 'has' : '');
      b.onclick = () => { E.joint = j.id; buildParts(); redraw(); };
      box.appendChild(b);
    }
    const del = document.createElement('button'); del.textContent = '✕ ลบจุดที่เลือก';
    del.onclick = () => { if (!E.rec.joints[E.joint]) return; E.undo.push({ joint: E.joint, prev: E.rec.joints[E.joint] }); delete E.rec.joints[E.joint]; scheduleSave(); buildParts(); redraw(); };
    box.appendChild(del);
    const on = box.querySelector('.on'); if (on) on.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    return;
  }
  for (const p of IDX.parts) {
    const b = document.createElement('button'); b.dataset.id = p.id;
    const i = document.createElement('i'); i.style.background = p.color; b.appendChild(i); b.appendChild(document.createTextNode(p.name));
    b.className = (p.id === E.part ? 'on ' : '') + (E.has[p.id] ? 'has' : '');
    b.onclick = () => { E.part = p.id; buildParts(); if (p.tip) hint(p.tip); redraw(); };
    box.appendChild(b);
  }
  const on = box.querySelector('.on'); if (on) on.scrollIntoView({ inline: 'nearest', block: 'nearest' });
}
function setTool(t) {
  const was = E.tool; E.tool = t; for (const [id, k] of [['tBrush', 'brush'], ['tErase', 'erase'], ['tFill', 'fill'], ['tJoint', 'joint']]) $(id).classList.toggle('on', k === t);
  if (t === 'fill') hint('แตะข้างในเส้นรอบของชิ้นนี้ = เติมเต็ม'); if (t === 'joint') hint('แตะวางจุดข้อต่อ (ลากปรับได้) — ไปจุดถัดไปเอง');
  if ((was === 'joint') !== (t === 'joint')) { buildParts(); redraw(); }
}
$('tBrush').onclick = () => setTool('brush'); $('tErase').onclick = () => setTool('erase'); $('tFill').onclick = () => setTool('fill'); $('tJoint').onclick = () => setTool('joint');
$('tOnly').onclick = () => { E.only = !E.only; $('tOnly').classList.toggle('on', E.only); redraw(); };
$('tFit').onclick = () => fit();
$('size').oninput = () => { if (E) { E.ring = performance.now() + 700; redraw(); setTimeout(redraw, 750); } };
$('tUndo').onclick = () => {
  const u = E && E.undo.pop(); if (!u) return hint('ไม่มีอะไรให้ย้อน');
  if (u.joint) { if (u.prev) E.rec.joints[u.joint] = u.prev; else delete E.rec.joints[u.joint]; scheduleSave(); buildParts(); return redraw(); }
  mask(u.part).getContext('2d').putImageData(u.data, u.x, u.y); E.touched.add(u.part); E.has[u.part] = true; scheduleSave(); redraw();
};

function fit() {
  const r = view.getBoundingClientRect(); E.fitS = Math.min(r.width / E.W, r.height / E.H);
  E.s = E.fitS; E.tx = (r.width - E.W * E.s) / 2; E.ty = (r.height - E.H * E.s) / 2; E.moved = false; redraw();
}
let raf = 0;
function redraw() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); }
function draw() {
  if (!E) return;
  const dpr = window.devicePixelRatio || 1, r = view.getBoundingClientRect();
  const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
  if (view.width !== w || view.height !== h) { view.width = w; view.height = h; }
  const x = view.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#0b0b0b'; x.fillRect(0, 0, w, h);
  x.setTransform(E.s * dpr, 0, 0, E.s * dpr, E.tx * dpr, E.ty * dpr);
  x.drawImage(E.img, 0, 0);
  for (const p of IDX.parts) {
    if (!E.has[p.id] || !E.masks[p.id] || p.id === E.part) continue;
    if (E.only) continue;
    x.globalAlpha = 0.33; x.drawImage(E.masks[p.id], 0, 0);
  }
  if (E.masks[E.part] && E.has[E.part] && E.tool !== 'joint') { x.globalAlpha = 0.58; x.drawImage(E.masks[E.part], 0, 0); }
  x.globalAlpha = 1;
  // skeleton: bones + joints (bold while placing joints)
  const J = E.rec.joints || {}, jm = E.tool === 'joint';
  if (IDX.joints && Object.keys(J).length) {
    x.setTransform(dpr, 0, 0, dpr, 0, 0); const sp = q => [q[0] * E.s + E.tx, q[1] * E.s + E.ty];
    x.lineCap = 'round'; x.lineWidth = jm ? 4 : 2.5;
    for (const [a, b] of IDX.bones || []) if (J[a] && J[b]) { const p = sp(J[a]), q = sp(J[b]); x.strokeStyle = a.includes('Hip') || a.includes('Knee') ? 'rgba(132,204,22,.9)' : 'rgba(45,212,191,.9)'; x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]); x.stroke(); }
    for (const j of IDX.joints) { if (!J[j.id]) continue; const p = sp(J[j.id]), sel = jm && j.id === E.joint; x.beginPath(); x.arc(p[0], p[1], sel ? 9 : jm ? 6 : 4, 0, Math.PI * 2); x.fillStyle = j.color; x.fill(); x.lineWidth = 2; x.strokeStyle = sel ? '#fff' : '#000'; x.stroke();
      if (jm) { x.font = '11px -apple-system, sans-serif'; const t = j.name; x.fillStyle = 'rgba(0,0,0,.7)'; x.fillRect(p[0] + 9, p[1] - 8, x.measureText(t).width + 6, 15); x.fillStyle = '#fff'; x.fillText(t, p[0] + 12, p[1] + 4); } }
  }
  if (E.ring > performance.now()) {
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.strokeStyle = '#fff'; x.lineWidth = 2;
    x.beginPath(); x.arc(r.width / 2, r.height / 2, +$('size').value / 2, 0, Math.PI * 2); x.stroke();
  }
}
window.addEventListener('resize', () => { if (E) { if (!E.moved) fit(); else redraw(); } });
if (window.ResizeObserver) new ResizeObserver(() => { if (E && !E.moved) fit(); else if (E) redraw(); }).observe($('stage'));

/* ---- touch: one finger paints, two fingers zoom / move ---- */
const PT = new Map(); let stroke = null, gest = null, waitAllUp = false;
function local(e) { const r = view.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
const toImg = p => [(p.x - E.tx) / E.s, (p.y - E.ty) / E.s];
view.addEventListener('pointerdown', e => {
  if (!E) return; e.preventDefault();
  try { view.setPointerCapture(e.pointerId); } catch {}
  PT.set(e.pointerId, local(e));
  if (PT.size === 1 && !waitAllUp) { if (E.tool === 'fill') fillAt(local(e)); else if (E.tool === 'joint') startJoint(local(e)); else startStroke(local(e)); }
  else if (PT.size === 2) { cancelStroke(); cancelJoint(); startGesture(); }
});
view.addEventListener('pointermove', e => {
  if (!E || !PT.has(e.pointerId)) return; e.preventDefault();
  PT.set(e.pointerId, local(e));
  if (gest && PT.size >= 2) moveGesture(); else if (E.jdrag) moveJoint(local(e)); else if (stroke) extendStroke(local(e));
});
function lift(e) {
  if (!PT.has(e.pointerId)) return; PT.delete(e.pointerId);
  if (PT.size === 0) { if (stroke) endStroke(); if (E && E.jdrag) endJoint(); gest = null; waitAllUp = false; }
  else if (gest) { gest = null; waitAllUp = true; }
}
view.addEventListener('pointerup', lift); view.addEventListener('pointercancel', lift);

// joints: tap = put the selected joint there, keep the finger down to slide it, lift = next joint without a place
function startJoint(p) {
  const q = toImg(p).map(Math.round), id = E.joint; if (!id) return;
  E.jdrag = { id, prev: E.rec.joints[id] || null, t0: performance.now() }; E.rec.joints[id] = q; redraw();
}
function moveJoint(p) { E.rec.joints[E.jdrag.id] = toImg(p).map(Math.round); redraw(); }
function cancelJoint() { if (!E || !E.jdrag) return; if (E.jdrag.prev) E.rec.joints[E.jdrag.id] = E.jdrag.prev; else delete E.rec.joints[E.jdrag.id]; E.jdrag = null; redraw(); }
function endJoint() {
  const d = E.jdrag; E.jdrag = null; E.undo.push({ joint: d.id, prev: d.prev });
  const next = IDX.joints.find((j, i) => i > IDX.joints.findIndex(k => k.id === d.id) && !E.rec.joints[j.id]); if (next) E.joint = next.id;
  scheduleSave(); buildParts(); redraw();
}
function startStroke(p) {
  const m = mask(E.part), px = E.pre.getContext('2d'); px.clearRect(0, 0, E.W, E.H); px.drawImage(m, 0, 0);
  stroke = { part: E.part, last: null, x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9, r: +$('size').value / E.s / 2, t0: performance.now(), n: 0 };
  extendStroke(p);
}
function extendStroke(p) {
  const q = toImg(p), x = mask(stroke.part).getContext('2d'), c = partOf(stroke.part).color;
  x.globalCompositeOperation = E.tool === 'erase' ? 'destination-out' : 'source-over';
  x.strokeStyle = x.fillStyle = c; x.lineWidth = stroke.r * 2; x.lineCap = x.lineJoin = 'round';
  x.beginPath();
  if (stroke.last) { x.moveTo(stroke.last[0], stroke.last[1]); x.lineTo(q[0], q[1]); x.stroke(); } else { x.arc(q[0], q[1], stroke.r, 0, Math.PI * 2); x.fill(); }
  x.globalCompositeOperation = 'source-over';
  stroke.last = q; stroke.n++;
  stroke.x0 = Math.min(stroke.x0, q[0] - stroke.r); stroke.y0 = Math.min(stroke.y0, q[1] - stroke.r);
  stroke.x1 = Math.max(stroke.x1, q[0] + stroke.r); stroke.y1 = Math.max(stroke.y1, q[1] + stroke.r);
  if (E.tool !== 'erase') E.has[stroke.part] = true;
  redraw();
}
function cancelStroke() {   // a second finger came: that first touch was the start of a zoom, not paint
  if (!stroke) return;
  if (performance.now() - stroke.t0 < 450) { const x = mask(stroke.part).getContext('2d'); x.clearRect(0, 0, E.W, E.H); x.drawImage(E.pre, 0, 0); stroke = null; redraw(); }
  else endStroke();
}
function pushUndo(part, x0, y0, x1, y1, src) {
  x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(E.W, Math.ceil(x1)); y1 = Math.min(E.H, Math.ceil(y1));
  if (x1 <= x0 || y1 <= y0) return;
  E.undo.push({ part, x: x0, y: y0, data: src.getContext('2d').getImageData(x0, y0, x1 - x0, y1 - y0) });
  if (E.undo.length > 30) E.undo.shift();
}
function endStroke() {
  const s = stroke; stroke = null;
  pushUndo(s.part, s.x0 - 2, s.y0 - 2, s.x1 + 2, s.y1 + 2, E.pre);
  E.touched.add(s.part); scheduleSave(); buildPartsLite();
}
function buildPartsLite() { for (const b of $('parts').children) b.classList.toggle('has', !!E.has[b.dataset.id]); }

function fillAt(p) {   // flood fill the empty area under the finger, bounded by this part's own paint
  const q = toImg(p), fx = Math.floor(q[0]), fy = Math.floor(q[1]), W = E.W, H = E.H;
  if (fx < 0 || fy < 0 || fx >= W || fy >= H) return;
  const m = mask(E.part), x = m.getContext('2d'), d = x.getImageData(0, 0, W, H), a = d.data;
  if (a[(fy * W + fx) * 4 + 3] > 100) return hint('แตะข้างในเส้นรอบที่ยังว่าง');
  const seen = new Uint8Array(W * H), st = [fy * W + fx]; seen[st[0]] = 1;
  let n = 0, x0 = fx, x1 = fx, y0 = fy, y1 = fy; const lim = W * H * 0.6;
  while (st.length) {
    const i = st.pop(); n++; if (n > lim) return hint('เส้นรอบยังไม่ปิด — วาดให้ปิดก่อนแล้วค่อยเติม');
    const px = i % W, py = (i - px) / W;
    if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py;
    if (px > 0 && !seen[i - 1] && a[(i - 1) * 4 + 3] <= 100) { seen[i - 1] = 1; st.push(i - 1); }
    if (px < W - 1 && !seen[i + 1] && a[(i + 1) * 4 + 3] <= 100) { seen[i + 1] = 1; st.push(i + 1); }
    if (py > 0 && !seen[i - W] && a[(i - W) * 4 + 3] <= 100) { seen[i - W] = 1; st.push(i - W); }
    if (py < H - 1 && !seen[i + W] && a[(i + W) * 4 + 3] <= 100) { seen[i + W] = 1; st.push(i + W); }
  }
  const px = E.pre.getContext('2d'); px.clearRect(0, 0, W, H); px.drawImage(m, 0, 0);
  pushUndo(E.part, x0 - 1, y0 - 1, x1 + 2, y1 + 2, E.pre);
  const c = partOf(E.part).color, R = parseInt(c.slice(1, 3), 16), G = parseInt(c.slice(3, 5), 16), B = parseInt(c.slice(5, 7), 16);
  for (let i = 0; i < seen.length; i++) if (seen[i]) { const k = i * 4; a[k] = R; a[k + 1] = G; a[k + 2] = B; a[k + 3] = 255; }
  x.putImageData(d, 0, 0);
  E.has[E.part] = true; E.touched.add(E.part); scheduleSave(); buildPartsLite(); redraw();
}

function startGesture() { const [a, b] = [...PT.values()]; gest = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, m0: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, s0: E.s, tx0: E.tx, ty0: E.ty }; }
function moveGesture() {
  const [a, b] = [...PT.values()], d = Math.hypot(a.x - b.x, a.y - b.y), m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const s = Math.max(E.fitS * 0.5, Math.min(E.fitS * 14, gest.s0 * d / gest.d0));
  const ix = (gest.m0.x - gest.tx0) / gest.s0, iy = (gest.m0.y - gest.ty0) / gest.s0;
  E.s = s; E.tx = m.x - ix * s; E.ty = m.y - iy * s; E.moved = true; redraw();
}

/* ---- save: on the phone right away, to GitHub when leaving the picture ---- */
function saveFailed(e) { if (E) $('eSave').textContent = ' ❌ ยังไม่ได้บันทึก'; toast('❌ บันทึกไม่ได้ (' + (e && e.message || e) + ') — กด 💾 บันทึก อีกครั้ง', 6000); }
function trySave() { return saveNow().then(() => true, e => { saveFailed(e); return false; }); }
function scheduleSave() { if (!E) return; clearTimeout(E.saveT); E.saveT = setTimeout(trySave, 700); $('eSave').textContent = ' …'; }
// leaving the app / switching tabs: save right away
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && E && E.saveT) trySave(); });
window.addEventListener('pagehide', () => { if (E && E.saveT) trySave(); });
function whiteMask(c) {   // the PC side wants white paint on transparent; null when empty
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let any = false;
  for (let i = 3; i < d.length; i += 16) if (d[i] > 20) { any = true; break; }
  if (!any) return null;
  const t = document.createElement('canvas'); t.width = c.width; t.height = c.height; const x = t.getContext('2d');
  x.drawImage(c, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, t.width, t.height);
  return t.toDataURL('image/png');
}
async function saveNow() {
  if (!E) return; const ed = E; clearTimeout(ed.saveT); ed.saveT = 0;
  for (const pid of ed.touched) { const u = whiteMask(mask(pid)); if (u) ed.rec.masks[pid] = u; else { delete ed.rec.masks[pid]; ed.has[pid] = false; } }
  ed.touched.clear();
  ed.rec.updated = Date.now(); ed.rec.dirty = true;
  const copy = JSON.parse(JSON.stringify(ed.rec));
  await dbPut('lab', ed.rec.id, copy);                       // stored first, only then shown as saved
  if (!(await dbGet('lab', ed.rec.id))) throw new Error('เขียนลงเครื่องไม่ติด');
  LAB[ed.rec.id] = copy;
  if (E === ed) { $('eSave').textContent = ' 💾 บันทึกแล้ว'; buildPartsLite(); }
}
let askedKey = false;
$('bSave').onclick = async () => {
  if (!E) return;
  if (!(await trySave())) return;
  const ed = E;
  if (!localStorage.getItem(TOKK)) {   // no key yet: saved on the phone; offer the key once, then every save also sends
    toast('💾 บันทึกในมือถือแล้ว — ใส่กุญแจ GitHub ครั้งเดียว ต่อไปกดบันทึก = ส่งให้ Claude ด้วย', 4500);
    if (!askedKey) { askedKey = true; $('bSet').click(); }
    return;
  }
  $('eSave').textContent = ' ☁ กำลังส่ง…';
  try {
    const r = LAB[ed.rec.id]; await putLabel(r); ed.rec.sha = r.sha; ed.rec.dirty = false;
    if (E === ed) $('eSave').textContent = ' ☁ ส่งให้ Claude แล้ว';
    toast('💾 บันทึก + ☁ ส่งให้ Claude แล้ว', 2600);
  } catch (e) {
    if (E === ed) $('eSave').textContent = ' 💾 บันทึกแล้ว (ยังไม่ส่ง)';
    toast('💾 บันทึกในมือถือแล้ว แต่ยังส่งไม่ได้: ' + e.message + ' — จะส่งให้ทีหลัง', 5000);
  }
};
$('bBack').onclick = async () => { if (E && (E.saveT || $('eSave').textContent.includes('❌')) && !(await trySave())) return; E = null; showList(); sync(); };   // a failed save keeps the picture open

/* ---- pose sheet ---- */
function fillInfo() {
  const box = $('poses'); box.textContent = '';
  for (const p of IDX.poses) {
    const b = document.createElement('button'); b.textContent = p.name; b.className = E.rec.pose.includes(p.id) ? 'on' : '';
    b.onclick = () => { const i = E.rec.pose.indexOf(p.id); if (i < 0) E.rec.pose.push(p.id); else E.rec.pose.splice(i, 1); b.classList.toggle('on', i < 0); scheduleSave(); };
    box.appendChild(b);
  }
  $('note').value = E.rec.note || ''; $('skip').checked = !!E.rec.skip;
  $('partsDone').textContent = 'ระบายแล้ว: ' + (IDX.parts.filter(p => E.has[p.id]).map(p => p.name).join(', ') || '-') + (IDX.joints ? ` · จุดข้อต่อ ${Object.keys(E.rec.joints || {}).length}/${IDX.joints.length}` : '');
}
$('bInfo').onclick = () => { if (!E) return; fillInfo(); $('info').hidden = false; };
$('infoClose').onclick = () => { $('info').hidden = true; };
$('info').onclick = e => { if (e.target === $('info')) $('info').hidden = true; };
$('note').oninput = () => { if (E) { E.rec.note = $('note').value; scheduleSave(); } };
$('skip').onchange = () => { if (E) { E.rec.skip = $('skip').checked; scheduleSave(); } };
document.addEventListener('visibilitychange', () => { if (document.hidden && E && E.saveT) saveNow(); });

/* ---------- start ---------- */
const saved = localStorage.getItem(PWK) || localStorage.getItem('maestroWatch.pw');
if (saved) unlock(saved, 'auto'); else lock('');
