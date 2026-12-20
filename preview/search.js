/* Local search. Nothing typed in the box leaves the page. */
(function(root){
  'use strict';
  function normal(value){
    return String(value==null?'':value).normalize('NFKC').toLowerCase()
      .replace(/[\u064b-\u065f\u0670\u0640]/g,'').replace(/[أإآٱ]/g,'ا')
      .replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-0x660))
      .replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-0x6f0)).replace(/\s+/g,' ').trim();
  }
  function numeric(v){return normal(v).replace(/[^0-9]/g,'');}
  function build(data){
    const rows=[];
    function add(type,record,name,code,fields){
      rows.push({type,record,name:String(name || code || 'بلا اسم مسجل'),code:String(code??''),fields:fields.map(normal).filter(Boolean),nCode:normal(code),nName:normal(name)});
    }
    for(const r of data.customers||[]) add('customer',r,r.name,r.code,[r.name,r.code,r.phone,numeric(r.phone)]);
    for(const r of data.items||[]) add('item',r,r.name,r.code,[r.name,r.code]);
    for(const r of data.invoices||[]) add('invoice',r,r.customer_name,r.number,[r.number,r.customer_name,r.customer_code,r.date]);
    return rows;
  }
  function find(index,value,kind){
    const n=normal(value), words=n.split(' ').filter(Boolean);
    if (!words.length) return [];
    return index.filter(e=>(!kind||kind===e.type)&&words.every(w=>e.fields.some(f=>f.includes(w))))
      .map(e=>({e,s:e.nCode===n?4:e.nName===n?3:e.nCode.startsWith(n)?2:e.nName.startsWith(n)?1:0}))
      .sort((a,b)=>b.s-a.s||(n.match(/^\d+$/)?0:Number(a.e.type==='invoice')-Number(b.e.type==='invoice'))||a.e.name.localeCompare(b.e.name,'ar')||a.e.code.localeCompare(b.e.code,'ar',{numeric:true}))
      .map(row=>row.e);
  }
  root.HSBI_SEARCH={normal,build,find};
})(typeof window==='undefined'?module.exports:window);
