/* «اسأل عن الأرقام»: أسئلة عربية بإجابات محسوبة من النسخة المعروضة.
   كل حاجة على الجهاز؛ مفيش خدمة خارجية ولا إرسال للسؤال. */
(function(root){
  function winRange(){
    var w=root.HSBI_PERIOD&&root.HSBI_PERIOD.window?root.HSBI_PERIOD.window():null;
    if(w&&w.from&&w.to)return w;
    var m=(D.meta||{});
    return {from:m.period_from||'',to:m.period_to||''};
  }
  'use strict';
  const NA='غير متاح';
  /* Fold the Arabic letters people type differently, whether or not the name
     normaliser module is loaded. */
  const fold=(x)=>String(x==null?'':x)
    .replace(/[\u064B-\u065F\u0670\u0640]/g,'')
    .replace(/[\u0623\u0625\u0622\u0671]/g,'\u0627')
    .replace(/\u0649/g,'\u064A').replace(/\u0629/g,'\u0647').replace(/\u0624/g,'\u0648')
    .replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ').toLowerCase();
  const norm=(x)=>root.HSBI_NAMES?root.HSBI_NAMES.norm(x):fold(x);
  const money=(n)=>root.HSBI_FMT_MONEY?root.HSBI_FMT_MONEY(n):(Number.isFinite(Number(n))?String(Number(n)):NA);
  const count=(n)=>Number.isFinite(Number(n))?Number(n).toLocaleString('en-US'):NA;
  /* الكميات مش فلوس: لازم تتكتب «وحدة» مش «ج.م». */
  const qty=(n)=>{const v=Number(n);return Number.isFinite(v)?(Math.round(v*100)/100).toLocaleString('en-US'):NA;};
  const valid=(x)=>x!=null&&x!==''&&Number.isFinite(Number(x));
  const date=(x)=>root.HSBI_REPORT&&root.HSBI_REPORT.date?root.HSBI_REPORT.date(x):String(x||'');

  /* الأنواع المدعومة. الترتيب مهم: الأخص قبل الأعم. */
  const TYPES=[
    ['ageing',/اعمار\s*(الديون|ديون)|اعمار|قديم\s*الدين|اكتر\s*من\s*\d+\s*يوم/],
    ['reps',/مندوب|مندوبين|بائع|بائعين/],
    ['negstock',/سالب|بالسالب|رصيد\s*سالب|اصناف\s*سالب/],
    ['why',/^\s*(ليه|لماذا|ازاي|اشرح|فسر)\b/],
    ['prevperiod',/الفتره\s*السابقه|الشهر\s*السابق|مقارنه\s*بالفتره|قبل\s*كده/],
    ['invoice',/فاتوره|فاتورة\s*رقم|رقم\s*الفاتوره|رقم\s*الفاتورة/],
    ['customer',/رصيد\s+.{2,}|حساب\s+.{2,}|كشف\s+.{2,}/],
    ['topdebtor',/اكبر\s*(مديون|مديونيه|مديونية|عميل)|مين\s*عليه\s*اكتر|اكتر\s*واحد\s*عليه|اكبر\s*رصيد/],
    ['topcustomer',/افضل\s*عميل|احسن\s*عميل|اكتر\s*عميل\s*(بيشتر|شرا|مبيعات)|اكبر\s*عميل\s*(بيشتر|شرا)/],
    ['customers_count',/عدد\s*العملاء|كام\s*عميل/],
    ['area',/عملاء\s+(?:في\s+)?[^\s].{2,}|مين\s+في\s+[^\s].{2,}/],
    ['inactive',/مش\s*بيشتر|ماشتراش|مباعش|توقف|نشاط/],
    ['bestmonth',/افضل\s*شهر|احسن\s*شهر|اقوى\s*شهر|شهر\s*الذروه|اضعف\s*شهر/],
    ['profit',/ربح|ارباح|هامش/],
    ['paid',/تحصيل|سداد|قبض|دفعات/],
    ['balance',/مديون|ديون|ارصده|رصيد العملاء|اجمالي الارصده/],
    ['shortage',/ناقص|نواقص|نقص المخزون|تحت الحد/],
    ['inventory',/مخزون|اصناف|بضاعه/],
    ['topitem',/اكبر\s*صنف|اكتر\s*صنف|اعلى\s*صنف/],
    ['compare',/قارن|مقارنه|مقارنة/],
    ['returns',/مرتجع|مرتجعات/],
    ['lastday',/اخر\s*يوم|اخر\s*يوم\s*مسجل|النهارده|انهارده|امبارح|امس(?![\u0600-\u06FF])/],
    ['sales',/مبيعات|بيع|ايراد/]
  ];
  function itemNames(D){
    const out=new Set();
    for(const v of (D&&(D.allInvoices||D.invoices)||[]))for(const l of (v.lines||[])){
      const n=String(l.item_name||'').trim();
      if(n&&n.length>=3&&!/^[\d\s\-_.\/]+$/.test(n))out.add(n);
    }
    return [...out];
  }
  function classify(q,D){
    const t=fold(q);
    const hits=TYPES.filter(x=>x[1].test(t));
    if(!hits.length)return '';
    /* «الطقس النهارده» مش سؤال عن الأرقام. */
    if(hits.length===1&&hits[0][0]==='lastday'&&!/بيع|مبيعات|فاتور|ايراد|تحصيل|دفع|سعر/.test(t))return '';
    /* «مبيعات لحمة انتركوت» is about one item, not about the whole period. */
    if(D&&hits[0][0]==='sales'&&itemNames(D).some(n=>t.includes(fold(n))))return 'item';
    /* «رصيد محمد» عميل، لكن «رصيد العملاء» إجمالي. */
    if(hits.some(h=>h[0]==='customer')&&/العملاء|الاجمالي|اجمالي/.test(t))return 'balance';
    return hits[0][0];
  }
  function nameFrom(q){
    const t=String(q||'');
    const m=t.match(/(?:رصيد|حساب|كشف)\s+(.+)$/);
    if(!m)return '';
    /* «رصيد <اسم العميل> كام؟» — the asking word is not part of the name. */
    return m[1].replace(/[؟?].*$/,'')
      .replace(/\s+(كام|بكام|قد\s*ايه|اد\s*ايه|عنده|عليها?|فاضل|لو\s*سمحت)\s*$/,'')
      .trim();
  }
  const MONTHS=[['يناير',1],['فبراير',2],['مارس',3],['ابريل',4],['أبريل',4],['مايو',5],['يونيو',6],['يوليو',7],
    ['اغسطس',8],['أغسطس',8],['سبتمبر',9],['اكتوبر',10],['أكتوبر',10],['نوفمبر',11],['ديسمبر',12]];
  /* «صافي بيع نوفمبر» is a question about one month, not about the whole period. */
  function monthFrom(q,D){
    const t=fold(q);
    const hit=MONTHS.find(m=>t.includes(fold(m[0])));
    if(!hit)return null;
    const year=(t.match(/(20\d{2})/)||[])[1]||String((D.meta||{}).period_to||'').slice(0,4);
    /* Answer with the standard spelling, not whatever the question used. */
    const CANON=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
    return {key:year+'-'+String(hit[1]).padStart(2,'0'),label:CANON[hit[1]-1]+(year?' '+year:'')};
  }
  /* «أكتر من 100 ألف» sets a floor on the list. */
  function amountFrom(q){
    const t=fold(q).replace(/,/g,'');
    const m=t.match(/(?:اكتر|اكثر|فوق|اعلى)\s*من\s*(\d+(?:\.\d+)?)\s*(الف|ألف|مليون)?/);
    if(!m)return null;
    let v=Number(m[1]);
    if(!Number.isFinite(v))return null;
    if(/مليون/.test(m[2]||''))v*=1e6;else if(m[2])v*=1e3;
    return v;
  }
  function invoiceFrom(q){
    const m=String(q||'').match(/(\d{3,})/);
    return m?m[1]:'';
  }
  function topDebtors(D,n){
    const A=root.HSBI_ACCOUNTS;
    if(!A||!A.totals)return null;
    const t=A.totals(D);
    const names=new Map((D.customers||[]).map(c=>[String(c.code),c.name||String(c.code)]));
    const rows=[...t.byCode.entries()].filter(([,v])=>v!=null&&v>0)
      .map(([code,v])=>({code,name:names.get(code)||code,balance:v}))
      .sort((a,b)=>b.balance-a.balance);
    return {rows:rows.slice(0,n||5),total:t.closing,known:t.known,unknown:t.unknown,cash:t.cash};
  }
  function bestMonth(D){
    const days=(D.days||[]).filter(d=>valid(d.total));
    if(!days.length)return null;
    const by=new Map();
    for(const d of days){
      const k=String(d.date).slice(0,7);
      const cur=by.get(k)||{month:k,total:0,count:0};
      cur.total+=Number(d.total);cur.count++;by.set(k,cur);
    }
    const rows=[...by.values()].sort((a,b)=>b.total-a.total);
    return {best:rows[0],worst:rows[rows.length-1],months:rows.length};
  }
  function inactiveCustomers(D,days){
    const limit=Number(days)||90;
    const end=D.meta&&D.meta.period_to;
    if(!end)return null;
    const endTs=Date.parse(end+'T00:00:00Z');
    const rows=(D.customers||[]).filter(c=>c.last_purchase).map(c=>({name:c.name||String(c.code),code:c.code,last:c.last_purchase,
      days:Math.round((endTs-Date.parse(c.last_purchase+'T00:00:00Z'))/86400000)}))
      .filter(r=>Number.isFinite(r.days)&&r.days>limit).sort((a,b)=>b.days-a.days);
    const never=(D.customers||[]).filter(c=>!c.last_purchase);
    return {rows,limit,never:never.length};
  }
  function topItems(D,n){
    const items=(D.items||[]).filter(i=>valid(i.value)||valid(i.sales_value)||valid(i.total_sales));
    if(items.length){
      const val=(i)=>Number(i.value!=null?i.value:i.sales_value!=null?i.sales_value:i.total_sales)||0;
      return items.slice().sort((a,b)=>val(b)-val(a)).slice(0,n||5).map(i=>({name:i.name||String(i.code),value:val(i)}));
    }
    /* The item table carries stock, not sales. The value of an item is in the
       invoice lines, so count it there instead of answering «غير متاح». */
    const by=new Map();
    for(const v of (D.allInvoices||D.invoices||[]))for(const l of (v.lines||[])){
      const key=String(l.item_name||l.item_code||'').trim();
      /* A line with no real item name (a dash or zeros) is not a product. */
      if(!key||key.length<2||/^[\d\s\-_.\/]+$/.test(key))continue;
      const val=Number(l.line_total!=null?l.line_total:(Number(l.qty||0)*Number(l.price||0)))||0;
      by.set(key,(by.get(key)||0)+val);
    }
    if(!by.size)return null;
    return [...by.entries()].sort((a,b)=>b[1]-a[1]).slice(0,n||5).map(([name,value])=>({name,value}));
  }

  function answer(D,q){
    const key=classify(q,D), m=D.meta||{};
    const out=(body,source,open,extra)=>({body,source,open:open||'',extra:extra||''});
    if(key==='lastday'){
      const d=(D.days||[])[0];
      if(!d)return out('مفيش يوم فيه مبيعات في النسخة المعروضة.','');
      const n=(d.invoices||[]).length;
      return out('آخر يوم مسجل في النسخة: '+date(d.date)+' · صافي البيع '+money(d.total)+' في '+count(n)+' فاتورة.','من فواتير اليوم بعد المرتجعات','sales');
    }
    if(key==='invoice'){
      const no=invoiceFrom(q);
      if(!no){
        if(/كام|كم|عدد/.test(fold(q))){
          const _wr=winRange();
          const n=(D.invoices||[]).filter(v=>(v.kind==='sale'||v.kind==='saleback')&&(!_wr.from||!root.HSBI_PERIOD||root.HSBI_PERIOD.includes(v.date))).length;
          return out(count(n)+' فاتورة ومرتجع في الفترة ('+date(winRange().from)+' → '+date(winRange().to)+').','من عدد الفواتير','invoices');
        }
        return out('اكتب رقم الفاتورة بعد كلمة «فاتورة».','');
      }
      const v=(D.allInvoices||D.invoices||[]).find(x=>String(x.number)===no);
      if(!v)return out('مفيش فاتورة برقم '+no+' في النسخة المعروضة.','');
      const A=root.HSBI_ACCOUNTS, s=A&&A.settlement?A.settlement(v):null;
      const _wr2=winRange();
      const body='فاتورة '+no+' — '+(v.customer_name||v.customer_code||'')+' · '+date(v.date)+' · '+date(_wr2.from)+' → '+date(_wr2.to)+
        ' · قيمتها '+money(v.total)+(s&&s.available?(' · المدفوع معها '+money(s.paid)+' · '+(s.remaining<0?'زيادة سداد '+money(-s.remaining):'الباقي '+money(s.remaining))):' · المدفوع '+NA);
      return out(body,'من إجمالي الفاتورة والمدفوع معها والباقي','invoice');
    }
    if(key==='customer'){
      const name=nameFrom(q);
      const nq=norm(name);
      const hit=(D.customers||[]).find(c=>String(c.code)===String(name).trim())
        ||(D.customers||[]).find(c=>norm(c.name)===nq)
        ||(D.customers||[]).find(c=>nq&&norm(c.name).includes(nq));
      if(!name||!hit)return out('مفيش عميل بالاسم ده في النسخة. اكتب الاسم زي ما هو في قائمة العملاء.','');
      const A=root.HSBI_ACCOUNTS;
      const t=A&&A.totals?A.totals(D):null;
      const bal=t&&t.byCode?t.byCode.get(String(hit.code)):null;
      if(bal==null)return out('رصيد '+hit.name+' '+NA+': مفيش رصيد أول مدة أو فيه سطر ناقص في النسخة.','من رصيد أول المدة والمديونية والمدفوعات');
      return out('رصيد '+hit.name+' ('+hit.code+'): '+money(bal)+(hit.phone?(' · '+hit.phone):''),'من رصيد أول المدة والمديونية والمدفوعات','customer:'+hit.code);
    }
    if(key==='topdebtor'){
      const floor=amountFrom(q);
      const t=topDebtors(D,floor?500:5);
      if(!t)return out(NA+': حساب الأرصدة غير متاح.','');
      if(!t.rows.length)return out('مفيش أرصدة مدينة موجبة في النسخة.','');
      if(floor){
        const above=t.rows.filter(r=>r.balance>=floor);
        if(!above.length)return out('مفيش عميل رصيده '+money(floor)+' أو أكتر.','من رصيد أول المدة والمديونية والمدفوعات','customers');
        const sum=above.reduce((n,r)=>n+r.balance,0);
        return out(count(above.length)+' عميل رصيدهم '+money(floor)+' أو أكتر، بإجمالي '+money(sum)+'. أولهم: '+above.slice(0,5).map(r=>r.name+' — '+money(r.balance)).join(' · ')+(above.length>5?(' و'+count(above.length-5)+' غيرهم'):'')+'.','من رصيد أول المدة والمديونية والمدفوعات','customers');
      }
      const list=t.rows.map((r,i)=>(i+1)+'. '+r.name+' — '+money(r.balance)).join(' · ');
      return out('أكبر 5 مديونيات: '+list+'. الإجمالي '+money(t.total)+' على '+t.known+' عميل.','من رصيد أول المدة والمديونية والمدفوعات','customers');
    }
    if(key==='area'){
      const m=String(q||'').match(/(?:عملاء|مين)\s+(?:في\s+)?(.+)$/);
      const want=m?fold(m[1].replace(/[؟?].*$/,'')):'';
      if(!want)return out('اكتب اسم المنطقة بعد كلمة «عملاء»، مثال: عملاء سقارة.','');
      const A=root.HSBI_ACCOUNTS;
      const byCode=(A&&A.totals?A.totals(D).byCode:null)||new Map();
      const hits=(D.customers||[]).filter(c=>fold(c.name).includes(want)&&!(A&&A.isCash&&A.isCash(c)));
      if(!hits.length)return out('مفيش عميل اسمه فيه «'+m[1].trim()+'».','');
      const withBal=hits.map(c=>({name:c.name,code:c.code,balance:byCode.get(String(c.code))}))
        .sort((a,b)=>(b.balance||0)-(a.balance||0));
      const known=withBal.filter(r=>r.balance!=null);
      const sum=known.reduce((n,r)=>n+r.balance,0);
      return out(count(hits.length)+' عميل اسمه فيه «'+m[1].trim()+'»، '+count(known.length)+' رصيدهم معروف بإجمالي '+money(sum)+'. أولهم: '+known.slice(0,5).map(r=>r.name+' — '+money(r.balance)).join(' · ')+'.','من جدول العملاء وأرصدتهم','customers');
    }
    if(key==='customers_count'){
      const t=topDebtors(D,1);
      if(!t)return out(NA+': حساب الأرصدة غير متاح.','');
      const A=root.HSBI_ACCOUNTS;
      const all=(D.customers||[]).filter(c=>!(A&&A.isCash&&A.isCash(c))).length;
      return out(count(all)+' عميل في النسخة: '+count(t.known)+' رصيدهم معروف'+(t.unknown?(' · '+count(t.unknown)+' رصيدهم '+NA):'')+' · «عميل نقدي» مش عميل ولا داخل في العدد.','من جدول العملاء وأرصدتهم','customers');
    }
    if(key==='topcustomer'){
      const by=new Map();
      for(const v of (D.allInvoices||D.invoices||[])){
        if(v.kind!=='sale'&&v.kind!=='saleback')continue;
        const code=String(v.customer_code||'');if(!code)continue;
        const val=(Number(v.debtor)||0)-(Number(v.creditor)||0);
        by.set(code,(by.get(code)||0)+val);
      }
      const names=new Map((D.customers||[]).map(c=>[String(c.code),c.name||String(c.code)]));
      const A=root.HSBI_ACCOUNTS;
      const rows=[...by.entries()].filter(([c])=>!(A&&A.isCash&&A.isCash({name:names.get(c)})))
        .sort((a,b)=>b[1]-a[1]).slice(0,5);
      if(!rows.length)return out(NA+': مفيش مبيعات مسجلة على العملاء.','');
      return out('أكبر 5 عملاء بالشراء: '+rows.map(([c,v],i)=>(i+1)+'. '+(names.get(c)||c)+' — '+money(v)).join(' · ')+'.','من مدين فواتير البيع بعد المرتجع','customers');
    }
    if(key==='inventory'){
      const inv=D.inventory||{};
      const n=(D.items||[]).length;
      if(!n)return out(NA+': مفيش جدول أصناف في النسخة.','');
      return out(count(n)+' صنف مسجّل. قيمة المخزون '+NA+' لأن الكميات أو الوحدات مش متسقة'+(inv.estimated_value!=null?(' (لو ضربت الرصيد في التكلفة المسجلة يطلع '+money(inv.estimated_value)+'، ومش بنعرضه كقيمة)'):'')+'.','من رصيد الصنف وتكلفته المسجلة','inventory');
    }
    if(key==='item'){
      const t=fold(q), names=itemNames(D);
      const hit=names.filter(n=>t.includes(fold(n))).sort((a,b)=>b.length-a.length)[0];
      if(!hit)return out('اكتب اسم الصنف زي ما هو في الفواتير.','');
      let value=0,qty=0,lines=0;
      for(const v of (D.allInvoices||D.invoices||[]))for(const l of (v.lines||[])){
        if(fold(l.item_name||'')!==fold(hit))continue;
        value+=Number(l.line_total!=null?l.line_total:(Number(l.qty||0)*Number(l.price||0)))||0;
        qty+=Number(l.qty)||0;lines++;
      }
      if(!lines)return out(NA+': مفيش سطور مسجلة للصنف ده.','');
      const qtyShown=Math.round(qty*100)/100;
      return out(hit+': قيمة مبيعاته '+money(value)+' في '+count(lines)+' سطر، بكمية '+qtyShown.toLocaleString('en-US')+' وحدة.','من سطور الفواتير','prices');
    }
    if(key==='returns'){
      let total=0,n=0,missing=0;
      for(const v of (D.invoices||[])){
        if(v.kind!=='saleback')continue;
        /* The value of the return document is its total; the creditor line is the
           rounded debt entry and can differ by piastres. */
        const c=Number(v.total!=null?v.total:v.creditor);
        if(!Number.isFinite(c)){missing++;continue;}
        total+=c;n++;
      }
      if(!n&&!missing)return out('مفيش مرتجعات مسجلة في الفترة.','');
      return out('المرتجعات في الفترة: '+money(total)+' في '+count(n)+' مرتجع'+(missing?(' · '+count(missing)+' مرتجع مبلغه '+NA):'')+'.','من دائن فواتير المرتجع','sales');
    }
    if(key==='compare'){
      const t=fold(q), found=[];
      for(const [name,num] of MONTHS){const f=fold(name);if(t.includes(f)&&!found.some(x=>x.num===num))found.push({num,label:name});}
      if(found.length<2)return out('اكتب شهرين للمقارنة، مثال: قارن نوفمبر وديسمبر.','');
      const year=String(m.period_to||'').slice(0,4);
      const CANON=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
      const rows=found.slice(0,2).map(f=>{
        const key=year+'-'+String(f.num).padStart(2,'0');
        const days=(D.days||[]).filter(d=>String(d.date||'').slice(0,7)===key&&valid(d.total));
        return {label:CANON[f.num-1]+' '+year,total:days.reduce((n,d)=>n+Number(d.total),0),days:days.length};
      });
      const [a,b]=rows, diff=a.total-b.total;
      if(!a.days&&!b.days)return out(NA+': مفيش أيام بيع مسجلة للشهرين دول.','');
      return out('صافي بيع '+a.label+': '+money(a.total)+' ('+count(a.days)+' يوم) مقابل '+b.label+': '+money(b.total)+' ('+count(b.days)+' يوم). الفرق '+(diff>=0?'+':'')+money(diff)+'.','من أيام البيع بعد استبعاد المرتجعات','compare');
    }
    if(key==='bestmonth'){
      const b=bestMonth(D);
      if(!b)return out(NA+': مفيش أيام بيع كاملة في النسخة.','');
      return out('أفضل شهر: '+b.best.month+' بصافي '+money(b.best.total)+' في '+b.best.count+' يوم. أضعف شهر: '+b.worst.month+' بـ '+money(b.worst.total)+'. (المقارنة بين '+b.months+' شهر في الفترة.)','من فواتير الفترة بعد استبعاد المرتجعات','sales');
    }
    if(key==='inactive'){
      const x=inactiveCustomers(D,90);
      if(!x)return out(NA+': تاريخ نهاية الفترة غير مسجل.','');
      if(!x.rows.length)return out('كل العملاء لهم شراء خلال آخر '+x.limit+' يوم.','من تاريخ آخر شراء لكل عميل');
      return out(x.rows.length+' عميل آخر شراء لهم قبل أكتر من '+x.limit+' يوم. أقدمهم: '+x.rows.slice(0,5).map(r=>r.name+' ('+r.days+' يوم)').join(' · ')+(x.never?(' · و'+x.never+' عميل مفيش لهم شراء مسجل.'):''),'من تاريخ آخر شراء لكل عميل','activity');
    }
    if(key==='topitem'){
      const rows=topItems(D,5);
      if(!rows)return out(NA+': مفيش قيم مبيعات مسجلة للأصناف في النسخة.','');
      return out('أكبر 5 أصناف بالقيمة: '+rows.map((r,i)=>(i+1)+'. '+r.name+' — '+money(r.value)).join(' · '),'من أصناف الفواتير وقيمتها','prices');
    }
    if(key==='ageing'){
      var A=root.HSBI_ACCOUNTS, D2=D;
      var last=(D2.invoices||[]).reduce(function(m,v){if(v&&v.customer_code!=null){var k=String(v.customer_code);if(!m[k]||String(v.date)>m[k])m[k]=String(v.date);}return m;},{});
      var book=A&&A.totals?A.totals(D2):null;
      /* من غير رصيد أول المدة مفيش رصيد محسوب. قبل كده كانت الأشرطة بتطلع صفر
         وتبان كأن محدش مديون، وده كلام غلط. */
      if(!book||!book.known)return out('الرصيد غير متاح: مفيش سجل رصيد أول المدة في النسخة، فمش ممكن نحسب أعمار الديون. حمّل نسخة فيها أرصدة أول المدة.','محتاج جدول رصيد أول المدة لكل عميل','customers');
      var rows=(D2.customers||[]).map(function(c){
        var k=String(c.code), acc=A&&A.account?A.account(D2,k):null;
        var bal=acc&&acc.closing!=null?acc.closing:null;
        return {code:k,name:c.name||k,balance:bal,last:last[k]||c.last_purchase||''};
      }).filter(function(r){return r.balance!=null&&r.balance>0;});
      var end=String((D.meta||{}).period_to||'');
      /* شريحة خامسة لمن مفيش له تاريخ شراء مسجل: ما ينفعش ينزل في «أكتر من 90» بالغلط. */
      var buckets=[['0–30',0,30,0,0],['31–60',31,60,0,0],['61–90',61,90,0,0],['أكتر من 90',91,1e9,0,0],['غير معروف',null,null,0,0]];
      rows.forEach(function(r){
        var d=(r.last&&end)?Math.round((Date.parse(end+'T00:00:00Z')-Date.parse(r.last+'T00:00:00Z'))/86400000):null;
        var b;
        if(d==null||!Number.isFinite(d))b=buckets[4];
        else{
          if(d<0)d=0;
          b=buckets[3];
          for(var i=0;i<4;i++){if(d>=buckets[i][1]&&d<=buckets[i][2]){b=buckets[i];break;}}
        }
        b[3]++; b[4]+=r.balance;
      });
      var shown=buckets.filter(function(b){return b[3]>0;});
      if(!shown.length)return out('مفيش عميل رصيده موجب في النسخة، فمفيش أعمار ديون تتحسب.','من آخر تاريخ شراء لكل عميل ورصيده المحسوب','ageing');
      var txt=shown.map(function(b){return b[0]+(b[0]==='غير معروف'?'':' يوم')+': '+count(b[3])+' عميل · '+money(b[4]);}).join('\n');
      return out('أعمار ديون العملاء (على الرصيد المتاح):\n'+txt+
        (book.unknown?('\nو'+count(book.unknown)+' عميل رصيدهم '+NA+' (مفيش رصيد أول المدة له).'):''),
        'من آخر تاريخ شراء لكل عميل ورصيده المحسوب','ageing');
    }
    if(key==='reps'){
      var R=root.HSBI_REPS&&root.HSBI_REPS.cached?root.HSBI_REPS.cached():null;
      if(R&&R.then)return out('أسماء المناديب بتتقري من النسخة. افتح شاشة المناديب وهتلاقي الترتيب كامل بالأرقام.','من عمود البائع في سطور الفواتير','sales');
      var agg=root.HSBI_REPS&&root.HSBI_REPS.aggregate?root.HSBI_REPS.aggregate():null;
      if(!agg||!agg.rows||!agg.rows.length)return out('مفيش أسماء مناديب مقروءة من النسخة دي. افتح شاشة المبيعات ← تحليل المندوبين واضغط «استخرج أسماء البائعين».','','sales');
      var top=agg.rows.slice(0,5).map(function(r,i){return (i+1)+'. '+r.name+' — '+money(r.sales)+' في '+count(r.invoices)+' فاتورة';}).join('\n');
      return out('أداء المناديب (صافي البيع):\n'+top,'من سطور الفواتير بعد خصم المرتجع','sales');
    }
    if(key==='negstock'){
      var inv2=D.inventory||{}, src=(inv2.balances&&Array.isArray(inv2.balances.rows))?inv2.balances.rows:(inv2.rows||inv2.items||[]);
      var rows2=src.filter(function(r){return Number(r.qty)<0;});
      if(!rows2.length)return out('مفيش أصناف برصيد سالب في النسخة المعروضة.','من حركة المخزون','inventory');
      var head=rows2.slice(0,6).map(function(r){return (r.name||r.code)+': '+qty(r.qty)+' وحدة';}).join('\n');
      return out('أصناف برصيد سالب: '+count(rows2.length)+'\n'+head+(rows2.length>6?'\n…والباقي في شاشة المخازن':'')+'','من حركة المخزون (افتتاحي + شراء − بيع + مرتجع)','inventory');
    }
    if(key==='prevperiod'){
      var W=winRange(), D3=D;
      if(!W.from||!W.to)return out('مفيش فترة محددة أقارن بيها. اختار فترة من مركز التقارير الأول.','');
      var days=Math.max(1,Math.round((Date.parse(W.to+'T00:00:00Z')-Date.parse(W.from+'T00:00:00Z'))/86400000)+1);
      var prevTo=new Date(Date.parse(W.from+'T00:00:00Z')-86400000).toISOString().slice(0,10);
      var prevFrom=new Date(Date.parse(prevTo+'T00:00:00Z')-(days-1)*86400000).toISOString().slice(0,10);
      function sumWin(f,t){var s=0;(D3.invoices||[]).forEach(function(v){if(v.date>=f&&v.date<=t)s+=(v.kind==='saleback'?-1:1)*(Number(v.total)||0);});return s;}
      var cur=sumWin(W.from,W.to), prev=sumWin(prevFrom,prevTo);
      var diff=cur-prev, pct=prev?Math.round(diff/prev*1000)/10:null;
      return out('الفترة الحالية ('+W.from+' → '+W.to+'): '+money(cur)+'\nالفترة السابقة ('+prevFrom+' → '+prevTo+'): '+money(prev)+'\nالفرق: '+money(diff)+(pct!=null?' ('+pct+'%)':''),'من فواتير النسخة بعد خصم المرتجع','sales');
    }
    if(key==='why'){
      var DE=root.HSBI_DECISION_ENGINE;
      var list=DE&&DE.analyze?DE.analyze(D):null;
      if(list&&list.items)list=list.items;
      if(!list||!list.length)return out('مفيش قرار محسوب أفتكره. افتح «مركز القرارات» على الرئيسية وهتلاقي الأسباب والأرقام ورا كل قرار.','','home');
      var one=list[0];
      return out((one.title||'')+'\nالسبب: '+((one.evidence||[]).join(' · ')||one.summary||'')+'\nالإجراء المقترح: '+(one.action||'راجع الشاشة'),'من محرك القرارات على نفس النسخة','home');
    }
    if(key==='sales'){
      const mo=monthFrom(q,D);
      if(mo){
        const days=(D.days||[]).filter(d=>String(d.date||'').slice(0,7)===mo.key&&valid(d.total));
        if(!days.length)return out(NA+': مفيش أيام بيع مسجلة لشهر '+mo.label+' في النسخة.','');
        const total=days.reduce((n,d)=>n+Number(d.total),0);
        return out('صافي بيع '+mo.label+': '+money(total)+' في '+count(days.length)+' يوم حركة.','من أيام البيع بعد استبعاد المرتجعات','sales');
      }
      const _wr3=winRange();
      const x=root.HSBI_COMPARE&&root.HSBI_COMPARE.summarize(D,_wr3.from,_wr3.to);
      if(!x||x.sales==null)return out(NA+': مفيش بيانات مبيعات كاملة للفترة.','');
      return out(money(x.sales)+' صافي بيع بعد المرتجعات في '+count(x.count)+' فاتورة، بمتوسط '+money(x.perDay)+' في اليوم.','من فواتير الفترة بعد استبعاد المرتجعات','sales');
    }
    if(key==='balance'){
      const t=topDebtors(D,1);
      if(!t)return out(NA+': حساب الأرصدة غير متاح.','');
      return out(money(t.total)+' إجمالي أرصدة العملاء على '+t.known+' عميل'+(t.unknown?(' · '+t.unknown+' عميل رصيدهم '+NA):'')+(t.cash?(' · «عميل نقدي» خارج الحساب: '+money(t.cash)):''),'من رصيد أول المدة والمديونية والمدفوعات','customers');
    }
    if(key==='paid'){
      const x=root.HSBI_COLLECTIONS&&root.HSBI_COLLECTIONS.summarize(D);
      if(!x)return out(NA+': جدول السداد غير موجود في النسخة.','');
      /* Collections are two streams: the amount recorded with each invoice, and
         the separately typed receipts. Reporting only the smaller one reads as a
         collapse in collections. */
      const names=new Map((D.customers||[]).map(c=>[String(c.code),c.name||String(c.code)]));
      const top=(x.byCustomer||[]).filter(c=>c.all>0)[0];
      return out(money(x.collected)+' إجمالي المحصّل في الفترة: '+money(x.embedded.total)+' مسجّل مع الفواتير و'+money(x.total)+' سداد نقدي مستقل'+
        (top?(' · أكتر عميل سدادًا: '+(names.get(String(top.code))||top.code)+' بـ '+money(top.all)):'')+
        (x.missing?(' · '+x.missing+' عملية مبلغها '+NA):''),'من دائن الفواتير وجدول السداد','collections');
    }
    if(key==='shortage'){
      const s=D.inventory&&D.inventory.shortages;
      if(!s||s.available===false||!Array.isArray(s.rows))return out(NA+': '+(s&&s.reason?s.reason:'الحد الأدنى للمخزون غير موجود في النسخة.'),'');
      if(!s.rows.length)return out('مفيش صنف تحت الحد الأدنى المسجل.','inventory');
      return out(count(s.rows.length)+' صنف تحت الحد الأدنى. أولهم: '+s.rows.slice(0,5).map(r=>(r.name||r.code)).join(' · '),'من الحد الأدنى المسجل لكل صنف','inventory');
    }
    if(key==='profit'){
      const p=root.HSBI_PROFIT&&root.HSBI_PROFIT.calculate?root.HSBI_PROFIT.calculate((D.profitSource&&D.profitSource.invoices)||D.invoices||[],(D.profitSource&&D.profitSource.cutoff)||m.period_to):null;
      if(!p||!p.total)return out(NA+': حساب الربح غير متاح في النسخة.','');
      const R=p.total, c=root.HSBI_PROFIT.coverage(R), profit=R.netRevenue-R.cost;
      return out('مجمل الربح المحسوب '+money(profit)+' على صافي بيع '+money(R.netRevenue)+'، والتغطية '+(c==null?NA:(c*100).toFixed(1)+'%')+' من قيمة السطور.','من سطور الفواتير وتكلفة الشراء','profit');
    }
    return out('مفيش إجابة للسؤال ده. جرّب: صافي المبيعات، صافي بيع <شهر>، قارن <شهرين>، المديونيات، مين عليه أكتر من <مبلغ>، التحصيلات، رصيد <اسم عميل>، فاتورة <رقم>، أكبر المديونيات، أفضل عميل، أفضل شهر، مين ماشتراش، كام فاتورة، مبيعات <صنف>، عملاء <منطقة>، المخزون، مجمل الربح.','');
  }

  root.HSBI_ASK={classify,answer};
  if(!root.HSBI_AREAS)return;
  const CHIPS=[
    ['صافي المبيعات كام؟','صافي المبيعات كام؟'],
    ['المديونيات كام؟','المديونيات كام؟'],
    ['التحصيلات كام؟','التحصيلات كام؟'],
    ['أكبر المديونيات','مين عليه أكتر فلوس؟'],
    ['أفضل شهر','أفضل شهر إيه؟'],
    ['مين ماشتراش من 90 يوم','مين ماشتراش من 90 يوم؟'],
    ['أصناف ناقصة','فيه أصناف ناقصة؟'],
    ['مجمل الربح','مجمل الربح كام؟'],
    ['أكبر صنف','أكبر صنف بالقيمة؟'],
    ['فاتورة 19150','فاتورة 19150'],
    ['رصيد 109','رصيد 109']
  ];
  root.HSBI_AREAS.add('assistant','اسأل عن الأرقام','أسئلة عربية بإجابات محسوبة من النسخة المعروضة. مفيش خدمة خارجية ولا إرسال للسؤال.',function(target,D,A){
    const form=A.node('form',null,'report-filters'), label=A.node('label','سؤالك'), input=A.node('input');
    input.type='search';input.maxLength=150;input.autocomplete='off';input.placeholder='مثال: رصيد 109، أو مين عليه أكتر فلوس؟';
    label.append(input);
    const submit=A.node('button','اعرض الإجابة','btn primary');submit.type='submit';form.append(label,submit);
    const chips=A.node('div',null,'area-actions'), out=A.node('div');out.id='askOut';out.setAttribute('aria-live','polite');
    function show(text){
      const r=answer(D,text);
      out.replaceChildren();
      const card=A.block(out,text);
      card.append(A.node('p',r.body));
      if(r.source)card.append(A.node('p','المصدر: '+r.source,'hint'));
      if(r.open)card.append(A.action('افتح الشاشة',()=>A.open(r.open.split(':')[0]),'primary'));
      else card.append(A.node('p',A.period(D.meta),'hint'));
    }
    for(const [label2,q] of CHIPS)chips.append(A.action(label2,()=>{input.value=q;show(q);}));
    form.onsubmit=e=>{e.preventDefault();show(input.value);};
    target.append(form,chips,out);
  });
})(typeof window==='undefined'?module.exports:window);
