/* Offline PDF: jsPDF MIT, IBM Plex Sans Arabic OFL. No external resources. */
(function(root){
  'use strict';
  let assets;
  function loadScript(url){return new Promise((resolve,reject)=>{const tag=document.createElement('script');tag.src=url;tag.onload=resolve;tag.onerror=reject;document.head.append(tag);});}
  function bytes(url){return fetch(url).then(r=>{if(!r.ok)throw Error('missing '+url);return r.arrayBuffer();}).then(b=>new Uint8Array(b));}
  function base64(u8){let s='';for(let i=0;i<u8.length;i+=16384)s+=String.fromCharCode.apply(null,u8.subarray(i,i+16384));return btoa(s);}
  function pack(){
    if(!assets)assets=Promise.all([root.jspdf?Promise.resolve():loadScript('vendor/jspdf.umd.min.js'),bytes('fonts/plex-arabic-regular.ttf'),bytes('logo.jpg'),root.bidi_js?Promise.resolve():loadScript('vendor/bidi.min.js')]).catch(e=>{assets=null;throw e;});
    return assets;
  }
  function titleName(model){return String(model.title).replace(/[<>:"/\\|?*\x00-\x1f]/g,' ').trim().slice(0,90);}
  async function make(model){
    const [,font,logo]=await pack();
    const doc=new root.jspdf.jsPDF({orientation:'portrait',format:'a4',unit:'mm',compress:true,putOnlyUsedFonts:true});
    const F=root.HSBI_REPORT.fmt;
    doc.addFileToVFS('PlexArabic.ttf',base64(font));doc.addFont('PlexArabic.ttf','PlexArabic','normal');doc.setFont('PlexArabic','normal');
    doc.setProperties({title:model.title,subject:model.company});
    const left=14,right=196,width=right-left,bottom=279;
    const ink=[14,39,62], muted=[70,91,110], border=[222,230,238];
    const safe=s=>String(s??'').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'').replace(/[\r\n\t]/g,' ');
    let y=0;
    const bidi=root.bidi_js();
    function rtl(s,x,yy,size,colour=ink){
      const shaped=doc.processArabic(safe(s));
      const levels=bidi.getEmbeddingLevels(shaped,'rtl');
      const visual=bidi.getReorderedString(shaped,levels);
      doc.setFontSize(size);doc.setTextColor(...colour);
      doc.text(visual,x,yy,{align:'right',isInputVisual:true,isOutputVisual:true,isInputRtl:false,isOutputRtl:false});
    }
    function num(s,x,yy,size,colour=ink){doc.setFontSize(size);doc.setTextColor(...colour);doc.text(safe(s),x,yy,{align:'right'});}
    function wrap(s,max,size){doc.setFontSize(size);return doc.splitTextToSize(safe(s),max);}
    function top(first){
      doc.addImage(logo,'JPEG',left,13,23,23*359/420,undefined,'FAST');
      rtl(model.company,right,17,12,muted);num('01023920209 · 01016856549 · 01065561150',left+58,17,8.5,muted);rtl(model.title,right,27,18);
      y=35;
      if(model.demo){rtl('نسخة تجريبية - أرقام غير حقيقية',right,y,9);y+=5;}
      if(first){
        if(model.subject){for(const line of wrap(model.subject,width,12)){rtl(line,right,y,12);y+=6;}}
        if(model.code){rtl('الكود: '+model.code+(model.phone?' · '+model.phone:''),right,y,9,muted);y+=5;}
        if(model.paperNote){for(const line of wrap(model.paperNote,width,8.5)){rtl(line,right,y,8.5,muted);y+=4.5;}y+=1;}
        /* A document that may reach a customer keeps the period only: no version,
           no file name, no field names, no row counter. */
        const sub=model.quiet?model.subtitle.filter(t=>/^(من |التاريخ)/.test(t)).slice(0,1):model.subtitle;
        for(const line of sub.flatMap(t=>wrap(t,width,9))){rtl(line,right,y,9,muted);y+=5;}
        if(!model.quiet){rtl('عدد السطور: '+model.rows.length.toLocaleString('en-US'),right,y,9,muted);y+=6;}
      }
      doc.setDrawColor(...border);doc.line(left,y,right,y);y+=4;
    }
    function newPage(header){doc.addPage();top(false);if(header)row(model.columns.map(c=>c.label),true);}
    function row(cells,head,alt){
      const size=head?8.8:9;
      const fits=cells.map((v,i)=>wrap(v,width*model.columns[i].width-4,size));
      const h=Math.max(8,4+Math.max(...fits.map(a=>a.length))*4.5);
      if(!head&&y+h>bottom)newPage(true);
      if(head||alt){doc.setFillColor(...(head?[230,238,247]:[247,249,252]));doc.rect(left,y,width,h,'F');}
      let x=right;
      for(let i=0;i<fits.length;i++){
        const isNum=!head&&(model.columns[i].type==='money'||model.columns[i].type==='number'||model.columns[i].type==='days')&&/^[\-\d,.]+$/.test(cells[i]);
        for(let j=0;j<fits[i].length;j++)(isNum?num:rtl)(fits[i][j],x-2,y+5+j*4.5,size);
        x-=width*model.columns[i].width;
      }
      doc.setDrawColor(...border);doc.line(left,y+h,right,y+h);y+=h;
    }
    top(true);
    /* A statement opens with a row that has no date and no debit/credit by nature.
       In dash mode those cells print a dash, not «غير متاح», which would read as
       missing data. */
    const cell=(v,type)=>{
      if(model.nullAs!=='dash')return F(v,type);
      if(v==null||v==='')return '—';
      if(type==='date'&&!/^\d{4}-\d{2}-\d{2}$/.test(String(v)))return String(v);
      return F(v,type);
    };
    if(model.columns.length){row(model.columns.map(c=>c.label),true); model.rows.forEach((r,i)=>row(r.map((v,j)=>cell(v,model.columns[j].type)),false,i%2===1));}
    if(y+Math.min(model.totals.length,4)*7+12>bottom)newPage(false);else y+=8;
    for(const [label,v] of model.totals){
      if(y+7>bottom)newPage(false);rtl(label,right,y,10);
      (v===null?rtl:num)(F(v,'money'),left+42,y,10);y+=7;
    }
    const words=root.HSBI_TAFQEET&&model.amount!==null?root.HSBI_TAFQEET.egp(model.amount):'';
    for(const note of (words?['المبلغ بالحروف: '+words]:[]).concat(model.quiet&&model.valid?[]:model.notes)){
      for(const line of wrap(note,width,9)){if(y+5>bottom)newPage(false);rtl(line,right,y,9,muted);y+=5;}y+=3;
    }
    const pages=doc.getNumberOfPages();
    for(let i=1;i<=pages;i++){doc.setPage(i);num('01023920209 · 01016856549 · 01065561150',left+58,289,8,muted);num(i+' / '+pages,right,289,8,muted);}
    return doc.output('blob');
  }
  function download(blob,filename){
    const url=URL.createObjectURL(blob), a=document.createElement('a');
    a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  root.HSBI_PDF={make,titleName,download};
})(window);
