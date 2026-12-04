// Kotoba — router, theme, offline worker.
import { load, save, db } from './store.js';
import * as jp from './jp.js';
import * as zh from './zh.js';
import * as stats from './stats.js';
import * as today from './today.js';

export const VERSION = '0.2.0';
load();

// ---- theme ----
export function applyTheme() {
  let t = db().theme;
  if (t === 'auto') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = t;
  document.querySelectorAll('meta[name=theme-color]').forEach((m) => m.setAttribute('content', t === 'dark' ? '#141414' : '#F6F5F2'));
}
document.getElementById('theme').onclick = () => {
  db().theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  save(); applyTheme();
};
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
applyTheme();

// ---- router ----  each screen: fn(main, ...params) -> { title, back }
const ROUTES = [
  [/^\/jp$/, jp.home], [/^\/jp\/lesson\/(\d+)$/, jp.lesson], [/^\/jp\/lesson\/(\d+)\/quiz$/, jp.lessonQuiz],
  [/^\/today$/, today.page],
  [/^\/jp\/vocab$/, jp.vocab], [/^\/jp\/vocab\/study$/, jp.vocabStudy], [/^\/jp\/vocab\/quiz$/, jp.vocabQuiz],
  [/^\/jp\/kanji$/, jp.kanji], [/^\/jp\/kanji\/study$/, jp.kanjiStudy], [/^\/jp\/kanji\/quiz$/, jp.kanjiQuiz],
  [/^\/jp\/read$/, jp.read], [/^\/jp\/listen$/, jp.listen], [/^\/jp\/listen\/(\w+)$/, jp.listenQuiz],
  [/^\/zh$/, zh.home], [/^\/zh\/guide$/, zh.guide], [/^\/zh\/list$/, zh.list], [/^\/zh\/(\w+)$/, zh.drill],
  [/^\/stats$/, stats.page],
];

function route() {
  const path = (location.hash.replace(/^#/, '') || '/jp').replace(/\/$/, '') || '/jp';
  const main = document.getElementById('view');
  main.innerHTML = '';
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  let info = null;
  for (const [re, fn] of ROUTES) { const m = re.exec(path); if (m) { info = fn(main, ...m.slice(1)); break; } }
  if (!info) { location.replace('#/jp'); return; }
  document.getElementById('title').textContent = info.title;
  const back = document.getElementById('back');
  back.hidden = !info.back;
  back.onclick = () => { location.hash = info.back; };
  const tab = path === '/today' ? 'jp' : path.split('/')[1];
  document.querySelectorAll('.tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === tab));
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
route();

// ---- offline: cache every file (only on https or localhost) ----
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  const hadOld = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  // a new version was installed: reload once so the new files are used
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadOld) location.reload(); });
}
