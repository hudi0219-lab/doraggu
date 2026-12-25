/* 버스 기사 근무 달력 서비스워커 — /bus/ 독립 캐시 (v1) */
const CACHE = 'bus-shift-v1';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './favicon.svg',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png'
];
const SCOPE_PATH = new URL(self.registration.scope).pathname;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        // bus/ 캐시(bus-shift-*)만 정리 — 루트 도라꾸 툴킷 캐시는 건드리지 않음
        keys
          .filter((k) => k.indexOf('bus-shift-') === 0 && k !== CACHE)
          .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return; // 외부 요청은 손대지 않음
  if (url.pathname.indexOf(SCOPE_PATH) !== 0) return; // /bus/ 밖(루트 툴킷)은 손대지 않음

  event.respondWith(
    caches.open(CACHE)
      .then((cache) => cache.match(req, { ignoreSearch: true }))
      .then((hit) => {
        if (hit) return hit;
        return fetch(req)
          .then((res) => {
            if (res && res.ok && res.type === 'basic') {
              const copy = res.clone();
              caches.open(CACHE).then((cache) => cache.put(req, copy));
            }
            return res;
          })
          .catch(() =>
            caches.open(CACHE)
              .then((cache) => cache.match('./index.html'))
              .then((fallback) => {
                if (req.mode === 'navigate' && fallback) return fallback;
                return new Response('', { status: 504, statusText: 'offline' });
              })
          );
      })
  );
});
