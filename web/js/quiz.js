// One quiz runner for every exercise.  Item types:
//  choice : { prompt, lang?, th?, choices:[html], answer, explain? }
//  order  : { prompt, words:[html] (right order), lang }
//  pinyin : { expected:['ni3','hao3'], show?, reveal }
//  tone   : { answer: 1..4, reveal }
// Any item may have speak:{text,lang} (+ listen:true = audio only until answered), kind (small label), reveal (shown after).
import { h, sayBtn, shuffle } from './ui.js';
import { speak } from './speech.js';
import { logAnswer, setBest } from './store.js';
import { check, toMarks, toneOf } from './pinyin.js';

const TONES = [[1, 'ā', 'เสียงสูงคงที่ ─'], [2, 'á', 'เสียงขึ้น ／'], [3, 'ǎ', 'ลงแล้วขึ้น ∨'], [4, 'à', 'เสียงตกแรง ＼']];

export function coloredPinyin(syls, bad = []) {
  return syls.map((s, i) => `<span class="t${toneOf(s)}${bad[i] ? ' wrongsyl' : ''}">${toMarks(s)}</span>`).join(' ');
}

export function runQuiz(el, items, opts = {}) {
  let i = 0, right = 0;
  const wrong = [];
  show();

  function show() {
    el.innerHTML = '';
    if (i >= items.length) return finish();
    const it = items[i];
    el.append(h('div', { class: 'bar' }, h('i', { style: `width:${(i / items.length) * 100}%` })));
    const card = h('div', { class: 'card' });
    el.append(card);
    if (it.kind) card.append(h('div', { class: 'q-kind' }, `${i + 1}/${items.length} · ${it.kind}`));
    if (it.speak) {
      card.append(h('div', { class: 'q-listen' }, sayBtn(it.speak.text, it.speak.lang, { lg: true }), sayBtn(it.speak.text, it.speak.lang, { slow: true })));
      setTimeout(() => speak(it.speak.text, it.speak.lang), 250);
    }
    if (it.prompt && !it.listen) card.append(h('div', { class: 'q-prompt' + (it.th ? ' th' : ''), lang: it.lang || null, html: it.prompt }));
    if (it.show) card.append(h('div', { html: it.show, style: 'text-align:center' }));
    const fbBox = h('div');
    const done = (ok, html) => {
      if (ok) right++; else wrong.push(it);
      logAnswer(ok);
      if (opts.onAnswer) opts.onAnswer(it, ok);
      const fb = h('div', { class: 'fb ' + (ok ? 'ok' : 'bad') },
        h('b', {}, ok ? 'ถูกต้อง 🎉' : 'ยังไม่ถูก'),
        html ? h('div', { html }) : null,
        it.reveal ? h('div', { html: it.reveal, style: 'margin-top:6px' }) : null,
        it.explain ? h('div', { class: 'small muted', html: it.explain, style: 'margin-top:6px' }) : null,
        it.after ? h('div', { style: 'display:flex;gap:10px;align-items:center;margin-top:8px' }, sayBtn(it.after.text, it.after.lang), h('span', { class: 'small muted' }, 'ฟังประโยคเต็ม')) : null);
      const next = h('button', { class: 'btn primary block', style: 'margin-top:14px', onclick: () => { i++; show(); window.scrollTo(0, 0); } },
        i + 1 < items.length ? 'ต่อไป' : 'ดูผล');
      fbBox.append(fb, next);
      next.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };
    card.append(TYPES[it.type](it, done));
    card.append(fbBox);
  }

  function finish() {
    const pct = Math.round((right / items.length) * 100);
    if (opts.key) setBest(opts.key, pct);
    const msg = pct === 100 ? 'เยี่ยมมาก! ถูกทุกข้อ' : pct >= 80 ? 'เก่งมาก!' : pct >= 50 ? 'ดีแล้ว ลองอีกรอบจะดีขึ้น' : 'ไม่เป็นไร ทวนอีกนิดแล้วลองใหม่';
    el.append(h('div', { class: 'card score' },
      h('div', { class: 'pct' }, `${pct}%`),
      h('p', {}, `ถูก ${right} จาก ${items.length} ข้อ`), h('p', { class: 'muted' }, msg),
      h('div', { class: 'btn-row' },
        wrong.length ? h('button', { class: 'btn', onclick: () => runQuiz(el, shuffle(wrong), { ...opts, key: null }) }, `ทำข้อที่ผิดอีกรอบ (${wrong.length})`) : null,
        h('button', { class: 'btn primary', onclick: () => (opts.again ? opts.again() : runQuiz(el, shuffle(items), opts)) }, 'ทำใหม่'))));
    if (opts.onDone) opts.onDone(pct);
  }
}

const TYPES = {
  choice(it, done) {
    const order = shuffle(it.choices.map((c, k) => k));
    const box = h('div', { class: 'choices' });
    const btns = order.map((k) => h('button', { class: 'choice', lang: it.choiceLang || null, html: it.choices[k],
      onclick: () => {
        btns.forEach((b) => (b.disabled = true));
        const ok = k === it.answer;
        btns[order.indexOf(it.answer)].classList.add('ok');
        if (!ok) btns[order.indexOf(k)].classList.add('bad');
        done(ok, it.listen && it.prompt ? `<div class="q-prompt" lang="${it.lang || ''}" style="font-size:19px;margin:6px 0 0">${it.prompt}</div>` : '');
      } }));
    box.append(...btns);
    return box;
  },

  order(it, done) {
    const wrap = h('div');
    const ans = h('div', { class: 'chips answer', lang: it.lang });
    const pool = h('div', { class: 'chips', lang: it.lang });
    const picked = [];
    const chips = shuffle(it.words.map((w, k) => ({ w, k })));
    const render = () => {
      ans.innerHTML = ''; pool.innerHTML = '';
      picked.forEach((c, n) => ans.append(h('button', { class: 'chip', html: c.w, onclick: () => { if (!locked) { picked.splice(n, 1); render(); } } })));
      chips.filter((c) => !picked.includes(c)).forEach((c) => pool.append(h('button', { class: 'chip', html: c.w, onclick: () => { if (!locked) { picked.push(c); render(); } } })));
      okBtn.disabled = picked.length !== chips.length;
    };
    let locked = false;
    const okBtn = h('button', { class: 'btn primary block', style: 'margin-top:12px', onclick: () => {
      locked = true; okBtn.remove();
      const ok = picked.map((c) => c.w).join('') === it.words.join('');
      done(ok, ok ? '' : `<div class="q-prompt" lang="${it.lang}" style="font-size:19px;margin:6px 0 0">${it.words.join(' ')}</div>`);
    } }, 'ตรวจคำตอบ');
    wrap.append(h('div', { class: 'small muted' }, 'แตะคำเรียงให้เป็นประโยค (แตะอีกครั้งเพื่อเอาออก)'), ans, pool, okBtn);
    render();
    return wrap;
  },

  pinyin(it, done) {
    const inp = h('input', { class: 'pin-in', placeholder: 'พิมพ์พินอิน เช่น ni3 hao3', autocapitalize: 'off', autocorrect: 'off', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done' });
    const add = (s) => { inp.value += s; inp.focus(); };
    const keys = h('div', { class: 'keys' }, ...['1', '2', '3', '4', 'ü', '␣'].map((k) => h('button', { onclick: () => add(k === '␣' ? ' ' : k) }, k)));
    const go = h('button', { class: 'btn primary block', style: 'margin-top:12px' }, 'ตรวจคำตอบ');
    const submit = () => {
      if (!inp.value.trim()) { inp.focus(); return; }
      inp.disabled = true; go.remove(); keys.remove();
      const r = check(inp.value, it.expected);
      const why = r.ok ? '' : !r.spelling ? 'สะกดไม่ตรง' : `วรรณยุกต์ผิดที่พยางค์ที่ขีดเส้นใต้`;
      const line = !r.ok && r.spelling ? `<div class="py" style="margin-top:6px">${coloredPinyin(it.expected, r.tones.map((t) => !t))}</div>` : '';
      done(r.ok, line + (why ? `<div class="small">${why}</div>` : ''));
    };
    go.onclick = submit;
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    setTimeout(() => inp.focus(), 50);
    return h('div', {}, inp, keys, go);
  },

  tone(it, done) {
    const box = h('div', { class: 'tones' });
    const btns = TONES.map(([n, m, name]) => h('button', { onclick: () => {
      btns.forEach((b) => (b.disabled = true));
      btns[it.answer - 1].classList.add('ok');
      if (n !== it.answer) btns[n - 1].classList.add('bad');
      done(n === it.answer, '');
    } }, h('b', { class: 't' + n }, m), h('span', {}, `เสียง ${n} · ${name}`)));
    box.append(...btns);
    return box;
  },
};
