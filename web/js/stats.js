// Stats + settings + backup.
import { h, toast } from './ui.js';
import { db, save, streak, today, exportJson, importJson, resetAll } from './store.js';
import { known } from './srs.js';
import { speak, hasVoice, supported } from './speech.js';
import { applyTheme, VERSION } from './app.js';
import { KANJI } from '../data/jp-kanji.js';
import { WORDS } from '../data/zh.js';
import { LESSONS } from '../data/jp-lessons.js';

export function page(main) {
  const d = db();
  const acc = d.answers ? Math.round((d.right / d.answers) * 100) : 0;
  main.append(h('div', { class: 'stat' },
    h('div', {}, h('b', {}, '🔥 ' + streak()), h('span', {}, 'วันติดต่อกัน')),
    h('div', {}, h('b', {}, String(d.days[today()] || 0)), h('span', {}, 'ข้อที่ทำวันนี้')),
    h('div', {}, h('b', {}, acc + '%'), h('span', {}, `ถูก (ทั้งหมด ${d.answers} ข้อ)`))));
  main.append(h('div', { class: 'stat', style: 'margin-top:10px' },
    h('div', {}, h('b', {}, `${LESSONS.filter((l) => d.best['jp-l' + l.n] >= 80).length}/${LESSONS.length}`), h('span', {}, 'บทญี่ปุ่นที่ผ่าน')),
    h('div', {}, h('b', {}, `${known(KANJI.map((k) => 'k:' + k.k), d.srs)}`), h('span', {}, 'คันจิที่จำได้')),
    h('div', {}, h('b', {}, `${known(WORDS.map((w) => 'z:' + w.h), d.srs)}`), h('span', {}, 'คำจีนที่จำได้'))));
  main.append(week());

  main.append(h('h2', {}, 'ตั้งค่า'));
  const themeSeg = h('div', { class: 'seg' }, [['auto', 'ตามเครื่อง'], ['light', 'สว่าง'], ['dark', 'มืด']].map(([v, t]) =>
    h('button', { class: d.theme === v ? 'on' : '', onclick: (e) => { d.theme = v; save(); applyTheme(); themeSeg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === e.currentTarget)); } }, t)));
  const rateLbl = h('span', { class: 'small muted' }, d.rate.toFixed(1) + '×');
  const rate = h('input', { type: 'range', min: '0.5', max: '1.2', step: '0.1', value: String(d.rate), oninput: () => { d.rate = +rate.value; rateLbl.textContent = d.rate.toFixed(1) + '×'; save(); } });
  main.append(h('div', { class: 'card' },
    h('div', { class: 'field' }, h('span', {}, 'โหมดสี'), themeSeg),
    h('div', { class: 'field' }, h('span', {}, 'ความเร็วเสียงพูด ', rateLbl), rate),
    h('div', { class: 'field' }, h('span', {}, 'ทดลองเสียง'), h('div', { style: 'display:flex;gap:8px' },
      h('button', { class: 'btn', onclick: () => speak('こんにちは。よろしくおねがいします。', 'ja') }, '🇯🇵 ' + (hasVoice('ja') ? '' : '⚠️')),
      h('button', { class: 'btn', onclick: () => speak('你好，很高兴认识你。', 'zh') }, '🇨🇳 ' + (hasVoice('zh') ? '' : '⚠️'))))));
  main.append(h('div', { class: 'note', html: supported()
    ? 'เสียงพูดใช้เสียงที่มากับ iPhone (ฟรี ใช้ได้แม้ไม่มีเน็ต) ถ้าเสียงแข็งหรือไม่มีเสียง: <b>ตั้งค่า › การช่วยการเข้าถึง › เนื้อหาที่พูด › เสียง</b> → ภาษาญี่ปุ่น / ภาษาจีน → เลือกเสียงแบบ "ปรับปรุง" หรือ "พรีเมียม" แล้วโหลด'
    : 'เบราว์เซอร์นี้ไม่รองรับเสียงพูด' }));

  main.append(h('h2', {}, 'สำรองข้อมูลการเรียน'));
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    const f = file.files[0]; if (!f) return;
    const err = importJson(await f.text());
    toast(err || 'นำข้อมูลกลับมาแล้ว'); if (!err) setTimeout(() => location.reload(), 600);
  } });
  main.append(h('div', { class: 'card' },
    h('p', { class: 'small muted' }, 'ความคืบหน้าเก็บอยู่ในเครื่องนี้เท่านั้น — กดสำรองไว้บ้าง (เช่น เก็บใน Files / iCloud Drive) เผื่อเปลี่ยนเครื่องหรือล้างเบราว์เซอร์'),
    h('div', { class: 'btn-row' }, h('button', { class: 'btn', onclick: backup }, 'สำรอง'), h('button', { class: 'btn', onclick: () => file.click() }, 'นำกลับ')), file,
    h('button', { class: 'btn block', style: 'margin-top:10px;color:var(--err)', onclick: () => {
      if (confirm('ลบความคืบหน้าทั้งหมด? (ย้อนกลับไม่ได้ ถ้ายังไม่ได้สำรอง)')) { resetAll(); location.reload(); }
    } }, 'เริ่มใหม่ทั้งหมด')));

  main.append(h('h2', {}, 'ติดตั้งบน iPhone'));
  main.append(h('div', { class: 'card small', html: 'เปิดลิงก์แอปใน <b>Safari</b> → กดปุ่มแชร์ <b>⬆︎</b> → <b>เพิ่มไปยังหน้าจอโฮม</b> · เปิดจากไอคอน Kotoba ครั้งหนึ่งตอนมีเน็ต หลังจากนั้นใช้ได้แม้ไม่มีเน็ต' }));
  main.append(h('p', { class: 'small dim', style: 'text-align:center' }, `Kotoba v${VERSION}`));
  return { title: 'สถิติและตั้งค่า' };
}

function week() {
  const d = db(), cols = [];
  const max = Math.max(10, ...Object.values(d.days));
  for (let i = 6; i >= 0; i--) {
    const t = new Date(); t.setDate(t.getDate() - i);
    const k = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    const n = d.days[k] || 0;
    cols.push(h('div', { style: 'flex:1;display:flex;flex-direction:column;align-items:center;gap:4px' },
      h('span', { class: 'small muted' }, n ? String(n) : ''),
      h('div', { style: `width:70%;height:${Math.max(4, (n / max) * 90)}px;border-radius:6px;background:${n ? 'var(--accent)' : 'var(--card2)'}` }),
      h('span', { class: 'small dim' }, ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'][t.getDay()])));
  }
  return h('div', { class: 'card', style: 'margin-top:12px' }, h('div', { class: 'small muted', style: 'margin-bottom:8px' }, '7 วันล่าสุด (จำนวนข้อ)'),
    h('div', { style: 'display:flex;align-items:flex-end;height:130px' }, cols));
}

async function backup() {
  const name = `kotoba-backup-${today()}.json`;
  const blob = new Blob([exportJson()], { type: 'application/json' });
  try {
    const f = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: 'Kotoba backup' }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  toast('บันทึกไฟล์สำรองแล้ว');
}
