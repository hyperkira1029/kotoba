// Japanese tab: lessons, kanji, reading, listening.
import { h, sayBtn, chev, sample, shuffle, toast } from './ui.js';
import { toRuby, toRubyRaw, toPlain } from './furigana.js';
import { runQuiz } from './quiz.js';
import { db, save } from './store.js';
import { grade, pickSession, known, isDue } from './srs.js';
import { speak, hasVoice, supported } from './speech.js';
import { LESSONS } from '../data/jp-lessons.js';
import { KANJI } from '../data/jp-kanji.js';
import { READING } from '../data/jp-reading.js';
import { REPLIES } from '../data/jp-listen.js';

const R = (s) => toRuby(s);
const say = (s) => sayBtn(toPlain(s), 'ja');
const KIDS = KANJI.map((k) => 'k:' + k.k);

function voiceHint(main) {
  if (supported() && !hasVoice('ja'))
    main.append(h('div', { class: 'note' }, 'ยังไม่พบเสียงภาษาญี่ปุ่นในเครื่อง — iPhone: ตั้งค่า › การช่วยการเข้าถึง › เนื้อหาที่พูด › เสียง › ภาษาญี่ปุ่น แล้วโหลดเสียง (ฟรี)'));
}

// ---------- home ----------
export function home(main) {
  const st = db().srs, now = Date.now();
  const due = KIDS.filter((id) => isDue(st[id], now)).length;
  const doneLessons = LESSONS.filter((l) => db().best['jp-l' + l.n] >= 80).length;
  main.append(
    h('div', { class: 'hero jp' }, h('b', { lang: 'ja' }, 'にほんご'), h('p', {}, 'Minna no Nihongo บท 1–5 · คันจิ N5 · ฝึกอ่าน · ฝึกฟัง')),
    h('div', { class: 'grid' },
      tile('jp', '課', 'บทเรียน', `ผ่านแล้ว ${doneLessons}/${LESSONS.length} บท`, '#/jp/lesson/' + nextLesson()),
      tile('jp', '漢', 'คันจิ', due ? `ถึงเวลาทวน ${due} ตัว` : `จำได้ ${known(KIDS, st)}/${KIDS.length} ตัว`, '#/jp/kanji'),
      tile('jp', '読', 'ฝึกอ่าน', `${READING.length} ประโยค + ฟุริงานะ`, '#/jp/read'),
      tile('jp', '聴', 'ฝึกฟัง', 'ฟังแล้วตอบโต้ / แปล / เรียงคำ', '#/jp/listen')),
    h('h2', {}, 'บทเรียนทั้งหมด'), lessonList());
  voiceHint(main);
  return { title: 'ญี่ปุ่น' };
}

function tile(cls, big, name, sub, href) {
  return h('a', { class: 'tile ' + cls, href }, h('span', { class: 'big', lang: 'ja' }, big), h('span', { class: 'name' }, name), h('span', { class: 'sub' }, sub));
}
const nextLesson = () => (LESSONS.find((l) => !(db().best['jp-l' + l.n] >= 80)) || LESSONS[0]).n;

function lessonList() {
  return h('div', { class: 'list' }, LESSONS.map((l) => {
    const b = db().best['jp-l' + l.n];
    return h('a', { class: 'row', href: '#/jp/lesson/' + l.n },
      h('span', { class: 'num' + (b >= 80 ? ' done' : '') }, String(l.n)),
      h('span', { class: 'grow' }, h('div', {}, `บทที่ ${l.n} · ${l.title}`), h('div', { class: 'small muted' }, l.goal)),
      b != null ? h('span', { class: 'badge' + (b >= 80 ? ' ok' : '') }, b + '%') : null, chev());
  }));
}

// ---------- lesson ----------
export function lesson(main, n) {
  const L = LESSONS.find((x) => x.n === +n);
  if (!L) return null;
  main.append(h('p', { class: 'muted' }, '🎯 ' + L.goal));
  main.append(h('h2', {}, 'ไวยากรณ์'));
  L.grammar.forEach((g, i) => main.append(h('div', { class: 'card' },
    h('div', { class: 'pattern', lang: 'ja', html: `${i + 1}. ${R(g.p)}` }),
    h('div', { class: 'small', html: toRubyRaw(g.d) }),
    h('div', { style: 'margin-top:8px' }, g.ex.map(([ja, th]) => exRow(ja, th))))));
  if (L.note) main.append(h('div', { class: 'note', html: '💡 ' + toRubyRaw(L.note) }));
  main.append(h('h2', {}, 'บทสนทนา'), h('div', { class: 'card' }, L.talk.map(([who, ja, th]) =>
    h('div', { class: 'ex' }, say(ja), h('div', {}, h('div', { class: 'ja', lang: 'ja', html: `<span class="who">${who}</span>${R(ja)}` }), h('div', { class: 'th' }, th))))));
  main.append(h('h2', {}, `คำศัพท์ (${L.vocab.length})`), h('div', { class: 'card' }, L.vocab.map(([ja, th]) => exRow(ja, th))));
  main.append(h('a', { class: 'btn primary block', href: `#/jp/lesson/${L.n}/quiz`, style: 'margin-top:8px' }, `ทำแบบฝึกหัด (${L.drills.length} ข้อ)`));
  const nx = LESSONS.find((x) => x.n === L.n + 1);
  if (nx) main.append(h('a', { class: 'btn block', href: '#/jp/lesson/' + nx.n, style: 'margin-top:10px' }, `บทต่อไป: ${nx.title}`));
  return { title: `บทที่ ${L.n} · ${L.title}`, back: '#/jp' };
}

function exRow(ja, th) {
  return h('div', { class: 'ex' }, say(ja), h('div', {}, h('div', { class: 'ja', lang: 'ja', html: R(ja) }), h('div', { class: 'th' }, th)));
}

export function drillItems(L) {
  return L.drills.map((d) => {
    const base = { answer: 0, choiceLang: 'ja', lang: 'ja' };
    if (d.t === 'fill') return { ...base, type: 'choice', kind: 'เติมคำในช่องว่าง', prompt: R(d.q) + `<div class="small muted" style="line-height:1.5">${d.th}</div>`,
      choices: d.c.map(R), after: { text: toPlain(d.q.replace('（　）', d.c[0])), lang: 'ja' } };
    if (d.t === 'mean') return { ...base, type: 'choice', kind: 'ประโยคนี้แปลว่า', prompt: R(d.q), choices: d.c, choiceLang: null, after: { text: toPlain(d.q), lang: 'ja' } };
    if (d.t === 'ja') return { ...base, type: 'choice', kind: 'พูดเป็นภาษาญี่ปุ่นว่า', prompt: d.q, th: true, lang: null, choices: d.c.map(R), after: { text: toPlain(d.c[0]), lang: 'ja' } };
    if (d.t === 'read') return { ...base, type: 'choice', kind: 'อ่านอย่างไร', prompt: d.q, th: true, lang: null, choices: d.c, after: { text: d.c[0], lang: 'ja' } };
    return { type: 'order', kind: 'เรียงประโยค', prompt: d.th, th: true, words: d.w.map(R), lang: 'ja', after: { text: toPlain(d.w.join('')), lang: 'ja' } };
  });
}

export function lessonQuiz(main, n) {
  const L = LESSONS.find((x) => x.n === +n);
  if (!L) return null;
  const items = shuffle(drillItems(L));
  runQuiz(main, items, { key: 'jp-l' + L.n });
  return { title: `แบบฝึกหัด บทที่ ${L.n}`, back: '#/jp/lesson/' + L.n };
}

// ---------- kanji ----------
export function kanji(main) {
  const st = db().srs, now = Date.now();
  const due = KIDS.filter((id) => isDue(st[id], now)).length;
  const fresh = KIDS.filter((id) => !st[id]).length;
  main.append(h('div', { class: 'stat' },
    h('div', {}, h('b', {}, String(known(KIDS, st))), h('span', {}, 'จำได้แล้ว')),
    h('div', {}, h('b', {}, String(due)), h('span', {}, 'ถึงเวลาทวน')),
    h('div', {}, h('b', {}, String(fresh)), h('span', {}, 'ยังไม่เคยเรียน'))));
  main.append(h('div', { class: 'btn-row' },
    h('a', { class: 'btn primary', href: '#/jp/kanji/study' }, due ? `ทวน + ตัวใหม่` : 'เรียนตัวใหม่'),
    h('a', { class: 'btn', href: '#/jp/kanji/quiz' }, 'ทดสอบ')));
  main.append(h('p', { class: 'small muted' }, 'ระบบจะนัดให้ทวนตัวที่จำได้ห่างออกไปเรื่อยๆ (1, 2, 4, 8… วัน) ตัวที่ลืมจะกลับมาเร็วขึ้น'));
  const detail = h('div');
  main.append(h('h2', {}, `คันจิ N5 ชุดแรก (${KANJI.length} ตัว) — แตะเพื่อดู`), detail,
    h('div', { class: 'kgrid' }, KANJI.map((k) => {
      const c = st['k:' + k.k];
      return h('button', { class: 'kcell' + (c ? (c.box >= 2 ? ' b2' : ' b1') : ''), lang: 'ja', onclick: () => {
        detail.innerHTML = ''; detail.append(kanjiCard(k, true)); detail.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } }, k.k);
    })));
  return { title: 'คันจิ', back: '#/jp' };
}

function kanjiCard(k, open) {
  return h('div', { class: 'card flash' },
    h('div', { class: 'kanji', lang: 'ja' }, k.k),
    open ? h('div', {},
      h('div', { style: 'font-size:20px;font-weight:700' }, k.th),
      h('dl', { class: 'kv' }, h('dt', {}, 'อ่านแบบจีน'), h('dd', { lang: 'ja' }, k.on), h('dt', {}, 'อ่านแบบญี่ปุ่น'), h('dd', { lang: 'ja' }, k.kun)),
      h('div', { style: 'text-align:left' }, k.ex.map(([ja, th]) => exRow(ja, th)))) : null);
}

export function kanjiStudy(main) {
  const st = db().srs;
  const ids = pickSession(KIDS, st, Date.now(), 6, 20);
  if (!ids.length) { main.append(h('div', { class: 'card score' }, h('p', {}, 'วันนี้ทวนครบแล้ว 🎉'), h('a', { class: 'btn primary', href: '#/jp/kanji' }, 'กลับ'))); return { title: 'ทวนคันจิ', back: '#/jp/kanji' }; }
  let i = 0, ok = 0;
  const next = () => {
    main.innerHTML = '';
    if (i >= ids.length) {
      save();
      main.append(h('div', { class: 'card score' }, h('div', { class: 'pct' }, `${ok}/${ids.length}`), h('p', {}, 'จำได้ในรอบนี้'),
        h('div', { class: 'btn-row' }, h('a', { class: 'btn', href: '#/jp/kanji' }, 'กลับ'), h('a', { class: 'btn primary', href: '#/jp/kanji/quiz' }, 'ทดสอบต่อ'))));
      return;
    }
    const k = KANJI.find((x) => 'k:' + x.k === ids[i]);
    const isNew = !st[ids[i]];
    main.append(h('div', { class: 'bar' }, h('i', { style: `width:${(i / ids.length) * 100}%` })));
    main.append(h('p', { class: 'small muted' }, `${i + 1}/${ids.length} · ${isNew ? 'ตัวใหม่' : 'ทวน'} — นึกความหมายและเสียงอ่านก่อน แล้วค่อยเปิดดู`));
    const holder = h('div'); main.append(holder);
    holder.append(kanjiCard(k, false));
    const reveal = h('button', { class: 'btn primary block', onclick: () => {
      holder.innerHTML = ''; holder.append(kanjiCard(k, true)); reveal.remove();
      speak(toPlain(k.ex[0][0]), 'ja');
      main.append(h('div', { class: 'btn-row' },
        h('button', { class: 'btn', onclick: () => mark(false) }, 'ยังจำไม่ได้'),
        h('button', { class: 'btn primary', onclick: () => mark(true) }, isNew ? 'จำได้แล้ว' : 'จำได้')));
    } }, 'เปิดดูคำตอบ');
    main.append(reveal);
  };
  const mark = (good) => { st[ids[i]] = grade(st[ids[i]], good); if (good) ok++; else ids.push(ids[i]); i++; save(); next(); window.scrollTo(0, 0); };
  next();
  return { title: 'ทวนคันจิ', back: '#/jp/kanji' };
}

export function kanjiQuiz(main) {
  const st = db().srs;
  let pool = KANJI.filter((k) => st['k:' + k.k]);
  if (pool.length < 6) pool = KANJI.slice(0, Math.max(10, pool.length));
  const items = sample(pool, 10).map((k, n) => {
    if (n % 2 === 0) {
      const wrong = sample(KANJI.filter((x) => x.th !== k.th), 3).map((x) => x.th);
      return { type: 'choice', kind: 'คันจินี้แปลว่า', prompt: `<span class="big-ja">${k.k}</span>`, lang: 'ja', choices: [k.th, ...wrong], answer: 0, id: 'k:' + k.k,
        reveal: `<span lang="ja">${k.on} · ${k.kun}</span>` };
    }
    const ex = k.ex[0];
    const others = sample(KANJI.filter((x) => x !== k), 3).map((x) => x.ex[0][0].replace(/\{[^|]+\|([^}]+)\}/g, '$1'));
    const right = ex[0].replace(/\{[^|]+\|([^}]+)\}/g, '$1');
    return { type: 'choice', kind: 'คำนี้อ่านว่า', prompt: `<span class="big-ja">${toPlain(ex[0])}</span>`, lang: 'ja', choiceLang: 'ja',
      choices: [right, ...others.filter((o) => o !== right).slice(0, 3)], answer: 0, id: 'k:' + k.k, reveal: ex[1], after: { text: toPlain(ex[0]), lang: 'ja' } };
  });
  runQuiz(main, items, { key: 'jp-kq', onAnswer: (it, ok) => { if (!ok && st[it.id]) { st[it.id] = grade(st[it.id], false); save(); } }, again: () => { main.innerHTML = ''; kanjiQuiz(main); } });
  return { title: 'ทดสอบคันจิ', back: '#/jp/kanji' };
}

// ---------- reading ----------
export function read(main) {
  let lv = 0;
  const list = h('div');
  const furiSeg = seg(['แสดงฟุริงานะ', 'ซ่อน (แตะคำเพื่อดู)'], db().furi ? 0 : 1, (i) => { db().furi = i === 0; save(); draw(); });
  const lvSeg = seg(['ทั้งหมด', ...LESSONS.map((l) => 'บท ' + l.n)], 0, (i) => { lv = i; draw(); });
  main.append(furiSeg, h('div', { style: 'height:8px' }), lvSeg, h('p', { class: 'small muted' }, 'อ่านออกเสียงเองก่อน แล้วแตะ 🔊 ฟังเทียบ · แตะประโยคเพื่อดูคำแปล'), list);
  function draw() {
    list.innerHTML = '';
    list.className = db().furi ? '' : 'furi-off';
    READING.filter((r) => !lv || r.l === lv).forEach((r) => {
      const ja = r.w.join('');
      const th = h('div', { class: 'th', hidden: true }, r.th);
      const text = h('div', { class: 'ja', lang: 'ja', html: R(ja) });
      text.addEventListener('click', (e) => {
        const rb = e.target.closest('ruby');
        if (rb && !db().furi) { rb.classList.toggle('show'); return; }
        th.hidden = !th.hidden;
      });
      list.append(h('div', { class: 'card ex' }, say(ja), h('div', { style: 'flex:1' }, text, th)));
    });
  }
  draw();
  return { title: 'ฝึกอ่าน', back: '#/jp' };
}

function seg(labels, on, cb) {
  const box = h('div', { class: 'seg', style: 'overflow-x:auto' });
  labels.forEach((t, i) => box.append(h('button', { class: i === on ? 'on' : '', style: 'white-space:nowrap', onclick: () => {
    box.querySelectorAll('button').forEach((b, k) => b.classList.toggle('on', k === i)); cb(i);
  } }, t)));
  return box;
}

// ---------- listening ----------
const MODES = {
  reply: ['ตอบโต้', 'ฟังประโยค แล้วเลือกคำตอบที่เหมาะสม'],
  meaning: ['แปลความหมาย', 'ฟังประโยค แล้วเลือกความหมายภาษาไทย'],
  order: ['เรียงคำ', 'ฟังประโยค แล้วแตะเรียงคำตามที่ได้ยิน'],
};
export function listen(main) {
  voiceHint(main);
  main.append(h('p', { class: 'muted' }, 'ไม่เห็นตัวหนังสือจนกว่าจะตอบ — ฝึกหูล้วนๆ กด 🐢 เพื่อฟังช้า'));
  main.append(h('div', { class: 'list' }, Object.entries(MODES).map(([k, [name, d]]) => {
    const b = db().best['jp-ls-' + k];
    return h('a', { class: 'row', href: '#/jp/listen/' + k }, h('span', { class: 'grow' }, h('div', {}, name), h('div', { class: 'small muted' }, d)),
      b != null ? h('span', { class: 'badge' }, b + '%') : null, chev());
  })));
  main.append(h('div', { class: 'note' }, '💡 เคล็ดลับ: หลังตอบแล้ว ลองพูดตาม (shadowing) 2–3 รอบ ช่วยทั้งการฟังและการพูด'));
  return { title: 'ฝึกฟัง', back: '#/jp' };
}

export function listenQuiz(main, mode) {
  if (!MODES[mode]) return null;
  let items;
  if (mode === 'reply') {
    items = sample(REPLIES, 10).map((r) => ({ type: 'choice', kind: 'ฟังแล้วเลือกคำตอบ', listen: true, speak: { text: toPlain(r.q), lang: 'ja' },
      prompt: R(r.q), lang: 'ja', choices: r.c.map(R), choiceLang: 'ja', answer: 0, reveal: 'แปล: ' + r.th }));
  } else if (mode === 'meaning') {
    items = sample(READING, 10).map((r) => ({ type: 'choice', kind: 'ฟังแล้วเลือกความหมาย', listen: true, speak: { text: toPlain(r.w.join('')), lang: 'ja' },
      prompt: R(r.w.join('')), lang: 'ja', choices: [r.th, ...sample(READING.filter((x) => x.th !== r.th), 3).map((x) => x.th)], answer: 0 }));
  } else {
    items = sample(READING.filter((r) => r.w.length >= 3), 8).map((r) => ({ type: 'order', kind: 'ฟังแล้วเรียงคำ', speak: { text: toPlain(r.w.join('')), lang: 'ja' },
      words: r.w.map(R), lang: 'ja', reveal: 'แปล: ' + r.th }));
  }
  runQuiz(main, items, { key: 'jp-ls-' + mode, again: () => { main.innerHTML = ''; listenQuiz(main, mode); } });
  return { title: 'ฝึกฟัง · ' + MODES[mode][0], back: '#/jp/listen' };
}
