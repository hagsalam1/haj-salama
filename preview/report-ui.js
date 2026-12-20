(function(root){
  'use strict';
  const $=id=>document.getElementById(id);
  function el(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;}
  function words(model){return root.HSBI_TAFQEET&&model.amount!==null?root.HSBI_TAFQEET.egp(model.amount):'';}
  function markup(model,opts){
    opts=opts||{};
    const fmt=root.HSBI_REPORT.fmt;
    const box=el('article',null,'report-doc');
    if(opts.header!==false){
      const top=el('header',null,'report-header');const info=el('div');
      info.append(el('div',model.company,'hint'),el('h2',model.title));
      if(model.subject)info.append(el('div',model.subject+(model.code?' · '+model.code+(model.phone?' · '+model.phone:''):'')));
      const logo=el('img');logo.src='logo.jpg';logo.alt=model.company;top.append(info,logo);box.append(top);
    }
    /* على الشاشة: الفترة والمصدر في مكان واحد أعلى الصفحة، فالشرح مش متكرر تحت كل قائمة. الملفات المطبوعة تحتفظ بيه. */
    /* A document that may reach a customer carries the period only, never the
       version, the file name or the field names. */
    if(opts.header!==false)(model.quiet?model.subtitle.filter(s=>/^(من |التاريخ)/.test(s)).slice(0,1):model.subtitle).forEach(s=>box.append(el('p',s,'hint')));
    if(model.paperNote)box.append(el('p',model.paperNote,'hint'));
    if(model.demo)box.append(el('p','نسخة تجريبية: الأرقام ليست حقيقية.','note warn'));
    if(model.columns.length&&model.rows.length){
      const rows=opts.rows||model.rows;
      box.append(el('p','عدد السطور: '+model.rows.length.toLocaleString('en-US'),'hint'));
      const wrap=el('div',null,'report-table-wrap'), tab=el('table',null,'report-table');
      const head=el('thead'), tr=el('tr');
      for(const c of model.columns){const th=el('th',c.label);th.scope='col';tr.append(th);}
      head.append(tr);tab.append(head);
      /* A statement opens with a row that has no date and no debit/credit by nature.
         In dash mode those cells print a dash, not «غير متاح». */
      const cell=(v,type)=>{
        if(model.nullAs!=='dash')return fmt(v,type);
        if(v==null||v==='')return '—';
        if(type==='date'&&!/^\d{4}-\d{2}-\d{2}$/.test(String(v)))return String(v);
        return fmt(v,type);
      };
      const body=el('tbody');
      for(const r of rows){
        const row=el('tr');
        for(let i=0;i<model.columns.length;i++){
          const c=model.columns[i], td=el('td');td.dataset.label=c.label;
          const v=cell(r[i],c.type), span=el(c.type==='money'||c.type==='number'||c.type==='days'?'bdi':'span',v);
          if(c.type==='money'||c.type==='number'||c.type==='days')span.dir='ltr';
          if(i===1&&opts.openRow&&opts.openRow(r,true)){
            const b=el('button',v,'link report-row-link');b.type='button';b.onclick=()=>opts.openRow(r,false);td.append(b);
          }else td.append(span);
          row.append(td);
        }
        body.append(row);
      }
      tab.append(body);wrap.append(tab);box.append(wrap);
    }
    if(model.totals.length){
      const list=el('dl',null,'report-totals');
      for(const [label,v] of model.totals){const num=el('bdi',fmt(v,'money'));num.dir='ltr';const dd=el('dd');dd.append(num);list.append(el('dt',label),dd);}
      box.append(list);
    }
    const amount=words(model);if(amount)box.append(el('p','المبلغ بالحروف: '+amount));
    if((!model.quiet&&opts.header!==false)||!model.valid)model.notes.forEach(s=>box.append(el('p',s,model.valid?'hint':'note warn')));
    return box;
  }
  function preparePrint(model){
    const area=$('printArea');area.replaceChildren(markup(model));document.body.classList.add('printing');
    return area;
  }
  function print(model){
    preparePrint(model);
    const done=()=>{document.body.classList.remove('printing');$('printArea').replaceChildren();};
    window.addEventListener('afterprint',done,{once:true});
    const ready=document.fonts&&document.fonts.ready?document.fonts.ready:Promise.resolve();
    ready.then(()=>window.print());
  }
  function actions(model,opts){
    opts=opts||{};
    const bar=el('div',null,'toolbar report-actions no-print');
    if(!model.valid)return bar;
    const pdf=el('button','تنزيل PDF','btn primary'), paper=el('button','طباعة','btn ghost'), share=el('button','مشاركة PDF على واتساب','btn ghost');
    const note=el('span',null,'hint');note.setAttribute('role','status');
    [pdf,paper,share].forEach(b=>b.type='button');
    const filename=root.HSBI_PDF.titleName(model)+'.pdf';
    let job=null;
    async function generate(){
      if(!job)job=root.HSBI_PDF.make(model).catch(e=>{job=null;throw e;});
      return job;
    }
    let sharePrepared=null;
    pdf.onclick=async()=>{
      pdf.disabled=true;note.textContent='بنجهز PDF…';
      try{root.HSBI_PDF.download(await generate(),filename);note.textContent='تم تنزيل PDF.';}
      catch{note.textContent='ملف PDF ما اتجهزش. جرّب تاني أو استخدم الطباعة.';}
      finally{pdf.disabled=false;}
    };
    paper.onclick=()=>print(model);
    share.onclick=async()=>{
      note.textContent='';
      try{
        const blob=sharePrepared||await generate(), file=new File([blob],filename,{type:'application/pdf'}), data={files:[file]};
        let supported=false;
        try{supported=typeof navigator.share==='function'&&typeof navigator.canShare==='function'&&navigator.canShare(data);}catch{}
        if(!supported){root.HSBI_PDF.download(blob,filename);note.textContent='مشاركة الملف مش مدعومة على الجهاز ده. تم تنزيل PDF، وتقدر ترفقه يدويًا في واتساب.';return;}
        if(navigator.userActivation&&!navigator.userActivation.isActive){sharePrepared=blob;note.textContent='الملف جاهز. اضغط مشاركة تاني واختر واتساب.';return;}
        await navigator.share(data);
      }catch(e){
        if(e&&e.name==='AbortError')return;
        if(e&&(e.name==='NotAllowedError'||e.name==='InvalidStateError')){sharePrepared=await generate().catch(()=>null);if(sharePrepared){note.textContent='الملف جاهز. اضغط مشاركة تاني واختر واتساب أو نزّله.';return;}}
        note.textContent='المشاركة ما كملتش. نزّل الملف وارفقه يدويًا في واتساب.';
      }
    };
    bar.append(pdf,paper);if(root.HSBI_XLSX&&model.rows.length)bar.append(root.HSBI_XLSX.button(model));if(opts.share)bar.append(share);bar.append(note);return bar;
  }
  function mount(model,target,opts){
    opts=opts||{};
    let page=0;const per=50;
    const nav=el('div',null,'pager');const prev=el('button','السابق','btn ghost'), next=el('button','التالي','btn ghost'), status=el('bdi');
    prev.type=next.type='button';nav.append(prev,status,next);
    const body=el('div');
    function render(){
      const from=page*per, to=Math.min(from+per,model.rows.length);
      body.replaceChildren(markup(model,Object.assign({},opts,{rows:model.rows.slice(from,to)})));
      prev.disabled=page===0;next.disabled=to>=model.rows.length;status.textContent=(from+1)+'-'+to+' / '+model.rows.length;
    }
    prev.onclick=()=>{if(page>0){page--;render();}};
    next.onclick=()=>{if((page+1)*per<model.rows.length){page++;render();}};
    target.replaceChildren(actions(model,opts),body);if(model.rows.length>per)target.append(nav);render();
  }
  root.HSBI_REPORT_UI={markup,actions,mount,preparePrint,print};
})(window);
