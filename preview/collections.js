/* Collections are independent cash receipts; never matched to invoice status. */
(function(root){
  'use strict';
  function summarize(D){
    const m=D.meta||{};
    /* الفترة من الموديل الموحّد (مركز التقارير) مش من مدى الملف كله. */
    const _in=d=>root.HSBI_PERIOD?root.HSBI_PERIOD.includes(d):(typeof d==='string'&&d>=m.period_from&&d<=m.period_to);
    const rows=(D.payments||[]).filter(p=>_in(p.date));
    if(!m.payments_available)return null;
    const byCode=new Map();let total=0, valid=0;
    for(const p of rows){
      if(p.amount==null||p.amount===''||!Number.isFinite(Number(p.amount)))continue;
      const x=String(p.customer_code||''), k=byCode.get(x)||{code:x,count:0,total:0};
      k.count++;k.total+=Number(p.amount);total+=Number(p.amount);valid++;byCode.set(x,k);
    }
    /* الجزء الأكبر من التحصيل مسجّل جوّه الفاتورة نفسها، مش في جدول السداد. */
    const emb=new Map();let embTotal=0,embValid=0;
    for(const v of (D.invoices||[])){
      if(v.kind!=='sale')continue;
      if(!_in(v.date))continue;
      const val=v.creditor;
      if(val==null||val===''||!Number.isFinite(Number(val)))continue;
      const x=String(v.customer_code||''), k=emb.get(x)||{code:x,count:0,total:0};
      k.count++;k.total+=Number(val);embTotal+=Number(val);embValid++;emb.set(x,k);
    }
    const codes=[...new Set([...byCode.keys()].concat([...emb.keys()]))];
    const byCustomer=codes.map(code=>{
      const a=byCode.get(code)||{count:0,total:0}, b=emb.get(code)||{count:0,total:0};
      return {code,count:a.count,total:a.total,withInvoice:b.total,invoiceCount:b.count,all:a.total+b.total};
    }).sort((x,y)=>y.all-x.all);
    return {total,valid,missing:rows.length-valid,byCustomer,rows,embedded:{total:embTotal,valid:embValid},collected:total+embTotal};
  }
  root.HSBI_COLLECTIONS={summarize};
  if(!root.HSBI_AREAS)return;
  root.HSBI_AREAS.add('collections','التحصيلات','كل الفلوس اللي اتسجلت محصّلة في الفترة: اللي اتسجلت مع الفاتورة نفسها، واللي اتسجلت كسداد نقدي مستقل.',function(target,D,A){
    const x=summarize(D);if(!x){A.warn(target,'جدول السداد غير موجود أو تعذر التحقق من قيمته في النسخة.');return;}
    const names=new Map((D.customers||[]).map(c=>[String(c.code),c.name]));
    const total=root.HSBI_REPORT.fmt(x.total,'money');
    const F=root.HSBI_REPORT.fmt;
    const q=A.block(target,'المحصّل في الفترة');
    q.append(A.node('p','إجمالي المحصّل '+F(x.collected,'money')+'، منه '+F(x.embedded.total,'money')+' مسجّل مع الفواتير ('+x.embedded.valid.toLocaleString('en-US')+' فاتورة)، و'+total+' سداد نقدي مستقل ('+x.valid.toLocaleString('en-US')+' عملية).','big'));
    q.append(A.node('p',root.HSBI_PERIOD?('الفترة: من '+(typeof arDate==='function'?arDate(root.HSBI_PERIOD.window().from):root.HSBI_PERIOD.window().from)+' إلى '+(typeof arDate==='function'?arDate(root.HSBI_PERIOD.window().to):root.HSBI_PERIOD.window().to)):A.period(D.meta),'hint'));
    q.append(A.node('p','السداد اللي بيتسجّل جوّه فاتورة قديمة بيتأرخ يوم الفاتورة مش يوم القبض، فممكن شهر يبان فيه تحصيل أقل أو أكتر من اللي اتحصّل فعلاً. الإجمالي كله مش بيتأثر.','hint'));
    if(x.missing)A.warn(q,x.missing+' عملية غير داخلة في الإجمالي لأن قيمتها غير مسجلة.');
    const A2=root.HSBI_ACCOUNTS, cash=new Set((D.customers||[]).filter(c=>A2&&A2.isCash(c)).map(c=>String(c.code)));
    const cashRows=x.byCustomer.filter(c=>cash.has(String(c.code))), cashEmbedded=cashRows.reduce((n,c)=>n+c.withInvoice,0), cashIndependent=cashRows.reduce((n,c)=>n+c.total,0), cashTotal=cashEmbedded+cashIndependent;
    const custRows=x.byCustomer.filter(c=>c.code!==''&&!cash.has(String(c.code)));
    const unassigned=x.byCustomer.find(c=>c.code==='');
    if(unassigned)q.append(A.node('p','سداد أو تحصيل بلا كود عميل: '+F(unassigned.all,'money')+'؛ معروض كحركة غير مربوطة، ولم ننسبه إلى «عميل نقدي» أو أي عميل بالتخمين.','hint'));
    if(cashTotal)q.append(A.node('p','من إجمالي المحصّل '+F(x.collected,'money')+' فيه '+F(cashTotal,'money')+' مسجّل على حساب «عميل نقدي» (منه '+F(cashEmbedded,'money')+' مع الفواتير و'+F(cashIndependent,'money')+' كسداد مستقل). ده حساب تجميعي للنقدية، مش عميل آجل.','hint'));
    A.table(q,A.model(D,'التحصيلات حسب العميل',[['الكود'],['العميل'],['مدفوع مع الفواتير','money'],['سداد نقدي مستقل','money'],['الإجمالي','money']],custRows.map(c=>[c.code,names.get(c.code)||c.code,c.withInvoice,c.total,c.all]),{totals:[['المحصّل مع الفواتير',x.embedded.total],['السداد المستقل',x.total],['إجمالي المحصّل',x.collected]],notes:['المصدر: المدفوع المسجّل مع كل فاتورة، وسطور السداد النقدي المستقل.','النقدية المسجلة على «عميل نقدي» داخلة في الإجمالي ومش معروضة كسداد عميل.']}));
    const detail=A.block(target,'العمليات المسجلة');
    A.table(detail,A.model(D,'التحصيلات المسجلة',[['التاريخ','date'],['العميل'],['كود العميل'],['قيمة السداد','money']],x.rows.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(p=>[p.date,names.get(String(p.customer_code))||p.customer_code,p.customer_code,p.amount]),{notes:['المصدر: payments. لا يدل السطر على فاتورة بعينها.']}));
  });
})(typeof window==='undefined'?module.exports:window);
