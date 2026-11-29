// Offline support. Bump VERSION whenever app files change so phones fetch the new build.
const VERSION = 'forge-v10';
const FILES = [
  './', 'index.html', 'manifest.json', 'css/app.css',
  'js/app.js', 'js/cloud.js', 'js/vendor/supabase.js', 'js/store.js', 'js/calc.js', 'js/data.js', 'js/ui.js',
  'js/views/today.js', 'js/views/train.js', 'js/views/workout.js', 'js/views/food.js', 'js/views/friends.js', 'js/views/me.js', 'js/views/feed.js', 'js/views/rank.js', 'js/views/challenges.js', 'js/views/profile.js', 'js/views/targets.js', 'js/views/calendar.js', 'js/pics.js', 'js/exinfo.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});
// App files: use the network when online so updates arrive, fall back to the saved copy offline.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) caches.open(VERSION).then((c) => c.put(e.request, res.clone()));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});
