/* Period aggregation of invoice/customer activity. No forecast of purchase intent. */
(function(root){
  'use strict';
  const N=x=>(typeof x==='number'||(typeof x==='string'&&x.trim()))&&Number.isFinite(Number(x))?Number(x):null;
  function analyze(D){
    const m=D.meta||{}, A=root.HSBI_ACCOUNTS;
    /* الفترة من الموديل الموحّد (مركز التقارير) مش من مدى الملف كله. */
    const _in=d=>root.HSBI_PERIOD?root.HSBI_PERIOD.includes(d):(!!d&&d>=m.period_from&&d<=m.period_to);
    const rows=(D.invoices||[]).filter(r=>_in(r.date)), by=new Map(), cash=new Set((D.customers||[]).filter(c=>A&&A.isCash(c)).map(c=>String(c.code)));
    for(const v of rows){
      if(v.kind!=='sale'&&v.kind!=='saleback')continue;
      if(v.customer_code==null||v.customer_code===''||cash.has(String(v.customer_code)))continue;
      const c=String(v.customer_code), o=by.get(c)||{sales:0,returns:0,missing:0,freq:0,d:new Set()};
      const n=N(v.total);if(n===null)o.missing++;else if(v.kind==='sale')o.sales+=n;else o.returns+=n;
      if(v.kind==='sale'){o.freq++;o.d.add(v.date);}by.set(c,o);
    }
    const c1=[], c2=[], book=A?A.totals(D):null;
    for(const c of D.customers||[]){
      if(A&&A.isCash(c))continue;
      const o=by.get(String(c.code));
      if(o&&o.freq){const d=[...o.d].sort();const avg=d.length>1?(Date.parse(d.at(-1)+'T00:00:00Z')-Date.parse(d[0]+'T00:00:00Z'))/86400000/(d.length-1):null;c1.push({c,o,avg,net:o.missing?null:o.sales-o.returns});}
      const _wStart=(root.HSBI_PERIOD&&root.HSBI_PERIOD.window().from)||m.period_from;
      if((!o||!o.freq)&&_wStart&&c.last_purchase&&c.last_purchase<_wStart)c2.push({customer:c,balance:book&&book.byCode.has(String(c.code))?book.byCode.get(String(c.code)):null});
    }
    c1.sort((a,b)=>(b.net??-Infinity)-(a.net??-Infinity));c2.sort((a,b)=>String((a.customer||{}).last_purchase||'').localeCompare(String((b.customer||{}).last_purchase||'')));return {c1,c2};
  }
  root.HSBI_ACTIVITY={analyze};
  if(!root.HSBI_AREAS)return;
  root.HSBI_AREAS.add('activity','نشاط العملاء','ترتيب صافي المبيعات، والفترات بين أيام الشراء المسجلة، والعملاء اللي مفيش لهم شراء في الفترة.',function(target,D,A){
    const _fmtD=(d)=>(typeof arDate==='function'?arDate(d):String(d||'')), _wv=root.HSBI_PERIOD?root.HSBI_PERIOD.window():null, _wl=_wv?('من '+_fmtD(_wv.from)+' إلى '+_fmtD(_wv.to)):A.period(D.meta), b=A.block(target,'العملاء اللي اشتروا في الفترة',_wl+' · '+r.c1.length+' عميل له فاتورة بيع.');
    A.table(b,A.model(D,'نشاط العملاء',[['العميل'],['عدد فواتير البيع','number'],['صافي المبيعات','money'],['متوسط الأيام بين أيام الشراء','days']],r.c1.map(x=>[x.c.name||x.c.code,x.o.freq,x.net,x.avg]),{notes:['المصدر: invoices.total / date / kind / customer_code. المرتجعات تخصم. متوسط الأيام = الفرق بين أول وآخر يوم شراء ÷ عدد الفواصل؛ غير متاح مع يوم واحد.']}));
    const c=A.block(target,'عملاء آخر شراء لهم قبل الفترة','مش توقع إنهم توقفوا بشكل دائم؛ ده آخر شراء معروف في النسخة.');
    A.table(c,A.model(D,'عملاء آخر شراء لهم قبل الفترة',[['العميل'],['آخر شراء','date'],['الرصيد المحسوب','money']],r.c2.map(x=>[x.customer.name||x.customer.code,x.customer.last_purchase,x.balance]),{notes:['المصدر: customers.last_purchase ورصيد الحساب المحسوب من الافتتاحي والفواتير والسداد؛ غير المكتمل يظهر غير متاح.']}));
  });
})(typeof window==='undefined'?module.exports:window);
