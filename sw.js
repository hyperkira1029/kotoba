// Offline: keep every file of the app on the phone.  Bump VERSION on every release (tools/check.mjs checks FILES).
const VERSION = 'kotoba-0.2.0';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/store.js', 'js/speech.js', 'js/ui.js', 'js/quiz.js', 'js/pinyin.js', 'js/furigana.js', 'js/srs.js',
  'js/jp.js', 'js/zh.js', 'js/stats.js', 'js/today.js',
  'data/jp-lessons.js', 'data/jp-lessons-2.js', 'data/jp-kanji.js', 'data/jp-reading.js', 'data/jp-listen.js', 'data/zh.js',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/favicon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// cache first (works with no internet); fall back to the network for anything new
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request)));
});
