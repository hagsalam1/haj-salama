/* Only deploy-manifest shell files are cached. Not accounts, data, uploads or reports. */
const BASE=new URL(self.registration.scope);
const PREFIX='hsbi-shell:'+BASE.pathname+':';
const CACHE=PREFIX+'haj-salama-fullbak-v110-20261221-111';
const assets=["index.html","tabs.css","design.css?v=77","followups.js","numfmt.js","zip-inspect.js","fitnum.js","hs-bak.js","schema-guard.js","hosted-start.js","ingest-hosted.js","ingest-worker.js","wasm-loader.js","backup-hosted.js","chart-setup.js","dashboard.js","live.js?v=1","cats.js?v=1","coverage.js?v=1","customers.js?v=1","suppliers.js?v=21","pricelist.js?v=36","reps.js?v=25","warehouse.js?v=29","declutter.js?v=38","tabguard.js?v=25","dataset-cache.js","home-v2.js","home-v2.css","areas-ui.js","accounting-areas.js","decision.js","decision-engine.js","review.js","collections.js","activity.js","prices.js","price-lists.js","compare.js","deep.js","alerts.js","smart-hub.js","pro-features.js","advanced-analytics.js","opening-balances.js","sync-diff.js","mdf-ext.js","backup-policy.js","assistant-local.js","whatif.js","source-coverage.js","team-ui.js","excel-ui.js","workboard-hosted.js","snapshot.js","dataset.js","owner-login.js","owner-hosted.js","local-vault.js","local-vault-ui.js","export.js","profit.js","search.js","names.js","accounts.js","team.js","excel-import.js","report.js","tafqeet.js","report-pdf.js","report-ui.js","xlsx-export.js","logo.jpg","brand-hero.jpg","fonts.css","classic.css","theme.js","fonts/plex-arabic-400.woff2","fonts/plex-arabic-700.woff2","fonts/plex-latin-400.woff2","fonts/plex-latin-700.woff2","fonts/plex-arabic-regular.ttf","driver.js","wasm_exec.js","parse.wasm","vendor/chart.umd.min.js","vendor/jspdf.umd.min.js","vendor/bidi.min.js","vendor/xlsx.mini.min.js","vendor/firebase-owner.mjs","manifest.webmanifest","notes-local.js","reps-local.js","treasury.js","pwa.js","icon-192.png","icon-512.png","icon-512-maskable.png"];
const SHELL=new Set(assets.map(p=>new URL(p,BASE).href));
const INDEX=new URL('index.html',BASE).href;
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const c=await caches.open(CACHE);
    await c.addAll([...SHELL].map(u=>new Request(u,{cache:'reload',credentials:'omit'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const k of await caches.keys())if(k.startsWith(PREFIX)&&k!==CACHE)await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  const r=event.request;
  if(r.method!=='GET')return;
  const url=new URL(r.url);
  if(url.origin!==BASE.origin||url.hash||!url.pathname.startsWith(BASE.pathname))return;
  if(r.mode==='navigate'&&(url.href===BASE.href||url.href===INDEX)){
    event.respondWith((async()=>{
      try{return await fetch(r);}catch{
        return await (await caches.open(CACHE)).match(INDEX)||new Response('المنصة مش متاحة من غير اتصال لأن النسخة المحلية لسه ما اتحفظتش.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
      }
    })());
  }else if(SHELL.has(url.href)){
    event.respondWith((async()=>await (await caches.open(CACHE)).match(url.href)||fetch(r))());
  }
});
