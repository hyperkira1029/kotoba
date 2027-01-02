'use strict';
// Check page: a round of pictures / clips comes encrypted from GitHub (branch puppetry-check) and is decrypted on the phone.
// The user says pass / not, circles what is wrong, explains, and sends it back encrypted. Password + GitHub key are shared with the Label page (same site).
const REPO = 'hyperkira1029/kotoba', BRANCH = 'puppetry-check';
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);   // local test: data/ next to the page
const RAW = LOCAL ? 'data/' : `https://raw.githubusercontent.com/${REPO}/${BRANCH}/`, APIR = `https://api.github.com/repos/${REPO}`;
const PWK = 'pLabel.pw', TOKK = 'pLabel.token';
const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let pw = '', KEY = null, IDX = null, R = null, A = null, THUMB = {}, V = null, tool = 'look', sending = false, loadedAt = 0;
// tab "งานระหว่างทำ" (2026-12-25): work in progress from Claude (IDX.wip, files f/w/), the user's circles / white + black censor strokes / own reference pictures -> a/wip.json
const MK = 'pCheck.mode', SEENK = 'pCheck.wipSeen', UP0 = 100000, BR = [14, 30, 60], BRN = ['เล็ก', 'กลาง', 'ใหญ่'];
let brush = 1;
// tab "ภาพจากคลิป" (2027-01-02, user: "ขึ้น tab ใหม่ ... capture จาก teamboob ที่เห็นน้ำลาย"): the same tools on stills from reference clips (IDX.cap, files f/c/) -> a/cap.json
const WTS = { wip: { dir: 'f/w/', seen: SEENK, mode: 'w', tab: 'tabW', badge: 'wipBadge', ans: 'a/wip.json', title: 'งานระหว่างทำ', note: 'งานที่ยังไม่เสร็จ ไม่ต้องตัดสินผ่าน · วงแดง / เขียว, ⬜ ทาขาวบังท่อ, ⬛ ทาดำบัง, พิมพ์โน้ต หรืออัปโหลดรูป ref แล้วกดส่ง แล้วบอกในแชท', upd: 'อัปเดตงานระหว่างทำแล้ว' },
  cap: { dir: 'f/c/', seen: 'pCheck.capSeen', mode: 'c', tab: 'tabC', badge: 'capBadge', ans: 'a/cap.json', title: 'ภาพจากคลิป', note: 'ภาพจากคลิปตัวอย่าง · ⬛ ทาดำบังจุดโป๊ ⬜ ทาขาวบังท่อ แล้ววงเขียวตรงที่อยากให้ทำเหมือน (เช่น น้ำลาย) วงแดงตรงที่ไม่อยากได้ พิมพ์โน้ต กดส่ง แล้วบอกในแชท', upd: 'อัปเดตภาพจากคลิปแล้ว' } };
const isW = () => !!(R && WTS[R.id]), cens = q => q.c === 'w' || q.c === 'k', lst = k => (IDX && IDX[k]) || [], wips = () => lst('wip');

/* ---------- base64 + crypto (AES-256-GCM, PBKDF2-SHA256: same as the PC side) ---------- */
const b64d = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
function b64e(u) { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
async function deriveKey(salt, iter) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: b64d(salt), iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function decJSON(b) { const p = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(b.iv) }, KEY, b64d(b.data)); return JSON.parse(new TextDecoder().decode(p)); }
async function encJSON(o) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, KEY, new TextEncoder().encode(JSON.stringify(o)));
  return { v: 1, iv: b64e(iv), data: b64e(new Uint8Array(c)) };
}
async function decBin(buf) { const u = new Uint8Array(buf); return crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, KEY, u.subarray(12)); }

/* ---------- IndexedDB: 'ans' = answers per round, 'cache' = index / thumbs / files ---------- */
let DBP = null;
function idb() {
  return DBP || (DBP = new Promise((ok, no) => {
    const r = indexedDB.open('pCheck', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('ans'); r.result.createObjectStore('cache'); };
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
const ask = (st, f) => withDb(d => new Promise((ok, no) => { const r = f(d.transaction(st).objectStore(st)); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
const write = (st, f) => withDb(d => new Promise((ok, no) => {
  const t = d.transaction(st, 'readwrite'); f(t.objectStore(st));
  t.oncomplete = () => ok(); t.onerror = () => no(t.error); t.onabort = () => no(t.error || new Error('ยกเลิก'));
}));
const dbGet = (st, k) => ask(st, s => s.get(k)), dbKeys = st => ask(st, s => s.getAllKeys());
const dbPut = (st, k, v) => write(st, s => s.put(v, k)), dbDel = (st, k) => write(st, s => s.delete(k));

/* ---------- small helpers ---------- */
let toastT = 0, hintT = 0;
function toast(s, ms) { const t = $('toast'); t.textContent = s; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, ms || 2400); }
function hint(s) { const h = $('hint'); h.textContent = s; h.classList.add('show'); clearTimeout(hintT); hintT = setTimeout(() => h.classList.remove('show'), 1800); }
async function raw(path, kind) {
  const r = await fetch(RAW + path, { cache: 'no-store', referrerPolicy: 'no-referrer' });
  if (!r.ok) throw new Error(r.status === 404 ? 'ยังไม่มีงานให้ตรวจ' : 'โหลดไม่ได้ (' + r.status + ')');
  return kind === 'json' ? r.json() : r.arrayBuffer();
}
function gh(path, opt) {
  const tok = localStorage.getItem(TOKK), h = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  if (tok) h.Authorization = 'Bearer ' + tok; opt = opt || {};
  return fetch(APIR + path, Object.assign({ cache: 'no-store', referrerPolicy: 'no-referrer' }, opt, { headers: Object.assign(h, opt.headers || {}) }));
}
const ansOf = n => A.items[n] || (A.items[n] = { v: null, note: '', strokes: [], frames: {} });
const judged = () => R.items.filter(i => A.items[i.n] && A.items[i.n].v).length;
let saveT = 0, saving = Promise.resolve();
function touch() { A.dirty = true; A.updated = Date.now(); clearTimeout(saveT); saveT = setTimeout(saveNow, 300); }
function saveNow() {
  clearTimeout(saveT); saveT = 0; const a = A; if (!a) return saving;
  saving = saving.then(() => dbPut('ans', a.id, a)).catch(e => toast('❌ บันทึกในมือถือไม่ได้: ' + (e && e.message || e), 5000)); return saving;
}

/* ---------- lock / open ---------- */
function lock(msg) { $('lock').hidden = false; $('list').hidden = true; $('view').hidden = true; $('lockMsg').textContent = msg || ''; }
async function unlock(p, remember) {
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
  pw = p; $('lockMsg').textContent = 'กำลังเปิด…'; $('go').disabled = true;
  try {
    let blob;
    try { blob = await raw('index.json?t=' + Date.now(), 'json'); }
    catch (e) { blob = await dbGet('cache', 'index'); if (!blob) throw e; toast('ไม่มีเน็ต: เปิดงานที่โหลดไว้แล้ว'); }
    try { KEY = await deriveKey(blob.salt, blob.iter); IDX = await decJSON(blob); } catch { return lock(remember === 'auto' ? '' : 'รหัสไม่ถูกต้อง'); }
    await dbPut('cache', 'index', blob); if (remember) localStorage.setItem(PWK, pw); loadedAt = Date.now();
    if (!IDX.rounds.length && !wips().length && !lst('cap').length) return lock('ยังไม่มีงานให้ตรวจ');
    const md = localStorage.getItem(MK);
    if (md === 'c' && lst('cap').length) await openWip('cap'); else if ((md === 'w' && wips().length) || (!IDX.rounds.length && wips().length)) await openWip('wip'); else if (IDX.rounds.length) await openRound(IDX.rounds[0].id); else await openWip('cap'); tidy().catch(() => {});
  } catch (e) { lock(String(e.message || e)); } finally { $('go').disabled = false; }
}
async function tidy() {   // files of rounds that are gone; an answer that was never sent stays
  const live = new Set(IDX.rounds.map(r => r.id)), wl = { wip: new Set(wips().map(w => String(w.n))), cap: new Set(lst('cap').map(w => String(w.n))) }; live.add('wip'); live.add('cap');
  for (const k of await dbKeys('cache')) { const m = /^[ft]:(r\d+)/.exec(k), mw = /^[ft]:(wip|cap)-(\d+)$/.exec(k); if ((m && !live.has(m[1])) || (mw && !wl[mw[1]].has(mw[2]))) await dbDel('cache', k); }
  for (const k of await dbKeys('ans')) if (!live.has(k)) { const a = await dbGet('ans', k); if (a && !a.dirty) await dbDel('ans', k); }
}
$('go').onclick = () => { const p = $('pw').value.trim(); if (p) unlock(p, $('remember').checked); };
$('pw').addEventListener('keydown', e => { if (e.key === 'Enter') $('go').click(); });

/* ---------- list ---------- */
async function sentBefore(id) {   // answers sent from another device, or before the phone was cleaned
  if (LOCAL) return null;
  try {
    const g = await gh('/contents/a/' + id + '.json?ref=' + BRANCH, { headers: { Accept: 'application/vnd.github.raw+json' } }); if (!g.ok) return null;
    const x = await decJSON(await g.json()), a = { id, items: x.items || {}, note: x.note || '', dirty: false, updated: x.updated, sent: x.updated };
    // a clip's frames went along as finished pictures only: keep those, they are sent again as they are
    for (const n in a.items) { const q = a.items[n]; q.old = (R.items.find(i => i.n === +n) || {}).kind === 'video' ? q.shots || [] : []; delete q.shots; q.strokes = q.strokes || []; q.frames = {}; }
    await dbPut('ans', id, a); return a;
  } catch (e) { return null; }
}
async function openRound(id) {
  if (saveT) await saveNow(); localStorage.setItem(MK, 'r'); R = IDX.rounds.find(r => r.id === id);
  A = await dbGet('ans', id) || await sentBefore(id) || { id, items: {}, note: '', dirty: false, updated: 0 };
  THUMB = await dbGet('cache', 't:' + id) || null;
  if (!THUMB) { try { THUMB = JSON.parse(new TextDecoder().decode(await decBin(await raw('f/' + id + '/t.bin')))); await dbPut('cache', 't:' + id, THUMB); } catch { THUMB = {}; } }
  showList();
}
function wipRound(k = 'wip') {
  const T = WTS[k]; return { id: k, title: T.title, note: T.note,
    items: [...(k === 'wip' ? A.ups : []).map((u, i) => ({ n: u.n, kind: 'image', up: true, name: 'รูปของคุณ ' + (i + 1) })), ...lst(k).map(w => ({ n: w.n, id: w.id, kind: w.kind, name: w.name, q: w.note, at: w.at }))] };
}
async function openWip(wk = 'wip') {
  const T = WTS[wk], L0 = lst(wk); if (saveT) await saveNow(); localStorage.setItem(MK, T.mode);
  A = await dbGet('ans', wk) || { id: wk, items: {}, note: '', ups: [], upN: UP0, dirty: false, updated: 0 }; A.ups = A.ups || []; A.upN = A.upN || UP0;
  const live = new Set(L0.map(w => w.n)); for (const k in A.items) if (+k < UP0 && !live.has(+k)) delete A.items[k];
  R = wipRound(wk); THUMB = {}; if (wk === 'wip') A.ups.forEach(u => { THUMB[u.n] = u.thumb; });
  if (L0.length) localStorage.setItem(T.seen, String(Math.max(...L0.map(w => w.n))));
  showList(); const me = R;
  for (const w of L0) {
    let t = await dbGet('cache', 't:' + wk + '-' + w.n).catch(() => null);
    if (!t) { try { t = new TextDecoder().decode(await decBin(await raw(T.dir + w.id + 't.bin'))); dbPut('cache', 't:' + wk + '-' + w.n, t).catch(() => {}); } catch { t = null; } }
    if (!t || R !== me) continue; THUMB[w.n] = t; const im = document.querySelector('#grid [data-n="' + w.n + '"] img'); if (im) im.src = t;
  }
}
const when = iso => { if (!iso) return ''; const d = new Date(iso); return d.toLocaleString('th-TH', d.toDateString() === new Date().toDateString() ? { timeStyle: 'short' } : { dateStyle: 'short', timeStyle: 'short' }); };
function wipBadge() { for (const k in WTS) { const T = WTS[k], seen = +(localStorage.getItem(T.seen) || 0), n = lst(k).filter(w => w.n > seen).length; $(T.badge).textContent = n ? n + ' ใหม่' : ''; } $('tabC').hidden = !lst('cap').length; }
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
function showList() {
  closeView(); $('lock').hidden = true; $('view').hidden = true; $('list').hidden = false;
  const w = isW(); $('tabR').classList.toggle('on', !w); $('tabW').classList.toggle('on', w && R.id === 'wip'); $('tabC').classList.toggle('on', w && R.id === 'cap'); wipBadge();
  $('bUp').hidden = !(w && R.id === 'wip'); $('bCopy').hidden = w; $('allNote').placeholder = w ? 'โน้ตรวม (ไม่บังคับ)' : 'หมายเหตุรวมของรอบนี้ (ไม่บังคับ)';
  const rs = $('rounds'); rs.textContent = ''; rs.hidden = w || IDX.rounds.length < 2;
  const lanes = [], LN = r => r.laneName || 'งานหลัก'; IDX.rounds.forEach(r => { if (!lanes.includes(r.lane || '')) lanes.push(r.lane || ''); }); const multi = lanes.length > 1;   // lanes = which chat / job a round is from (each keeps its own 3 rounds)
  lanes.forEach(k => IDX.rounds.filter(r => (r.lane || '') === k).forEach((r, i) => { const b = el('button', r === R ? 'on' : '', (multi ? LN(r) + ' · ' : '') + (i ? 'เก่า · ' : 'ล่าสุด · ') + 'รอบ ' + (+r.id.slice(1))); b.onclick = () => openRound(r.id); rs.appendChild(b); }));
  $('rTitle').textContent = (multi ? LN(R) + ' — ' : '') + R.title; $('rNote').textContent = R.note || ''; $('allNote').value = A.note || '';
  const g = $('grid'); g.textContent = '';
  for (const it of R.items) {
    const a = A.items[it.n] || {}, c = el('button', 'cell ' + (w ? (it.up ? 'up' : '') : (a.v || ''))), im = el('img'); im.alt = ''; if (THUMB[it.n]) im.src = THUMB[it.n]; c.dataset.n = it.n;
    const marks = (a.strokes || []).filter(q => !cens(q)).length, hid = (a.strokes || []).length - marks;
    c.append(im, el('span', 'no', w ? (it.up ? '📤' : it.id) : it.n), el('span', 'st', w ? (it.up ? 'รูปของคุณ' : (it.kind === 'video' ? '🎬 ' : '') + when(it.at)) : a.v === 'ok' ? '✅ ผ่าน' : a.v === 'fix' ? '❌ ไม่ผ่าน' : it.kind === 'video' ? '🎬 คลิป' : 'ยังไม่ตรวจ'),
      el('span', 'cap', (w && !it.up && it.q ? it.q : it.name) + (marks ? ' · ⭕ ' + marks : '') + (hid ? ' · ⬛ ' + hid : '') + (a.note ? ' · 💬' : '')));
    c.onclick = () => openItem(it.n); g.appendChild(c);
  }
  sendUi();
}
function sendUi() {
  if (isW()) {
    const n = R.items.filter(i => i.up || (A.items[i.n] && (A.items[i.n].note || A.items[i.n].strokes.length))).length; $('rProg').textContent = n ? `มีของจะส่ง ${n} ชิ้น` : '';
    $('bSend').disabled = sending || (!n && !A.note); $('bSend').textContent = sending ? 'กำลังส่ง…' : A.sent && !A.dirty ? 'ส่งแล้ว ✓ (กดส่งซ้ำได้)' : 'ส่งให้ Claude';
    if (!sending) $('syncMsg').textContent = A.dirty ? '💾 บันทึกในมือถือแล้ว ยังไม่ได้ส่ง' : A.sent ? 'ส่งถึงแล้ว ' + new Date(A.sent).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' }) + ' · กลับไปบอกในแชทว่าแก้ตรงไหน' : R.items.length ? 'แตะภาพเพื่อดู / วง / ทาบัง' : 'ยังไม่มีงานระหว่างทำ';
    return;
  }
  const n = judged(), all = R.items.length; $('rProg').textContent = `ตรวจแล้ว ${n} จาก ${all}`; $('bSend').disabled = sending || (!n && !A.note);
  $('bSend').textContent = sending ? 'กำลังส่ง…' : A.sent && !A.dirty ? 'ส่งแล้ว ✓ (กดส่งซ้ำได้)' : A.sent ? 'ส่งผลที่แก้ใหม่' : n < all ? `ส่งผลให้ Claude (${n} จาก ${all})` : 'ส่งผลให้ Claude';
  if (!sending) $('syncMsg').textContent = A.dirty ? '💾 บันทึกในมือถือแล้ว ยังไม่ได้ส่ง' : A.sent ? 'ส่งถึงแล้ว ' + new Date(A.sent).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' }) + ' · กลับไปบอกในแชทว่า "ตรวจแล้ว"' : 'แตะภาพเพื่อเริ่มตรวจ';
}
$('allNote').oninput = () => { A.note = $('allNote').value; touch(); sendUi(); };
$('bReload').onclick = async () => { if (saveT) await saveNow(); location.reload(); };
$('bCopy').onclick = async () => {
  const W = { ok: 'ผ่าน', fix: 'ไม่ผ่าน' }, t = [`ผลตรวจรอบ ${+R.id.slice(1)} · ${R.title}`];
  for (const i of R.items) { const a = A.items[i.n] || {}; t.push(`${i.n}. ${W[a.v] || 'ยังไม่ตรวจ'}${(a.strokes || []).length ? ' (วงไว้ ' + a.strokes.length + ' จุด)' : ''}${a.note ? ' - ' + a.note : ''}`); }
  if (A.note) t.push('รวม: ' + A.note);
  try { await navigator.clipboard.writeText(t.join('\n')); toast('คัดลอกแล้ว ไปวางในแชทได้เลย'); } catch { toast('คัดลอกไม่ได้ในเบราว์เซอร์นี้'); }
};

/* ---------- one picture / clip ---------- */
const stage = $('stage'), media = $('media'), ink = $('ink');
async function fileOf(it) {
  if (it.up) { const b = await dbGet('cache', 'up:' + it.n); if (!b) throw new Error('รูปนี้หายจากมือถือ ลบแล้วอัปโหลดใหม่'); return b; }
  const k = 'f:' + R.id + '-' + it.n; let b = await dbGet('cache', k);
  if (!b) { b = await decBin(await raw(isW() ? WTS[R.id].dir + it.id + '.bin' : 'f/' + R.id + '/' + it.n + '.bin')); dbPut('cache', k, b).catch(() => {}); } return b;
}
function closeView() { if (!V) return; if (V.el && V.el.pause) V.el.pause(); if (V.url) URL.revokeObjectURL(V.url); media.textContent = ''; V = null; P.clear(); G = null; }
async function openItem(n) {
  closeView(); const it = R.items.find(i => i.n === n), me = V = { it, a: ansOf(n), s: 1, x: 0, y: 0, W: 0, H: 0, fit: 1 };
  $('list').hidden = true; $('view').hidden = false; $('load').hidden = false; $('load').textContent = 'กำลังโหลด…';
  $('vPos').textContent = isW() ? (it.up ? 'รูปของคุณ' : it.id + ' · ' + when(it.at)) : `${it.kind === 'video' ? 'คลิป' : 'รูป'}ที่ ${n} จาก ${R.items.length}`; $('vName').textContent = it.name; $('vQ').textContent = it.q || ''; $('note').value = me.a.note || '';
  $('verdict').hidden = isW(); $('upBar').hidden = !it.up; $('note').placeholder = it.up ? 'อยากได้อะไรจากรูปนี้ เช่น ปากยื่นแบบนี้' : 'พิมพ์อธิบาย เช่น 1 เบี้ยว 2 ดีแล้ว';
  $('bPrev').disabled = n === R.items[0].n; $('bNext').disabled = n === R.items[R.items.length - 1].n; $('vbar').hidden = it.kind !== 'video'; setTool('look'); verdictUi(); paint();
  try {
    const buf = await fileOf(it); if (V !== me) return;
    me.url = URL.createObjectURL(new Blob([buf], { type: it.kind === 'video' ? 'video/mp4' : 'image/jpeg' }));
    if (it.kind === 'video') {
      const v = me.el = el('video'); v.playsInline = true; v.setAttribute('playsinline', ''); v.loop = true; v.preload = 'auto'; if (THUMB[n]) v.poster = THUMB[n]; media.appendChild(v);
      await new Promise((ok, no) => { v.onloadedmetadata = ok; v.onerror = () => no(new Error('เปิดคลิปไม่ได้')); v.src = me.url; }); if (V !== me) return;
      me.W = v.videoWidth; me.H = v.videoHeight; v.onplay = v.onpause = v.onseeked = () => { if (V === me) { vUi(); paint(); } }; v.ontimeupdate = () => { if (V === me) vUi(); }; $('bSlow').textContent = '1×'; vUi();
    } else { const im = me.el = new Image(); im.src = me.url; await im.decode(); if (V !== me) return; me.W = im.naturalWidth; me.H = im.naturalHeight; media.appendChild(im); }
    media.style.width = me.W + 'px'; media.style.height = me.H + 'px'; $('load').hidden = true; fit(); hint(it.up ? '⬜ ทาขาวบังท่อ · ⬛ ทาดำบังส่วนอื่น ก่อนส่ง' : it.kind === 'video' ? 'กด ▶ ดูคลิป · หยุดตรงที่ผิดแล้ววงได้' : 'ถ่างนิ้วซูม · ปัดซ้ายขวาไปรูปอื่น');
  } catch (e) { if (V === me) $('load').textContent = '❌ ' + (e.message || e) + ' ลองกดกลับแล้วเข้าใหม่'; }
}
function fit() { const w = stage.clientWidth, h = stage.clientHeight; if (!V || !V.W || !w) return; V.fit = Math.min(w / V.W, h / V.H); V.s = V.fit; hold(); paint(); }
function hold() { const w = stage.clientWidth, h = stage.clientHeight, W = V.W * V.s, H = V.H * V.s; V.x = W <= w ? (w - W) / 2 : clamp(V.x, w - W, 0); V.y = H <= h ? (h - H) / 2 : clamp(V.y, h - H, 0); }
function zoom(cx, cy, s) { s = clamp(s, V.fit, V.fit * 12); V.x = cx - (cx - V.x) * s / V.s; V.y = cy - (cy - V.y) * s / V.s; V.s = s; hold(); paint(); }
// circles of a clip show on the frame they were drawn on
const near = q => q.t == null || (V.el && V.el.paused !== false && Math.abs(V.el.currentTime - q.t) < 0.06);
function drawAll(c, all, k, w, iw, show) {   // censor first (under the marks), marks numbered 1.. in the order drawn (same numbers on every frame / picture)
  let no = 0; const num = new Map(); all.forEach(q => { if (!cens(q)) num.set(q, ++no); });
  for (const q of all) if (cens(q) && show(q)) { const p = q.p; c.lineCap = c.lineJoin = 'round'; c.strokeStyle = q.c === 'w' ? '#fff' : '#000'; c.lineWidth = Math.max(2, (q.w || 0.04) * iw); c.beginPath(); c.moveTo(...k(p[0], p[1])); if (p.length === 2) c.lineTo(...k(p[0], p[1])); for (let i = 2; i < p.length; i += 2) c.lineTo(...k(p[i], p[i + 1])); c.stroke(); }
  for (const q of all) if (!cens(q) && show(q)) line(c, q, k, w, num.get(q));
}
function line(c, q, k, w, no) {
  const p = q.p; c.lineCap = c.lineJoin = 'round';
  for (const [col, lw] of [['rgba(0,0,0,.6)', w * 1.7], [q.c === 'g' ? '#4ade80' : '#ff3b3b', w]]) {
    c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(...k(p[0], p[1])); if (p.length === 2) c.lineTo(...k(p[0], p[1])); for (let i = 2; i < p.length; i += 2) c.lineTo(...k(p[i], p[i + 1])); c.stroke();
  }
  // a number on every mark, so the explanation can say "1 crooked, 2 good"
  let m = 0; for (let i = 2; i < p.length; i += 2) if (p[i + 1] < p[m + 1]) m = i;
  const [x, y] = k(p[m], p[m + 1]), rr = w * 2.9, cy = Math.max(rr + 1, y - rr * 0.6);
  c.fillStyle = q.c === 'g' ? '#4ade80' : '#ff3b3b'; c.strokeStyle = '#000'; c.lineWidth = w * 0.4; c.beginPath(); c.arc(x, cy, rr, 0, 7); c.fill(); c.stroke();
  c.fillStyle = q.c === 'g' ? '#00210c' : '#fff'; c.font = `700 ${rr * 1.35}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(no, x, cy + rr * 0.08);
}
function paint() {
  if (!V) return; const d = Math.min(3, devicePixelRatio || 1), w = stage.clientWidth, h = stage.clientHeight, W = Math.round(w * d), H = Math.round(h * d);
  if (ink.width !== W || ink.height !== H) { ink.width = W; ink.height = H; }
  const c = ink.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h); if (!V.W) return;
  media.style.transform = `translate(${V.x}px,${V.y}px) scale(${V.s})`; const k = (a, b) => [a * V.W * V.s + V.x, b * V.H * V.s + V.y];
  drawAll(c, V.a.strokes.concat(V.cur || []), k, 3.5, V.W * V.s, near);
}
function verdictUi() { const v = V.a.v; $('tSize').hidden = !(tool === 'w' || tool === 'k'); $('vOk').classList.toggle('on', v === 'ok'); $('vFix').classList.toggle('on', v === 'fix'); $('bUndo').disabled = $('bClear').disabled = !V.a.strokes.length; }
function setTool(t) { tool = t; $('tLook').classList.toggle('on', t === 'look'); $('tRed').classList.toggle('on', t === 'r'); $('tGreen').classList.toggle('on', t === 'g'); $('tWhite').classList.toggle('on', t === 'w'); $('tBlack').classList.toggle('on', t === 'k'); $('tSize').hidden = !(t === 'w' || t === 'k'); if (t !== 'look' && V && V.el && V.el.pause) V.el.pause(); }
$('tLook').onclick = () => setTool('look');
$('tRed').onclick = () => { setTool('r'); hint('ลากนิ้วเดียววงจุดที่ผิด · สองนิ้วซูม'); };
$('tGreen').onclick = () => { setTool('g'); hint('ลากนิ้วเดียววงจุดที่ดีแล้ว'); };
$('tWhite').onclick = () => { setTool('w'); hint('ทาขาวทึบบังท่อ · ปุ่ม ◍ เปลี่ยนขนาด'); };
$('tBlack').onclick = () => { setTool('k'); hint('ทาดำทึบบัง · ปุ่ม ◍ เปลี่ยนขนาด'); };
$('tSize').onclick = () => { brush = (brush + 1) % BR.length; $('tSize').textContent = '◍ ' + BRN[brush]; hint('ขนาดพู่กัน: ' + BRN[brush]); };
$('bUndo').onclick = () => { V.a.strokes.pop(); touch(); verdictUi(); paint(); };
$('bClear').onclick = () => { const n = V.a.strokes.length; V.a.strokes = []; V.a.old = []; touch(); verdictUi(); paint(); toast(`ลบรอยวง ${n} จุดแล้ว`); };
$('note').oninput = () => { V.a.note = $('note').value; touch(); };
function go(d) { const i = R.items.indexOf(V.it) + d; if (R.items[i]) openItem(R.items[i].n); }
$('bPrev').onclick = () => go(-1); $('bNext').onclick = () => go(1);
$('bBack').onclick = () => { if (saveT) saveNow(); showList(); };
$('vFix').onclick = () => { V.a.v = V.a.v === 'fix' ? null : 'fix'; touch(); verdictUi(); if (V.a.v && !V.a.strokes.length) { setTool('r'); hint('วงตรงที่ผิด หรือพิมพ์อธิบายด้านล่าง'); } };
$('vOk').onclick = () => {
  if (V.a.v === 'ok') { V.a.v = null; touch(); return verdictUi(); }
  V.a.v = 'ok'; touch(); verdictUi(); const me = V, i = R.items.indexOf(V.it), rest = R.items.slice(i + 1).concat(R.items.slice(0, i)).find(q => !(A.items[q.n] && A.items[q.n].v));
  setTimeout(() => { if (V !== me) return; if (rest) openItem(rest.n); else { showList(); toast('ตรวจครบแล้ว กดส่งผลได้เลย'); } }, 380);
};

/* clip controls */
const tm = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
function vUi() { const v = V.el; $('bPlay').textContent = v.paused ? '▶' : '⏸'; if (!V.seeking) $('seek').value = v.duration ? v.currentTime / v.duration * 1000 : 0; $('vt').textContent = tm(v.currentTime) + ' / ' + tm(v.duration || 0); }
$('bPlay').onclick = () => { const v = V.el; if (!v) return; if (v.paused) { setTool('look'); v.play().catch(e => toast('เล่นไม่ได้: ' + e.message)); } else v.pause(); };
$('seek').oninput = () => { const v = V.el; if (!v || !v.duration) return; V.seeking = true; v.pause(); v.currentTime = $('seek').value / 1000 * v.duration; };
$('seek').onchange = () => { if (V) V.seeking = false; };
$('bSlow').onclick = () => { const v = V.el; if (!v) return; v.playbackRate = v.playbackRate === 1 ? 0.5 : v.playbackRate === 0.5 ? 0.25 : 1; $('bSlow').textContent = { 1: '1×', 0.5: '½×', 0.25: '¼×' }[v.playbackRate]; };

/* fingers: look = one finger moves (or swipes to the next picture), draw = one finger circles; two fingers always zoom */
const P = new Map(); let G = null, tap = 0;
const at = e => { const b = stage.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
const norm = p => [clamp((p[0] - V.x) / V.s / V.W, 0, 1), clamp((p[1] - V.y) / V.s / V.H, 0, 1)].map(v => +v.toFixed(4));
stage.addEventListener('pointerdown', e => {
  if (!V || !V.W) return; e.preventDefault(); if (document.activeElement === $('note')) $('note').blur();
  try { stage.setPointerCapture(e.pointerId); } catch {} P.set(e.pointerId, at(e));
  if (P.size === 2) { V.cur = null; const [a, b] = [...P.values()]; G = { two: 1, d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s: V.s }; paint(); }
  else if (P.size === 1) {
    const p = at(e); G = { p, x: V.x, y: V.y, t: Date.now() };
    if (tool !== 'look') { if (V.el.pause) V.el.pause(); V.cur = { c: tool, p: norm(p) }; if (cens(V.cur)) V.cur.w = +(BR[brush] / (V.W * V.s)).toFixed(4); if (V.it.kind === 'video') V.cur.t = +V.el.currentTime.toFixed(3); paint(); }
  }
});
stage.addEventListener('pointermove', e => {
  if (!P.has(e.pointerId) || !V || !G) return; P.set(e.pointerId, at(e));
  if (G.two) {
    if (P.size < 2) return; const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    V.x += m[0] - G.m[0]; V.y += m[1] - G.m[1]; G.m = m; return zoom(m[0], m[1], G.s * d / G.d);
  }
  const p = at(e);
  if (V.cur) { const L = V.cur.p, n = norm(p); if (Math.hypot((n[0] - L[L.length - 2]) * V.W * V.s, (n[1] - L[L.length - 1]) * V.H * V.s) > 2.5) { L.push(...n); paint(); } return; }
  if (V.s > V.fit * 1.02) { V.x = G.x + p[0] - G.p[0]; V.y = G.y + p[1] - G.p[1]; hold(); paint(); }
});
function up(e) {
  if (!P.has(e.pointerId)) return; const p = P.get(e.pointerId); P.delete(e.pointerId); if (!V || !G) return;
  if (V.cur) {
    const q = V.cur; V.cur = null;
    if (e.type !== 'pointercancel') { V.a.strokes.push(q); if (q.t != null) keepFrame(q.t); if (q.c === 'r' && !V.a.v && !isW()) V.a.v = 'fix'; touch(); verdictUi(); }
    paint();
  } else if (!G.two && tool === 'look' && e.type !== 'pointercancel') {
    const dx = p[0] - G.p[0], dy = p[1] - G.p[1], z = V.s > V.fit * 1.02;
    if (!z && Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) { G = null; return go(dx < 0 ? 1 : -1); }
    if (Math.hypot(dx, dy) < 8 && Date.now() - G.t < 300) { if (Date.now() - tap < 320) { tap = 0; if (z) fit(); else zoom(p[0], p[1], V.fit * 2.8); } else tap = Date.now(); }
  }
  if (!P.size) G = null;
}
stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
stage.addEventListener('wheel', e => { if (!V || !V.W) return; e.preventDefault(); const p = at(e); zoom(p[0], p[1], V.s * Math.exp(-e.deltaY / 400)); }, { passive: false });
addEventListener('resize', () => { if (V) fit(); });

/* ---------- the pictures with the circles on them (what Claude gets to see) ---------- */
const sizeTo = (W, H, m) => { const k = Math.min(1, m / Math.max(W, H)); return [Math.round(W * k), Math.round(H * k)]; };
function keepFrame(t) {
  try { const [w, h] = sizeTo(V.W, V.H, 1100), c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(V.el, 0, 0, w, h); (V.a.frames = V.a.frames || {})[t] = c.toDataURL('image/jpeg', 0.82); } catch (e) {}
}
async function marked(src, all, max, t) {
  const im = new Image(); im.src = src; await im.decode(); const [w, h] = sizeTo(im.naturalWidth, im.naturalHeight, max), c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); x.drawImage(im, 0, 0, w, h); drawAll(x, all, (u, v) => [u * w, v * h], Math.max(3, Math.min(w, h) / 200), w, q => q.t === t); return c.toDataURL('image/jpeg', 0.82);
}
async function shotsOf(it, a) {
  if (!a.strokes.length) return [];
  if (it.kind === 'video') { const o = (a.old || []).slice(); for (const t of [...new Set(a.strokes.map(q => q.t))].sort((p, q) => p - q)) if (a.frames && a.frames[t]) o.push(await marked(a.frames[t], a.strokes, 1100, t)); return o; }
  const u = URL.createObjectURL(new Blob([await fileOf(it)], { type: 'image/jpeg' })); try { return [await marked(u, a.strokes, 1500)]; } finally { URL.revokeObjectURL(u); }
}

/* ---------- send ---------- */
async function put(path, msg, content) {
  for (let n = 0; ; n++) {
    const g = await gh(path + '?ref=' + BRANCH), sha = g.ok ? (await g.json()).sha : null, body = { message: msg, content, branch: BRANCH }; if (sha) body.sha = sha;
    const res = await gh(path, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); if (res.ok) return;
    if (res.status === 401) throw new Error('กุญแจ GitHub ผิดหรือหมดอายุ ใส่ใหม่ที่หน้า Label');
    if (res.status === 403 || res.status === 404) throw new Error('กุญแจยังเขียน kotoba ไม่ได้ (' + res.status + ')');
    if (n >= 2 || (res.status !== 409 && res.status !== 422)) throw new Error('ส่งไม่ได้ (' + res.status + ')');
  }
}
async function send() {
  if (sending) return; if (!LOCAL && !localStorage.getItem(TOKK)) { setUi(); $('token').focus(); return; }
  sending = true; const a = A, r = R; if (saveT) await saveNow(); const stamp = a.updated || Date.now(); sendUi(); $('syncMsg').textContent = 'กำลังเตรียมภาพที่วงไว้…';
  if (WTS[r.id]) return sendWip(a, r, stamp);
  try {
    const items = {}; for (const it of r.items) { const x = a.items[it.n]; if (!x || !(x.v || x.note || x.strokes.length)) continue; items[it.n] = { v: x.v, note: x.note, strokes: x.strokes, shots: await shotsOf(it, x) }; }
    const content = b64e(new TextEncoder().encode(JSON.stringify(await encJSON({ id: r.id, updated: stamp, note: a.note, items })))); $('syncMsg').textContent = 'กำลังส่ง…';
    await put('/contents/a/' + r.id + '.json', 'answer ' + r.id, content);
    a.sent = Date.now(); if ((a.updated || stamp) === stamp) a.dirty = false; await dbPut('ans', a.id, a); toast('ส่งถึง Claude แล้ว ✓'); sending = false; if (A === a) sendUi();
  } catch (e) { sending = false; sendUi(); $('syncMsg').textContent = '❌ ' + (e.message || e) + ' · ผลยังอยู่ในมือถือ ไม่หาย'; }
}
async function sendWip(a, r, stamp) {   // a picture of the user's goes out only as the censored copy (white / black strokes baked in, max 1500 px)
  try {
    const items = {}, ups = [];
    for (const it of r.items) {
      const x = a.items[it.n] || { note: '', strokes: [] };
      if (it.up) { const u = URL.createObjectURL(new Blob([await fileOf(it)], { type: 'image/jpeg' })); try { ups.push({ note: x.note || '', strokes: x.strokes || [], shot: await marked(u, x.strokes || [], 1500) }); } finally { URL.revokeObjectURL(u); } continue; }
      if (!(x.note || (x.strokes || []).length)) continue; items[it.n] = { name: it.name, note: x.note, strokes: x.strokes, shots: await shotsOf(it, x) };
    }
    const content = b64e(new TextEncoder().encode(JSON.stringify(await encJSON({ id: r.id, updated: stamp, note: a.note, items, ups })))); $('syncMsg').textContent = 'กำลังส่ง…';
    if (LOCAL) window.__wipSent = content; else await put('/contents/' + WTS[r.id].ans, r.id + ' answer', content);
    a.sent = Date.now(); if ((a.updated || stamp) === stamp) a.dirty = false; await dbPut('ans', a.id, a); toast('ส่งถึง Claude แล้ว ✓ บอกในแชทได้เลย'); sending = false; if (A === a) sendUi();
  } catch (e) { sending = false; sendUi(); $('syncMsg').textContent = '❌ ' + (e.message || e) + ' · ของยังอยู่ในมือถือ ไม่หาย'; }
}
$('bSend').onclick = send;

/* tabs + the user's own reference pictures */
$('tabR').onclick = () => { if (isW()) { if (IDX.rounds.length) openRound(IDX.rounds[0].id); else toast('ยังไม่มีรอบตรวจ'); } };
$('tabW').onclick = () => { if (!R || R.id !== 'wip') openWip('wip'); };
$('tabC').onclick = () => { if (!R || R.id !== 'cap') openWip('cap'); };
$('bUp').onclick = () => $('upFile').click();
$('upFile').onchange = async () => {
  const fs = [...$('upFile').files]; $('upFile').value = ''; let last = 0;
  for (const f of fs) {
    try {
      const u = URL.createObjectURL(f), im = new Image(); im.src = u; await im.decode(); URL.revokeObjectURL(u);
      const [w, h] = sizeTo(im.naturalWidth, im.naturalHeight, 2000), c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(im, 0, 0, w, h);
      const buf = await (await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.88))).arrayBuffer();
      const [tw, th] = sizeTo(w, h, 420), t = document.createElement('canvas'); t.width = tw; t.height = th; t.getContext('2d').drawImage(c, 0, 0, tw, th);
      const n = A.upN++; await dbPut('cache', 'up:' + n, buf); A.ups.push({ n, thumb: t.toDataURL('image/jpeg', 0.7), at: Date.now() }); last = n;
    } catch (e) { toast('เปิดรูปนี้ไม่ได้: ' + (e.message || e)); }
  }
  if (!last) return; touch(); R = wipRound('wip'); A.ups.forEach(u => { THUMB[u.n] = u.thumb; }); await saveNow(); openItem(last);
};
$('bUpDel').onclick = async () => {
  const it = V && V.it; if (!it || !it.up) return; A.ups = A.ups.filter(u => u.n !== it.n); delete A.items[it.n]; delete THUMB[it.n];
  await dbDel('cache', 'up:' + it.n).catch(() => {}); touch(); R = wipRound('wip'); showList(); toast('ลบรูปแล้ว');
};

/* ---------- settings, start ---------- */
function setUi() { $('token').value = localStorage.getItem(TOKK) || ''; $('tokMsg').textContent = localStorage.getItem(TOKK) ? '✓ มีกุญแจแล้ว ส่งผลได้เลย' : '❌ เครื่องนี้ยังไม่มีกุญแจ — วางกุญแจด้านบนแล้วกดบันทึก'; $('settings').hidden = false; }
$('bSet').onclick = setUi; $('setClose').onclick = () => { $('settings').hidden = true; }; $('settings').onclick = e => { if (e.target === $('settings')) $('settings').hidden = true; };
$('bLogout').onclick = () => { localStorage.removeItem(PWK); location.reload(); };
// the key pasted right here (a Home Screen app keeps its own storage, apart from Safari's Label page); same test as the Label page: a loose blob changes nothing
$('tokSave').onclick = async () => {
  const t = $('token').value.replace(/\s+/g, ''), m = $('tokMsg'); if (!t) return; $('token').value = t;
  if (!/^(github_pat_|ghp_)/.test(t)) { m.textContent = '❌ กุญแจต้องขึ้นต้นด้วย github_pat_ — ก๊อปมาไม่ครบหรือเปล่า'; return; }
  localStorage.setItem(TOKK, t); m.textContent = 'กำลังทดสอบ…';
  try {
    const r = await gh('/git/blobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: 'check key test', encoding: 'utf-8' }) });
    let why = ''; try { why = (await r.json()).message || ''; } catch {}
    if (r.status === 201) { m.textContent = '✓ ใช้ได้ — ส่งผลให้ Claude ได้แล้ว'; return; }
    if (r.status === 401) { m.textContent = '❌ กุญแจผิดหรือหมดอายุ (GitHub: ' + why + ')'; return; }
    if (r.status === 403 || r.status === 404) { m.textContent = '❌ กุญแจนี้ยังเขียน kotoba ไม่ได้ (' + r.status + ': ' + why + ') — ที่ GitHub ให้กุญแจเข้าถึง kotoba และ Contents = Read and write'; return; }
    m.textContent = '❌ ทดสอบไม่ผ่าน (' + r.status + ': ' + why + ')';
  } catch (e) { m.textContent = '❌ ต่อ GitHub ไม่ได้: ' + e.message + ' — เช็กเน็ตแล้วลองใหม่'; }
};
$('tokDel').onclick = () => { localStorage.removeItem(TOKK); $('token').value = ''; $('tokMsg').textContent = 'ลบแล้ว'; };
function checkNew() {   // is there a new round? (back on the page, and every minute while it stays open)
  if (document.hidden || !IDX || V || sending || Date.now() - loadedAt < 60000) return; loadedAt = Date.now();
  raw('index.json?t=' + Date.now(), 'json').then(async b => {
    const x = await decJSON(b); if (x.ver === IDX.ver || V) return; const newR = x.rounds.length && (!IDX.rounds.length || x.rounds[0].id !== IDX.rounds[0].id);
    await dbPut('cache', 'index', b); IDX = x;
    if (newR) { await openRound(x.rounds[0].id); toast('มีรอบใหม่ให้ตรวจ'); } else if (isW()) { const k = R.id; await openWip(k); toast(WTS[k].upd); } else if (x.rounds.length) { await openRound(R && x.rounds.some(q => q.id === R.id) ? R.id : x.rounds[0].id); wipBadge(); }
  }).catch(() => {});
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (saveT) saveNow(); return; } checkNew(); });
setInterval(checkNew, 60000);
const saved = localStorage.getItem(PWK) || localStorage.getItem('maestroWatch.pw');
if (saved) unlock(saved, 'auto'); else lock('');
