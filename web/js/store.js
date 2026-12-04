// Progress kept on the phone (localStorage).  One JSON object under KEY.
const KEY = 'kotoba.v1';
const blank = () => ({ v: 1, theme: 'auto', rate: 0.9, furi: true, srs: {}, best: {}, days: {}, answers: 0, right: 0, wrong: {}, seen: {} });
let data = blank();

export function load() {
  try { const s = localStorage.getItem(KEY); if (s) data = Object.assign(blank(), JSON.parse(s)); } catch (e) { /* private mode */ }
  return data;
}
export function save() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* full / private */ } }
export const db = () => data;

export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export function logAnswer(ok) {
  data.answers++; if (ok) data.right++;
  const t = today(); data.days[t] = (data.days[t] || 0) + 1;
  save();
}

export function setBest(key, pct) { if (!(data.best[key] >= pct)) { data.best[key] = pct; save(); } }

export function streak() {
  let n = 0; const d = new Date();
  if (!data.days[today()]) d.setDate(d.getDate() - 1);   // today not studied yet: count up to yesterday
  for (;;) {
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (!data.days[k]) return n;
    n++; d.setDate(d.getDate() - 1);
  }
}

export const exportJson = () => JSON.stringify({ app: 'kotoba', saved: new Date().toISOString(), data }, null, 1);

// returns null on success, else a Thai error message (current data kept)
export function importJson(text) {
  let o;
  try { o = JSON.parse(text); } catch (e) { return 'ไฟล์นี้ไม่ใช่ไฟล์สำรองของ Kotoba'; }
  if (!o || o.app !== 'kotoba' || !o.data || typeof o.data.srs !== 'object') return 'ไฟล์นี้ไม่ใช่ไฟล์สำรองของ Kotoba';
  data = Object.assign(blank(), o.data); save(); return null;
}

export function resetAll() { const keep = { theme: data.theme, rate: data.rate }; data = Object.assign(blank(), keep); save(); }
