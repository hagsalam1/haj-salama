/* preview4 اتشال: أي تنقل على /preview4/ يتحول على preview3 من أول فتحة
   (الحارس على الـscope — أي تشغيل تاني للـSW ما بيتحوّلش) */
self.addEventListener('fetch', function (event) {
  try {
    var req = event.request;
    if (req && req.mode === 'navigate' && self.registration.scope.indexOf('/preview4/') >= 0) {
      event.respondWith(Response.redirect(new URL('../preview3/', self.registration.scope).href, 302));
    }
  } catch (e) {}
});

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
const SHELL_V = '822';
/* v490 (ملاحظة النشر): الرقم لوحده مش كفاية — أكتر من حزمة بتطلع بنفس الرقم،
   فاسم الكاش يفضل زي ما هو والأصول القديمة تفضل. بقى اسم الكاش فيه بصمة بناء
   (BUILD_TAG) بتتحسب من الملفات نفسها وقت البناء، وأي تغيير في أي ملف = اسم كاش
   جديد = تثبيت جديد + مسح القديم. البوابة (version-gate) بترفض أي حزمة البصمة
   فيها مش مطابقة للملفات. */
const BUILD_TAG = '6a6253571d';
const V_RE = /[?&]v=(\d+)/;
const CACHE = PREFIX + 'shell-v' + SHELL_V + '-' + BUILD_TAG;
const INDEX = new URL('index.html', BASE).href;
/* v469: index.html بيتخزن بمفتاح فيه رقم الإصدار (?v=) عشان مايتلخبطش مع أقدم،
   ومش بيتسلّم من الكاش غير لو كل الأصول اللي بيشير ليها موجودة في الكاش
   بنفس الرقم — شل قديم + أصول جديدة = تطبيق مكسور. */
const INDEX_V = new URL('index.html?v=' + SHELL_V, BASE).href;
/* v473: مسارات الملفات اللي اتكاشت برابط ?v= — مشترك بين مرحلتي التثبيت. */
const refPaths = new Set();
/* v470: الملفات الحرجة بس هي اللي بتتحقق. أصل كسول (assistant-bundle · app-lazy)
   بيتحمّل عند أول استخدام، فلو شرطناه كان أي مندوب ما فتحش المساعد
   مايشوفش الشل من الكاش خالص — والتسريع يتلغي عند أغلب الناس. */
const CRITICAL_REFS = ['app-bundle.js', 'bundle.css', 'hsx7.min.js'];
async function cachedIndexComplete(c) {
  try {
    const hit = await c.match(INDEX_V, { ignoreSearch: false });
    if (!hit) return null;
    let html = '';
    try { html = await hit.clone().text(); } catch (eT) { return null; }
    if (!html) return null;
    const re = /(?:src|href)\s*=\s*["']([^"']+\.(?:js|css)(?:\?[^"']*)?)["']/g;
    const refs = [];
    let m;
    while ((m = re.exec(html))) refs.push(m[1]);
    const need = refs.filter(function (raw) {
      return CRITICAL_REFS.some(function (f) { return new URL(raw, BASE).pathname.endsWith('/' + f); });
    });
    if (!need.length) return null;   /* مفيش أصول حرجة في الصفحة = مش شل معروف */
    for (const raw of need) {
      let u; try { u = new URL(raw, BASE); } catch (eU) { return null; }
      if (u.origin !== BASE.origin) continue;
      const got = (await c.match(shellKey(u), { ignoreSearch: false })) || (await c.match(u.href, { ignoreSearch: false }));
      if (!got) return null;   /* أصل حرج مش موجود بنفس الرقم = مانسلّمهاش من الكاش */
    }
    return hit;
  } catch (eC) { return null; }
}
/* v302 (طلب المالك 28/12): الشل بس اللي بيتكاش مقدمًا — كود المنصة والتصميم والخطوط.
   المكتبات (exceljs · xlsx · pdf-lib · jspdf · chart · sql-wasm · zod · fflate …)
   مابتنزلش في الخلفية خالص؛ بتتكاش أول مرة حد يستخدمها فعلًا (cache-on-demand)
   في معالج fetch تحت. السبب: 3.5MB كانت بتنافس الإقلاع على شبكة الموبايل. */
const SHELL_FILES = [
  'index.html', 'bundle.css', 'styles.css', 'hsx.min.css', 'hsx-followup.css', 'hsx-prices.css',
  'app-bundle.js', 'logo.jpg', 'manifest.webmanifest',
  'hsx7.min.js',
  /* v639 (طلب المراجع 31/12): موديول الطباعة كان بيتحمّل في الخلفية بعد الإقلاع
     ومالوش وجود في الكاش، فأوفلاين كان زر الطباعة بيموت (window.print = 0 مرة). */
  'hsx-print.min.js',
  /* v374: عامل البيانات وملفات التخزين والحساب — كود بس، مفيش بيانات في الكاش. */
  'flags.js', 'store.js', 'calc.js', 'migrate.js', 'store-cache.js', 'data-worker.js',
  /* الخطوط محتاجة عند أول رسم — بتفضل في الكاش المقدم. */
  'vendor/Cairo-Regular.woff2', 'vendor/Cairo-Bold.woff2'
];
/* أي ملف تحت vendor/ غير الخطوط = مكتبة: تتكاش عند أول استخدام بس. */
const LIB_PATH = /\/vendor\/(?!Cairo-)/;
/* v577: الخفيفة (papaparse · jspdf · fflate) بتتكاش في الخلفية — تصدير أوفلاين من أول مرة.
   التقيلة (exceljs · pdf-lib · html2canvas) عند أول استخدام، ومفيش نت = رسالة عربية. */
const VENDOR_LIGHT = ['vendor/papaparse.min.js', 'vendor/jspdf.umd.min.js', 'vendor/fflate.min.js', 'vendor/tafqeet.min.js'];
const SHELL_PATHS = new Set(SHELL_FILES.map(p => new URL(p, BASE).pathname));
/* v576: مفتاح كاش واحد = pathname + ?v (الرابط فيه &b= كان بيعمل نسخة تانية). */
const shellKey = (u) => {
  const m = String(u.search || '').match(/[?&]v=(\d+)/);
  return new Request(u.origin + u.pathname + '?v=' + (m ? m[1] : SHELL_V), { method: 'GET' });
};

/* الملف الأساسي يتكاش قبل التفعيل. حزمة المساعد الاختيارية تتكاش في الخلفية. */
const CORE_FILES = ['index.html', 'bundle.css', 'styles.css', 'hsx.min.css', 'hsx-followup.css', 'hsx-prices.css', 'app-bundle.js', 'logo.jpg', 'manifest.webmanifest'];
self.addEventListener('install', event => {
  /* v703 (طلب المالك 31/12): النسخة الجديدة تاخد مكان القديمة فورًا. */
  try { self.skipWaiting(); } catch (eSK) { }

  /* v491 (مراجعة): ممنوع skipWaiting هنا. الـSW الجديد كان بياخد الصفحة وهي شغالة،
     فصفحة مبنية على نسخة قديمة تطلب أصل من النسخة الجديدة في نص الشغل (وعامل
     البيانات/الحساب بروتوكولهم بيتغير). التبديل بقى على رسالة SKIP_WAITING من
     الصفحة بس، والصفحة بتعمل reload واحد بعدها. */
  event.waitUntil((async () => {
    const c = await caches.open(CACHE);
    /* v470/v473: كل ملف عليه ?v= في index.html بيتكاش بنفس الرابط (حتى الكسول:
       assistant-bundle · app-lazy). v473: الملف اللي ليه رابط بالإصدار مش بيتخزن
       كمان من غير إصدار — كان بيخزّن نسختين من نفس الملف. */
    try {
      await c.add(new Request(INDEX, { cache: 'reload', credentials: 'omit' }));
      const idx = await c.match(INDEX);
      try { await c.delete(INDEX); } catch (eDI) { }
      if (idx) {
        await c.put(INDEX_V, idx.clone());
        const html = await idx.text();
        const re = /["']([^"'?]+\.(?:js|css))\?v=(\d+)/g;
        let m;
        while ((m = re.exec(html))) {
          if (m[2] !== SHELL_V) continue;
          const u = new URL(m[1] + '?v=' + m[2], BASE);
          if (u.origin !== BASE.origin || u.pathname.endsWith('/sw.js')) continue;
          refPaths.add(u.pathname);
          try { await c.add(new Request(u.href, { credentials: 'omit' })); } catch (eV2) { }
          try {
            const got = await c.match(u.href, { ignoreSearch: false });
            if (got) { await c.put(shellKey(u), got.clone()); if (u.search.indexOf('&b=') >= 0) await c.delete(u.href); }
          } catch (eV3) { }
        }
      }
    } catch (eV) { }
    const restCore = CORE_FILES.filter(function (p) {
      if (p === 'index.html') return false;
      try { return !refPaths.has(new URL(p, BASE).pathname); } catch (eP) { return true; }
    });
    for (const p of restCore) {
      const u = new URL(p, BASE);
      try {
        const res = await fetch(u.href, { cache: 'reload', credentials: 'omit' });
        if (res && res.ok) await c.put(shellKey(u), res);
      } catch (eRC) { }
    }
  })());
  /* الباقي في الخلفية: مش بيعطّل التفعيل، ولو فشل مش بيكسر حاجة. */
  event.waitUntil((async () => {
    const c = await caches.open(CACHE);
    const rest = SHELL_FILES.filter(function (p) {
      if (p === 'index.html' || CORE_FILES.indexOf(p) >= 0) return false;
      try { return !refPaths.has(new URL(p, BASE).pathname); } catch (eP) { return true; }
    }).concat(VENDOR_LIGHT);
    for (const p of rest) {
      const u = new URL(p, BASE);
      try {
        const res = await fetch(u.href, { cache: 'reload', credentials: 'omit' });
        if (res && res.ok) await c.put(shellKey(u), res);
      } catch (e) {}
    }
  })());
});

self.addEventListener('message', event => {
  /* v714 (CodeQL missing-origin-check): بنرفض أي رسالة من أوريجين مش بتاعنا */
  try {
    var __own = new URL(self.registration.scope).origin;
    if (event.origin && event.origin !== 'null' && event.origin !== __own) return;
  } catch (eOrg) { }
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
    /* v721 (حلقة التحديث 31/12): كان بيمسح كاشات البادئة بس — كاشات بأسماء تانية كانت
       بتفضل وتخدم كود قديم. بقى بيمسح **كل** كاش مش كاش البيلد الحالي. */
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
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
    /* v490 (شكوى «نسخة قديمة شغالة»): نبلّغ كل الصفحات المفتوحة إن نسخة جديدة
       اشتغلت، والصفحة تعمل reload مرة واحدة لو نسختها أقدم. */
    try {
      const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const cl of list) { try { cl.postMessage({ type: 'HSX_SW_ACTIVATED', v: 'v' + SHELL_V }); } catch (eMsg) { } }
    } catch (eAll) { }
  })());
});

/* v479 — رؤوس حماية على مستند الصفحة (GitHub Pages مش بيسمح برؤوس مخصصة،
   فالـSW هو المكان الوحيد اللي يقدر يضيفها). frame-ancestors مش بيتفعّل من
   <meta>، فأي محاولة تأطير للمنصة بتترفض. */
const HARDEN_HEADERS = {
  'Content-Security-Policy': "frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'geolocation=(), microphone=(), camera=(), payment=(), usb=()'
};
async function fa(res) {
  try {
    if (!res || res.type === 'opaque') return res;
    const body = await res.arrayBuffer();
    const h = new Headers(res.headers);
    for (const k in HARDEN_HEADERS) h.set(k, HARDEN_HEADERS[k]);
    return new Response(body, { status: res.status, statusText: res.statusText, headers: h });
  } catch (e) { return res; }
}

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
      const netP = fetch(req, { cache: 'no-cache' }).then(function (res) {
        if (res && res.ok) { try { c.put(INDEX_V, res.clone()); } catch (eP) { } }
        return res;
      }).catch(function () { return '__fail'; });
      /* v469: من الكاش بس لو النسخة اللي في الكاش كاملة (كل أصولها موجودة بنفس الرقم). */
      const cachedOk = await cachedIndexComplete(c);
      /* v721 (حلقة التحديث 31/12): الصفحة كانت بتتسلّم من الكاش الأول لما تكون «كاملة»،
         فالـSW القديم يفضل يخدم index.html قديم للأبد والحارس بيعيد التحميل في حلقة.
         بقى الشبكة الأول بمهلة 1500ms، والكاش بديل بس لو الشبكة فشلت أو اتأخرت. */
      const raced = await Promise.race([
        netP,
        new Promise(function (r) { setTimeout(function () { r('__slow'); }, 1500); })
      ]);
      if (raced && raced !== '__fail' && raced !== '__slow' && raced.ok) {
        /* v721 (البلوكر 31/12): مفيش SW يخدم صفحة مش بتاعته. لو الصفحة الجاية من
           الشبكة بيلد مختلف عن البيلد اللي الـSW ده متبني عليه، الـSW يشيل نفسه
           والصفحة تجيب كل حاجة من الشبكة — بدل حلقة تحديث مابتنتهيش. */
        try {
          const cl = raced.clone();
          const txt = await cl.text();
          const mm = txt.match(/<meta name="hsx-build" content="([0-9a-f]+)"/);
          if (mm && mm[1] && mm[1] !== BUILD_TAG) { try { await self.registration.unregister(); } catch (eU) { } }
        } catch (eChk) { }
        try { event.waitUntil(netP.then(function () { })); } catch (eBG) { }
        return fa(raced);
      }
      if (cachedOk) {
        try { event.waitUntil(netP.then(function () { })); } catch (eBG2) { }
        return fa(cachedOk);
      }
      const net = (raced === '__slow') ? await netP : raced;
      if (net && net !== '__fail' && net !== '__slow' && net.ok) return fa(net);
      const anyOld = (await c.match(INDEX, { ignoreSearch: true })) || (await c.match(INDEX_V, { ignoreSearch: false }));
      if (anyOld) return fa(anyOld);   /* آخر حل: نسخة قديمة أحسن من شاشة بيضا */
      return new Response('المنصة مش متاحة من غير اتصال لأن النسخة المحلية لسه ما اتحفظتش.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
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
        /* v577: أوفلاين ومش متخزنة — 503 صريح، والصفحة بتطلّع رسالة عربية. */
        return new Response('', { status: 503, statusText: 'HSX_LIB_OFFLINE', headers: { 'X-HSX-Needs-Net': '1', 'Content-Type': 'text/plain; charset=utf-8' } });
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
      const key = shellKey(url);
      const hit = (await c.match(key, { ignoreSearch: false })) || (await c.match(req, { ignoreSearch: true }));
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res && res.ok) { try { c.put(key, res.clone()); } catch (eP2) { } }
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
  /* v497 (طلب صاحب المنصة 30/12: «ما يكبرش مع كل تحديث»): نفس الملف كان بيتخزن
     بأكتر من رابط (بدون ?v · ?v=490 · ?v=490&b=BUILD) فالكاش بيتضاعف. المفتاح بقى
     موحّد: pathname + ?v فقط، واسم الكاش نفسه فيه بصمة البناء. */
  const isImage = /\.(png|jpg|jpeg|webp|svg|ico)$/i.test(url.pathname);
  if (isShell && !isImage) {
    event.respondWith((async () => {
      try {
        const res = await fetch(req, { cache: 'no-cache' });
        if (res && res.ok) { const c = await caches.open(CACHE); c.put(shellKey(url), res.clone()); return res; }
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


/* preview4 اتشال: امسح كاشات preview4 القديمة بس (كاش preview3 ما يتلمسش) وبعدها الغِ التسجيل */
self.addEventListener('activate', function (event) {
  event.waitUntil((async function () {
    try {
      var keys = await caches.keys();
      var doomed = keys.filter(function (k) {
        return k.indexOf('hsbi-shell:') === 0 && k.indexOf('/preview3/') < 0;
      });
      await Promise.all(doomed.map(function (k) { return caches.delete(k); }));
    } catch (e) {}
    try { await self.registration.unregister(); } catch (e) {}
  })());
});
