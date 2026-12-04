import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { toPlain } from '../web/js/furigana.js';
import { LESSONS } from '../web/data/jp-lessons.js';
import { KANJI } from '../web/data/jp-kanji.js';
import { READING } from '../web/data/jp-reading.js';
import { REPLIES } from '../web/data/jp-listen.js';
import { SYL, WORDS, SENTS } from '../web/data/zh.js';

const WEB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web');
const brokenFuri = (s) => /[{}|]/.test(toPlain(s));

function allJa() {
  const out = [];
  for (const L of LESSONS) {
    L.grammar.forEach((g) => { out.push(g.p, g.d); g.ex.forEach((e) => out.push(e[0])); });
    L.vocab.forEach((v) => out.push(v[0])); L.talk.forEach((t) => out.push(t[1]));
    L.drills.forEach((d) => { out.push(d.q || ''); (d.c || []).forEach((c) => out.push(c)); (d.w || []).forEach((w) => out.push(w)); });
    if (L.note) out.push(L.note);
  }
  KANJI.forEach((k) => k.ex.forEach((e) => out.push(e[0])));
  READING.forEach((r) => out.push(...r.w));
  REPLIES.forEach((r) => out.push(r.q, ...r.c));
  return out;
}

test('furigana notation is well formed', () => {
  for (const s of allJa()) assert.equal(brokenFuri(s), false, s);
});

test('drills have a right answer and distinct choices', () => {
  for (const L of LESSONS) for (const d of L.drills) {
    if (d.t === 'order') { assert.ok(d.w.length >= 2); continue; }
    assert.ok(d.c.length >= 3, d.q);
    assert.equal(new Set(d.c).size, d.c.length, d.q);
    if (d.t === 'fill') assert.ok(d.q.includes('（　）'), d.q);
  }
  for (const r of REPLIES) assert.equal(new Set(r.c).size, r.c.length, r.q);
});

test('chinese: one syllable per character, valid pinyin', () => {
  for (const x of [...SYL, ...WORDS, ...SENTS]) {
    const chars = [...x.h].filter((c) => /\p{Script=Han}/u.test(c));
    assert.equal(chars.length, x.p.length, x.h);
    for (const s of x.p) assert.match(s, /^[a-zü]+[1-5]$/, x.h + ' ' + s);
  }
});

test('offline list covers every file', () => {
  const sw = fs.readFileSync(path.join(WEB, 'sw.js'), 'utf8');
  const listed = [...sw.matchAll(/'([^']+\.(?:js|css|html|png|webmanifest))'/g)].map((m) => m[1]);
  for (const f of listed) assert.ok(fs.existsSync(path.join(WEB, f)), 'missing ' + f);
  for (const dir of ['js', 'data', 'css']) for (const f of fs.readdirSync(path.join(WEB, dir)))
    assert.ok(listed.includes(`${dir}/${f}`), `sw.js does not cache ${dir}/${f}`);
});

test('particle listening finds real particles', async () => {
  const { particleItems } = await import('../web/js/jp.js');
  const items = particleItems();
  assert.ok(items.length >= 20, 'only ' + items.length);
  for (const { r, ci, p } of items) assert.ok(r.w[ci].length > p.length);
});

test('tone pairs: two syllables, no 3+3', async () => {
  const { PAIRS } = await import('../web/data/zh.js');
  for (const x of PAIRS) { assert.equal(x.p.length, 2, x.h); assert.notEqual(x.p.map((s) => s.slice(-1)).join(''), '33', x.h); }
});
