/* مفتاح إيقاف لنسخة preview4 القديمة: يمسح الكاش القديم ويلغي التسجيل */
var KEEP = 'hsbi-shell:shell-v875-5d93c9d2a7';

self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil((async function () {
    try {
      var keys = await caches.keys();
      var doomed = keys.filter(function (k) {
        return k.indexOf('hsbi-shell:') === 0 && k !== KEEP;
      });
      await Promise.all(doomed.map(function (k) { return caches.delete(k); }));
    } catch (e) {}
    try { await self.registration.unregister(); } catch (e) {}
  })());
});
