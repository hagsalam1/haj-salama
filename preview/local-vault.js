/* Optional encrypted offline retention, separate from the service-worker cache. */
(function(root){
  'use strict';
  const VERSION=1, ITER=600000;
  const AAD=new TextEncoder().encode('haj-salama-local-backup:v1');
  const NAME='hsbi-offline:'+((root.location&&root.location.pathname)||'/').replace(/index\.html$/,'');
  async function key(password,salt){
    if(typeof password!=='string'||password.length<10||password.length>256)throw Error('اكتب عبارة سر من 10 أحرف أو أكثر.');
    const start=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:ITER,hash:'SHA-256'},start,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  async function encrypt(data,password){
    const salt=crypto.getRandomValues(new Uint8Array(16)), iv=crypto.getRandomValues(new Uint8Array(12));
    const stream=new Blob([JSON.stringify(data)]).stream();
    const canZip=typeof CompressionStream==='function'&&typeof DecompressionStream==='function';
    const buf=await new Response(canZip?stream.pipeThrough(new CompressionStream('gzip')):stream).arrayBuffer();
    const body=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:AAD},await key(password,salt),buf);
    return {v:VERSION,salt,iv,body,gzip:canZip};
  }
  async function decrypt(value,password){
    if(!value||value.v!==VERSION||!value.salt||!value.iv||!value.body)throw Error('لا توجد نسخة محلية صالحة على الجهاز.');
    let plain;
    try{plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:value.iv,additionalData:AAD},await key(password,value.salt),value.body);}
    catch{throw Error('عبارة السر غير صحيحة أو النسخة لم تعد قابلة للقراءة.');}
    const stream=new Blob([plain]).stream();
    if(value.gzip&&typeof DecompressionStream!=='function')throw Error('المتصفح لا يدعم فتح هذه النسخة.');
    const out=JSON.parse(await new Response(value.gzip?stream.pipeThrough(new DecompressionStream('gzip')):stream).text());
    if(!out||!out.meta||out.meta.ok!==true||!Array.isArray(out.invoices)||!Array.isArray(out.customers))throw Error('النسخة المحلية غير مكتملة.');
    return out;
  }
  function open(){return new Promise((ok,no)=>{
    const r=indexedDB.open(NAME,1);r.onupgradeneeded=()=>r.result.createObjectStore('encrypted');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);r.onblocked=()=>no(Error('أغلق التبويب الآخر ثم حاول تاني.'));
  });}
  async function transaction(mode,fn){
    const db=await open();
    try{return await new Promise((ok,no)=>{
      const t=db.transaction('encrypted',mode), r=fn(t.objectStore('encrypted'));
      t.oncomplete=()=>ok(r.result);t.onerror=()=>no(t.error);t.onabort=()=>no(t.error||Error('التخزين لم يكتمل.'));
    });}finally{db.close();}
  }
  async function save(data,password){
    const record=await encrypt(data,password);
    const check=await decrypt(record,password);
    if(check.invoices.length!==data.invoices.length||check.customers.length!==data.customers.length)throw Error('التحقق من النسخة لم يكتمل.');
    record.savedAt=new Date().toISOString();
    record.periodTo=(data.meta&&data.meta.period_to)||null;
    await transaction('readwrite',s=>s.put(record,'copy'));
    return record.body.byteLength;
  }
  async function restore(password){return decrypt(await transaction('readonly',s=>s.get('copy')),password);}
  async function exists(){return !!(await transaction('readonly',s=>s.getKey('copy')));}
  async function info(){
    const r=await transaction('readonly',s=>s.get('copy'));
    if(!r)return null;
    return {savedAt:r.savedAt||null,periodTo:r.periodTo||null,bytes:r.body?r.body.byteLength:0};
  }
  async function remove(){await transaction('readwrite',s=>s.delete('copy'));}
  root.HSBI_LOCAL={encrypt,decrypt,save,restore,exists,info,remove};
})(typeof window==='undefined'?module.exports:window);
