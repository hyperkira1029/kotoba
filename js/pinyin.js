// Pinyin helpers: tone numbers <-> tone marks, and checking what the learner typed.
const MARKS = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', 'ü': 'ǖǘǚǜ' };
const REV = {};
for (const [base, ms] of Object.entries(MARKS)) [...ms].forEach((m, i) => { REV[m] = [base, i + 1]; });

export function toMarks(syl) {
  const m = /^([a-zü]+)([0-5])?$/.exec(syl);
  if (!m) return syl;
  const base = m[1], tone = +(m[2] || 5);
  if (tone < 1 || tone > 4) return base;
  let idx;
  if (base.includes('a')) idx = base.indexOf('a');
  else if (base.includes('e')) idx = base.indexOf('e');
  else if (base.includes('ou')) idx = base.indexOf('o');
  else { for (let i = base.length - 1; i >= 0; i--) if ('iouü'.includes(base[i])) { idx = i; break; } }
  if (idx === undefined) return base;
  return base.slice(0, idx) + MARKS[base[idx]][tone - 1] + base.slice(idx + 1);
}

export const phrase = (syls) => syls.map(toMarks).join(' ');
export const toneOf = (syl) => +((/[0-5]$/.exec(syl) || ['5'])[0]) || 5;

// After j q x y the written u is really ü — treat both the same.
const softU = (s) => s.replace(/([jqxy])ü/g, '$1u');

// check('ni3hao3', ['ni3','hao3']) -> { ok, spelling, tones: [bool per syllable] }
export function check(input, expected) {
  const s = (input || '').normalize('NFC').toLowerCase().replace(/u:/g, 'ü').replace(/v/g, 'ü');
  let letters = '';
  const toneAt = {};
  for (const ch of s) {
    if (REV[ch]) { toneAt[letters.length] = REV[ch][1]; letters += REV[ch][0]; }
    else if (/[a-zü]/.test(ch)) letters += ch;
    else if (/[0-5]/.test(ch) && letters.length) toneAt[letters.length - 1] = +ch || 5;
  }
  const bases = expected.map((x) => x.replace(/[0-5]$/, ''));
  const spelling = letters.length > 0 && softU(letters) === softU(bases.join(''));
  if (!spelling) return { ok: false, spelling: false, tones: expected.map(() => false) };
  let pos = 0;
  const tones = expected.map((syl, i) => {
    let t = 5;
    for (let k = pos; k < pos + bases[i].length; k++) if (toneAt[k]) t = toneAt[k];
    pos += bases[i].length;
    return t === toneOf(syl);
  });
  return { ok: tones.every(Boolean), spelling: true, tones };
}
