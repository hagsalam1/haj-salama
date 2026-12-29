/* Only deploy-manifest shell files are cached. Not accounts, data, uploads or reports.
   Uses safe update lifecycle (SKIP_WAITING message) so old and new assets are never mixed. */
const BASE = new URL(self.registration.scope);
const PREFIX = 'hsbi-shell:' + BASE.pathname + ':';
/* v371 (طلب صاحب المنصة): اسم الكاش مش مرتبط بإصدار الكود. تحديث المنصة
   ما يمسحش كاش البيانات — البيانات في IndexedDB بمفاتيح ثابتة أصلاً،
   والكاش ده للكود بس. الملفات بتتغير من ?v= في index.html. */
/* v466: رقم نسخة الشل — **لازم يساوي** `?v=` في index.html (فيه اختبار آلي بيتأكد).
   الملفات اللي عليها ?v= متخزنة بالرابط الكامل، فأي نشر جديد بيسيب نسخة قديمة
   جنب الجديدة، والتنظيف هنا بيعتمد على الرقم ده. */
const SHELL_V = '467';
const V_RE = /[?&]v=(\d+)/;
const CACHE = PREFIX + 'shell-v' + SHELL_V;
const INDEX = new URL('index.html', BASE).href;
/* v302 (طلب المالك 28/12): الشل بس اللي بيتكاش مقدمًا — كود المنصة والتصميم والخطوط.
   المكتبات (exceljs · xlsx · pdf-lib · jspdf · chart · sql-wasm · zod · fflate …)
   مابتنزلش في الخلفية خالص؛ بتتكاش أول مرة حد يستخدمها فعلًا (cache-on-demand)
   في معالج fetch تحت. السبب: 3.5MB كانت بتنافس الإقلاع على شبكة الموبايل. */
const SHELL_FILES = [
  'index.html', 'bundle.css', 'styles.css', 'hsx.min.css', 'hsx-followup.css', 'hsx-prices.css',
  'app-bundle.js', 'app-lazy.js', 'assistant-bundle.js', 'mod-reports.js', 'logo.jpg', 'manifest.webmanifest',
  'hsx7.min.js',
  /* v374: عامل البيانات وملفات التخزين والحساب — كود بس، مفيش بيانات في الكاش. */
  'flags.js', 'store.js', 'calc.js', 'migrate.js', 'store-cache.js', 'data-worker.js',
  /* الخطوط محتاجة عند أول رسم — بتفضل في الكاش المقدم. */
  'vendor/Cairo-Regular.woff2', 'vendor/Cairo-Bold.woff2'
];
/* أي ملف تحت vendor/ غير الخطوط = مكتبة: تتكاش عند أول استخدام بس. */
const LIB_PATH = /\/vendor\/(?!Cairo-)/;
const SHELL_PATHS = new Set(SHELL_FILES.map(p => new URL(p, BASE).pathname));

/* الملف الأساسي يتكاش قبل التفعيل. حزمة المساعد الاختيارية تتكاش في الخلفية. */
const CORE_FILES = ['index.html', 'bundle.css', 'styles.css', 'hsx.min.css', 'hsx-followup.css', 'hsx-prices.css', 'app-bundle.js', 'logo.jpg', 'manifest.webmanifest'];
self.addEventListener('install', event => {
  /* v348: النسخة الجديدة بتاخد المكان على طول — من غير ما تستنى رسالة من الصفحة.
     (الشرط اللي كان بيمنع التحديث إن الصفحة القديمة تفضل ماسكة الـSW القديم.) */
  try { self.skipWaiting(); } catch (eSW) { }
  event.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(CORE_FILES.map(p => new Request(new URL(p, BASE).href, { cache: 'reload', credentials: 'omit' })));
  })());
  /* الباقي في الخلفية: مش بيعطّل التفعيل، ولو فشل مش بيكسر حاجة. */
  event.waitUntil((async () => {
    const c = await caches.open(CACHE);
    const rest = SHELL_FILES.filter(p => CORE_FILES.indexOf(p) < 0);
    for (const p of rest) {
      try { await c.add(new Request(new URL(p, BASE).href, { cache: 'reload', credentials: 'omit' })); } catch (e) {}
    }
  })());
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    /* v348: أي كاش مش باسم النسخة الحالية بيتشال — مش بس اللي بنفس البادئة.
       ده اللي كان بيسيب نسخ قديمة متكاشة على جهاز صاحب المنصة. */
    /* بنمسح أي كاش مش بتاعنا بس (أسماء قديمة بنفس البادئة أو غيرها) —
       الكاش الحالي بيفضل زي ما هو. */
    for (const k of await caches.keys()) if (k !== CACHE && k.indexOf(PREFIX) === 0) await caches.delete(k);
    /* v466: نشيل نسخ ?v= القديمة — بس بعد ما نتأكد إن نسخة SHELL_V موجودة فعلاً. */
    try {
      const c = await caches.open(CACHE);
      const cur = await c.match(new URL('app-bundle.js?v=' + SHELL_V, BASE).href);
      if (cur) {
        for (const k of await c.keys()) {
          const mm = V_RE.exec(new URL(k.url).search || '');
          if (mm && mm[1] !== SHELL_V) { try { await c.delete(k); } catch (eDel) { } }
        }
      }
    } catch (eClean) { }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== BASE.origin) return;
  if (req.mode === 'navigate' || url.pathname === new URL(INDEX, BASE).pathname) {
    /* v365: التنقل بقى network-first — النسخة القديمة المتكاشة كانت بتفضل تظهر
       بعد كل نشر (الفوتر فضل v361 والكود v364). بنجيب من الشبكة الأول (TTFB صغير
       على الكاش) وبنحدّث الكاش، ولو الشبكة وقعت بنسلّم المتكاش. */
    /* v466: سباق بين الشبكة ومؤقت 2000 مللي. لو الشبكة اتأخرت أو وقعت، بنسلّم
       index.html من الكاش فورًا والتحديث بيكمل في الخلفية. */
    event.respondWith((async () => {
      const c = await caches.open(CACHE);
      const cached = await c.match(INDEX);
      const netP = fetch(req, { cache: 'no-cache' }).then(function (res) {
        if (res && res.ok) { try { c.put(INDEX, res.clone()); } catch (eP) { } }
        return res;
      });
      if (!cached) {
        try { return await netP; } catch (eNet0) { }
        return new Response('المنصة مش متاحة من غير اتصال لأن النسخة المحلية لسه ما اتحفظتش.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
      const timeout = new Promise(function (res) { setTimeout(function () { res('__timeout'); }, 2000); });
      let winner;
      try { winner = await Promise.race([netP.catch(function () { return '__fail'; }), timeout]); } catch (eR) { winner = '__fail'; }
      if (winner && winner !== '__timeout' && winner !== '__fail' && winner.ok) return winner;
      try { netP.catch(function () { }); } catch (eBG) { }
      return cached;
    })());
    return;
  }
  /* v302: المكتبات (vendor/) — الكاش أولًا ولو مش موجودة تنزّل مرة واحدة وتتكاش.
     مش بنعمل prefetch ولا إعادة تنزيل في كل فتحة. */
  if (LIB_PATH.test(url.pathname)) {
    event.respondWith((async () => {
      const c = await caches.open(CACHE);
      const hit = await c.match(req, { ignoreSearch: true });
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res && res.ok) c.put(req, res.clone());
        return res;
      } catch (e) {
        return new Response('', { status: 504 });
      }
    })());
    return;
  }
  /* v466: أي ملف عليه ?v= متخزن بنفس الرابط بالظبط — بيتخدم من الكاش على طول
     من غير أي طلب شبكة. الرقم اللي في الرابط هو اللي بيضمن إن النسخة الجديدة
     بتيجي برابط جديد (فمفيش خطر كود قديم). */
  const __vm = V_RE.exec(url.search || '');
  if (__vm) {
    event.respondWith((async () => {
      const c = await caches.open(CACHE);
      const hit = await c.match(req, { ignoreSearch: false });
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res && res.ok) { try { c.put(req, res.clone()); } catch (eP2) { } }
        return res;
      } catch (eNet2) {
        const any = await c.match(req, { ignoreSearch: true });
        if (any) return any;
        return new Response('', { status: 504 });
      }
    })());
    return;
  }
  /* ملفات الشل (js/css/html): الشبكة أولًا ولو فشلت الكاش — عشان أي إصلاح يوصل من أول فتحة.
     الصور تفضل من الكاش. */
  const isShell = SHELL_PATHS.has(url.pathname) || /\.(js|css|html|json)$/i.test(url.pathname);
  const isImage = /\.(png|jpg|jpeg|webp|svg|ico)$/i.test(url.pathname);
  if (isShell && !isImage) {
    event.respondWith((async () => {
      try {
        const res = await fetch(req, { cache: 'no-cache' });
        if (res && res.ok) { const c = await caches.open(CACHE); c.put(req, res.clone()); return res; }
        throw 0;
      } catch (e) {
        const hit = await (await caches.open(CACHE)).match(req, { ignoreSearch: true });
        if (hit) return hit;
        return new Response('', { status: 504 });
      }
    })());
    return;
  }
  if (SHELL_PATHS.has(url.pathname)) {
    event.respondWith((async () => (await (await caches.open(CACHE)).match(req, { ignoreSearch: true })) || fetch(req))());
  }
});
