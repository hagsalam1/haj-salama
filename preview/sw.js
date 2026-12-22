/* Only deploy-manifest shell files are cached. Not accounts, data, uploads or reports. */
const BASE = new URL(self.registration.scope);
const PREFIX = 'hsbi-shell:' + BASE.pathname + ':';
const CACHE = PREFIX + 'haj-salama-his-v2-20261222-1035';
const INDEX = new URL('index.html', BASE).href;
const SHELL_FILES = [
  'index.html', 'styles.css', 'app.js', 'core.js',
  'hsai-permissions-guard.js', 'hsai-data-adapter.js', 'hsai-accounting-engine.js',
  'hsai-analytics-modules.js', 'hsai-anomaly-detector.js', 'hsai-decision-engine.js',
  'hsai-report-engine.js', 'hsai-ai-provider.js', 'hsai-smart-chat.js',
  'hsai-smart-engine.js', 'hsai-smart-dashboard.js',
  'logo.jpg', 'icon-192.png', 'manifest.webmanifest'
];
const SHELL_PATHS = new Set(SHELL_FILES.map(p => new URL(p, BASE).pathname));
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(SHELL_FILES.map(p => new Request(new URL(p, BASE).href, { cache: 'reload', credentials: 'omit' })));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== BASE.origin) return;
  if (req.mode === 'navigate' || url.pathname === new URL(INDEX, BASE).pathname) {
    event.respondWith((async () => {
      try {
        const res = await fetch(req, { cache: 'reload' });
        if (res && res.ok) { const c = await caches.open(CACHE); c.put(INDEX, res.clone()); return res; }
        throw 0;
      } catch (e) {
        return (await (await caches.open(CACHE)).match(INDEX)) ||
          new Response('المنصة مش متاحة من غير اتصال لأن النسخة المحلية لسه ما اتحفظتش.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
    })());
    return;
  }
  if (SHELL_PATHS.has(url.pathname)) {
    event.respondWith((async () => (await (await caches.open(CACHE)).match(req, { ignoreSearch: true })) || fetch(req))());
  }
});
