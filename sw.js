// 바탕화면 앱용. 인터넷이 되면 항상 새 파일을 받고, 안 될 때만 마지막에 받은 파일을 보여 준다.
// 이 앱의 파일만 다루고 로그인·자료 통신은 건드리지 않는다.
const CACHE = 'home:' + self.registration.scope;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/__/')) return;
  const key = u.origin + u.pathname;
  e.respondWith(fetch(e.request).then(r => {
    if (r.status === 200) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(key, copy))); }
    return r;
  }).catch(async () => (await (await caches.open(CACHE)).match(key)) || Response.error()));
});
