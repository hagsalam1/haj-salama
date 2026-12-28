/* قاتل كاش (kill switch) — 28/12: الرجوع للتطبيق القديم.
   الغرض: أي service worker قديم مسجّل على المندوبين يتشال، وكاش المنصة الجديدة يتمسح،
   والصفحة تروح للشبكة على طول بدل ما تخدم نسخة قديمة من الكاش.
   مفيش أي ملف بيتكاش هنا — الصفحة نفسها بتتخدم من الشبكة. */
self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil((async function () {
    try {
      const keys = await caches.keys();
      await Promise.all(keys
        .filter(function (k) { return /hsbi-shell|his-p2|workbox|haj-salama/i.test(k); })
        .map(function (k) { return caches.delete(k); }));
    } catch (e) { /* الكاش مش متاح — مش مشكلة */ }
    try { await self.registration.unregister(); } catch (e) { /* مسجّل بالفعل مش شغال */ }
    try { await self.clients.claim(); } catch (e) { /* مفيش عملاء */ }
  })());
});

/* مفيش اعتراض على أي طلب: كل حاجة تروح للشبكة. */
self.addEventListener('fetch', function () {});
