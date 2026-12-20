/* Read-only accounting checks. A flag means review, not a confirmed error. */
(function(root){
  'use strict';
  const num=v=>(typeof v==='number'||(typeof v==='string'&&v.trim()))&&Number.isFinite(Number(v))?Number(v):null;
  const cent=n=>Math.round(n*100);
  function dateValid(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const t=Date.parse(v+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===v;}
  function inspect(D){
    const flags=[], keys=new Map(), byNum=new Map(), items=D.items||[], inv=D.sourceInvoices||D.allInvoices||D.invoices||[], meta=D.meta||{};
    const push=(type,id,record,value,source,verify,extra)=>flags.push(Object.assign({type,id,record,value,source,verify},extra||{}));
    for(const v of inv){
      const label='فاتورة '+v.number, lines=v.lines||[];
      const k=JSON.stringify([v.number,v.date,v.customer_code,v.kind]);
      if(keys.has(k)) push('تكرار نفس بيانات التعريف',k,label,null,'رقم الفاتورة وتاريخها وعميلها ونوعها','قارن مستندي المصدر قبل استبعاد أي فاتورة.',{number:v.number,date:v.date,customer:v.customer_name||v.customer_code});
      keys.set(k,v);
      const number=String(v.number);if(!byNum.has(number))byNum.set(number,new Set());byNum.get(number).add(String(v.customer_code));
      const amount=num(v.total);
      if(!dateValid(v.date))push('تاريخ فاتورة غير صالح',k,label,v.date,'invoices.date','راجع تاريخ الفاتورة في البرنامج الأصلي قبل إدخالها في أي فترة.',{number:v.number,date:v.date,customer:v.customer_name||v.customer_code});
      if(amount!==null&&lines.length&&lines.every(l=>num(l.line_total)!==null)){
        const subtotal=lines.reduce((n,l)=>n+cent(num(l.line_total)),0), diff=(cent(amount)-subtotal)/100;
        if(diff)push('إجمالي الفاتورة لا يطابق سطورها',k,label,diff,'إجمالي الفاتورة − مجموع قيم سطورها','راجع الخصم والتقريب والقيمة المسجلة.',{number:v.number,date:v.date,customer:v.customer_name||v.customer_code,first:amount,second:subtotal/100});
      }
      let mismatches=0, firstLine=null;
      for(const l of lines){const q=num(l.qty), p=num(l.price), t=num(l.line_total);if(q!==null&&p!==null&&t!==null&&Math.abs(cent(q*p)-cent(t))>1){mismatches++;if(!firstLine)firstLine={name:l.item_name||l.name||l.item_code||l.code||'',q,p,t};}}
      if(mismatches)push('كمية × سعر مختلفة عن قيمة السطر',k,label,mismatches,'كمية السطر × سعره مقابل قيمته','راجع خصومات السطر أو التحويل بين الوحدات؛ الرقم هنا عدد السطور.',{number:v.number,date:v.date,customer:v.customer_name||v.customer_code,line:firstLine?firstLine.name:'',first:firstLine?Math.round(firstLine.q*firstLine.p*100)/100:null,second:firstLine?firstLine.t:null,count:mismatches});
    }
    for(const [number,c] of byNum)if(c.size>1)push('الرقم ظاهر لأكثر من عميل',number,'فاتورة '+number,c.size,'رقم الفاتورة وعميلها','الرقم وحده لا يحدد فاتورة. راجع الرقم والعميل مع بعض.',{number,count:c.size});
    const customerNames=new Map();
    for(const c of D.customers||[]){
      const name=String(c.name||'').trim().replace(/\s+/g,' ');
      if(!name)continue;
      if(!customerNames.has(name))customerNames.set(name,[]);
      customerNames.get(name).push(String(c.code));
    }
    for(const [name,codes] of customerNames)if(codes.length>1)
      push('اسم عميل متكرر بأكواد مختلفة',codes.join('، '),name,codes.length,'customers.name وcustomers.code','لا تدمج السجلات تلقائيًا؛ راجع هل هما نفس العميل أم شخصان مختلفان.',{customer:name,count:codes.length});
    const customerCodes=new Set((D.customers||[]).map(c=>String(c.code)));
    const itemCodes=new Set(items.map(i=>String(i.code)));
    for(const v of inv){
      if(v.customer_code==null||v.customer_code==='')push('فاتورة بلا كود عميل',String(v.number),'فاتورة '+v.number,null,'invoices.customer_code','لا تربطها بعميل بالاسم أو التخمين؛ راجع الحساب في البرنامج الأصلي.',{number:v.number,date:v.date,customer:v.customer_name||'بلا كود'});
      else if(!customerCodes.has(String(v.customer_code)))push('كود عميل غير موجود في دليل العملاء',String(v.number),'فاتورة '+v.number,String(v.customer_code),'invoices.customer_code مقابل customers.code','راجع كود العميل في المصدر قبل إضافته إلى كشف الحساب.',{number:v.number,date:v.date,customer:v.customer_name||v.customer_code});
      for(const l of v.lines||[])if(l.item_code!=null&&l.item_code!==''&&!itemCodes.has(String(l.item_code)))push('كود صنف غير موجود في دليل الأصناف',String(v.number),'فاتورة '+v.number,String(l.item_code),'invoice.item_cod مقابل item.item_cod','راجع كود الصنف والوحدة في البرنامج الأصلي.',{number:v.number,date:v.date,line:l.item_name||l.item_code,first:String(l.item_code)});
    }
    const cutoff=meta.backup_cutoff;
    if(cutoff)for(const v of inv)if(dateValid(v.date)&&v.date>cutoff)
      push('فاتورة بتاريخ بعد تاريخ ملف النسخة',String(v.number),v.customer_name||v.customer_code,v.total,'invoices.date مقابل تاريخ ملف الباك','راجع التاريخ في البرنامج الأصلي قبل إدخال الفاتورة في مؤشرات الفترة.',{number:v.number,date:v.date,customer:v.customer_name||v.customer_code,first:v.total});
    const openings=D.openings||[], openingsByCode=new Map();
    for(const o of openings){const k=String(o.customer_code);if(!openingsByCode.has(k))openingsByCode.set(k,[]);openingsByCode.get(k).push(o);}
    for(const c of D.customers||[]){
      const code=String(c.code), list=openingsByCode.get(code)||[], bal=num(c.balance), op=list.length===1?list[0]:null;
      if(!list.length)push('رصيد أول المدة غير موجود للعميل',code,c.name||c.code,null,'customers.code مقابل openings.customer_code','لا تفترض صفرًا؛ الرصيد الحالي للعميل غير متاح حتى يظهر سجل افتتاحي موثق.',{customer:c.name||c.code,code:c.code});
      else if(list.length>1)push('تكرار رصيد أول المدة لنفس العميل',code,c.name||c.code,list.length,'openings.customer_code','لا تختار سجلًا عشوائيًا؛ راجع التكرار في مصدر الباك.',{customer:c.name||c.code,code:c.code,count:list.length});
      else if(num(op.amount)===null)push('قيمة رصيد أول المدة غير صالحة',code,c.name||c.code,op.amount,'openings.amount','القيمة غير رقمية أو فارغة؛ لا تحولها إلى صفر.',{customer:c.name||c.code,code:c.code});
      else if(bal!==null&&cent(num(op.amount))!==cent(bal))push('رصيد العميل لا يساوي رصيد أول المدة المسجّل',code,c.name||c.code,(cent(bal)-cent(num(op.amount)))/100,'customers.balance − openings.amount','راجع السجلين؛ لا تعدّل أي قيمة تلقائيًا.',{customer:c.name||c.code,code:c.code,first:bal,second:num(op.amount)});
    }
    for(const [code,list] of openingsByCode)if(!customerCodes.has(code))push('رصيد افتتاحي بلا عميل مطابق',code,code,list.length,'openings.customer_code مقابل customers.code','راجع كود العميل؛ لا تربط السجل بعميل آخر بالاسم.',{code,count:list.length});
    if(!openings.length)push('سجلات رصيد أول المدة غير موجودة',null,null,0,'جدول رصيد أول المدة','النسخة دي مش فيها جدول رصيد أول المدة، فالرصيد الحالي غير متاح.');
    for(const c of D.customers||[]){
      if(root.HSBI_ACCOUNTS&&root.HSBI_ACCOUNTS.isCash(c))continue;
      const acc=root.HSBI_ACCOUNTS&&root.HSBI_ACCOUNTS.account(D,c.code);
      if(acc&&acc.opening.available&&acc.closing!=null&&acc.closing<0)push('رصيد محسوب بالسالب',String(c.code),c.name||c.code,acc.closing,'رصيد أول المدة + مدين الفواتير − دائنها − السداد','معروض كما هو؛ قد يعني سداد عن فواتير قديمة أو رصيد دائن.',{customer:c.name||c.code,code:c.code,first:acc.closing});
    }
    const stockRows=[...items,...((D.inventory&&D.inventory.balances&&Array.isArray(D.inventory.balances.rows))?D.inventory.balances.rows:[])],stockSeen=new Set();
    for(const i of stockRows){const code=String(i.code??i.item_code??'');if(stockSeen.has(code))continue;stockSeen.add(code);const qty=num(i.qty);if(qty!==null&&qty<0)push('رصيد مخزون بالسالب',code,i.name||i.item_name||code,qty,'كمية المخزون المسجّلة','راجع المخزن والوحدة والحركات قبل تصحيح الرصيد.',{item:i.name||i.item_name||code,code,first:qty});}
    for(const p of D.allPayments||D.payments||[]){const amount=num(p.amount);if(amount===null||amount<0)push('مبلغ سداد غير صالح',String(p.customer_code||''),'سداد العميل '+String(p.customer_code||'بلا كود'),p.amount,'payments.amount','راجع مبلغ وتاريخ السداد في البرنامج الأصلي؛ لا تحوله إلى صفر.',{date:p.date,customer:p.customer_code,first:p.amount});}
    const ledgers=D.ledgers||{};
    if(ledgers&&typeof ledgers==='object'){
      for(const [code,led] of Object.entries(ledgers)){
        const entries=led&&Array.isArray(led.entries)?led.entries:[];
        for(const e of entries){
          if(e&&e.kind==='unexplained'){
            const d=num(e.delta);
            if(d!==null&&Math.abs(d)>0.01){
              const cust=(D.customers||[]).find(c=>String(c.code)===String(code));
              push('فرق تسوية غير مفسر في كشف الحساب',String(code),cust?cust.name:('عميل '+code),Math.round(d*100)/100,'ledgers.entries (unexplained)','الفرق بين الرصيد المرجعي في البرنامج والحركات المقروءة. لا تخفِ الفرق ولا تصفّره.',{customer:cust?cust.name:String(code),code:String(code),first:Math.round(d*100)/100});
            }
          }
        }
      }
    }
    const received=(D.payments||[]).filter(p=>num(p.amount)!==null), sales=inv.filter(v=>(v.kind==='sale'||v.kind==='saleback')&&num(v.total)!==null);
    const compare=meta.payments_available&&received.length===(D.payments||[]).length&&sales.length===inv.length&&sales.length?{sales:sales.reduce((n,r)=>n+(r.kind==='saleback'?-1:1)*cent(r.total),0)/100,payments:received.reduce((n,r)=>n+cent(r.amount),0)/100}:null;
    return {flags,compare,checks:inv.length+(D.customers||[]).length+items.length};
  }
  root.HSBI_REVIEW={inspect};
  if(!root.HSBI_AREAS)return;
  root.HSBI_AREAS.add('review','المراجعة المحاسبية','قائمة فحص للنسخة. النتائج إشارات للمراجعة، ولا تُعدّل أي سجل.',function(target,D,A){
    const r=inspect(D), F=root.HSBI_REPORT.fmt, p=A.block(target,'فروق تستاهل مراجعة',r.checks+' سجل أساس اتفحص. '+r.flags.length+' إشارة ظهرت. الإشارة لا تعني وجود خطأ مؤكد.');
    if(!r.flags.length)p.append(A.node('p','لم تظهر إشارة من الفحوص المتاحة. ده لا يعني إن كل حسابات النسخة متراجعة.','hint'));
    else{
      /* 103 rows of the same check is noise until he knows what kinds are there. */
      const by=new Map();
      for(const f of r.flags)by.set(f.type,(by.get(f.type)||0)+1);
      const parts=[...by.entries()].sort((a,b)=>b[1]-a[1]).map(([t,n])=>n+' × '+t);
      p.append(A.node('p','التوزيع: '+parts.join(' · ')+'.','hint'));
      A.table(p,A.model(D,'المراجعة المحاسبية',[['الإشارة','text',.24],['السجل','text',.19],['قيمة الفرق أو العدد','number',.14],['المصدر','text',.20],['إزاي تراجعها؟','text',.23]],r.flags.map(x=>[x.type,x.record,x.value,x.source,x.verify]),{notes:['الصفوف إشارات حسابية أو قواعد للفرز، مفيش تعديل أو تسوية.']}));
      /* نفس الإشارات، صف لكل واحدة بأرقامها، عشان يبعتها للي بيصلّح البيانات. */
      const flagged=A.model(D,'إشارات المراجعة',[['رقم الفاتورة','text',.11],['التاريخ','date',.11],['العميل أو السجل','text',.18],['السطر / الصنف','text',.16],['الإشارة','text',.22],['الرقم المسجّل','money',.10],['الرقم المحسوب','money',.10],['الفرق أو العدد','number',.09],['إزاي تراجعها؟','text',.23]],
        r.flags.map(x=>[x.number!=null?String(x.number):'',x.date||'',x.customer||x.record||'',x.line||x.item||'',x.type,x.first!=null?x.first:null,x.second!=null?x.second:null,x.value!=null?x.value:null,x.verify]),
        {notes:['صف لكل إشارة، بأرقامها زي ما هي في النسخة. مفيش تعديل على أي سجل.','الإشارة معناها مراجعة، مش خطأ مؤكد.']});
      root.HSBI_REVIEW.lastModel=flagged;
      if(root.HSBI_XLSX)p.append(root.HSBI_XLSX.button(flagged));
    }
    const cashCust=(D.customers||[]).filter(c=>root.HSBI_ACCOUNTS&&root.HSBI_ACCOUNTS.isCash(c));
    if(cashCust.length)p.append(A.node('p','تم التحقق: حساب «عميل نقدي» (كود: '+cashCust.map(c=>c.code).join('، ')+') محفوظ ضمن المبيعات والتحصيلات، ومستبعد تلقائيًا من إجمالي مديونيات العملاء والتنبيهات الائتمانية.','note ok'));
    const q=A.block(target,'المبيعات والتحصيلات','التحصيلات مستقلة عن الفواتير؛ الفرق هنا وصف للسجلين، مش فاتورة غير مسددة أو خلل مؤكد.');
    if(r.compare)q.append(A.node('p','صافي المبيعات '+F(r.compare.sales,'money')+' · التحصيلات '+F(r.compare.payments,'money')+' · الفرق '+F(r.compare.sales-r.compare.payments,'money')+'. المصدر: إجمالي الفواتير والسداد المسجّل.'));
    else A.warn(q,'النسخة لا تحتوي المدخلات الكاملة للمقارنة.');
    const ext=A.block(target,'فحوص خارج البيانات المحملة');
    A.warn(ext,'مفيش قيود خزنة أو بنك، ولا حركة دخول وخروج كاملة بوحدات مؤكدة تسمح بمطابقة رصيد المخزون.');
  });
})(typeof window==='undefined'?module.exports:window);
