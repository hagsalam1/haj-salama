/* Only deploy-manifest shell files are cached. Not accounts, data, uploads or reports. */
const BASE=new URL(self.registration.scope);
const PREFIX='hsbi-shell:'+BASE.pathname+':';
const CACHE=PREFIX+'haj-salama-fullbak-v201-20261222-0858';
const INDEX=new URL('index.html',BASE).href;
/* الملفات دي بتتخزن بنسخها اللي index.html بيطلبها بالظبط. النسخ مش مكتوبة هنا:
   قبل كده كانت ثابتة (css v=12 / js v=23) والصفحة بتطلب حاجة تانية، فالنسخة
   المحلية كانت بتفشل تحمّل الـCSS والـJS وقت ما النت يقطع. */
const SHELL_FILES=['index.html','app.min.css','app.min.js','logo.jpg','icon-192.png','manifest.webmanifest'];
const SHELL_PATHS=new Set(SHELL_FILES.map(p=>new URL(p,BASE).pathname));
async function shellUrls(){
  let css='',js='';
  try{
    const res=await fetch(INDEX,{cache:'reload',credentials:'omit'});
    const html=await res.text();
    const a=html.match(/app\.min\.css\?v=(\d+)/), b=html.match(/app\.min\.js\?v=(\d+)/);
    if(a)css='app.min.css?v='+a[1];
    if(b)js='app.min.js?v='+b[1];
  }catch(e){}
  return [
    'index.html',
    css||'app.min.css',
    js||'app.min.js',
    'logo.jpg','icon-192.png','manifest.webmanifest'
  ].map(p=>new URL(p,BASE).href);
}
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const urls=await shellUrls();
    const c=await caches.open(CACHE);
    await c.addAll(urls.map(u=>new Request(u,{cache:'reload',credentials:'omit'})));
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
  }else if(SHELL_PATHS.has(url.pathname)){
    /* ignoreSearch: رقم النسخة في الرابط بيتغير مع كل تحديث، والملف واحد. */
    event.respondWith((async()=>await (await caches.open(CACHE)).match(r,{ignoreSearch:true})||fetch(r))());
  }
});
