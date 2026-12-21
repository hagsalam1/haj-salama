/* Convert parsed snapshot documents into the analytics view. No Firestore writes. */
(function(root){
  'use strict';
  /* توحيد التواريخ: الباك فيه تواريخ بأكثر من شكل. بنقبل الصيغ الواضحة، والملتبس
     (يوم وشهر الاتنين ≤ 12) بنفسّره يوم/شهر ونعدّه في عدّاد منفصل عشان يبان مش يتخفي. */
  const dateStats={converted:0,ambiguous:0,serial:0,unparsed:0};
  function iso(x){
    if(x==null||x==='')return '';
    if(typeof x==='number'&&Number.isFinite(x)){ /* تاريخ إكسل التسلسلي */
      if(x>20000&&x<80000){const ms=Math.round((x-25569)*86400000);const d=new Date(ms);if(Number.isFinite(d.getTime())){dateStats.serial++;return d.toISOString().slice(0,10);}}
      dateStats.unparsed++;return '';
    }
    const t=String(x).trim();
    if(/^\d{4}-\d{2}-\d{2}$/.test(t)){
      const d=Date.parse(t+'T00:00:00Z');
      if(Number.isFinite(d)&&new Date(d).toISOString().slice(0,10)===t)return t;
      dateStats.unparsed++;return '';
    }
    let m=t.match(/^(\d{4})[\/.\-](\d{1,2})[\/.\-](\d{1,2})/);
    if(m){const y=+m[1],mo=+m[2],da=+m[3];if(mo>=1&&mo<=12&&da>=1&&da<=31){const s2=y+'-'+String(mo).padStart(2,'0')+'-'+String(da).padStart(2,'0');const d=Date.parse(s2+'T00:00:00Z');if(Number.isFinite(d)&&new Date(d).toISOString().slice(0,10)===s2){dateStats.converted++;return s2;}}}
    m=t.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})/);
    if(m){
      const a=+m[1],b=+m[2],y=+m[3];
      let da,mo;
      if(a>12&&b<=12){da=a;mo=b;}
      else if(b>12&&a<=12){da=b;mo=a;}
      else if(a<=12&&b<=12){da=a;mo=b;dateStats.ambiguous++;}
      else {dateStats.unparsed++;return '';}
      const s2=y+'-'+String(mo).padStart(2,'0')+'-'+String(da).padStart(2,'0');
      const d=Date.parse(s2+'T00:00:00Z');
      if(Number.isFinite(d)&&new Date(d).toISOString().slice(0,10)===s2){dateStats.converted++;return s2;}
    }
    dateStats.unparsed++;return '';
  }
  function finite(x){return (typeof x==='number'||(typeof x==='string'&&x.trim()))&&Number.isFinite(Number(x));}
  function shape(raw,opts){
    opts=opts||{};
    const meta=Object.assign({},raw.meta||{}), summary=raw.summary||{};
    const source=String(meta.source||summary.source||opts.filename||'');
    const cutoff=iso(meta.day)||iso((source.match(/^\d{4}-\d{2}-\d{2}(?=--|[._ ]|$)/)||[])[0]);
    /* استرجاع الرؤوس اللي المستندات ما وصلتش: المستخرج بيقرا رؤوس البيع والشراء كلها
       (sale_invoices / buy_invoices)، فأي رأس مش موجود في المستندات بنضيفه بدل ما يختفي،
       وبنعدّ اللي اتضاف واللي اتدمج برقم مكرر — عشان الفرق يبقى مفسّر. */
    const baseInvoices=Array.isArray(raw.invoices)?raw.invoices:[];
    const recoveredStats={recovered:0,duplicate:0,fromLines:0,headers:0,present:0};
    const invoices=(function(list){
      const out=list.slice();
      const seen=new Map();
      /* المفتاح = النوع + الرقم: رقم الفاتورة ممكن يتكرر بين البيع والشراء، والفواتير
         لازم تتحسب مرتين في الحالة دي مش تتدمج. */
      const kindKey=(k)=>{
        const t=String(k||'').toLowerCase();
        if(t==='purchase'||t==='buy'||t==='buyback')return 'purchase';
        if(t==='saleback'||t==='return')return 'saleback';
        if(t==='sale')return 'sale';
        return t||'other';
      };
      /* المفتاح = النوع + الرقم + التاريخ. رقم الفاتورة بيتكرر كتير (فروع/سنين مختلفة)،
         فالمفتاح القديم كان بيدمج فواتير مختلفة ويضيّع رؤوس. التاريخ بيمنع الدمج الغلط
         وبيخلّي التكرار الحقيقي (نفس الفاتورة مرتين) هو اللي بيتشال. */
      const normDate=(d)=>{const s=String(d||'').replace(/\//g,'-');const m=s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);if(!m)return s.slice(0,10);return m[1]+'-'+('0'+m[2]).slice(-2)+'-'+('0'+m[3]).slice(-2);};
      const keyOf=(kind,num,date)=>kindKey(kind)+'|'+String(num)+'|'+normDate(date);
      for(const v of out){if(v&&v.number!=null){const k=keyOf(v.kind,v.number,v.date);seen.set(k,(seen.get(k)||0)+1);}}
      const add=(h,kind)=>{
        if(!h||h.number==null){recoveredStats.noNumber=(recoveredStats.noNumber||0)+1;return;}
        recoveredStats.headers=(recoveredStats.headers||0)+1;
        const key=keyOf(kind,h.number,h.date);
        if(seen.has(key)){recoveredStats.present=(recoveredStats.present||0)+1;return;}
        out.push({id:'ext-'+kind+'-'+key,number:h.number,date:h.date||'',total:h.total==null?null:Number(h.total),
          paid:null,discount:h.discount==null?null:Number(h.discount),kind:kind,
          customer_code:h.customer_code==null?'':h.customer_code,customer_name:h.customer_name||h.customer||'',
          type_label:h.type_label||h.type||'',debtor:h.debtor==null?null:Number(h.debtor),creditor:h.creditor==null?null:Number(h.creditor),
          is_opening_row:!!h.is_opening_row,
          flow:'',lines:[],recovered:true});
        seen.set(key,1);recoveredStats.recovered++;
      };
      recoveredStats.baseCount=out.length;
      const e=raw.ext||{};
      if(Array.isArray(e.sale_invoices))e.sale_invoices.forEach(h=>add(h,(h&&h.kind==='saleback')?'saleback':'sale'));
      if(Array.isArray(e.buy_invoices))e.buy_invoices.forEach(h=>add(h,'purchase'));
      /* المصدر التاني: جدول السطور (invoice) — بنجمّع السطور برقم الفاتورة ونبني منها رؤوس
         ناقصة. ده مستقل عن mapping الـwasm، فبيغطي أي رأس ما وصلش ك مستند. */
      const groups=new Map();
      const pushLine=(r,kind)=>{
        if(!r||r.number==null)return;
        const k=String(r.number);
        const g=groups.get(k)||{number:r.number,kind:kind,date:'',total:0,count:0,customer:'',supplier:'',party:null};
        const q=Number(r.qty),pr=Number(r.price);
        if(Number.isFinite(q)&&Number.isFinite(pr))g.total+=q*pr;
        g.count++;
        if(r.date&&(!g.date||String(r.date)<g.date))g.date=String(r.date);
        const pcode=(kind==='purchase')?(r.supplier_code!=null?r.supplier_code:r.party_code):(r.customer_code!=null?r.customer_code:r.party_code);
        if(g.party==null&&pcode!=null&&pcode>0)g.party=String(pcode);
        if(!g.customer&&r.customer_name)g.customer=r.customer_name;
        if(!g.supplier&&r.supplier_name)g.supplier=r.supplier_name;
        groups.set(k,g);
      };
      if(e.invoice_lines){
        (e.invoice_lines.sale||[]).forEach(r=>pushLine(r,'sale'));
        (e.invoice_lines.buy||[]).forEach(r=>pushLine(r,'purchase'));
      }
      groups.forEach(g=>{
        const key=keyOf(g.kind,g.number,g.date);
        if(seen.has(key))return;
        out.push({id:'lines-'+g.kind+'-'+key,number:g.number,date:g.date,total:g.total?Math.round(g.total*100)/100:null,
          paid:null,discount:null,kind:g.kind,customer_code:(g.kind==='sale'||g.kind==='saleback')?(g.party||''):'',supplier_code:(g.kind==='purchase')?(g.party||''):'',customer_name:g.customer||'',
          type_label:'',debtor:g.kind==='sale'?(Math.round(g.total*100)/100):null,creditor:null,
          flow:'',lines:[],recovered:true,from_lines:true,line_count:g.count});
        seen.set(key,1);recoveredStats.fromLines=(recoveredStats.fromLines||0)+1;
      });
      recoveredStats.total=out.length;
      return out;
    })(baseInvoices);
    meta.ext_recovery=recoveredStats;
    /* توحيد شكل التاريخ قبل أي مقارنة: السطور بتيجي "2026/12/07" والمقارنة النصية مع
       cutoff بصيغة ISO كانت بتعتبر كل تاريخ بالسلاش أكبر من الحد فترميه. بنحوّل مرة واحدة
       هنا، وكل المقارنات بعد كده على ISO. */
    for(const v of invoices){ if(v&&v.date){ const d=iso(v.date); if(d) v.date=d; } }
    for(const m of (raw.movements||[])){ if(m&&m.date){ const d=iso(m.date); if(d) m.date=d; } }
    for(const p2 of (Array.isArray(raw.payments)?raw.payments:[])){ if(p2&&p2.date){ const d=iso(p2.date); if(d) p2.date=d; } }
    for(const b of (Array.isArray(raw.buyInvoices)?raw.buyInvoices:[])){ if(b&&b.date){ const d=iso(b.date); if(d) b.date=d; } }
    /* تاريخ غير صالح (زي 2026-13-40) ميتحسبش «مستقبلي»: لازم iso() ترجّع تاريخ سليم. */
    const futureInvoices=invoices.filter(v=>{const d=iso(v.date);return d&&cutoff&&d>cutoff;});
    const invalidDateInvoices=invoices.filter(v=>!iso(v.date));
    const eligible=invoices.filter(v=>{const d=iso(v.date);return d&&(!cutoff||d<=cutoff);});
    const periodEnd=cutoff||eligible.reduce((x,v)=>v.date>x?v.date:x,'');
    /* الفترة = كل اللي في الملف. أول تاريخ موجود فعلًا في الفواتير والحركات والمدفوعات، مش نافذة 90 يوم. */
    const _dates=[];
    for(const v of invoices){const d=iso(v.date);if(d&&(!cutoff||d<=cutoff))_dates.push(d);}
    for(const m of (raw.movements||[])){const d=iso(m.date);if(d&&(!cutoff||d<=cutoff))_dates.push(d);}
    for(const p2 of (Array.isArray(raw.payments)?raw.payments:[])){const d=iso(p2.date);if(d&&(!cutoff||d<=cutoff))_dates.push(d);}
    for(const b of (Array.isArray(raw.buyInvoices)?raw.buyInvoices:[])){const d=iso(b.date);if(d&&(!cutoff||d<=cutoff))_dates.push(d);}
    const periodFrom=_dates.length?_dates.reduce((x,d)=>d<x?d:x,_dates[0]):'';
    const isWin=r=>{const d=iso(r.date)||r.date;return d&&(!periodFrom||d>=periodFrom)&&(!periodEnd||d<=periodEnd);};
    const rows=eligible.filter(isWin).sort((a,b)=>b.date.localeCompare(a.date)||String(b.number).localeCompare(String(a.number),'en',{numeric:true}));
    /* عدّادات مبنية على المصفوفة النهائية نفسها: أي رأس اتضاف واترمى بعد كده (تاريخ
       غير صالح أو بعد تاريخ النسخة) بيتعدّ لوحده، والمجموع لازم يساوي rows.length. */
    /* مطابقة صريحة: كل رأس في الملف لازم يكون له مصير مكتوب.
       total = baseCount + recovered (المضاف فعلًا) والفرق عن rows كله متفسّر بعدّادات. */
    const recon = {
      baseCount: recoveredStats.baseCount || 0,
      headersInExt: recoveredStats.headers || 0,
      headersAlreadyPresent: recoveredStats.present || 0,
      headersWithoutNumber: recoveredStats.noNumber || 0,
      recoveredFromExt: recoveredStats.recovered || 0,
      recoveredFromLines: recoveredStats.fromLines || 0,
      total: recoveredStats.total || invoices.length,
      droppedInvalidDate: invalidDateInvoices.length,
      droppedAfterSnapshotDate: futureInvoices.length,
      final: 0,
      unexplained: 0,
      ok: false
    };
    recon.final = eligible.filter(isWin).length;
    recon.unexplained = recon.total - recon.droppedInvalidDate - recon.droppedAfterSnapshotDate - recon.final;
    recon.ok = recon.unexplained === 0;
    recoveredStats.reconciliation = recon;
    const recNoDate=invoices.filter(v=>v&&v.recovered&&!iso(v.date)).length;
    const recFuture=invoices.filter(v=>v&&v.recovered&&iso(v.date)&&cutoff&&v.date>cutoff).length;
    const recInRows=rows.filter(v=>v&&v.recovered).length;
    const movements=(raw.movements||[]).filter(isWin), sourcePayments=Array.isArray(raw.payments)?raw.payments:[], invalidDatePayments=sourcePayments.filter(r=>!iso(r.date)), futurePayments=sourcePayments.filter(r=>iso(r.date)&&periodEnd&&r.date>periodEnd), payAll=sourcePayments.filter(r=>iso(r.date)&&(!periodEnd||r.date<=periodEnd)), payments=payAll.filter(isWin);
    const byDay=new Map(), lastPurchase=new Map(), lastPayment=new Map(), ledger=Object.create(null);
    for(const v of rows){
      if(v.kind!=='sale'&&v.kind!=='saleback')continue;
      if(!byDay.has(v.date))byDay.set(v.date,{date:v.date,total:0,invoices:[],missing:0});
      const d=byDay.get(v.date);d.invoices.push(v);if(finite(v.total))d.total+=(v.kind==='saleback'?-1:1)*Number(v.total);else d.missing++;
    }
    const days=[...byDay.values()].map(d=>d.missing?Object.assign(d,{total:null}):d);
    for(const v of eligible){const c=String(v.customer_code);if(v.kind==='sale'&&v.date>(lastPurchase.get(c)||''))lastPurchase.set(c,v.date);}
    for(const v of payAll){const c=String(v.customer_code);if(v.date>(lastPayment.get(c)||''))lastPayment.set(c,v.date);}
    const customers=(raw.customers||[]).map(c=>Object.assign({},c,{last_purchase:lastPurchase.get(String(c.code))||c.last_purchase||null,last_payment:lastPayment.get(String(c.code))||null}));
    for(const l of raw.ledgers||[])if(l.id!=null)ledger[String(l.id)]=l;
    const inv=Object.assign({},raw.inventory||{});
    if(Array.isArray(inv.balances))inv.balances={available:true,rows:inv.balances,count:inv.balances.length};
    if(!inv.balances)inv.balances={available:false,reason:'أرصدة المخزون غير موجودة في النسخة.'};
    if(!inv.shortages)inv.shortages={available:false,reason:'الحد الأدنى للمخزون غير موجود في النسخة.'};
    if(!inv.stale)inv.stale={available:false,reason:'لا توجد بيانات راكد في النسخة.'};
    inv.movements={available:!!raw.movements,rows:movements,count:movements.length,reason:'حركات المخزون غير موجودة في النسخة.'};
    /* ---------- المخزون من جدول الحركة (زي برنامج حساباتي) ----------
       البرنامج: رصيد الصنف = item.OpeningBalance + Σ(item_in − item_oute) من جدول invoice،
       مع استثناء الأصناف الخدمية (item_categorey = «خدمة»). بنحسبه من سطور الحركة المستخرجة:
       افتتاحي (+) · شراء (+) · بيع (−) · مرتجع بيع (+) · مرتجع شراء (−).
       لو السطور مش موجودة، بنسيب أرصدة جدول inventory ونقول إن مصدرها مختلف. */
    (function buildMovementStock(){
      const ext=raw.ext||{};
      const lines=ext.invoice_lines||{};
      const opening=Array.isArray(ext.item_opening)?ext.item_opening:[];
      const packing=Array.isArray(ext.item_packing)?ext.item_packing:[];
      const hasLines=(lines.sale&&lines.sale.length)||(lines.buy&&lines.buy.length)||(lines.opening&&lines.opening.length)||(lines.returns&&lines.returns.length);
      if(!hasLines)return;
      const cat=new Map();packing.forEach(p=>{if(p&&p.code!=null)cat.set(String(p.code),String(p.category||''));});
      const acc=new Map();
      const add=(r,delta)=>{ if(!r||r.item_code==null)return; const k=String(r.item_code);
        const o=acc.get(k)||{code:r.item_code,name:r.item_name||('صنف '+k),unit:r.unit||'',qty:0,in:0,out:0};
        const q=Number(r.qty); if(!Number.isFinite(q))return;
        o.qty+=delta*q; if(delta>0)o.in+=q; else o.out+=q; acc.set(k,o); };
      /* الافتتاحي من سطور «رصيد افتتاحي» نفسها — item_opening مشتق منها، فلو جمعنا
         الاتنين يبقى الافتتاحي مضاعف. */
      (lines.opening||[]).forEach(r=>add(r,1));
      (lines.buy||[]).forEach(r=>add(r,1));
      (lines.sale||[]).forEach(r=>add(r,-1));
      (lines.returns||[]).forEach(r=>{ const t=String(r.statement||r.type_raw||''); add(r, /buy|شراء/i.test(t)?-1:1); });
      const rows=[];let services=0;
      acc.forEach(o=>{
        const c=String(o.code);
        if(cat.get(c)==='خدمة'){services++;return;}
        rows.push({code:o.code,name:o.name,unit:o.unit,store:'',qty:Math.round(o.qty*1000)/1000,value:null,moved_in:Math.round(o.in*1000)/1000,moved_out:Math.round(o.out*1000)/1000});
      });
      rows.sort((a,b)=>(b.qty||0)-(a.qty||0));
      inv.balances={available:true,rows,count:rows.length,source:'movement',services_excluded:services,
        note:'الرصيد = افتتاحي الصنف + Σ(داخل − خارج) من سطور الحركة، مع استثناء الأصناف الخدمية. مجمّع على كل الفروع لأن سطر الحركة في النسخة مفيهوش فرع.'};
    })();

    /* ---------- النواقص من نفس مصدر الأرصدة ----------
       الحد الأدنى بييجي من بطاقة الصنف (item_prices.min). الكمية من نفس أرصدة الحركة،
       فمستحيل يظهر صنف بكمية في «الأرصدة» وكمية تانية في «النواقص». */
    (function alignShortages(){
      const bals=inv.balances;
      if(!bals||bals.source!=='movement'||!Array.isArray(bals.rows))return;
      const ext=raw.ext||{}, ip=Array.isArray(ext.item_prices)?ext.item_prices:[];
      const byCode=new Map();bals.rows.forEach(r=>byCode.set(String(r.code),r));
      const limits=new Map();
      ip.forEach(p=>{ if(p&&p.code!=null&&p.min!=null){ const m=Number(p.min); if(Number.isFinite(m)&&m>0)limits.set(String(p.code),m); } });
      if(!limits.size){ inv.shortages={available:false,reason:'مفيش حد أدنى مسجّل لأي صنف في النسخة.'}; return; }
      const rows=[];
      limits.forEach((lim,code)=>{ const b=byCode.get(code); if(!b)return; const q=Number(b.qty); if(!Number.isFinite(q)||q>=lim)return;
        rows.push({code:b.code,name:b.name,unit:b.unit,qty:q,limit:lim,gap:Math.round((lim-q)*1000)/1000}); });
      rows.sort((a,b)=>b.gap-a.gap);
      inv.shortages={available:true,rows,count:rows.length,source:'movement',
        note:'النقص = الحد الأدنى المسجّل − الرصيد من سطور الحركة (نفس مصدر الأرصدة).'};
    })();
    /* ---------- قيمة المخزون: ممنوع رقمين من مصدرين على نفس الشاشة ----------
       لما الأرصدة تبقى من سطور الحركة، القيمة القديمة (من جدول inventory) بتبقى من
       مصدر تاني، وتكلفة الصنف مش مسجّلة على سطر الحركة ووحدات الأصناف مختلفة.
       فبنشيل الرقم بدل ما نعرض تقدير مبني على خلط مصدرين. */
    if(inv.balances&&inv.balances.source==='movement'){
      inv.estimated_value=null;
      inv.value_source='unavailable';
      inv.value_reason='قيمة المخزون مش محسوبة: الكميات بقت من سطور الحركة، وتكلفة الصنف مش مسجّلة على السطر، ووحدات الأصناف مختلفة (كيس/قطعة/كيلو) — فمفيش مصدر واحد للكمية والتكلفة.';
      inv.item_count=inv.balances.count;
    }
    /* الراكد بيتحسب من آخر بيع فعلي لكل صنف في الفواتير، مش من عدّاد المستخرج. */
    if(inv.balances&&Array.isArray(inv.balances.rows)){
      const lastSale=new Map();
      for(const v of eligible){
        if(v.kind!=='sale')continue;
        for(const l of (v.lines||[])){
          const c=String(l.item_code);
          if(v.date>(lastSale.get(c)||''))lastSale.set(c,v.date);
        }
      }
      const endTs=periodEnd?Date.parse(periodEnd+'T00:00:00Z'):NaN;
      const rows=[];
      for(const b of inv.balances.rows){
        const qty=Number(b.qty);
        if(!Number.isFinite(qty)||qty<=0)continue;
        const last=lastSale.get(String(b.code))||'';
        const days=last&&Number.isFinite(endTs)?Math.round((endTs-Date.parse(last+'T00:00:00Z'))/86400000):null;
        if(!last)rows.push(Object.assign({},b,{last_sale:'',days:null,reason:'مفيش بيع مسجّل للصنف ده في الفواتير'}));
        else if(days>60)rows.push(Object.assign({},b,{last_sale:last,days}));
      }
      rows.sort((a,b)=>(b.days==null?99999:b.days)-(a.days==null?99999:a.days));
      inv.stale={available:true,rows,count:rows.length,window_days:60,
        note:'الراكد: صنف عنده رصيد ومفيش له بيع في آخر 60 يوم، أو مفيش له بيع مسجّل خالص.'};
    }
    /* ---------- التكلفة المسجّلة على سطر البيع ----------
       البرنامج بيخزّن price_buy وقت الحفظ، والربح بيتحسب بيه مش بسعر النهارده.
       لو سطر من المستندات مش جاي بتكلفة، وبنكملها من سطر الحركة اللي اتأكد
       بمعادلة الربح (profit = (price − price_buy) × qty) — بنحطها بس لو ناقصة. */
    (function fillRecordedCost(){
      const ext=raw.ext||{}, cal=ext.price_buy_calibration;
      if(!cal||!cal.confident)return;
      const L=ext.invoice_lines||{}, map=new Map();
      ['sale','returns'].forEach(k=>((L[k])||[]).forEach(r=>{ if(r&&r.price_buy!=null&&r.item_code!=null)map.set(String(r.num)+'|'+String(r.item_code),r.price_buy); }));
      if(!map.size)return;
      let filled=0;
      for(const v of rows){ if(!v||!Array.isArray(v.lines))continue;
        for(const l of v.lines){ if(!l||l.price_buy!=null||l.item_code==null)continue;
          const pb=map.get(String(v.number)+'|'+String(l.item_code));
          if(pb!=null){ l.price_buy=pb; filled++; } } }
      if(filled)meta.price_buy_filled_from_ext=filled;
    })();

    const payQualified=Array.isArray(raw.payments)&&raw.payments.length>0&&payments.every(p=>finite(p.amount));
    const warnings=Array.isArray(meta.warnings)?meta.warnings.slice():[];
    if(!cutoff)warnings.push('تاريخ الباك أب غير موجود في اسم الملف؛ نهاية الفترة من آخر تاريخ فاتورة مسجل، ولا يمكن التحقق من السطور بعد تاريخ النسخة.');
    warnings.push('الأرصدة محسوبة من الملف: رصيد أول المدة + المبيعات − السداد المسجّل (داخل الفواتير وصفوف «سداد نقدي»). أي سداد مسجّل في البرنامج ومش موجود في الملف يخلّي الرصيد أعلى من الحقيقي، فالأرصدة للمراجعة مش مطابقة نهائية.');
    const dropped=[...new Set(invoices.filter(v=>iso(v.date)&&cutoff&&v.date>cutoff).map(v=>v.date))].sort();
    /* تواريخ الفترة لازم تكون ISO عشان كل فلتر نصي يشتغل صح. */
    const _isoFrom=iso(periodFrom)||periodFrom||'', _isoTo=iso(periodEnd)||periodEnd||'';
    Object.assign(meta,{ok:true,source:source||'ملف على الجهاز',slot:opts.slot||'',period_from:_isoFrom,period_to:_isoTo,backup_cutoff:cutoff||null,warnings,dropped_future_dates:dropped,payments_available:payQualified,
      payments_count:payments.length,payments_total:payQualified?payments.reduce((n,p)=>n+Number(p.amount),0):null,
      future_invoice_count:futureInvoices.length,invalid_invoice_date_count:invalidDateInvoices.length,date_normalized:dateStats.converted,date_ambiguous_dmy:dateStats.ambiguous,date_excel_serial:dateStats.serial,date_unparsed:dateStats.unparsed,invoices_recovered_from_ext:recoveredStats.recovered,invoices_recovered_from_lines:recoveredStats.fromLines,invoices_merged_duplicate:recoveredStats.present,invoices_headers_in_ext:recoveredStats.headers,invoices_headers_already_present:recoveredStats.present,invoices_final:rows.length,invoices_recovered_in_final:recInRows,invoices_recovered_dropped_no_date:recNoDate,invoices_recovered_dropped_future:recFuture,invoices_source_count:baseInvoices.length,ext_recovery_recon:recon,invalid_payment_date_count:invalidDatePayments.length,future_payment_count:futurePayments.length});
    const openings=(raw.openings||[]).map(o=>Object.assign({},o,{customer_code:String(o.customer_code),amount:finite(o.amount)?Number(o.amount):null})).filter(o=>o.customer_code&&o.amount!==null);
    return {meta,days,invoices:rows,allInvoices:eligible,sourceInvoices:invoices,futureInvoices,invalidDateInvoices,
      allPayments:payAll,sourcePayments,invalidDatePayments,futurePayments,customers,items:raw.items||[],movements,inventory:inv,payments,openings,ledgers:ledger,
      profitSource:{invoices,cutoff},activity:{movements:raw.movements||[],payments:payAll}};
  }
  async function fromSnapshot(fb,slot){
    const S=root.HSBI_SNAP, opened=await S.open(fb,slot);
    if(opened.empty){if(opened.missing)throw Error('مؤشر النسخة موجود لكن بيانات النسخة ناقصة.');return null;}
    const raw={summary:opened.summary||{}};
    const keys=['meta','invoices','customers','items','payments','movements','openings','ledgers','inventory'];
    // A successful read requires every referenced chunk, not a plausible partial snapshot.
    const out=await Promise.all(keys.map(k=>S.table(fb,opened.versionId,k,undefined,opened.version)));
    keys.forEach((k,i)=>{if(out[i].length) raw[k]=(k==='meta'||k==='inventory')?out[i][0]:out[i];});
    if(!raw.meta||!Array.isArray(raw.invoices))throw Error('النسخة لا تحتوي جداول البيانات الأساسية.');
    return shape(raw,{slot:opened.slot,filename:opened.version.fileName});
  }
  root.HSBI_DATASET={shape,fromSnapshot};
})(typeof window==='undefined'?module.exports:window);
