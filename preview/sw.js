/* Only deploy-manifest shell files are cached. Not accounts, data, uploads or reports. */
const BASE=new URL(self.registration.scope);
const PREFIX='hsbi-shell:'+BASE.pathname+':';
const CACHE=PREFIX+'haj-salama-fullbak-v150-20261221-150';
const assets=["index.html","app.min.css?v=1","app.min.js?v=1","logo.jpg","icon-192.png","manifest.webmanifest","fonts/plex-arabic-400.woff2","fonts/plex-arabic-700.woff2"];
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
