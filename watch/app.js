'use strict';
// Maestro Watch page: fetch the encrypted status from GitHub, decrypt it on the phone with the password, show it. Read only.
const REPO = 'hyperkira1029/kotoba', BRANCH = 'maestro-watch', FILE = 's.json';
const API = `https://api.github.com/repos/${REPO}/contents/${FILE}?ref=${BRANCH}`;
const RAW = `https://raw.githubusercontent.com/${REPO}/${BRANCH}/${FILE}`;
const EVERY = 60 * 1000, KEYNAME = 'maestroWatch.pw';
const $ = id => document.getElementById(id);
const STATE = { run: 'กำลังทำ', wait: 'รอคิว', hold: 'พัก', done: 'เสร็จ', error: 'ผิดพลาด', ask: 'รอเลือก', pause: 'พัก' };
const KIND = { asmr: 'ASMR', movie: 'หนัง', vr: 'VR' };

let pw = '', keyCache = { salt: '', key: null }, timer = null, lastData = null, apiOff = 0;
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function keyFor(salt, iter) {
  if (keyCache.salt === salt + iter && keyCache.key) return keyCache.key;
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: b64(salt), iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  keyCache = { salt: salt + iter, key }; return key;
}
async function open(blob) {
  const key = await keyFor(blob.salt, blob.iter);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(blob.iv) }, key, b64(blob.data));
  return JSON.parse(new TextDecoder().decode(plain));
}
async function fetchBlob() {
  // API first (fresh), raw as a fallback (cached up to ~5 min) — the API allows 60 calls an hour per network
  if (Date.now() > apiOff) {
    try {
      const r = await fetch(API + '&t=' + Date.now(), { headers: { Accept: 'application/vnd.github.raw+json' }, cache: 'no-store', referrerPolicy: 'no-referrer' });
      if (r.ok) return await r.json();
      if (r.status === 403 || r.status === 429) apiOff = Date.now() + 15 * 60 * 1000;
    } catch {}
  }
  const r = await fetch(RAW + '?t=' + Date.now(), { cache: 'no-store', referrerPolicy: 'no-referrer' });
  if (!r.ok) throw new Error('โหลดไม่ได้ (' + r.status + ')');
  return await r.json();
}

const ago = ms => { const s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? s + ' วิ' : s < 3600 ? Math.round(s / 60) + ' นาที' : (s / 3600).toFixed(1) + ' ชม.'; };
const dur = ms => { const m = Math.round(ms / 60000); return m < 60 ? m + ' นาที' : Math.floor(m / 60) + ' ชม. ' + (m % 60) + ' นาที'; };
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

function render(s) {
  lastData = s;
  $('age').textContent = 'ข้อมูลเมื่อ ' + ago(Date.now() - s.at) + 'ที่แล้ว · ' + new Date(s.at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
  const old = Date.now() - s.at;
  $('stale').hidden = !s.off && old < 8 * 60 * 1000;
  $('stale').textContent = s.off ? 'Maestro ปิดอยู่ (หรือปิดสวิตช์ "ดูสถานะจาก iPhone") ตั้งแต่ ' + new Date(s.at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) + ' — ข้อมูลข้างล่างคือสถานะตอนปิด'
    : 'ไม่ได้รับข้อมูลจากคอมมา ' + ago(old) + ' — คอมอาจปิด / หลับ / เน็ตหลุด';

  const r = s.run;
  $('nowCard').classList.toggle('idle', !r);
  if (r && !s.off) {
    $('nowName').textContent = r.name + (KIND[r.kind] ? '  ·  ' + KIND[r.kind] : '');
    $('nowStep').textContent = (r.step || '') + (r.since ? '  ·  ทำมา ' + dur(s.at - r.since) : '');
    $('nowBar').style.width = (r.pct || 0) + '%';
    $('nowStage').textContent = r.pct != null ? r.pct + '%  ·  ' + (r.stage || '') : 'ไม่มี % สำหรับขั้นนี้';
    const ol = $('nowSteps'); ol.textContent = '';
    for (const st of r.steps) { const li = el('li', st.state, st.label + (st.state === 'done' && st.ms > 60000 ? '  (' + dur(st.ms) + ')' : '')); ol.append(li); }
  } else {
    $('nowName').textContent = s.off ? 'Maestro ปิดอยู่' : 'ไม่มีงานที่กำลังทำ'; $('nowStep').textContent = ''; $('nowBar').style.width = '0'; $('nowStage').textContent = ''; $('nowSteps').textContent = '';
  }

  const g = s.gpu;
  $('temp').textContent = g ? g.temp + '°C' : '—';
  $('temp').className = 'big ' + (!g ? '' : g.temp >= 85 ? 'hot' : g.temp >= 75 ? 'warm' : 'cool');
  $('gpuMore').textContent = g ? 'ใช้งาน ' + g.use + '% · หน่วยความจำ ' + (g.mem / 1024).toFixed(1) + ' / ' + (g.memAll / 1024).toFixed(1) + ' GB' : 'อ่านไม่ได้';

  const c = $('counts'); c.textContent = '';
  for (const k of ['run', 'wait', 'hold', 'error', 'done']) if (s.counts[k]) c.append(el('span', 's-' + k, STATE[k] + ' ' + s.counts[k]));

  const ul = $('jobs'); ul.textContent = '';
  const rank = { run: 0, wait: 1, ask: 1, hold: 2, pause: 2, error: 3, done: 4 };
  for (const j of [...s.jobs].sort((a, b) => (rank[a.state] ?? 5) - (rank[b.state] ?? 5))) {
    const li = el('li');
    li.append(el('span', 'st s-' + j.state, STATE[j.state] || j.state), el('span', 'nm', j.name), el('span', 'pr', j.done + '/' + j.total));
    const sub = j.state === 'run' ? j.now : j.error || j.note || (KIND[j.kind] || '');
    if (sub) li.append(el('span', 'sub' + (j.error ? ' e' : ''), sub));
    ul.append(li);
  }
  $('log').textContent = (s.log || []).join('\n');
}

async function tick() {
  try {
    const blob = await fetchBlob();
    let s;
    try { s = await open(blob); } catch { lock('รหัสไม่ถูกต้อง'); return; }
    render(s);
  } catch (e) {
    if (lastData) { render(lastData); $('stale').hidden = false; $('stale').textContent = 'โหลดข้อมูลใหม่ไม่ได้: ' + e.message; }
    else lock('โหลดข้อมูลไม่ได้: ' + e.message);
  }
}

function lock(msg) {
  clearInterval(timer); timer = null; pw = ''; keyCache = { salt: '', key: null };
  $('app').hidden = true; $('lock').hidden = false; $('lockMsg').textContent = msg || '';
  if (msg === 'รหัสไม่ถูกต้อง') localStorage.removeItem(KEYNAME);
}
async function unlock(p, remember) {
  pw = p.trim(); if (!pw) return;
  $('go').disabled = true; $('lockMsg').textContent = 'กำลังเปิด…';
  try {
    const blob = await fetchBlob();
    const s = await open(blob).catch(() => null);
    if (!s) { lock('รหัสไม่ถูกต้อง'); return; }
    if (remember) localStorage.setItem(KEYNAME, pw); else localStorage.removeItem(KEYNAME);
    $('lock').hidden = true; $('app').hidden = false; $('pw').value = '';
    render(s); clearInterval(timer); timer = setInterval(tick, EVERY);
  } catch (e) { lock('โหลดข้อมูลไม่ได้: ' + e.message); }
  finally { $('go').disabled = false; }
}

$('go').addEventListener('click', () => unlock($('pw').value, $('remember').checked));
$('pw').addEventListener('keydown', e => { if (e.key === 'Enter') unlock($('pw').value, $('remember').checked); });
$('refresh').addEventListener('click', tick);
$('logout').addEventListener('click', () => { localStorage.removeItem(KEYNAME); lock(''); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && timer) tick(); });
const saved = localStorage.getItem(KEYNAME);
if (saved) unlock(saved, true);
