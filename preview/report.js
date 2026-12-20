/* Data model shared by the screen, printed table, PDF and spreadsheet. */
(function(root){
  'use strict';
  const COMPANY='الحاج سلامة للمجمدات';
  const NA='غير متاح';
  const MONTHS=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  function iso(x){
    if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x)) return '';
    const d=Date.parse(x+'T00:00:00Z');return Number.isFinite(d)&&new Date(d).toISOString().slice(0,10)===x?x:'';
  }
  function date(x){return iso(x)?Number(x.slice(8))+' '+MONTHS[Number(x.slice(5,7))-1]+' '+x.slice(0,4):NA;}
  function validNum(n){return (typeof n==='number'||(typeof n==='string'&&n.trim()))&&Number.isFinite(Number(n));}
  function fmt(x,t){
    if(t==='date') return date(x);
    if(t==='money') return validNum(x)?(window.HSBI_FMT_MONEY?window.HSBI_FMT_MONEY(x):Number(x).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})):NA;
    if(t==='number') return validNum(x)?Number(x).toLocaleString('en-US',{maximumFractionDigits:4}):NA;
    if(t==='days') return validNum(x)?Number(x).toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1}):NA;
    return x==null||x===''?NA:String(x);
  }
  function money(x){if(typeof window!=='undefined'&&window.HSBI_FMT_MONEY)return window.HSBI_FMT_MONEY(x);return fmt(x,'money');}
  function col(label,type,width){ return {label,type,width}; }
  function report(title,meta,opts){
    meta=meta||{};opts=opts||{};
    const from=iso(opts.from), to=iso(opts.to), subtitle=[];
    if(from&&to)subtitle.push('من '+date(from)+' إلى '+date(to));
    if(opts.dateText)subtitle.push(opts.dateText);
    if(opts.filter)subtitle.push('التصفية: '+opts.filter);
    subtitle.push('النسخة: '+(meta.slot==='main'?'الأساسية':meta.slot==='daily'?'اليومية':meta.demo?'تجريبية':'محلية'));
    return {title, company:COMPANY, subtitle, code:opts.code||'', subject:opts.subject||'', columns:opts.columns||[], rows:opts.rows||[], totals:opts.totals||[], notes:opts.notes||[], amount:opts.amount??null, demo:!!meta.demo, valid:opts.valid!==false, quiet:!!opts.quiet,nullAs:opts.nullAs||'',phone:opts.phone||'',paperNote:opts.paperNote||''};
  }
  function sum(rows,pos){return rows.every(r=>validNum(r[pos]))?rows.reduce((n,r)=>n+Number(r[pos]),0):null;}
  function invalid(title,meta,note,opts){return report(title,meta,Object.assign({valid:false,notes:[NA+': '+note]},opts,{quiet:!!(opts&&opts.quiet)}));}
  function invoice(v,meta){
    const title=(v.kind==='saleback'?'مرتجع رقم ':'فاتورة رقم ')+v.number;
    const rows=(v.lines||[]).map(l=>[l.item_code,l.item_name,l.qty,l.price,l.line_total]);
    const total=validNum(v.total)?Number(v.total):null;
    const discount=validNum(v.discount)?Number(v.discount):null;
    const settle=root.HSBI_ACCOUNTS?root.HSBI_ACCOUNTS.settlement(v):{available:false};
    const notes=['المدفوع مع الفاتورة هو السداد المسجّل معها، والباقي = قيمتها ناقص المدفوع معها. السداد النقدي المستقل صف منفصل.','المصدر: إجمالي الفاتورة والخصم والمدين والدائن وسطور الفاتورة.'];
    const linesTotal=rows.length?sum(rows,4):null;
    if(!rows.length)notes.push(NA+': لا توجد تفاصيل أصناف في النسخة.');
    if(linesTotal!=null&&total!=null&&Math.abs(total-linesTotal)>0.01)notes.push('مجموع السطور '+money(linesTotal)+' لا يطابق القيمة المسجلة '+money(total)+'. القيم معروضة كما هي.');
    return report(title,meta,{quiet:true,dateText:'التاريخ: '+date(v.date),code:v.customer_code,subject:v.customer_name,columns:[col('الكود','text',0.14),col('الصنف','text',0.38),col('الكمية','number',0.13),col('السعر','money',0.16),col('القيمة','money',0.19)],rows,totals:[['قيمة الفاتورة المسجلة',total],['الخصم المسجل',discount],['المدفوع المسجل مع الفاتورة',settle.available?settle.paid:null],['الباقي على الفاتورة',settle.available?settle.remaining:null]],notes,amount:total});
  }
  function statement(D,code,from,to){
    const m=D.meta||{}, t='كشف حساب عميل';
    const st=root.HSBI_ACCOUNTS.statement(D,code,from,to);
    const opts={from,to,code,subject:st.customer&&st.customer.name,phone:(st.customer&&st.customer.phone)||'',
      paperNote:st.full?'':'رصيد أول المدة مسجّل يدويًا من غير تاريخ في البرنامج، والحركة اللي قبله محسوبة من الفواتير والسداد المسجّل.'};
    if(!iso(from)&&!iso(to)&&from!==''&&to!=='')return invalid(t,m,'اختار تاريخ بداية ونهاية بالترتيب.',opts);
    if(!st.valid)return invalid(t,m,st.reason||'كشف الحساب غير متاح.',opts);
    if(root.HSBI_ACCOUNTS.isCash(st.customer))return invalid('حساب نقدي',m,'ده مش حساب عميل: بيجمع مبيعات ومدفوعات نقدية، مش رصيد على حد.',Object.assign({quiet:true},opts));
    const label=r=>r.type==='opening'?'رصيد أول المدة':r.type==='derived'?'رصيد ما قبل الفترة':r.type==='receipt'?'سداد نقدي':r.type==='saleback'?'مرتجع بيع':'فاتورة بيع';
    const rows=st.lines.map(r=>[(r.date||((r.type==='opening'||r.type==='derived')?'بدون تاريخ':'')),label(r)+(r.number?' '+r.number:''),r.debit,r.credit,r.balance]);
    /* A ranged statement opens with a derived balance. The paper has to show how
       it was reached, or the customer reads two different openings. */
    const before=(st.openingBalance!=null&&st.opening!=null)?Math.round((st.openingBalance-st.opening)*100)/100:null;
    const totals=st.full?[['رصيد أول المدة المسجّل',st.opening],['الرصيد آخر الفترة',st.closing]]
      :[['رصيد أول المدة المسجّل',st.opening],['حركة قبل بداية الفترة',before],['رصيد ما قبل الفترة',st.openingBalance],['الرصيد آخر الفترة',st.closing]];
    const notes=['المصدر: رصيد أول المدة (بدون تاريخ) + مدين الفواتير − دائنها − السداد المسجّل. السداد المسجّل مع الفاتورة لا يُوزّع على فواتير سابقة.'];
    if(st.returns)notes.push('مرتجعات بمبلغ '+money(st.returns)+' معروضة كدائن، مصدرها دائن فواتير المرتجع.');
    if(!st.full)notes.push('الرصيد أول الفترة محسوب من رصيد أول المدة الأصلي (بدون تاريخ) والحركات اللي قبله، وليس رصيدًا مسجّلًا في المصدر.');
    return report(t,m,Object.assign({quiet:true,nullAs:'dash'},opts,{columns:[col('التاريخ','date',0.18),col('المستند','text',0.34),col('مدين','money',0.16),col('دائن','money',0.16),col('الرصيد','money',0.16)],rows,totals,notes,amount:st.closing}));
  }
  function sales(D,from,to,query){
    const m=D.meta||{}, t='تقرير المبيعات والمرتجعات', opts={from,to,filter:query?'رقم الفاتورة يحتوي '+query:'كل الفواتير'};
    if(!iso(from)||!iso(to)||from>to)return invalid(t,m,'اختار تاريخ بداية ونهاية بالترتيب.',opts);
    if((iso(m.period_from)&&from<m.period_from)||(iso(m.period_to)&&to>m.period_to))return invalid(t,m,'الفترة المطلوبة خارج الفترة المحملة.',opts);
    const rows=(D.invoices||[]).filter(v=>iso(v.date)&&v.date>=from&&v.date<=to&&(!query||String(v.number).includes(query))&&(v.kind==='sale'||v.kind==='saleback')).map(v=>[v.date,v.number,v.customer_name||v.customer_code,v.kind==='sale'?'بيع':'مرتجع',validNum(v.total)?(v.kind==='saleback'?-1:1)*Number(v.total):null]);
    if(!rows.length)return invalid(t,m,'مفيش فواتير أو مرتجعات مطابقة للتصفية.',opts);
    const total=sum(rows,4);
    return report(t,m,Object.assign(opts,{columns:[col('التاريخ','date',0.20),col('رقم الفاتورة','text',0.15),col('العميل','text',0.33),col('النوع','text',0.13),col('القيمة','money',0.19)],rows,totals:[['صافي المبيعات بعد خصم المرتجعات',total]],amount:total,notes:['المصدر: إجمالي الفاتورة ونوعها. البيع بالموجب والمرتجع بالسالب. كل السطور المطابقة للتصفية موجودة في التصدير.']}));
  }
  root.HSBI_REPORT={report,invoice,statement,sales,fmt,date,iso,NA};
})(typeof window==='undefined'?module.exports:window);
