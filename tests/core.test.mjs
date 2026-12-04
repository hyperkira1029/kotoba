import test from 'node:test';
import assert from 'node:assert/strict';
import { toMarks, check, phrase } from '../web/js/pinyin.js';
import { toRuby, toPlain, toKana } from '../web/js/furigana.js';
import { grade, isDue, pickSession, DAY } from '../web/js/srs.js';

test('toMarks puts the mark on the right vowel', () => {
  assert.equal(toMarks('ni3'), 'nǐ');
  assert.equal(toMarks('hao3'), 'hǎo');
  assert.equal(toMarks('dou1'), 'dōu');
  assert.equal(toMarks('gui4'), 'guì');
  assert.equal(toMarks('liu2'), 'liú');
  assert.equal(toMarks('lü4'), 'lǜ');
  assert.equal(toMarks('ma5'), 'ma');
  assert.equal(toMarks('xie4'), 'xiè');
  assert.equal(phrase(['ni3', 'hao3']), 'nǐ hǎo');
});

test('check accepts numbers, marks, spaces, capitals', () => {
  const e = ['ni3', 'hao3'];
  for (const s of ['ni3hao3', 'ni3 hao3', 'nǐhǎo', 'Nǐ hǎo', 'NI3 HAO3', 'ni 3 hao 3'])
    assert.equal(check(s, e).ok, true, s);
});

test('check tells tone from spelling', () => {
  const r = check('ni2hao3', ['ni3', 'hao3']);
  assert.equal(r.ok, false); assert.equal(r.spelling, true);
  assert.deepEqual(r.tones, [false, true]);
  const s = check('li3hao3', ['ni3', 'hao3']);
  assert.equal(s.spelling, false); assert.equal(s.ok, false);
});

test('check handles ü, v, neutral tone', () => {
  assert.equal(check('lv4', ['lü4']).ok, true);
  assert.equal(check('lu:4', ['lü4']).ok, true);
  assert.equal(check('nǚ', ['nü3']).ok, true);
  assert.equal(check('qu4', ['qu4']).ok, true);
  assert.equal(check('qv4', ['qu4']).ok, true);
  assert.equal(check('xie4xie', ['xie4', 'xie5']).ok, true);
  assert.equal(check('xie4xie5', ['xie4', 'xie5']).ok, true);
  assert.equal(check('xiexie', ['xie4', 'xie5']).tones[0], false);
  assert.equal(check('', ['ni3']).ok, false);
});

test('furigana', () => {
  const s = '{私|わたし}は{学生|がくせい}です。';
  assert.equal(toPlain(s), '私は学生です。');
  assert.equal(toKana(s), 'わたしはがくせいです。');
  assert.equal(toRuby(s), '<ruby>私<rt>わたし</rt></ruby>は<ruby>学生<rt>がくせい</rt></ruby>です。');
  assert.equal(toRuby('a<b'), 'a&lt;b');
});

test('srs', () => {
  const now = 1_000_000;
  let c = grade(undefined, true, now);
  assert.equal(c.box, 1); assert.equal(c.due, now + DAY);
  c = grade(c, true, now); assert.equal(c.box, 2); assert.equal(c.due, now + 2 * DAY);
  c = grade(c, false, now); assert.equal(c.box, 0); assert.equal(isDue(c, now), true);
  const st = { a: { box: 1, due: now - 5 }, b: { box: 3, due: now + DAY } };
  assert.deepEqual(pickSession(['a', 'b', 'c', 'd', 'e'], st, now, 2, 10), ['a', 'c', 'd']);
  assert.deepEqual(pickSession(['a', 'b', 'c'], st, now, 5, 1), ['a']);
});
