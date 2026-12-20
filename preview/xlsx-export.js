/* SheetJS is loaded on demand; exports the entire filtered model, not rendered DOM. */
(function(root){
  'use strict';
  let pending;
  function load(){
    if(root.XLSX)return Promise.resolve(root.XLSX);
    if(!pending)pending=new Promise((ok,fail)=>{
      const tag=document.createElement('script');tag.src='vendor/xlsx.mini.min.js';
      tag.onload=()=>root.XLSX?ok(root.XLSX):fail(Error('SheetJS unavailable'));
      tag.onerror=()=>fail(Error('SheetJS unavailable'));document.head.append(tag);
    }).catch(e=>{pending=null;throw e;});
    return pending;
  }
  function workbook(model,X){
    const columns=model.columns||[];const rows=model.rows||[];
    const data=rows.map(row=>columns.map((c,i)=>{
      const v=row[i];
      if(c.type==='date'&&typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z')))return Date.parse(v+'T00:00:00Z')/86400000+25569;
      if(c.type==='money'||c.type==='number'||c.type==='ratio')return v!=null&&v!==''&&Number.isFinite(Number(v))?Number(v):null;
      return v!=null?String(v):null;
    }));
    const sheet=X.utils.aoa_to_sheet([columns.map(c=>c.label),...data]);
    const formats={money:'#,##0.00;[Red]-#,##0.00',number:'#,##0.####',ratio:'0.0%',date:'yyyy-mm-dd'};
    for(let r=0;r<data.length;r++) for(let c=0;c<columns.length;c++){
      const cell=sheet[X.utils.encode_cell({r:r+1,c})];if(cell&&cell.t==='n'&&formats[columns[c].type])cell.z=formats[columns[c].type];
    }
    sheet['!cols']=columns.map(c=>({wch:c.type==='text'?29:20}));
    if(data.length&&columns.length)sheet['!autofilter']={ref:sheet['!ref']};
    const meta=X.utils.aoa_to_sheet([
      [model.title],[model.company],...model.subtitle.map(x=>[x]),['عدد السطور',data.length],
      ['طرق قراءة الخلايا','الخانة الفارغة: القيمة غير متاحة في المصدر.'],
      ...model.totals.map(([l,v])=>[l,v]),...(root.HSBI_TAFQEET&&model.amount!==null&&root.HSBI_TAFQEET.egp(model.amount)?[["المبلغ بالحروف",root.HSBI_TAFQEET.egp(model.amount)]]:[]),...model.notes.map(x=>[x])
    ]);
    meta['!cols']=[{wch:72},{wch:36}];
    const offset=4+model.subtitle.length;
    for(let i=0;i<model.totals.length;i++){const cell=meta[X.utils.encode_cell({r:offset+i,c:1})];if(cell&&cell.t==='n')cell.z=formats.money;}
    const wb=X.utils.book_new();wb.Workbook={Views:[{RTL:true}]};
    X.utils.book_append_sheet(wb,sheet,'البيانات');X.utils.book_append_sheet(wb,meta,'تفاصيل التقرير');
    return wb;
  }
  async function download(model){
    return (await load()).writeFile(workbook(model,root.XLSX),root.HSBI_PDF.titleName(model)+'.xlsx',{bookType:'xlsx',compression:true});
  }
  function button(modelOrProvider){
    const b=document.createElement('button');b.type='button';b.className='btn ghost';b.textContent='تصدير Excel';
    b.onclick=async()=>{
      const model=typeof modelOrProvider==='function'?modelOrProvider():modelOrProvider;
      if(!model||!model.rows.length){b.textContent='لا توجد صفوف للتصدير';setTimeout(()=>b.textContent='تصدير Excel',2000);return;}
      b.disabled=true;b.textContent='بنجهز Excel…';
      try{await download(model);b.textContent='تصدير Excel';}
      catch{b.textContent='التصدير ما تمش. حاول تاني.';}
      finally{b.disabled=false;}
    };return b;
  }
  root.HSBI_XLSX={workbook,download,button};
})(typeof window==='undefined'?module.exports:window);
