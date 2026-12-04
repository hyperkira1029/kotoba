// "ทบทวนวันนี้": one round that mixes everything that is due — kanji, Japanese words, Chinese words — and lesson drills answered wrong before.
import { h, shuffle } from './ui.js';
import { runQuiz } from './quiz.js';
import { db, save } from './store.js';
import { grade, isDue } from './srs.js';
import { KIDS, VOCAB, vocabPool, kanjiItem, vocabItem, drillItem, noteDrill } from './jp.js';
import { WIDS, wordItem } from './zh.js';
import { KANJI } from '../data/jp-kanji.js';
import { LESSONS } from '../data/jp-lessons.js';

const MAX = 20, MAX_DRILLS = 6;

function due() {
  const st = db().srs, now = Date.now();
  const d = (ids) => ids.filter((id) => isDue(st[id], now));
  const drills = Object.entries(db().wrong || {}).sort((a, b) => a[1] - b[1]).map(([id]) => id)
    .filter((id) => { const [, n, i] = id.split(':'); const L = LESSONS.find((x) => x.n === +n); return L && L.drills[+i]; });
  return { k: d(KIDS), v: d(vocabPool().map((v) => v.id)), z: d(WIDS), d: drills };
}

export function todayCard() {
  const x = due();
  const n = Math.min(MAX, x.k.length + x.v.length + x.z.length + Math.min(MAX_DRILLS, x.d.length));
  const parts = [x.v.length && `คำญี่ปุ่น ${x.v.length}`, x.k.length && `คันจิ ${x.k.length}`, x.z.length && `คำจีน ${x.z.length}`, x.d.length && `ข้อที่เคยผิด ${x.d.length}`].filter(Boolean);
  if (!n) return h('div', { class: 'hero today done' }, h('b', {}, 'ทบทวนวันนี้ ✓'), h('p', {}, 'ไม่มีอะไรค้าง — เรียนของใหม่ต่อได้เลย'));
  return h('a', { class: 'hero today', href: '#/today' },
    h('div', { style: 'display:flex;align-items:center;gap:12px' },
      h('div', { style: 'flex:1' }, h('b', {}, `ทบทวนวันนี้ · ${n} ข้อ`), h('p', {}, parts.join(' · '))),
      h('span', { class: 'btn primary', style: 'min-height:40px;padding:0 14px' }, 'เริ่ม')));
}

export function page(main) {
  const x = due();
  const st = db().srs;
  const drills = x.d.slice(0, MAX_DRILLS).map((id) => { const [, n, i] = id.split(':'); return drillItem(LESSONS.find((L) => L.n === +n), +i); });
  const cards = shuffle([
    ...x.k.map((id, n) => kanjiItem(KANJI.find((k) => 'k:' + k.k === id), n)),
    ...x.v.map((id) => vocabItem(VOCAB.find((v) => v.id === id), VOCAB)),
    ...x.z.map((id) => wordItem(id)),
  ]).slice(0, MAX - drills.length);
  const items = shuffle([...drills, ...cards]);
  if (!items.length) {
    main.append(h('div', { class: 'card score' }, h('p', {}, 'วันนี้ไม่มีอะไรค้างแล้ว 🎉'), h('a', { class: 'btn primary', href: '#/jp' }, 'กลับ')));
    return { title: 'ทบทวนวันนี้', back: '#/jp' };
  }
  runQuiz(main, items, {
    onAnswer: (it, ok) => {
      if (!it.id) return;
      if (it.id.startsWith('d:')) noteDrill(it, ok);
      else { st[it.id] = grade(st[it.id], ok); save(); }
    },
    again: () => { location.hash = '#/jp'; },
  });
  return { title: 'ทบทวนวันนี้', back: '#/jp' };
}
