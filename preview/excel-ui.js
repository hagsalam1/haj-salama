/* استيراد ملفات Excel اليومية: المبيعات والدفعات (والمديونيات لو موجودة).
   الشاشة بتقرأ الملفات على الجهاز، بتعرض المعاينة والتحذيرات، وبتحمّل الأرقام
   في نفس شاشات المنصة. */
(function(root){
  'use strict';
  function loadXLSX(){
    if(root.XLSX)return Promise.resolve(root.XLSX);
    return new Promise(function(ok,fail){
      const tag=document.createElement('script');tag.src='vendor/xlsx.mini.min.js';
      tag.onload=()=>root.XLSX?ok(root.XLSX):fail(new Error('reader'));
      tag.onerror=()=>fail(new Error('reader'));
      document.head.append(tag);
    });
  }
  function rowsOf(wb,name){
    const ws=name?wb.Sheets[name]:wb.Sheets[wb.SheetNames[0]];
    if(!ws)return [];
    return root.XLSX.utils.sheet_to_json(ws,{header:1,raw:true,defval:''});
  }
  /* The staff file may hold all three sheets in one workbook, so pick the sheet
     that parses as this kind instead of always reading the first one. */
  function parseWorkbook(E,wb,kind){
    const names=wb.SheetNames||[];
    const preferred=names.filter(n=>new RegExp(kind,'i').test(n));
    for(const n of preferred.concat(names)){
      const parsed=E.parseSheet(kind,rowsOf(wb,n));
      if(!parsed.errors.length){parsed.sheet=n;return parsed;}
    }
    return E.parseSheet(kind,rowsOf(wb,names[0]));
  }
  if(!root.HSBI_AREAS)return;
  root.HSBI_AREAS.add('excel','استيراد Excel','ملفات المبيعات والدفعات اليومية من البرنامج القديم. الأرصدة من الملفات دي من غير مرتجعات، فهي حد أعلى مش رصيد نهائي.',function(target,D,A){
    const E=root.HSBI_EXCEL;
    if(!E){A.warn(target,'قارئ Excel مش محمّل.');return;}
    const state={sales:null,payments:null,balances:null};
    const box=A.node('div'), out=A.node('div');out.setAttribute('aria-live','polite');
    const warn=A.node('p','الملف اليومي مافيهوش مرتجعات. أي رصيد يتحسب من الملفات دي لوحده بيطلع أعلى من الحقيقة، وده حد أعلى مش رصيد نهائي.','note warn');
    target.append(box,warn,out);
    const specs=[['sales','ملف المبيعات'],['payments','ملف الدفعات'],['balances','ملف المديونيات (اختياري)']];
    for(const [kind,label] of specs){
      const row=A.node('div'), title=A.node('h3',label);
      const input=A.node('input');input.type='file';input.accept='.xlsx,.xls,.csv';
      input.id='xl_'+kind;input.style.cssText='position:absolute;width:1px;height:1px;opacity:0;overflow:hidden';
      const pick=A.node('label','اختار ملف','btn ghost');pick.htmlFor=input.id;pick.style.cursor='pointer';
      const bar=A.node('div','','toolbar');bar.append(pick);
      const line=A.node('p',kind==='balances'?'اختياري: لو موجود، بيدخل أرصدة أول المدة.':'','hint');
      row.append(title,input,bar,line);box.append(row);
      input.onchange=async()=>{
        const file=input.files&&input.files[0];
        if(!file)return;
        line.textContent='بنقرأ '+file.name+'…';
        try{
          await loadXLSX();
          const wb=root.XLSX.read(await file.arrayBuffer(),{type:'array',cellDates:false,cellNF:true});
          const parsed=parseWorkbook(E,wb,kind);
          if(parsed.errors.length){state[kind]=null;line.textContent='الملف مرفوض: '+parsed.errors.join(' ');return;}
          state[kind]=parsed;
          const st=parsed.stats||{};
          line.textContent=file.name+(parsed.sheet?' ['+parsed.sheet+']':'')+' · '+(st.ok!=null?st.ok+' سطر صالح من '+st.total:'')+(parsed.range?(' · من '+parsed.range.min+' إلى '+parsed.range.max):'');
          render();
        }catch(e){state[kind]=null;line.textContent='الملف ما اتقراش. جرّب ملف Excel تاني.';}
      };
    }
    const go=A.action('حمّل الأرقام في الشاشات','primary');go.disabled=true;box.append(go);
    function totals(parsed){
      if(!parsed)return null;
      let total=0,paid=0,rem=0,amt=0;
      for(const r of parsed.rows){
        if(r.kind==='sale'){total+=r.total;paid+=r.paid;rem+=r.remaining;}
        if(r.kind==='payment')amt+=r.amount;
      }
      return {total,paid,rem,amt};
    }
    function render(){
      out.replaceChildren();
      const s=state.sales,p=state.payments,b=state.balances;
      go.disabled=!(s||p||b);
      for(const [kind,label] of [['sales','المبيعات'],['payments','الدفعات'],['balances','المديونيات']]){
        const parsed=state[kind];if(!parsed)continue;
        const t=totals(parsed);
        const card=A.block(out,label);
        if(parsed.stats)card.append(A.node('p',parsed.stats.ok+' سطر صالح من '+parsed.stats.total));
        if(kind==='sales'&&t)card.append(A.node('p','الإجمالي '+money(t.total)+' · المدفوع مع الفاتورة '+money(t.paid)+' · الباقي '+money(t.rem)));
        if(kind==='payments'&&t)card.append(A.node('p','مجموع الدفعات '+money(t.amt)));
        if(kind==='balances')card.append(A.node('p',parsed.rows.length+' اسم بأرصدة أول المدة.'));
        for(const w of parsed.warnings)card.append(A.node('p',w,'hint'));
      }
    }
    function money(n){
      return Number.isFinite(Number(n))?Number(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}):'غير متاح';
    }
    go.onclick=function(){
      const s=state.sales,p=state.payments,b=state.balances;
      if(!s&&!p&&!b)return;
      const customers=(D&&D.customers)||[];
      const model=E.toModel([].concat(s?s.rows:[],p?p.rows:[],b?b.rows:[]),customers);
      /* The dataset takes the period end from the source name, so the newest
         imported date leads it. Without that, a payment dated after the last
         invoice would be dropped from the period. */
      const dates=[].concat(s?s.rows:[],p?p.rows:[],b?b.rows:[]).map(r=>r.date).filter(Boolean).sort();
      const newest=dates.length?dates[dates.length-1]:new Date().toISOString().slice(0,10);
      const raw={
        meta:{source:newest+'--Excel',excel_mode:true},
        invoices:model.invoices,payments:model.payments,openings:model.openings,
        customers:model.customers&&model.customers.length?model.customers:customers,
        items:[],movements:[],inventory:{}
      };
      try{
        const next=root.HSBI_DATASET.shape(raw,{filename:'excel'});
        next.meta.excel_mode=true;
        next.meta.warnings=model.warnings.concat(next.meta.warnings||[]);
        root.HSBI_USE_DATA(next,'excel');
        out.prepend(A.node('p','اتحمّلت الأرقام. الأرصدة هنا حد أعلى لأن المرتجعات مش في الملف اليومي.','note warn'));
      }catch(e){out.prepend(A.node('p','الأرقام ما اتحمّلتش: '+((e&&e.message)||e),'note err'));}
    };
  });
})(typeof window==='undefined'?module.exports:window);
