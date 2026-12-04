// Chinese tab: pinyin guide, tones -> syllables -> words -> sentences (typed pinyin).
import { h, sayBtn, chev, sample, shuffle } from './ui.js';
import { runQuiz, coloredPinyin } from './quiz.js';
import { db, save } from './store.js';
import { grade, pickSession, known } from './srs.js';
import { hasVoice, supported } from './speech.js';
import { SYL, WORDS, SENTS, PAIRS } from '../data/zh.js';
import { todayCard } from './today.js';
import { toneOf } from './pinyin.js';

export const WIDS = WORDS.map((w) => 'z:' + w.h);
const STAGES = {
  tone: ['1', 'วรรณยุกต์', 'ฟังพยางค์ แล้วเลือกเสียง 1–4'],
  syl: ['2', 'พยางค์', 'ฟังพยางค์เดียว แล้วพิมพ์พินอิน'],
  pair: ['3', 'เสียงคู่', `ฟังคำ 2 พยางค์ แล้วเลือกคู่เสียง (${PAIRS.length} คำ)`],
  word: ['4', 'คำศัพท์', `ฟังคำ แล้วพิมพ์พินอิน (${WORDS.length} คำ ทวนตามระบบ)`],
  sent: ['5', 'ประโยค', `ฟังประโยคสั้น แล้วพิมพ์พินอิน (${SENTS.length} ประโยค)`],
};
export const wordItem = (id) => { const w = WORDS[WIDS.indexOf(id)];
  return { type: 'pinyin', kind: 'ฟังคำ แล้วพิมพ์พินอิน', speak: { text: w.h, lang: 'zh' }, expected: w.p, reveal: reveal(w), id }; };
const MARK = ['', 'ˉ', 'ˊ', 'ˇ', 'ˋ'];
const pairLabel = (t) => t.map((n) => `<b class="t${n}">${n} ${MARK[n]}</b>`).join(' + ');
const ALLPAIRS = [];
for (let a = 1; a <= 4; a++) for (let b = 1; b <= 4; b++) if (!(a === 3 && b === 3)) ALLPAIRS.push([a, b]);
function pairItem(x) {
  const t = x.p.map(toneOf);
  const near = ALLPAIRS.filter((q) => (q[0] === t[0]) !== (q[1] === t[1]));   // differ in one syllable only: the useful confusion
  const wrong = shuffle(near).slice(0, 3);
  return { type: 'choice', kind: 'ได้ยินคู่เสียงไหน?', speak: { text: x.h, lang: 'zh' }, choices: [pairLabel(t), ...wrong.map(pairLabel)], answer: 0, reveal: reveal(x) };
}
function reveal(x) {
  return `<div style="display:flex;gap:14px;align-items:center;margin-top:4px"><span class="hanzi" lang="zh-CN">${x.h}</span><span><span class="py">${coloredPinyin(x.p)}</span><br><span class="small">${x.th}</span></span></div>`;
}

export function home(main) {
  if (supported() && !hasVoice('zh'))
    main.append(h('div', { class: 'note' }, 'ยังไม่พบเสียงภาษาจีนในเครื่อง — iPhone: ตั้งค่า › การช่วยการเข้าถึง › เนื้อหาที่พูด › เสียง › ภาษาจีน (จีนแผ่นดินใหญ่) แล้วโหลดเสียง (ฟรี)'));
  main.append(todayCard());
  main.append(h('div', { class: 'hero zh' }, h('b', { lang: 'zh-CN' }, '你好！'), h('p', {}, 'เริ่มจากหู: ฟังให้แยกเสียงวรรณยุกต์ออก แล้วค่อยพิมพ์พินอิน จากพยางค์ → คำ → ประโยค')));
  main.append(h('div', { class: 'list' },
    h('a', { class: 'row', href: '#/zh/guide' }, h('span', { class: 'num' }, '0'), h('span', { class: 'grow' }, h('div', {}, 'คู่มือพินอิน'), h('div', { class: 'small muted' }, 'อ่านก่อน 5 นาที: 4 เสียง + วิธีพิมพ์')), chev()),
    Object.entries(STAGES).map(([k, [n, name, d]]) => {
      const b = db().best['zh-' + k];
      return h('a', { class: 'row', href: '#/zh/' + k }, h('span', { class: 'num' + (b >= 80 ? ' done' : '') }, n),
        h('span', { class: 'grow' }, h('div', {}, name), h('div', { class: 'small muted' }, d)), b != null ? h('span', { class: 'badge' + (b >= 80 ? ' ok' : '') }, b + '%') : null, chev());
    })));
  main.append(h('a', { class: 'btn block', href: '#/zh/list' }, `ดูคำศัพท์ทั้งหมด · จำได้ ${known(WIDS, db().srs)}/${WORDS.length}`));
  main.append(h('p', { class: 'small muted', style: 'margin-top:12px' }, 'บทเรียนแบบ HSK 1 (ไวยากรณ์ + บทสนทนา) จะเพิ่มในเวอร์ชันถัดไป'));
  return { title: 'จีน' };
}

export function guide(main) {
  const ex = (x) => h('div', { class: 'ex' }, sayBtn(x.h, 'zh'), h('div', {}, h('span', { class: 'hanzi', lang: 'zh-CN', style: 'font-size:28px' }, x.h), ' ',
    h('span', { class: 'py', html: coloredPinyin(x.p) }), h('div', { class: 'th' }, x.th)));
  const ma = SYL.slice(0, 4);
  main.append(
    h('div', { class: 'card' }, h('div', { class: 'pattern' }, '4 เสียง (+ เสียงเบา)'),
      h('p', { class: 'small', html: 'คำเดียวกัน <b>ma</b> แต่เสียงต่าง ความหมายเปลี่ยนเลย — แตะ 🔊 ฟังทีละคำ' }),
      ma.map(ex),
      h('p', { class: 'small', html: '<b class="t1">1 ā</b> สูงยาวคงที่ (เหมือนร้องเพลงโน้ตสูง) · <b class="t2">2 á</b> ขึ้น (เหมือนถาม "ห๊ะ?") · <b class="t3">3 ǎ</b> ต่ำลงแล้วขึ้น (ส่วนมากพูดแค่ต่ำๆ) · <b class="t4">4 à</b> ตกแรงสั้น (เหมือนสั่ง "ไป!") · <span class="t5">เสียงเบา</span> สั้นเบา ไม่มีเครื่องหมาย' })),
    h('div', { class: 'card' }, h('div', { class: 'pattern' }, 'วิธีพิมพ์คำตอบ'),
      h('p', { class: 'small', html: 'พิมพ์ตัวอักษรแล้วตามด้วย<b>เลขเสียง</b>: <code>ni3 hao3</code> หรือติดกัน <code>ni3hao3</code> ก็ได้ · เสียงเบาไม่ต้องใส่เลข (หรือใส่ 5) · <b>ü</b> พิมพ์เป็น <code>v</code> เช่น <code>nv3</code> = nǚ · มีปุ่ม 1 2 3 4 ü ให้กดใต้ช่องพิมพ์' }),
      h('p', { class: 'small', html: 'ถ้าตอบผิด แอปจะบอกว่า<b>สะกดผิด</b> หรือ<b>สะกดถูกแต่เสียงผิด</b> (ขีดเส้นใต้พยางค์ที่ผิด) สีของพินอิน: <b class="t1">1</b> <b class="t2">2</b> <b class="t3">3</b> <b class="t4">4</b>' })),
    h('div', { class: 'card' }, h('div', { class: 'pattern' }, 'เสียงที่คนไทยมักสับสน'),
      h('p', { class: 'small', html: '<b>b / p</b> = ป / พ · <b>d / t</b> = ต / ท · <b>g / k</b> = ก / ค · <b>j q x</b> = จี ชี ซี (ลิ้นแตะฟันล่าง) · <b>zh ch sh r</b> = ม้วนลิ้นขึ้น · <b>z c s</b> = จือ ชือ ซือ ปลายลิ้นแตะฟัน · <b>ü</b> = ทำปากจู๋แล้วพูด "อี" · หลัง j q x y ตัว u คือ ü (ju = jü)' })),
    h('div', { class: 'card' }, h('div', { class: 'pattern' }, 'กฎเสียงเปลี่ยน (ไว้รู้)'),
      h('p', { class: 'small', html: 'เสียง 3 + เสียง 3 → ตัวแรกพูดเป็นเสียง 2: 你好 เขียน nǐ hǎo แต่ได้ยิน "ní hǎo" · ในแอปนี้<b>พิมพ์ตามที่เขียนในพจนานุกรม</b> (ni3 hao3)' })),
    h('a', { class: 'btn primary block', href: '#/zh/tone' }, 'เริ่มฝึกฟังวรรณยุกต์'));
  return { title: 'คู่มือพินอิน', back: '#/zh' };
}

export function drill(main, stage) {
  if (!STAGES[stage]) return null;
  const st = db().srs;
  let items;
  if (stage === 'tone') {
    items = sample(SYL.filter((s) => !/5$/.test(s.p[0])), 12).map((s) => ({ type: 'tone', kind: 'เสียงที่เท่าไร?', speak: { text: s.h, lang: 'zh' }, answer: +s.p[0].slice(-1), reveal: reveal(s) }));
  } else if (stage === 'syl') {
    items = sample(SYL, 10).map((s) => ({ type: 'pinyin', kind: 'พิมพ์พินอินที่ได้ยิน', speak: { text: s.h, lang: 'zh' }, expected: s.p, reveal: reveal(s) }));
  } else if (stage === 'pair') {
    items = sample(PAIRS, 10).map(pairItem);
  } else if (stage === 'word') {
    let ids = pickSession(WIDS, st, Date.now(), 5, 10);
    if (ids.length < 10) ids = ids.concat(sample(WIDS.filter((x) => !ids.includes(x)), 10 - ids.length));
    items = shuffle(ids).map(wordItem);
  } else {
    items = sample(SENTS, 8).map((s) => ({ type: 'pinyin', kind: 'ฟังประโยค แล้วพิมพ์พินอิน', speak: { text: s.h, lang: 'zh' }, expected: s.p, reveal: reveal(s),
      show: `<div class="small muted">${s.th}</div>` }));
  }
  runQuiz(main, items, {
    key: 'zh-' + stage,
    onAnswer: (it, ok) => { if (it.id) { st[it.id] = grade(st[it.id], ok); save(); } },
    again: () => { main.innerHTML = ''; drill(main, stage); },
  });
  return { title: STAGES[stage][1], back: '#/zh' };
}

export function list(main) {
  const st = db().srs;
  main.append(h('div', { class: 'list' }, WORDS.map((w) => {
    const c = st['z:' + w.h];
    return h('div', { class: 'row', style: 'cursor:default' }, sayBtn(w.h, 'zh'),
      h('span', { class: 'hanzi', lang: 'zh-CN', style: 'font-size:26px;min-width:64px' }, w.h),
      h('span', { class: 'grow' }, h('div', { class: 'py', html: coloredPinyin(w.p), style: 'font-size:17px' }), h('div', { class: 'small muted' }, w.th)),
      c && c.box >= 2 ? h('span', { class: 'badge ok' }, 'จำได้') : null);
  })));
  return { title: 'คำศัพท์จีน', back: '#/zh' };
}
