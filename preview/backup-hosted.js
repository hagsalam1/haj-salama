/* ---------- ارفع نسخة: قراءة الباك أب على الجهاز ---------- */
(function(){
  var RESULT=null, FB=null, SLOTS=null, busy=false;
  function el(id){return document.getElementById(id);}
  function show(id,on){var e=el(id); if(e) e.classList.toggle("hide",!on);}
  function stageText(stage,done,total){
    if(stage==="read1") return "قراءة أولى للملف: "+Math.round(done/1048576)+" من "+Math.round(total/1048576)+" ميجا";
    if(stage==="read2") return "قراءة تانية للملف: "+Math.round(done/1048576)+" من "+Math.round(total/1048576)+" ميجا";
    if(stage==="tables") return "تجهيز الجداول: "+done+" من "+total;
    return stage;
  }
  function pct(stage,done,total){
    var f=total?done/total:0;
    if(stage==="read1") return Math.min(45,f*45);
    if(stage==="read2") return 45+Math.min(20,f*20);
    if(stage==="tables") return 65+Math.min(35,f*35);
    return 0;
  }
  function err(e){
    el("bakErr").textContent=(e&&e.message)?e.message:"حصل خطأ غير متوقع.";
    show("bakErr",true); show("bakBarWrap",false);
  }
  function summaryHtml(s){
    var f=function(n){
      if(n===null||n===undefined||isNaN(Number(n))) return '<span class="na">غير متاح</span>';
      var t=Number(n).toLocaleString("en-US",{maximumFractionDigits:2});
      return '<span class="num">'+t+'</span>';
    };
    var cls=function(v){var t=String(v).replace(/<[^>]+>/g,""); return t.length>12?" xs":(t.length>9?" sm":"");};
    var safe=function(v){return String(v==null?"":v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/\'/g,"&#39;");};
    var tiles=[
      ["الفواتير",f(s.invoices),""],
      ["العملاء",f(s.customers),""],
      ["الأصناف",f(s.items),""],
      ["المدفوعات",f(s.payments),""],
      ["حركات المخزون",f(s.movements),""],
      ["جداول قاعدة البيانات",f(s.source_table_count),"كل الجداول المعروفة في فهرس الباك"],
      ["جداول لها رأس مفهرس",f(s.indexed_source_table_count),"مؤشر فهرس وليس عدد سجلات"],
      ["جداول مرتبطة بالتحليل",f(s.mapped_source_table_count),"الجداول التي يغطيها الاستخراج الحالي"],
      ["جداول تحتاج ربط",f(s.unmapped_source_table_count),"لها رأس مفهرس ولم تدخل التحليلات بعد"],
      ["جداول بلا رأس بيانات",f(s.catalog_only_source_table_count),"ظاهرة في فهرس القاعدة فقط"],
      ["قيمة الفواتير حسب الملف",f(s.sales_total),"ملخص القراءة قبل الحفظ، مش صافي البيع"],
      ["إجمالي السداد المستخرج",f(s.payments_total),"صفوف سداد نقدي فقط؛ ليست بالضرورة كل التحصيلات"],
      ["قيمة حسابية غير معتمدة للمخزون",f(s.inventory_value),"الرصيد × التكلفة؛ لا تعتمد للجرد أو قرار الشراء"],
      ["المخزن",(s.store||"—"),""],
      ["من تاريخ",(s.first_invoice_date||"—"),"أول فاتورة"],
      ["إلى تاريخ",(s.last_invoice_date||"—"),"آخر فاتورة"]
    ];
    var h='<div class="panel" style="padding:14px 16px"><h3 style="margin:0 0 10px">اللي في النسخة الاحتياطية</h3>'+
      '<div class="sumtiles">';
    tiles.forEach(function(t){
      var isDate=/^\d{4}-\d{2}-\d{2}$/.test(String(t[1]));
      if(isDate)t[1]=window.HSBI_REPORT.date(t[1]);
      var vcls=isDate?"v dt":"v"+cls(t[1]);
      h+='<div class="box"><div class="l">'+safe(t[0])+'</div><div class="'+vcls+'">'+safe(t[1])+'</div>'+(t[2]?'<div class="n">'+safe(t[2])+'</div>':'')+'</div>';
    });
    h+='</div>';
    if(Number(s.unmapped_source_table_count)>0)h+='<div class="note warn">المنصة تعرّفت على جداول إضافية في قاعدة البيانات، لكن بياناتها لم تُحوّل كلها إلى سجلات تحليلية بعد. راجع «مصادر وأقسام ناقصة» قبل اعتبار التغطية كاملة.</div>';
    if(s.extractionComplete===false)h+='<div class="note err">فحص استخراج MDF أعلن عن جداول مقتطعة. لن يتم تفعيل النسخة اليومية قبل إعادة الاستخراج بنجاح.</div>';
    if(s.mdfExtractionWarning)h+='<div class="note warn">ملاحظة مستخرج MDF: '+safe(s.mdfExtractionWarning)+'</div>';
    h+='<div class="hint" style="margin-top:6px">راجع عدد السجلات واختار خانة الحفظ. لوحة الأرقام تقرأ النسخة المحفوظة بعد اكتمال الحفظ. وجود جدول في الفهرس لا يعني أن محتواه استُخرج.</div></div>';
    return h;
  }
  let fileInfo=null;
  function status(text){el('bakWriteMsg').textContent=text;}
  function controls(){
    const hasMain=!!SLOTS?.main?.active;
    el('bakFile').disabled=busy;
    el('bakGo').disabled=busy||!el('bakFile').files[0];
    el('bakWrite').disabled=busy||!FB||!RESULT;
    el('bakWriteMain').disabled=busy||!FB||!RESULT||hasMain;
    show('bakWriteMain',!hasMain);show('bakWriteWrap',!!RESULT);
    el('bakWriteWrap').dataset.busy=busy?'true':'false';
  }
  function reset(){if(RESULT)RESULT.dispose();RESULT=null;fileInfo=null;show('bakErr',false);show('bakSummary',false);show('bakBarWrap',false);controls();}
  function schemaHtml(sc){
    if(!sc)return '';
    var safe=function(v){return String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');};
    var num=function(n){return Number(n||0).toLocaleString('en-US');};
    if(sc.error&&!sc.sections){
      return '<div class="panel" style="padding:12px 14px"><h3 style="margin:0 0 6px">فحص فهرس القاعدة</h3><div class="note err">'+safe(sc.error)+'</div></div>';
    }
    var rows=Object.keys(sc.sections||{}).map(function(k){
      var x=sc.sections[k];
      var state=x.ok?'<span class="pill">سليم</span>':'<span class="pill err">ناقص</span>';
      var detail=x.ok?(x.table?'جدول «'+safe(x.table)+'» · '+Object.keys(x.columns).length+' عمود مطلوب موجود':'') : (x.missing||[]).map(safe).join(' · ');
      return '<tr><td>'+safe(x.label)+'</td><td>'+state+'</td><td>'+detail+'</td></tr>';
    }).join('');
    var msg=(sc.messages||[]).map(function(m){return '<div class="note err">'+safe(m)+'</div>';}).join('');
    var okNote=sc.ok?'<div class="note ok">كل الجداول والأعمدة اللي بيعتمد عليها كل قسم موجودة بالاسم. الجداول الزيادة ('+num((sc.extraTables||[]).length)+') اتسجلت واتجاهلت بأمان.</div>':'';
    return '<div class="panel" style="padding:12px 14px"><h3 style="margin:0 0 4px">فحص فهرس القاعدة (مطابقة بالاسم)</h3>'+
      '<p class="hint" style="margin:0 0 8px">اتقروا '+num(sc.tables)+' جدول من فهرس SQL Server مباشرة قبل أي رقم. أي قسم ناقص جدوله أو عموده بيتوقف رقمه ويقول السبب.</p>'+
      '<div style="overflow:auto"><table><thead><tr><th>القسم</th><th>الحالة</th><th>التفاصيل</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+okNote+msg+'</div>';
  }
  async function parse(){
    const chosen=el('bakFile').files[0], fb=FB;
    if(!chosen||busy)return;
    /* الملف ممكن يكون .bak أو النسخة المضغوطة زي ما نزلت. بنتعرّف عليه من أول
       بايتاته مش من امتداده، ولو zip بنفك الضغط في المتصفح ونقرا اللي جواه. */
    let file=chosen;
    try{
      if(window.HSBI_ZIP&&window.HSBI_ZIP.resolve){
        el('bakStage').textContent='بنفحص الملف: نسخة ولا مضغوط…';
        const resolved=await window.HSBI_ZIP.resolve(chosen);
        file=resolved.file;
        if(resolved.note)el('bakStage').textContent=resolved.note;
      }
    }catch(zipErr){err(zipErr);busy=false;controls();return;}
    reset();busy=true;controls();show('bakBarWrap',true);
    const stage=el('bakStage'), bar=el('bakBar');
    stage.textContent='بنجهز محرّك القراءة…';bar.style.width='2%';
    try{
      const next=await window.HSBI_INGEST(file,(step,done,total)=>{bar.style.width=pct(step,done,total)+'%';stage.textContent=stageText(step,done,total);});
      if(FB!==fb){next.dispose();return;}
      if(!Number.isInteger(next.documentCount)||next.documentCount<1||!['meta','invoices','customers','items'].every(name=>next.tables.includes(name))){
        next.dispose();throw new Error('الملف مفيهوش كل الجداول الأساسية للحفظ.');
      }

  /* تحميل كسول لمحرّك قراءة الباك: 46 كيلو مش محتاجينهم غير وقت الرفع. */
  function lazyScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = function () { res(true); };
      s.onerror = function () { rej(new Error('failed: ' + src)); };
      document.head.appendChild(s);
    });
  }
  async function ensureMdf() {
    if (window.HSBI_MDF_EXT && typeof window.HSBI_MDF_EXT.extractFromFile === 'function') return true;
    try { await lazyScript('mdf-ext.js'); } catch (e) { return false; }
    return !!(window.HSBI_MDF_EXT && typeof window.HSBI_MDF_EXT.extractFromFile === 'function');
  }
      try{await ensureMdf();if(window.HSBI_MDF_EXT&&typeof window.HSBI_MDF_EXT.extractFromFile==='function'){next.ext=await window.HSBI_MDF_EXT.extractFromFile(file,next.summary&&next.summary.source_tables||[]);}}
      catch(extErr){next.ext=null;next.extError=extErr&&extErr.message?extErr.message:'تعذر تشغيل مستخرج MDF الإضافي.';}
      if(next.ext&&next.ext.ok===true){
        next.summary=Object.assign({},next.summary||{},{extractionComplete:next.ext.extractionComplete!==false,truncatedTables:next.ext.truncatedTables||[]});
      }else if(next.ext&&next.ext.ok===false){
        next.summary=Object.assign({},next.summary||{},{mdfExtractionWarning:next.ext.error||'تعذر استخراج بعض جداول MDF الإضافية.'});
      }else if(next.extError){
        next.summary=Object.assign({},next.summary||{},{mdfExtractionWarning:next.extError});
      }
      try{
        if(window.HSBI_SCHEMA&&window.HSBI_SCHEMA.checkFile){
          stage.textContent='بنفحص فهرس القاعدة: الجداول والأعمدة بالاسم…';
          next.schema=await window.HSBI_SCHEMA.checkFile(file);
        }
      }catch(schemaErr){
        next.schema={ok:false,error:(schemaErr&&schemaErr.message)||'',messages:['تعذر فحص فهرس النسخة: '+((schemaErr&&schemaErr.message)||'فشل غير معروف')]};
      }
      if(next.schema){el('schemaReport').innerHTML=schemaHtml(next.schema);show('schemaReport',true);}
      /* الخزنة والبنوك: بنقرا جداولها من نفس الملف بالاسم، ولو حاجة ناقصة القسم بيقولها. */
      try{
        if(window.HSBI_TREASURY&&window.HSBI_TREASURY.load){
          stage.textContent='بنقرا الخزنة والبنوك والمصروفات…';
          next.treasury=await window.HSBI_TREASURY.load(file);
        }
      }catch(tErr){next.treasury={ok:false,error:(tErr&&tErr.message)||'',blocks:{},notes:['تعذر قراءة الخزنة والبنوك: '+((tErr&&tErr.message)||'سبب غير معروف')]};}
      try{window.HSBI_LAST_FILE=file;}catch(e){}
      RESULT=next;fileInfo={name:file.name,size:file.size};
      el('bakSummary').innerHTML=summaryHtml(next.summary||{});
      show('bakSummary',true);bar.style.width='100%';stage.textContent='تمّت القراءة في المتصفح. مفيش حاجة اتحفظت لسه.';
      status(fb?'عدد السجلات الجاهزة للحفظ: '+next.documentCount.toLocaleString('en-US'):'عدد السجلات المقروءة: '+next.documentCount.toLocaleString('en-US')+' · التحليل معروض على الجهاز، والحفظ على المنصة محتاج تسجيل دخول.');
      if(!fb)await showLocally(next);
    }catch(e){err(e);}
    finally{busy=false;controls();}
  }
  /* بدون جلسة: نبني التحليل من نفس المستندات المقروءة ونعرضه على الجهاز فقط. */
  async function showLocally(opened){
    const raw={};
    for(let from=0;from<opened.documentCount;from+=500){
      const to=Math.min(from+500,opened.documentCount), docs=await opened.rows(from,to);
      if(!Array.isArray(docs)||docs.length!==to-from)throw new Error('القراءة توقفت قبل اكتمال النسخة.');
      for(const d of docs){
        if(d.c==='meta'||d.c==='summary'||d.c==='inventory')raw[d.c]=d.body;
        else{if(!Array.isArray(raw[d.c]))raw[d.c]=[];raw[d.c].push(Object.assign({},d.body,{id:d.id}));}
      }
    }
    /* ext لازم يكون جوه raw قبل shape()، وإلا الاستكمال من رؤوس المستخرج ما بيشتغلش. */
    if(opened.ext)raw.ext=opened.ext;
    window.HSBI_LAST_RAW=raw;const D=window.HSBI_DATASET.shape(raw);
    if(opened.schema)D.schema=opened.schema;
    if(opened.treasury){D.treasury=opened.treasury;if(window.HSBI_TREASURY)window.HSBI_TREASURY.last=opened.treasury;}
    if(opened.ext){
      D.ext=opened.ext;
      if(opened.ext.tables){
        D.suppliers=opened.ext.tables.supplier||[];
        D.employees=opened.ext.tables.employee||[];
        D.stores=opened.ext.tables.store||[];
        D.branches=opened.ext.tables.branch||[];
        D.expenses_list=opened.ext.tables.expenses||[];
        D.units=opened.ext.tables.unit||[];
        D.categories=opened.ext.tables.categorey||[];
        D.sale_types=opened.ext.tables.sale_type||[];
      }
    }
    if(window.HSBI_POLICY&&typeof window.HSBI_POLICY.registerDaily==='function'){window.HSBI_POLICY.registerDaily(D,{fileName:fileInfo?fileInfo.name:'',meta:D.meta||{}});}
    if(window.HSBI_SYNC&&typeof window.HSBI_SYNC.registerSnapshot==='function'){window.HSBI_SYNC.registerSnapshot(D,{fileName:fileInfo?fileInfo.name:''});}
    window.HSBI_USE_DATA(D,'local-file');
  }
  async function save(slot){
    const fb=FB, chosen=RESULT;
    if(!chosen||!fb||busy||(slot==='main'&&SLOTS?.main?.active))return;
    const name=slot==='main'?'النسخة الأساسية':'النسخة اليومية';
    if(!confirm(slot==='main'?'تحفظ الملف ده كالنسخة الأساسية؟ بعد الحفظ، الخانة الأساسية ما بتتبدلش وما بتتمسحش من المنصة.':'تحفظ الملف ده كالنسخة اليومية؟ لو فيه نسخة يومية قديمة، هتتبدل بعد ما الجديدة تكتمل. النسخة الأساسية مش هتتغير.'))return;
    busy=true;controls();status('بنجهّز '+name+'…');
    let writer, published=false;
    try{
      if(chosen.ext&&chosen.ext.extractionComplete===false){
        const names=(chosen.ext.truncatedTables||[]).map(t=>t.name).filter(Boolean).join('، ');
        throw new Error('لا يمكن تفعيل النسخة: مستخرج الجداول أعلن عن بيانات مقتطعة'+(names?' في: '+names:'')+'. راجع الاستخراج قبل الحفظ.');
      }
      const fresh=await window.HSBI_SNAP.slots(fb);
      if(slot==='main'&&fresh.main?.active){SLOTS=fresh;throw new Error('النسخة الأساسية اتسجلت من جلسة تانية. مش هتتبدل.');}
      writer=window.HSBI_SNAP.writer(fb,{date:window.HSBI_SNAP.today(),fileName:fileInfo.name,fileBytes:fileInfo.size,atomic:true});
      for(let from=0;from<chosen.documentCount;from+=500){
        const to=Math.min(from+500,chosen.documentCount), docs=await chosen.rows(from,to);
        if(!Array.isArray(docs)||docs.length!==to-from)throw new Error('توقف تجهيز السجلات قبل اكتمال النسخة.');
        await writer.add(docs);
        status('تجهيز '+to.toLocaleString('en-US')+' من '+chosen.documentCount.toLocaleString('en-US')+' سجل…');
      }
      status('بنتحقق من أجزاء النسخة قبل التبديل…');
      const saved=await writer.finish(chosen.summary||{},{slot});published=true;
      el('bakFile').value='';el('bakName').textContent='مافيش ملف مختار';reset();
      try{await window.HSBI_HOSTED_LOAD_SAVED(slot);}catch{
        err(new Error('النسخة اتحفظت، لكن ماقدرناش نفتحها في الصفحة دي. اختار خانتها بعد ما الاتصال يرجع. ما تعيدش الرفع على أساس إنها ما اتحفظتش.'));return;
      }
      /* تسجيل النسخة في سياسة النسخ بعد ما الحفظ ينجح فعلاً — الأساسية والدورية.
         قبل كده كانت registerMain/registerDaily متعرّفة ومش متنادية من مسار الحفظ. */
      try{
        const savedD=window.HSBI_GET_DATA?window.HSBI_GET_DATA():null;
        const pol=window.HSBI_POLICY;
        const reg=pol&&(slot==='main'?pol.registerMain:pol.registerDaily);
        if(savedD&&typeof reg==='function'){
          const r=reg(savedD,{fileName:fileInfo?fileInfo.name:'',meta:savedD.meta||{}});
          if(r&&r.ok===false&&el('copyStatus'))el('copyStatus').textContent+=' تنبيه سياسة النسخ: '+(r.reason||'لم تُسجّل النسخة.');
        }
      }catch(pErr){if(el('copyStatus'))el('copyStatus').textContent+=' تعذر تسجيل سياسة النسخ: '+((pErr&&pErr.message)||'سبب غير معروف');}
      // Visible after the dashboard opens; the upload panel is no longer in view.
      const cleanup=saved.cleanupFailed?' تنظيف اليومية القديمة لم يكتمل.':' ';
      el('copyStatus').textContent='اتحفظت واتفتحت '+name+' ('+saved.verified.toLocaleString('en-US')+' سجل).'+cleanup.trimEnd();
    }catch(e){
      if(writer&&!published)await writer.abort(e);
      err(new Error(e?.code==='permission-denied'?'قواعد المنصة لا تسمح بحفظ النسخ حاليًا. لم نستبدل النسخة المعروضة.':(e?.message||'الحفظ لم يكتمل.')));
      if(writer&&!published&&FB===fb){
        try{const fresh=await window.HSBI_SNAP.slots(fb);SLOTS=fresh;
          if(fresh[slot]?.active===writer.versionId){
            reset();await window.HSBI_HOSTED_LOAD_SAVED(slot);
            el('copyStatus').textContent='اتحفظت واتفتحت '+name+'.';
          }
        }catch{err(new Error('تعذر تأكيد نتيجة الحفظ. افتح الخانة تاني وتأكد من النسخة قبل إعادة الرفع.'));}
      }
    }finally{busy=false;controls();}
  }
  window.HSBI_SET_FB=(fb,slots)=>{FB=fb;SLOTS=slots||null;if(!FB)reset();controls();};
  function bind(){
    el('bakFile').onchange=()=>{const file=el('bakFile').files[0];el('bakName').textContent=file?file.name+' · '+Math.round(file.size/1048576)+' ميجا':'مافيش ملف مختار';reset();};
    el('bakGo').onclick=parse;
    el('bakWrite').onclick=()=>save('daily');el('bakWriteMain').onclick=()=>save('main');controls();
  }
  bind();
})();
