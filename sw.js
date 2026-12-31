/* 도라꾸 디아2 툴킷 서비스워커 — 네트워크 우선(HTML·prices.json·traderie_prices.json) + 오프라인 캐시 (v11.2 · 파티모집 20분 만료) */
const CACHE = 'dorakku-d2r-v11-2';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './prices.json',
  './traderie_prices.json',
  './favicon.svg',
  './icon-192.png',
  './icon-512.png'
];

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
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function putInCache(req, res) {
  if (!res || !res.ok) return;
  const copy = res.clone();
  caches.open(CACHE).then((cache) => cache.put(req, copy));
}

// 네트워크 우선: 항상 서버에서 먼저 받고, 성공하면 캐시에 덮어쓴 뒤 돌려줌. 실패(오프라인)하면 캐시 폴백.
function networkFirst(req, fallbackKey) {
  return fetch(req, { cache: 'no-store' })
    .then((res) => {
      if (res && res.ok) {
        putInCache(req, res);
        if (fallbackKey) putInCache(fallbackKey, res.clone());
      }
      return res;
    })
    .catch(() =>
      caches.match(req, { ignoreSearch: true })
        .then((hit) => hit || (fallbackKey ? caches.match(fallbackKey, { ignoreSearch: true }) : null))
        .then((hit) => {
          if (hit) return hit;
          if (fallbackKey === './index.html') {
            return new Response('<!doctype html><meta charset="utf-8"><title>도라꾸 디아2 툴킷</title><p style="font-family:sans-serif;padding:24px">오프라인 상태예요. 인터넷에 연결되면 최신 도라꾸 디아2 툴킷을 불러옵니다.</p>', { status: 504, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
          }
          return new Response('{}', { status: 504, statusText: 'offline', headers: { 'Content-Type': 'application/json' } });
        })
    );
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return; // 외부(giscus·광고 등) 요청은 손대지 않음

  // prices.json · traderie_prices.json 은 항상 네트워크 우선 → 서버 파일이 갱신되면 새로고침만으로 최신 시세
  if (url.pathname.endsWith('/prices.json') || url.pathname.endsWith('/traderie_prices.json')) {
    event.respondWith(networkFirst(req));
    return;
  }

  // 페이지 이동(내비게이션)과 index.html 도 네트워크 우선 → 새 버전이 새로고침 한 번에 반영
  const isNavigation = req.mode === 'navigate';
  const isIndex = url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
  if (isNavigation || isIndex) {
    event.respondWith(networkFirst(req, './index.html'));
    return;
  }

  // 나머지 정적 자산(아이콘·manifest·robots 등)은 캐시 먼저 → 없으면 네트워크
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req)
        .then((res) => {
          if (res && res.ok && res.type === 'basic') putInCache(req, res);
          return res;
        })
        .catch(() => new Response('', { status: 504, statusText: 'offline' }));
    })
  );
});
