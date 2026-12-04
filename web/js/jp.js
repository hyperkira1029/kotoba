// Japanese tab: lessons, vocabulary cards, kanji, reading, listening.
import { h, sayBtn, chev, sample, shuffle } from './ui.js';
import { toRuby, toRubyRaw, toPlain, toKana } from './furigana.js';
import { runQuiz } from './quiz.js';
import { db, save } from './store.js';
import { grade, pickSession, known, isDue } from './srs.js';
import { speak, hasVoice, supported } from './speech.js';
import { LESSONS } from '../data/jp-lessons.js';
import { KANJI } from '../data/jp-kanji.js';
import { READING } from '../data/jp-reading.js';
import { REPLIES } from '../data/jp-listen.js';
import { todayCard } from './today.js';

const R = (s) => toRuby(s);
const say = (s) => sayBtn(toPlain(s), 'ja');
export const KIDS = KANJI.map((k) => 'k:' + k.k);

// ---- vocabulary cards: one card per vocab line of every lesson the learner has opened ----
export const VOCAB = LESSONS.flatMap((L) => L.vocab.map(([ja, th], i) => ({ id: `v:${L.n}:${i}`, n: L.n, ja, th })));
export const vocabPool = () => { const seen = db().seen || {}; const pool = VOCAB.filter((v) => seen[v.n] || v.n === 1); return pool; };

function voiceHint(main) {
  if (supported() && !hasVoice('ja'))
    main.append(h('div', { class: 'note' }, 'ยังไม่พบเสียงภาษาญี่ปุ่นในเครื่อง — iPhone: ตั้งค่า › การช่วยการเข้าถึง › เนื้อหาที่พูด › เสียง › ภาษาญี่ปุ่น แล้วโหลดเสียง (ฟรี)'));
}

// ---------- home ----------
export function home(main) {
  const st = db().srs, now = Date.now();
  const kDue = KIDS.filter((id) => isDue(st[id], now)).length;
  const vp = vocabPool().map((v) => v.id);
  const vDue = vp.filter((id) => isDue(st[id], now)).length;
  const doneLessons = LESSONS.filter((l) => db().best['jp-l' + l.n] >= 80).length;
  main.append(todayCard());
  main.append(
    h('div', { class: 'grid' },
      tile('jp wide', '課', `บทเรียน ${LESSONS[0].n}–${LESSONS[LESSONS.length - 1].n}`, `ผ่านแล้ว ${doneLessons}/${LESSONS.length} บท · ต่อไป: บทที่ ${nextLesson()}`, '#/jp/lesson/' + nextLesson()),
      tile('jp', '語', 'คำศัพท์', vDue ? `ถึงเวลาทวน ${vDue} คำ` : `จำได้ ${known(vp, st)}/${vp.length} คำ`, '#/jp/vocab'),
      tile('jp', '漢', 'คันจิ', kDue ? `ถึงเวลาทวน ${kDue} ตัว` : `จำได้ ${known(KIDS, st)}/${KIDS.length} ตัว`, '#/jp/kanji'),
      tile('jp', '読', 'ฝึกอ่าน', `${READING.length} ประโยค + ฟุริงานะ`, '#/jp/read'),
      tile('jp', '聴', 'ฝึกฟัง', 'ตอบโต้ / แปล / เรียงคำ / คำช่วย', '#/jp/listen')),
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
  if (!db().seen[L.n]) { db().seen[L.n] = 1; save(); }   // its vocabulary joins the vocab cards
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
  main.append(h('a', { class: 'btn block', href: '#/jp/vocab/study', style: 'margin-top:10px' }, 'ท่องคำศัพท์ (แฟลชการ์ด)'));
  const nx = LESSONS.find((x) => x.n === L.n + 1);
  if (nx) main.append(h('a', { class: 'btn block', href: '#/jp/lesson/' + nx.n, style: 'margin-top:10px' }, `บทต่อไป: ${nx.title}`));
  return { title: `บทที่ ${L.n} · ${L.title}`, back: '#/jp' };
}

function exRow(ja, th) {
  return h('div', { class: 'ex' }, say(ja), h('div', {}, h('div', { class: 'ja', lang: 'ja', html: R(ja) }), h('div', { class: 'th' }, th)));
}

export function drillItem(L, i) {
  const d = L.drills[i];
  const id = `d:${L.n}:${i}`;
  const base = { answer: 0, choiceLang: 'ja', lang: 'ja', id };
  if (d.t === 'fill') return { ...base, type: 'choice', kind: 'เติมคำในช่องว่าง', prompt: R(d.q) + `<div class="small muted" style="line-height:1.5;font-weight:400">${d.th}</div>`,
    choices: d.c.map(R), after: { text: toPlain(d.q.replace('（　）', d.c[0])), lang: 'ja' } };
  if (d.t === 'mean') return { ...base, type: 'choice', kind: 'ประโยคนี้แปลว่า', prompt: R(d.q), choices: d.c, choiceLang: null, after: { text: toPlain(d.q), lang: 'ja' } };
  if (d.t === 'ja') return { ...base, type: 'choice', kind: 'พูดเป็นภาษาญี่ปุ่นว่า', prompt: d.q, th: true, lang: null, choices: d.c.map(R), after: { text: toPlain(d.c[0]), lang: 'ja' } };
  if (d.t === 'read') return { ...base, type: 'choice', kind: 'อ่านอย่างไร', prompt: d.q, th: true, lang: null, choices: d.c, after: { text: d.c[0], lang: 'ja' } };
  return { type: 'order', id, kind: 'เรียงประโยค', prompt: d.th, th: true, words: d.w.map(R), lang: 'ja', after: { text: toPlain(d.w.join('')), lang: 'ja' } };
}

// remember drills answered wrong so "today's review" can bring them back
export function noteDrill(it, ok) {
  if (!it.id || !it.id.startsWith('d:')) return;
  if (ok) delete db().wrong[it.id]; else db().wrong[it.id] = Date.now();
  save();
}

export function lessonQuiz(main, n) {
  const L = LESSONS.find((x) => x.n === +n);
  if (!L) return null;
  runQuiz(main, shuffle(L.drills.map((d, i) => drillItem(L, i))), { key: 'jp-l' + L.n, onAnswer: noteDrill });
  return { title: `แบบฝึกหัด บทที่ ${L.n}`, back: '#/jp/lesson/' + L.n };
}

// ---------- flash cards (kanji + vocab share this) ----------
function flashSession(main, ids, { title, back, card, sayText, quizHref }) {
  const st = db().srs;
  if (!ids.length) {
    main.append(h('div', { class: 'card score' }, h('p', {}, 'ตอนนี้ทวนครบแล้ว 🎉 พรุ่งนี้มาใหม่นะ'), h('a', { class: 'btn primary', href: back }, 'กลับ')));
    return { title, back };
  }
  let i = 0, ok = 0;
  const total = ids.length;
  const next = () => {
    main.innerHTML = '';
    if (i >= ids.length) {
      main.append(h('div', { class: 'card score' }, h('div', { class: 'pct' }, `${ok}/${total}`), h('p', {}, 'จำได้ในรอบนี้'),
        h('div', { class: 'btn-row' }, h('a', { class: 'btn', href: back }, 'กลับ'), quizHref ? h('a', { class: 'btn primary', href: quizHref }, 'ทดสอบต่อ') : null)));
      return;
    }
    const id = ids[i];
    const isNew = !st[id];
    main.append(h('div', { class: 'bar' }, h('i', { style: `width:${Math.min(1, i / ids.length) * 100}%` })));
    main.append(h('p', { class: 'small muted' }, `${i + 1}/${ids.length} · ${isNew ? 'ใหม่' : 'ทวน'} — นึกคำตอบในใจก่อน แล้วค่อยเปิดดู`));
    const holder = h('div'); main.append(holder);
    holder.append(card(id, false));
    const reveal = h('button', { class: 'btn primary block', onclick: () => {
      holder.innerHTML = ''; holder.append(card(id, true)); reveal.remove();
      speak(sayText(id), 'ja');
      main.append(h('div', { class: 'btn-row' },
        h('button', { class: 'btn', onclick: () => mark(false) }, 'ยังจำไม่ได้'),
        h('button', { class: 'btn primary', onclick: () => mark(true) }, 'จำได้')));
    } }, 'เปิดดูคำตอบ');
    main.append(reveal);
  };
  const mark = (good) => {
    const id = ids[i];
    st[id] = grade(st[id], good);
    if (good) ok++; else if (ids.length < total * 2) ids.push(id);   // forgotten: see it again at the end of this round
    i++; save(); next(); window.scrollTo(0, 0);
  };
  next();
  return { title, back };
}

// ---------- vocabulary ----------
export function vocab(main) {
  const st = db().srs, now = Date.now();
  const pool = vocabPool();
  const ids = pool.map((v) => v.id);
  main.append(statRow(known(ids, st), ids.filter((id) => isDue(st[id], now)).length, ids.filter((id) => !st[id]).length));
  main.append(h('div', { class: 'btn-row' },
    h('a', { class: 'btn primary', href: '#/jp/vocab/study' }, 'ท่อง (แฟลชการ์ด)'),
    h('a', { class: 'btn', href: '#/jp/vocab/quiz' }, 'ทดสอบ')));
  main.append(h('p', { class: 'small muted' }, 'คำศัพท์มาจากบทที่คุณเปิดอ่านแล้ว — เปิดบทใหม่ คำของบทนั้นจะเข้ามาเอง · ทวนห่างออกไปเรื่อยๆ (1, 2, 4, 8… วัน)'));
  const lessons = [...new Set(pool.map((v) => v.n))];
  lessons.forEach((n) => {
    main.append(h('h2', {}, `บทที่ ${n}`), h('div', { class: 'card' }, pool.filter((v) => v.n === n).map((v) => {
      const c = st[v.id];
      return h('div', { class: 'ex' }, say(v.ja), h('div', { style: 'flex:1' }, h('div', { class: 'ja', lang: 'ja', html: R(v.ja) }), h('div', { class: 'th' }, v.th)),
        c && c.box >= 2 ? h('span', { class: 'badge ok' }, 'จำได้') : null);
    })));
  });
  return { title: 'คำศัพท์ญี่ปุ่น', back: '#/jp' };
}

function statRow(a, b, c) {
  return h('div', { class: 'stat' },
    h('div', {}, h('b', {}, String(a)), h('span', {}, 'จำได้แล้ว')),
    h('div', {}, h('b', {}, String(b)), h('span', {}, 'ถึงเวลาทวน')),
    h('div', {}, h('b', {}, String(c)), h('span', {}, 'ยังไม่เคยเรียน')));
}

const vocabById = (id) => VOCAB.find((v) => v.id === id);
export function vocabStudy(main) {
  const ids = pickSession(vocabPool().map((v) => v.id), db().srs, Date.now(), 8, 20);
  return flashSession(main, ids, {
    title: 'ท่องคำศัพท์', back: '#/jp/vocab', quizHref: '#/jp/vocab/quiz', sayText: (id) => toPlain(vocabById(id).ja),
    card: (id, open) => { const v = vocabById(id);
      return h('div', { class: 'card flash' }, h('div', { class: 'big-ja', lang: 'ja', html: open ? R(v.ja) : toPlain(v.ja) }),
        open ? h('div', {}, h('div', { style: 'font-size:20px;font-weight:700;margin-top:6px' }, v.th), h('div', { style: 'margin-top:10px' }, say(v.ja))) : h('p', { class: 'small muted' }, 'อ่านว่าอะไร แปลว่าอะไร?')); },
  });
}

export function vocabItem(v, pool) {
  const wrong = sample(pool.filter((x) => x.th !== v.th), 3).map((x) => x.th);
  return { type: 'choice', kind: 'คำนี้แปลว่า', prompt: `<span class="big-ja">${R(v.ja)}</span>`, lang: 'ja', choices: [v.th, ...wrong], answer: 0, id: v.id,
    after: { text: toPlain(v.ja), lang: 'ja' } };
}

export function vocabQuiz(main) {
  const st = db().srs, pool = vocabPool();
  const learned = pool.filter((v) => st[v.id]);
  const src = learned.length >= 6 ? learned : pool;
  runQuiz(main, sample(src, 10).map((v) => vocabItem(v, VOCAB)), {
    key: 'jp-vq', onAnswer: (it, ok) => { if (st[it.id]) { st[it.id] = grade(st[it.id], ok); save(); } },
    again: () => { main.innerHTML = ''; vocabQuiz(main); },
  });
  return { title: 'ทดสอบคำศัพท์', back: '#/jp/vocab' };
}

// ---------- kanji ----------
export function kanji(main) {
  const st = db().srs, now = Date.now();
  main.append(statRow(known(KIDS, st), KIDS.filter((id) => isDue(st[id], now)).length, KIDS.filter((id) => !st[id]).length));
  main.append(h('div', { class: 'btn-row' },
    h('a', { class: 'btn primary', href: '#/jp/kanji/study' }, 'ท่อง (แฟลชการ์ด)'),
    h('a', { class: 'btn', href: '#/jp/kanji/quiz' }, 'ทดสอบ')));
  main.append(h('p', { class: 'small muted' }, 'ตัวใหม่มาตามลำดับบทเรียน · ระบบนัดทวนห่างออกไปเรื่อยๆ (1, 2, 4, 8… วัน) ตัวที่ลืมจะกลับมาเร็วขึ้น'));
  const detail = h('div');
  main.append(h('h2', {}, `คันจิ N5 (${KANJI.length} ตัว) — แตะเพื่อดู`), detail,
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
      h('div', { style: 'text-align:left' }, k.ex.map(([ja, th]) => exRow(ja, th)))) : h('p', { class: 'small muted' }, 'ความหมาย? อ่านว่าอะไร?'));
}

const kanjiById = (id) => KANJI.find((x) => 'k:' + x.k === id);
export function kanjiStudy(main) {
  const ids = pickSession(KIDS, db().srs, Date.now(), 6, 20);
  return flashSession(main, ids, { title: 'ท่องคันจิ', back: '#/jp/kanji', quizHref: '#/jp/kanji/quiz',
    sayText: (id) => toPlain(kanjiById(id).ex[0][0]), card: (id, open) => kanjiCard(kanjiById(id), open) });
}

export function kanjiItem(k, n) {
  if (n % 2 === 0) {
    const wrong = sample(KANJI.filter((x) => x.th !== k.th), 3).map((x) => x.th);
    return { type: 'choice', kind: 'คันจินี้แปลว่า', prompt: `<span class="big-ja">${k.k}</span>`, lang: 'ja', choices: [k.th, ...wrong], answer: 0, id: 'k:' + k.k,
      reveal: `<span lang="ja">${k.on} · ${k.kun}</span>` };
  }
  const ex = k.ex[0];
  const right = toKana(ex[0]);
  const others = [...new Set(sample(KANJI.filter((x) => x !== k), 6).map((x) => toKana(x.ex[0][0])))].filter((o) => o !== right).slice(0, 3);
  return { type: 'choice', kind: 'คำนี้อ่านว่า', prompt: `<span class="big-ja">${toPlain(ex[0])}</span>`, lang: 'ja', choiceLang: 'ja',
    choices: [right, ...others], answer: 0, id: 'k:' + k.k, reveal: ex[1], after: { text: toPlain(ex[0]), lang: 'ja' } };
}

export function kanjiQuiz(main) {
  const st = db().srs;
  let pool = KANJI.filter((k) => st['k:' + k.k]);
  if (pool.length < 6) pool = KANJI.slice(0, Math.max(10, pool.length));
  runQuiz(main, sample(pool, 10).map(kanjiItem), {
    key: 'jp-kq', onAnswer: (it, ok) => { if (!ok && st[it.id]) { st[it.id] = grade(st[it.id], false); save(); } },
    again: () => { main.innerHTML = ''; kanjiQuiz(main); },
  });
  return { title: 'ทดสอบคันจิ', back: '#/jp/kanji' };
}

// ---------- reading ----------
export function read(main) {
  let lv = 0;
  const list = h('div');
  const furiSeg = seg(['แสดงฟุริงานะ', 'ซ่อน (แตะคำเพื่อดู)'], db().furi ? 0 : 1, (i) => { db().furi = i === 0; save(); draw(); });
  const lvSeg = seg(['ทั้งหมด', ...LESSONS.map((l) => 'บท ' + l.n)], 0, (i) => { lv = i ? LESSONS[i - 1].n : 0; draw(); });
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
  particle: ['ฟังคำช่วย', 'ฟังให้ทันคำเล็กๆ は を に へ で と… แล้วเติมให้ถูก'],
};
export function listen(main) {
  voiceHint(main);
  main.append(h('p', { class: 'muted' }, 'ฝึกหูล้วนๆ กด 🐢 เพื่อฟังช้า'));
  main.append(h('div', { class: 'list' }, Object.entries(MODES).map(([k, [name, d]]) => {
    const b = db().best['jp-ls-' + k];
    return h('a', { class: 'row', href: '#/jp/listen/' + k }, h('span', { class: 'grow' }, h('div', {}, name), h('div', { class: 'small muted' }, d)),
      b != null ? h('span', { class: 'badge' }, b + '%') : null, chev());
  })));
  main.append(h('div', { class: 'note' }, '💡 เคล็ดลับ: หลังตอบแล้ว ลองพูดตาม (shadowing) 2–3 รอบ ช่วยทั้งการฟังและการพูด'));
  return { title: 'ฝึกฟัง', back: '#/jp' };
}

// particles that can end a chunk; pairs that are often both correct are never offered together
const PARTS = ['から', 'まで', 'は', 'が', 'を', 'に', 'へ', 'で', 'と', 'も', 'の', 'や'];
const NOT_PARTICLE = ['いっしょに', 'とても', 'どこも'];   // words that only look like they end in a particle
const CLASH = { は: ['が', 'も'], が: ['は', 'も'], も: ['は', 'が'], に: ['へ'], へ: ['に'] };
export function particleItems() {
  const out = [];
  READING.forEach((r) => r.w.forEach((chunk, ci) => {
    if (NOT_PARTICLE.includes(chunk)) return;
    const p = PARTS.find((x) => chunk.endsWith(x));
    if (!p || chunk === p) return;
    out.push({ r, ci, p });
  }));
  return out;
}
function particleQuiz() {
  return sample(particleItems(), 10).map(({ r, ci, p }) => {
    const ja = r.w.map((c, k) => (k === ci ? R(c.slice(0, -p.length)) + '<b style="color:var(--accent)">（　）</b>' : R(c))).join('');
    const pool = PARTS.filter((x) => x !== p && !(CLASH[p] || []).includes(x));
    return { type: 'choice', kind: 'ฟังแล้วเติมคำช่วย', speak: { text: toPlain(r.w.join('')), lang: 'ja' }, prompt: ja, lang: 'ja', choiceLang: 'ja',
      choices: [p, ...sample(pool, 3)], answer: 0, reveal: 'แปล: ' + r.th };
  });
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
  } else if (mode === 'order') {
    items = sample(READING.filter((r) => r.w.length >= 3), 8).map((r) => ({ type: 'order', kind: 'ฟังแล้วเรียงคำ', speak: { text: toPlain(r.w.join('')), lang: 'ja' },
      words: r.w.map(R), lang: 'ja', reveal: 'แปล: ' + r.th }));
  } else {
    items = particleQuiz();
  }
  runQuiz(main, items, { key: 'jp-ls-' + mode, again: () => { main.innerHTML = ''; listenQuiz(main, mode); } });
  return { title: 'ฝึกฟัง · ' + MODES[mode][0], back: '#/jp/listen' };
}
