/* 오프라인 실행. VERSION은 tools/release.mjs가 파일 내용으로 자동 계산한다. 직접 고치지 말 것. */
const VERSION = '1697397b52';
const PREFIX = 'screen-putting-';
const FILES = ['./', 'style.css', 'js/calc.js', 'js/store.js', 'js/mat.js', 'js/app.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-180.png'];

self.addEventListener('install', e => e.waitUntil(
  caches.open(PREFIX + VERSION)
    .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting())));

self.addEventListener('activate', e => e.waitUntil(
  caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== PREFIX + VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(PREFIX + VERSION).then(async c =>
    (await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })) || fetch(e.request)));
});
