/* قراءة ملفات Excel اليومية اللي الباشكاتير بيطلعها (مبيعات ودفعات ومديونيات)
   وتحويلها لنفس شكل البيانات اللي الباك أب بيديه: openings وinvoices وpayments.
   نفس أسماء الأعمدة اللي البرنامج الشغّال بيقبلها، من الملف نفسه. */
(function(root){
  'use strict';
  /* The Arabic normaliser is a separate file in the browser; in Node it is a
     sibling module. Without it, «محمد  السوري» and «محمد السوري» would be two
     customers, which is the duplicate problem this app exists to avoid. */
  const NAMES=root.HSBI_NAMES||(typeof require==='function'?(function(){try{return require('./names.js').HSBI_NAMES;}catch(e){return null;}})():null);
  const norm=NAMES?NAMES.norm:function(x){return String(x==null?'':x).trim().toLowerCase();};
  /* Dates keep their separators: the name normaliser would turn 05/02/2026 into
     "05 02 2026" and lose the day/month order. */
  const text=function(x){return String(x==null?'':x).trim().replace(/[٠-٩]/g,function(d){return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d));});};
  const SCHEMA={
    balances:{label:'المديونيات',need:{name:['اسم العميل'],bal:['رصيد']},opt:{phone:['الهاتف'],mobile:['الموبايل']}},
    sales:{label:'المبيعات',need:{inv:['رقم الفاتور'],date:['التاريخ'],name:['اسم العميل'],total:['الاجمالي'],paid:['المدفوع'],rem:['الباقي','المتبقي']},opt:{seller:['اسم البائع'],notes:['ملاحظات']}},
    payments:{label:'الدفعات',need:{name:['اسم العميل'],amt:['المبلغ'],date:['التاريخ']},opt:{notes:['ملاحظات']}}
  };
  const FOOT=/^(ال)?(مبيعات|خصومات|صافي|اجمالي|مجموع)(\s|:|$)/;
  const NA='غير متاح';

  function num(x){
    if(typeof x==='number')return Number.isFinite(x)?x:NaN;
    const t=String(x==null?'':x).replace(/[٠-٩]/g,(d)=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/[,\u066C\s]/g,'').replace(/[^\d.\-]/g,'');
    if(!t||t==='-'||t==='.')return NaN;
    const n=Number(t);return Number.isFinite(n)?n:NaN;
  }
  const r2=(n)=>Math.round(n*100)/100;
  function iso(y,m,d){
    if(!(y>=1990&&y<=2100&&m>=1&&m<=12&&d>=1&&d<=31))return null;
    const dt=new Date(Date.UTC(y,m-1,d));
    if(dt.getUTCFullYear()!==y||dt.getUTCMonth()!==m-1||dt.getUTCDate()!==d)return null;
    return dt.toISOString().slice(0,10);
  }
  function serialIso(v){
    const ms=Math.round((v-25569)*86400000), dt=new Date(ms);
    return iso(dt.getUTCFullYear(),dt.getUTCMonth()+1,dt.getUTCDate());
  }
  /* التاريخ: خلية تاريخ، أو رقم سيريال، أو نص يوم/شهر/سنة. */
  function parseDate(v,mode){
    if(v instanceof Date)return iso(v.getFullYear(),v.getMonth()+1,v.getDate());
    if(typeof v==='number'&&v>20000&&v<80000)return serialIso(v);
    const t=text(v);let m;
    if(/^\d{5}(\.\d+)?$/.test(t)&&+t>20000&&+t<80000)return serialIso(+t);
    if((m=t.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/)))return iso(+m[1],+m[2],+m[3]);
    if((m=t.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/))){
      const a=+m[1],b=+m[2],y=+m[3];
      let mo,d;
      if(a>12){d=a;mo=b;}else if(b>12){mo=a;d=b;}else if(mode==='dmy'){d=a;mo=b;}else{mo=a;d=b;}
      return iso(y,mo,d);
    }
    return null;
  }
  function dateOrder(values){
    let dmy=0,mdy=0,amb=0,ex='';
    for(const v of values){
      const t=text(v);const m=t.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);
      if(!m)continue;
      const a=+m[1],b=+m[2];
      if(a>12&&b<=12)dmy++;else if(b>12&&a<=12)mdy++;else{amb++;if(!ex)ex=t;}
    }
    return {mode:dmy>mdy?'dmy':'mdy',mixed:dmy>0&&mdy>0,ambiguous:amb>0&&dmy===0&&mdy===0,ex};
  }
  function headerMap(rows,kind){
    const sc=SCHEMA[kind];let hi=-1;
    for(let i=0;i<Math.min(rows.length,40);i++){
      if((rows[i]||[]).some((c)=>norm(c).includes('اسم العميل'))){hi=i;break;}
    }
    if(hi<0)return {err:'مفيش صف عناوين فيه «اسم العميل».'};
    const hdr=(rows[hi]||[]).map(norm),col={},miss=[];
    const find=(al)=>hdr.findIndex((h)=>h&&al.some((a)=>h.includes(norm(a))));
    for(const f of Object.keys(sc.need)){const i=find(sc.need[f]);if(i<0)miss.push(sc.need[f][0]);else col[f]=i;}
    for(const f of Object.keys(sc.opt)){const i=find(sc.opt[f]);if(i>=0)col[f]=i;}
    if(miss.length)return {err:'أعمدة ناقصة: '+miss.join('، '),seen:(rows[hi]||[]).filter(Boolean)};
    return {hi,col};
  }
  /* rows: مصفوفة صفوف خام (نص أو أرقام أو تواريخ). بترجع الصفوف الصالحة وتحذيرات. */
  function parseSheet(kind,rows){
    const out={kind,errors:[],warnings:[],rows:[],skipped:0,range:null};
    if(!SCHEMA[kind]){out.errors.push('نوع ملف غير معروف.');return out;}
    const hm=headerMap(rows,kind);
    if(hm.err){out.errors.push(hm.err+(hm.seen?' (الأعمدة الموجودة: '+hm.seen.join(' | ')+')':''));return out;}
    const {hi,col}=hm, bad=[], seen=new Set(), dupNames=[];
    let total=0,dupes=0,mism=0;
    const ord=kind==='balances'?{mode:'mdy'}:dateOrder(rows.slice(hi+1).map((r)=>r&&r[col.date]));
    if(ord.mixed){out.errors.push('التواريخ في الملف مختلطة: بعضها يوم/شهر وبعضها شهر/يوم. صدّر الملف تاني بتنسيق واحد.');return out;}
    const tomorrow=new Date(Date.now()+864e5).toISOString().slice(0,10);
    for(let i=hi+1;i<rows.length;i++){
      const r=rows[i]||[], name=String(r[col.name]==null?'':r[col.name]).trim();
      if(!name||FOOT.test(norm(name))||/www\./i.test(name)){out.skipped++;continue;}
      const ln=i+1;
      if(kind==='balances'){
        total++;const bal=num(r[col.bal]);
        if(Number.isNaN(bal)){bad.push('سطر '+ln+': الرصيد غير صالح');continue;}
        const k=norm(name);
        if(seen.has(k)){dupNames.push(name);continue;}
        seen.add(k);
        out.rows.push({kind:'opening',name,key:k,amount:r2(bal),phone:String(col.phone!=null?r[col.phone]||'':'').trim(),mobile:String(col.mobile!=null?r[col.mobile]||'':'').trim()});
      }else if(kind==='sales'){
        const no=norm(r[col.inv]);
        if(!no){out.skipped++;continue;}
        total++;
        const d=parseDate(r[col.date],ord.mode),t=num(r[col.total]),p=num(r[col.paid]),rm=num(r[col.rem]);
        if(!d||Number.isNaN(t)||Number.isNaN(p)||Number.isNaN(rm)||d>tomorrow||d<'2015-01-01'){
          bad.push('سطر '+ln+': الفاتورة '+no+' فيها تاريخ أو رقم غير صالح');continue;
        }
        if(Math.abs(t-p-rm)>0.01)mism++;
        const fp=[norm(name),no,d,r2(t),r2(p),r2(rm)].join('|');
        if(seen.has(fp)){dupes++;continue;}
        seen.add(fp);
        out.rows.push({kind:'sale',name,key:norm(name),number:String(r[col.inv]).trim(),date:d,total:r2(t),paid:r2(p),remaining:r2(rm)});
      }else{
        total++;
        const d=parseDate(r[col.date],ord.mode),a=num(r[col.amt]);
        if(!d||Number.isNaN(a)||d>tomorrow||d<'2015-01-01'){bad.push('سطر '+ln+': دفعة فيها تاريخ أو مبلغ غير صالح');continue;}
        out.rows.push({kind:'payment',name,key:norm(name),date:d,amount:r2(a)});
      }
    }
    if(!out.rows.length)out.errors.push('مفيش صفوف صالحة في الملف.');
    if(bad.length>Math.max(3,Math.floor(total*0.1)))out.errors.push('عدد الصفوف التالفة كبير ('+bad.length+' من '+total+').');
    if(bad.length)out.warnings.push(bad.length+' صف اتجاهل (الصحيح '+(total-bad.length)+' من '+total+'): '+bad.slice(0,5).join('؛ ')+(bad.length>5?'…':''));
    if(ord.ambiguous)out.warnings.push('كل التواريخ ممكن تتقري شهر/يوم (مثال: '+ord.ex+'). اتقرت شهر/يوم/سنة زي ملفات الحسابات.');
    if(dupes)out.warnings.push(dupes+' سطر مكرر تمامًا اتاخد مرة واحدة.');
    if(mism)out.warnings.push(mism+' فاتورة: الإجمالي − المدفوع مش بيساوي الباقي.');
    if(dupNames.length)out.warnings.push('أسماء مكررة في المديونيات ('+[...new Set(dupNames)].slice(0,5).join('، ')+').');
    if(kind!=='balances'&&out.rows.length){
      const ds=out.rows.map((x)=>x.date).sort();
      out.range={min:ds[0],max:ds[ds.length-1]};
    }
    out.stats={total,ok:total-bad.length,bad:bad.length};
    return out;
  }

  /* تحويل الصفوف لشكل النسخة: أسماء العملاء بتتقابل بالأسماء المطبّعة، واللي
     مش موجود بيتاخد له كود ظاهر `خارجي-<رقم>` وبيتسجل في التحذيرات. */
  function toModel(parsed,customers){
    const byKey=new Map(), out={openings:[],invoices:[],payments:[],unmatched:[],warnings:[],customers:[]};
    for(const c of customers||[]){
      const k=norm(c.name);if(k&&!byKey.has(k))byKey.set(k,c);
    }
    let extra=0;
    function codeFor(name,key){
      const hit=byKey.get(key);
      if(hit)return hit.code;
      extra++;
      const code='خارجي-'+extra;
      byKey.set(key,{code,name});
      out.unmatched.push(name);
      return code;
    }
    for(const p of parsed){
      if(p.kind==='opening'){
        out.openings.push({customer_code:codeFor(p.name,p.key),amount:p.amount});
      }else if(p.kind==='sale'){
        out.invoices.push({
          number:p.number,date:p.date,customer_code:codeFor(p.name,p.key),customer_name:p.name,
          kind:'sale',total:p.total,debtor:p.total,creditor:p.paid,lines:[]
        });
      }else{
        out.payments.push({date:p.date,customer_code:codeFor(p.name,p.key),customer_name:p.name,amount:p.amount});
      }
    }
    if(out.unmatched.length){
      const uniq=[...new Set(out.unmatched)];
      out.warnings.push(uniq.length+' اسم في الملف مش موجود في قائمة العملاء، اتاخدوا بأكواد «خارجي»: '+uniq.slice(0,5).join('، ')+(uniq.length>5?'…':''));
    }
    if(out.invoices.length)out.warnings.push('الفواتير المستوردة من Excel مالهاش سطور أصناف، فالربح لكل صنف يبقى «غير متاح» لحد ما تُقرأ من الباك أب.');
    /* The daily sales file the staff export carries sales only. A balance built
       from it is higher than the truth by the returns, so say it out loud. */
    out.warnings.push('ملف المبيعات اليومي مافيهوش مرتجعات. الأرصدة المحسوبة من الاستيراد لوحده هتطلع أعلى من الحقيقة بمقدار المرتجعات، والمرتجعات موجودة في الباك أب بس.');
    return out;
  }

  root.HSBI_EXCEL={SCHEMA,parseSheet,parseDate,dateOrder,headerMap,num,toModel,NA};
})(typeof window==='undefined'?module.exports:window);
