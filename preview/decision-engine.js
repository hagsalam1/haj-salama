/* HSBI Decision Engine v1
 * Deterministic recommendations from the currently published dataset.
 * No write operations, no hidden forecasts, and every recommendation exposes its evidence.
 */
(function(root){
  'use strict';
  const num=v=>(v!==null&&v!==undefined&&String(v).trim()!==''&&Number.isFinite(Number(v)))?Number(v):null;
  const day=v=>{const s=String(v||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return '';const t=Date.parse(s+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s?s:'';};
  const round=v=>Math.round(v*100)/100;
  const daysBetween=(a,b)=>{const x=Date.parse(a+'T00:00:00Z'),y=Date.parse(b+'T00:00:00Z');return Number.isFinite(x)&&Number.isFinite(y)?Math.floor((y-x)/86400000):null;};
  const signed=v=>v.kind==='saleback'?-1:1;
  function salesWindow(rows,from,to){return rows.filter(v=>day(v.date)&&v.date>=from&&v.date<=to&&(v.kind==='sale'||v.kind==='saleback'));}
  function sumSales(rows){let n=0,missing=0;for(const r of rows){const v=num(r.total);if(v===null)missing++;else n+=signed(r)*Math.abs(v);}return {value:round(n),missing,count:rows.length};}
  function analyze(D){
    const meta=D.meta||{}, end=day(meta.period_to)||'', invoices=Array.isArray(D.allInvoices)?D.allInvoices:(D.invoices||[]), out=[];
    const add=(o)=>out.push(Object.assign({score:0,confidence:'متوسطة',evidence:[],source:[],action:'راجع التفاصيل قبل اتخاذ الإجراء.'},o));
    if(!end)return {items:[],coverage:coverage(D),generated:0,period:{from:'',to:''}};
    const last30=new Date(Date.parse(end+'T00:00:00Z')-29*86400000).toISOString().slice(0,10);
    const prevEnd=new Date(Date.parse(end+'T00:00:00Z')-30*86400000).toISOString().slice(0,10);
    const prevStart=new Date(Date.parse(end+'T00:00:00Z')-59*86400000).toISOString().slice(0,10);
    const recent=salesWindow(invoices,last30,end), prior=salesWindow(invoices,prevStart,prevEnd), a=sumSales(recent), b=sumSales(prior);
    if(a.missing===0&&b.missing===0&&b.value>0&&recent.length>=3&&prior.length>=3){
      const change=(a.value-b.value)/b.value*100;
      if(change<=-15)add({id:'sales-drop',category:'المبيعات',priority:change<=-30?'عالية':'متوسطة',score:Math.min(95,55+Math.abs(change)),title:'انخفاض ملحوظ في المبيعات',summary:'صافي آخر 30 يوم أقل من الـ30 يوم اللي قبلهم.',evidence:['آخر 30 يوم: '+a.value.toLocaleString('en-US')+' جنيه','الـ30 يوم السابقة: '+b.value.toLocaleString('en-US')+' جنيه','التغير: '+round(change)+'%'],source:['invoice_sale.invoice_date','invoice_sale.invoice_total','invoice_sale.invoice_type'],action:'راجع العملاء اللي قلّ شراؤهم، وتأكد من توافر الأصناف والأسعار وحركة المندوبين قبل تغيير الأسعار.',confidence:'مرتفعة'});
      else if(change>=25)add({id:'sales-rise',category:'المبيعات',priority:'متوسطة',score:55,title:'زيادة قوية في المبيعات',summary:'صافي آخر 30 يوم أعلى من الفترة السابقة.',evidence:['آخر 30 يوم: '+a.value.toLocaleString('en-US')+' جنيه','الـ30 يوم السابقة: '+b.value.toLocaleString('en-US')+' جنيه','التغير: +'+round(change)+'%'],source:['invoice_sale.invoice_date','invoice_sale.invoice_total','invoice_sale.invoice_type'],action:'حدد العملاء والأصناف اللي قادت الزيادة، وتأكد إن المخزون والتحصيل قادرين يغطوا التوسع.',confidence:'مرتفعة'});
    }
    // Customer credit exposure and inactivity.
    const customers=D.customers||[], debtors=[], cashCodes=new Set();
    for(const c of customers){
      if(root.HSBI_ACCOUNTS&&root.HSBI_ACCOUNTS.isCash(c)){cashCodes.add(String(c.code));continue;}
      const account=root.HSBI_ACCOUNTS&&root.HSBI_ACCOUNTS.account(D,c.code);
      const bal=account?num(account.closing):null;
      if(bal===null||bal<=0)continue;
      const dates=[day(c.last_purchase),day(c.last_payment)].filter(Boolean).sort();
      const last=dates.length?dates[dates.length-1]:'';const age=last?daysBetween(last,end):null;
      if(age===null||age>=60)debtors.push({c,balance:bal,age});
    }
    debtors.sort((x,y)=>y.balance-x.balance);
    const old=debtors.filter(x=>x.age===null||x.age>=90), oldSum=round(old.reduce((s,x)=>s+x.balance,0));
    if(old.length)add({id:'debt-followup',category:'التحصيل',priority:oldSum>=100000?'عالية':'متوسطة',score:Math.min(96,50+Math.log10(Math.max(1,oldSum))*8+old.length/5),title:'مديونيات محتاجة متابعة',summary:old.length+' عميل عليهم رصيد ومفيش لهم حركة شراء/سداد حديثة كفاية.',evidence:['عدد العملاء: '+old.length,'إجمالي الرصيد: '+oldSum.toLocaleString('en-US')+' جنيه','أكبر رصيد: '+(old[0]?.c.name||old[0]?.c.code||'—')+' · '+old[0]?.balance.toLocaleString('en-US')+' جنيه'],source:['openings.amount','invoice.debtor','invoice.creditor','payments.amount','customers.last_purchase','customers.last_payment'],action:'ابدأ بأكبر الأرصدة، راجع آخر كشف حساب مع العميل، وحدد موعد متابعة وتحصيل موثق. لا تعتبر الرصيد مستحقًا نهائيًا قبل مطابقة الحساب.',confidence:old.every(x=>x.age!==null)?'مرتفعة':'متوسطة'});
    // Customers who bought in the previous 30 days but disappeared from the latest 30.
    const customerRecent=new Map(),customerPrior=new Map();
    for(const v of invoices){if(v.kind!=='sale'||!day(v.date)||v.customer_code==null||v.customer_code==='')continue;const k=String(v.customer_code);if(cashCodes.has(k))continue;const n=num(v.total);if(n===null)continue;if(v.date>=last30&&v.date<=end)customerRecent.set(k,(customerRecent.get(k)||0)+Math.abs(n));else if(v.date>=prevStart&&v.date<=prevEnd)customerPrior.set(k,(customerPrior.get(k)||0)+Math.abs(n));}
    const silent=[...customerPrior.entries()].filter(([k])=>!customerRecent.has(k)).sort((x,y)=>y[1]-x[1]);
    if(silent.length>=5){const value=silent.reduce((s,x)=>s+x[1],0);add({id:'customer-churn',category:'العملاء',priority:silent.length>=15?'عالية':'متوسطة',score:Math.min(89,48+silent.length*1.6),title:'عملاء كانوا نشطين واختفوا من آخر شهر',summary:silent.length+' عميل اشتروا في الـ30 يوم السابقة ولم يظهر لهم بيع في آخر 30 يوم.',evidence:['عدد العملاء: '+silent.length,'قيمة مشترياتهم في الفترة السابقة: '+round(value).toLocaleString('en-US')+' جنيه','أكبر عميل بينهم: '+(silent[0][0])+' · '+round(silent[0][1]).toLocaleString('en-US')+' جنيه'],source:['invoice_sale.customer_cod','invoice_sale.invoice_total','invoice_sale.invoice_date'],action:'راجع أسباب توقف كل عميل: عدم توافر صنف، سعر، تأخر تسليم، أو رصيد. ابدأ بأكبر العملاء قيمةً، ولا تفترض سبب التوقف دون سؤال العميل.',confidence:'مرتفعة'});}
    // Item-level sales decline using line totals, only when the same item has enough observations in both windows.
    const itemWindows=[new Map(),new Map()];
    for(const v of invoices){if(v.kind!=='sale'||!day(v.date))continue;const ix=v.date>=last30&&v.date<=end?0:(v.date>=prevStart&&v.date<=prevEnd?1:-1);if(ix<0)continue;for(const l of v.lines||[]){const n=num(l.line_total);if(n===null||l.item_code==null)continue;const k=String(l.item_code),o=itemWindows[ix].get(k)||{name:l.item_name||k,value:0,lines:0};o.value+=Math.abs(n);o.lines++;itemWindows[ix].set(k,o);}}
    const itemDrops=[];for(const [k,p] of itemWindows[1]){const c=itemWindows[0].get(k);if(p.value>0&&p.lines>=3&&(!c||c.value<=p.value*.7))itemDrops.push({code:k,name:(c&&c.name)||p.name,prior:p.value,current:c?c.value:0,drop:1-(c?c.value:0)/p.value});}
    itemDrops.sort((x,y)=>y.prior-x.prior);if(itemDrops.length>=3){const impact=itemDrops.reduce((s,x)=>s+x.prior-x.current,0);add({id:'item-sales-drop',category:'الأصناف',priority:itemDrops.length>=10?'عالية':'متوسطة',score:Math.min(88,50+itemDrops.length),title:'أصناف انخفض بيعها مقارنة بالشهر السابق',summary:itemDrops.length+' صنف انخفضت قيمة بيعه 30% أو أكثر أو لم يظهر له بيع في آخر شهر.',evidence:itemDrops.slice(0,5).map(x=>x.name+' · من '+round(x.prior).toLocaleString('en-US')+' إلى '+round(x.current).toLocaleString('en-US')+' جنيه'),source:['invoice.item_cod','invoice.item_total','invoice.invoice_date'],action:'راجع توافر الأصناف وسعرها وحركة العملاء والمندوبين. استبعد اختلاف الوحدة أو توقف التوريد قبل اعتبار الانخفاض مشكلة طلب.',confidence:'متوسطة'});}
    // Stockout candidates: recent demand exists while the extracted balance is zero or negative.
    const balances=D.inventory&&D.inventory.balances, recentDemand=new Map();
    for(const v of invoices){if(v.kind!=='sale'||!day(v.date)||v.date<last30||v.date>end)continue;for(const l of v.lines||[]){const k=String(l.item_code??'');if(!k)continue;const n=num(l.qty);const x=recentDemand.get(k)||{name:l.item_name||k,qty:0,lines:0};if(n!==null)x.qty+=Math.abs(n);x.lines++;recentDemand.set(k,x);}}
    if(balances&&balances.available!==false&&Array.isArray(balances.rows)){const byCode=new Map(balances.rows.map(x=>[String(x.code),x]));const zero=[...recentDemand.entries()].filter(([k])=>{const b=byCode.get(k);return b&&num(b.qty)===0;});if(zero.length)add({id:'zero-stock-demand',category:'المخزون',priority:zero.length>=5?'عالية':'متوسطة',score:Math.min(91,52+zero.length*3),title:'أصناف عليها طلب ورصيدها صفر',summary:zero.length+' صنف ظهر له بيع خلال آخر 30 يوم ورصيده المستخرج صفر أو أقل.',evidence:zero.slice(0,6).map(([k,x])=>x.name+' · كمية مباعة '+round(x.qty)+' · '+x.lines+' سطر بيع'),source:['inventory.item_inventory','invoice.item_cod','invoice.item_quantity','invoice.invoice_date'],action:'تحقق من الرصيد الفعلي بالمخزن أولًا، ثم راجع فواتير الشراء والتحويلات والبيع. قد يكون السبب توقيت النسخة أو اختلاف وحدة القياس.',confidence:'متوسطة'});}
    // Return ratio, only when both sales and returns are observable.
    let gross=0,returns=0,returnCount=0,saleCount=0;
    for(const v of invoices){if(!day(v.date)||v.date<last30||v.date>end)continue;const n=num(v.total);if(n===null)continue;if(v.kind==='sale'){gross+=Math.abs(n);saleCount++;}else if(v.kind==='saleback'){returns+=Math.abs(n);returnCount++;}}
    if(gross>0&&returns/gross>=.05&&returnCount>=2)add({id:'returns-rate',category:'الجودة والمرتجعات',priority:returns/gross>=.12?'عالية':'متوسطة',score:Math.min(90,48+returns/gross*220),title:'نسبة مرتجعات تستحق الفحص',summary:'قيمة المرتجعات مرتفعة مقارنة بالبيع خلال آخر 30 يوم.',evidence:['البيع قبل المرتجعات: '+round(gross).toLocaleString('en-US')+' جنيه','المرتجعات: '+round(returns).toLocaleString('en-US')+' جنيه','النسبة: '+round(returns/gross*100)+'%','عدد فواتير المرتجع: '+returnCount],source:['invoice_sale.invoice_type','invoice_sale.invoice_total','invoice_sale.invoice_date'],action:'حلّل المرتجعات حسب الصنف والعميل وسبب الإرجاع، وراجع الجودة والتعبئة والتسليم قبل تحميل مندوب أو عميل المسؤولية.',confidence:'مرتفعة'});
    // Inventory without sales for 60+ days.
    const stale=D.inventory&&D.inventory.stale;
    if(stale&&stale.available!==false&&Array.isArray(stale.rows)&&stale.rows.length){const top=stale.rows.slice().sort((x,y)=>(y.days??99999)-(x.days??99999)).slice(0,5);add({id:'stale-stock',category:'المخزون',priority:stale.rows.length>=10?'عالية':'متوسطة',score:Math.min(88,48+stale.rows.length*2),title:'مخزون بطيء الحركة أو بلا بيع',summary:stale.rows.length+' صنف عنده رصيد ولم يظهر له بيع خلال نافذة الركود المسجلة.',evidence:top.map(x=>(x.name||x.code)+' · '+(x.days==null?'لا يوجد بيع مسجل':x.days+' يوم دون بيع')+' · رصيد '+(x.qty??'غير معلوم')),source:['inventory.item_inventory','invoice.item_cod','invoice.invoice_date'],action:'راجع الكمية الفعلية والصلاحية والتخزين، ثم فكّر في عرض أو تحويل مخزون بعد التأكد من هامش الربح وتكلفة التخزين.',confidence:'متوسطة'});}
    // Concentration risk among customers.
    const byCustomer=new Map();for(const v of invoices){if(v.kind!=='sale'||!day(v.date)||v.date<last30||v.date>end||v.customer_code==null||v.customer_code==='')continue;const k=String(v.customer_code);if(cashCodes.has(k))continue;const n=num(v.total);if(n===null)continue;byCustomer.set(k,(byCustomer.get(k)||0)+Math.abs(n));}
    const vals=[...byCustomer.values()].sort((x,y)=>y-x), total=vals.reduce((s,x)=>s+x,0), top5=vals.slice(0,5).reduce((s,x)=>s+x,0);
    if(total>0&&top5/total>=.55&&byCustomer.size>=6)add({id:'customer-concentration',category:'المخاطر التجارية',priority:top5/total>=.75?'عالية':'متوسطة',score:Math.min(85,45+top5/total*45),title:'البيع معتمد على عدد محدود من العملاء',summary:'أكبر 5 حسابات عملاء يمثلون نسبة كبيرة من إجمالي البيع المسجل بأكواد عملاء قبل خصم المرتجعات خلال آخر 30 يوم.',evidence:['أكبر 5 عملاء: '+round(top5).toLocaleString('en-US')+' جنيه','من إجمالي '+round(total).toLocaleString('en-US')+' جنيه','نسبة التركّز: '+round(top5/total*100)+'%'],source:['invoice_sale.customer_cod','invoice_sale.invoice_total','invoice_sale.invoice_date'],action:'حافظ على العملاء الكبار، وفي نفس الوقت وسّع قاعدة العملاء النشطين حتى لا تتأثر المبيعات بتوقف عميل واحد.',confidence:'مرتفعة'});
    // Source data quality findings.
    if(root.HSBI_REVIEW&&typeof root.HSBI_REVIEW.inspect==='function'){
      try{const q=root.HSBI_REVIEW.inspect(D), flags=q.flags||[];if(flags.length)add({id:'data-quality',category:'سلامة البيانات',priority:flags.length>=20?'عالية':'متوسطة',score:Math.min(92,45+flags.length),title:'مراجعة جودة البيانات قبل الاعتماد',summary:flags.length+' إشارة مراجعة محاسبية/بيانية في النسخة الحالية.',evidence:flags.slice(0,5).map(x=>x.message||x.type||'إشارة مراجعة') ,source:['invoice','invoice_sale','customers'],action:'راجع الفواتير والإشارات واحدة واحدة في البرنامج الأصلي. لا تعدّل الأرقام تلقائيًا ولا تعتبر كل إشارة خطأ مؤكدًا.',confidence:'متوسطة'});}catch{}
    }
    const cov=coverage(D);
    if(cov.unmapped>0)add({id:'source-coverage',category:'اكتمال البيانات',priority:'عالية',score:94,title:'التحليل لا يرى كل أقسام البرنامج بعد',summary:cov.unmapped+' جدول مصدر مفهرس لكن سجلاته لم تدخل التحليلات المنظمة.',evidence:['جداول مفهرسة: '+cov.indexed,'جداول مرتبطة حاليًا: '+cov.mapped,'جداول تحتاج محللًا: '+cov.unmapped,'جداول بلا رأس بيانات: '+cov.catalogOnly],source:['SQL Server system catalog','tableCatalog'],action:'استكمل محللات الموردين والمشتريات والمصروفات والخزنة والبنك والمندوبين قبل الاعتماد على الربح الصافي أو التدفق النقدي أو مقارنة الموردين.',confidence:'مرتفعة'});
    const order={عالية:3,متوسطة:2,منخفضة:1};out.sort((x,y)=>(order[y.priority]||0)-(order[x.priority]||0)||y.score-x.score);
    return {items:out,coverage:cov,generated:out.length,period:{from:prevStart,to:end}};
  }
  function coverage(D){const m=D.meta||{};return {total:Number(m.source_table_count)||0,indexed:Number(m.indexed_source_table_count)||0,mapped:Number(m.mapped_source_table_count)||0,unmapped:Number(m.unmapped_source_table_count)||0,catalogOnly:Number(m.catalog_only_source_table_count)||0};}
  function render(target,D,A){
    const result=analyze(D),fmt=x=>Number(x||0).toLocaleString('en-US');
    const summary=A.block(target,'ملخص القرارات','المحرك يقرأ النسخة المعروضة فقط. التوصيات للمراجعة وليست أوامر تنفيذ أو توقعات مضمونة.');
    const high=result.items.filter(x=>x.priority==='عالية').length, medium=result.items.filter(x=>x.priority==='متوسطة').length;
    summary.append(A.node('p','ظهر '+result.generated+' قرار/تنبيه قابل للمراجعة: '+high+' أولوية عالية و'+medium+' متوسطة.','big'));
    summary.append(A.node('p','فترة مقارنة المبيعات: '+result.period.from+' إلى '+result.period.to+'.','hint'));
    if(!result.items.length)A.warn(summary,'لم تظهر توصية من القواعد الحالية. هذا لا يثبت خلو الشركة من المشكلات؛ بعض الأقسام لم تُستخرج بعد.');
    for(const x of result.items){
      const b=A.block(target,x.title,x.summary), tag=A.node('span',x.priority,'decision-priority '+(x.priority==='عالية'?'high':'mid'));b.insertBefore(tag,b.children[1]||null);
      b.append(A.node('p','التصنيف: '+x.category+' · الثقة: '+x.confidence,'hint'));
      const ul=A.node('ul',null,'decision-evidence');for(const e of x.evidence)ul.append(A.node('li',e));
      if(ul.children.length)b.append(ul);
      b.append(A.node('p','الخطوة المقترحة: '+x.action,'decision-action'));
      b.append(A.node('p','مصدر الحساب: '+x.source.join(' · '),'hint'));
    }
    const gaps=A.block(target,'أقسام تنتظر استكمال الاستخراج');
    gaps.append(A.node('p','الموردون والمشتريات والمصروفات والخزنة والبنك والمندوبون وحدود إعادة الطلب لا تدخل حاليًا في القرارات إلا بعد استخراج سجلاتها وربط أعمدتها.','hint'));
    gaps.append(A.node('p','المحرك لا يخترع هامش ربح أو سيولة أو كمية ناقصة أو توقع طلب عندما تكون البيانات المطلوبة غير متاحة.','hint'));
  }
  function preview(D){
    const host=document.getElementById('decisionPreviewBody');if(!host)return;
    const r=analyze(D);host.replaceChildren();
    if(!r.items.length){const p=document.createElement('p');p.className='hint';p.textContent='مفيش قرار واضح من القواعد الحالية. راجع اكتمال البيانات قبل اعتبار ده مؤشر سلامة.';host.append(p);return;}
    for(const x of r.items.slice(0,4)){
      const card=document.createElement('article');card.className='decision-preview-item';
      const badge=document.createElement('span');badge.className='decision-priority '+(x.priority==='عالية'?'high':'mid');badge.textContent=x.priority;
      const title=document.createElement('strong');title.textContent=x.title;
      const detail=document.createElement('span');detail.textContent=x.summary;
      card.append(badge,title,detail);host.append(card);
    }
  }
  root.HSBI_DECISION_ENGINE={analyze,coverage,render,preview};
  if(root.document){const openButton=root.document.getElementById('openDecisionCenter');if(openButton)openButton.addEventListener('click',function(){const b=root.document.querySelector('#moreAnalyticsNav [data-extra="decision-engine"]');if(b)b.click();});}
  if(root.HSBI_AREAS)root.HSBI_AREAS.add('decision-engine','مركز القرار','قرارات مرتبة حسب الأولوية: تحصيل، مبيعات، مرتجعات، مخزون، تركّز العملاء، وجودة البيانات.',render);
})(window);
