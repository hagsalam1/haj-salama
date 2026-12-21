window.HSBI_HAS_DATA=false;
let D={meta:{ok:false}};
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const nf=n=>n===null||n===undefined?"—":(window.HSBI_FMT_MONEY?window.HSBI_FMT_MONEY(n):String(n));
/* تنسيق واحد للأرقام في المنصة كلها: الصحيح بدون كسور، واللي فيه قروش بخانتين. */
/* التنسيق كله من numfmt.js: دالة واحدة للأرقام في كل الشاشات. */
const HSBI_FMT_MONEY=window.HSBI_FMT_MONEY||(n=>{const v=Number(n);return isFinite(v)?String(Math.round(v*100)/100):"—";});
if(typeof window!=="undefined")window.HSBI_FMT_MONEY=HSBI_FMT_MONEY;
const money=HSBI_FMT_MONEY;
const AR_MONTHS=["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
function arDate(d){d=String(d||""); if(d.length!==10)return "غير متاح";
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? (Number(d.slice(8,10))+" "+(AR_MONTHS[Number(d.slice(5,7))-1]||"")+" "+d.slice(0,4)) : "غير متاح";}
/* ملاحظات البيانات بتيجي من المستخرج، وبعضها بأسماء تقنية وتواريخ ISO.
   بنعرضها بلغة المستخدم: تاريخ عربي، وجملة واحدة عن مصدر النسخة. */
function plainNote(x){
  const s=String(x||'').trim();
  if(/mysales|SQL Server|\.bak/.test(s))return 'بيانات حقيقية من النسخة الاحتياطية، مقروءة على الجهاز.';
  return s.replace(/\d{4}-\d{2}-\d{2}/g,function(d){return arDate(d);});
}
const AR_MONTHS_SRC=["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
/* A backup file name is not something to show a shop owner. If it carries a
   date, show the date in Arabic; otherwise show the given source as it is. */
function sourceLabel(src){
  const s=String(src||""), m=s.match(/(\d{2})-(\d{2})-(\d{4})/);
  if(m){const d=Number(m[1]),mo=Number(m[2]),y=m[3];if(d>=1&&d<=31&&mo>=1&&mo<=12)return "نسخة "+d+" "+AR_MONTHS_SRC[mo-1]+" "+y;}
  return "";
}
const SETTLEMENT_REASON='السداد بيتسجل مع الفاتورة نفسها في عمود Creditor، والسداد النقدي المستقل صف منفصل.';
const SECTIONS=["home","search","sales","purchases","profit","invoices","invoice","customers","customer","ageing","reports","inventory","item","extra","treasury","loginlog","notes","upload","vault","diag"];
/* المندوب بيشوف حسابات العملاء بس: القائمة والملف والكشف. الباقي للمالك والمدير،
   والقراءة من ملف على الجهاز (بدون جلسة) بتفتح كل حاجة لأنها على موبايله هو. */
/* قرار المالك: المندوب بيشوف كل الشاشات، والرفع والقراءة من ملف للمالك والمدير بس. */
const REP_BLOCKED=["upload","vault","loginlog"];
function sessionRole(){try{return (window.HSBI_SESSION_ROLE&&window.HSBI_SESSION_ROLE())||'local';}catch{return 'local';}}
function repRestricted(){return sessionRole()==='rep';}
function canOpenSection(name){return !repRestricted()||REP_BLOCKED.indexOf(name)<0;}
window.canOpenSection=canOpenSection;
window.HSBI_APPLY_ROLE_NAV=applyRoleNav;
/* الدخول للمالك والمدير بس، ورفع النسخة والنسخة المشفرة للمالك والمدير (مش للمندوب). */
function canSeeTab(key){
  if(key==='loginlog'){const m=document.body.dataset.mode;return m==='owner'||m==='manager';}
  return !repRestricted()||REP_BLOCKED.indexOf(key)<0;
}
window.HSBI_CAN_SEE_TAB=canSeeTab;
function applyRoleNav(){
  const rep=repRestricted();
  document.querySelectorAll('nav [data-t],nav [data-extra]').forEach(b=>{
    const key=b.dataset.t||b.dataset.extra;
    if(!key)return;
    const ok=canSeeTab(key);
    b.classList.toggle('hide',!ok);
    b.setAttribute('aria-hidden',String(!ok));
  });
  const more=document.getElementById('classicMore');
  if(more&&rep){const any=[...more.querySelectorAll('[data-t],[data-extra]')].some(b=>!b.classList.contains('hide'));document.getElementById('navToggle').classList.toggle('hide',!any);}
  const note=document.getElementById('repScopeNote');
  if(note)note.classList.toggle('hide',!rep);
}
/* ---------- الحالة الفاضية: كل تبويب بيفتح ويعرض شكله حتى من غير بيانات ---------- */
const EMPTY_TITLES={home:"الرئيسية",sales:"المبيعات",purchases:"المشتريات",inventory:"المخازن",reports:"التقارير",customers:"العملاء",invoices:"الفواتير",profit:"الربحية",ageing:"أعمار الديون",treasury:"الخزنة والبنوك",notes:"الملاحظات",extra:"المراكز التحليلية"};
const EMPTY_LINES={
  sales:"مبيعات الشهور والمندوبين هتظهر هنا أول ما تفتح نسخة.",
  purchases:"فواتير الشراء وأسعار الشراء مقابل البيع وأرصدة الموردين هتظهر هنا.",
  inventory:"أرصدة الأصناف والنواقص والراكد هتظهر هنا.",
  reports:"تقرير المبيعات والمرتجعات بالفترة اللي تختارها هيتولد هنا.",
  customers:"أرصدة العملاء وكشوف الحساب هتظهر هنا.",
  invoices:"فواتير البيع والمرتجعات هتظهر هنا.",
  profit:"الربحية لكل صنف وعميل هتظهر هنا.",
  ageing:"أعمار الديون لكل عميل هتظهر هنا.",
  treasury:"الخزنة والبنوك والتحويلات هتظهر هنا.",
  notes:"ملاحظاتك على حسابات العملاء هتظهر هنا.",
  home:"نظرة سريعة على الأرقام المهمة هتظهر هنا.",
  extra:"الأقسام التحليلية هتشتغل أول ما تفتح نسخة."
};
const EMPTY_NEEDS_DATA={home:1,sales:1,purchases:1,inventory:1,reports:1,customers:1,invoices:1,profit:1,ageing:1,treasury:1,notes:1,extra:1};
function emptyIcon(){
  const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");
  svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("class","empty-icon");svg.setAttribute("aria-hidden","true");
  const p1=document.createElementNS(ns,"path");p1.setAttribute("d","M4 7.5 12 3l8 4.5v9L12 21l-8-4.5z");
  const p2=document.createElementNS(ns,"path");p2.setAttribute("d","M4 7.5 12 12l8-4.5M12 12v9");
  svg.append(p1,p2);return svg;
}
function buildEmpty(id){
  const box=document.createElement("div");box.className="empty-state";box.dataset.emptyFor=id;
  box.append(emptyIcon());
  const h=document.createElement("h2");h.textContent=EMPTY_TITLES[id]||"القسم";
  const p=document.createElement("p");p.textContent=EMPTY_LINES[id]||"افتح نسخة عشان القسم ده يشتغل.";
  const hint=document.createElement("p");hint.className="empty-hint";hint.textContent="مفيش نسخة مفتوحة على الجهاز ده لحد دلوقتي.";
  const b=document.createElement("button");b.type="button";b.className="btn gold empty-cta";b.textContent="ارفع النسخة";
  b.onclick=()=>{const t=document.querySelector('nav .classic-tabs [data-t="upload"]');if(t)t.click();};
  box.append(h,p,hint,b);
  return box;
}
function applyEmptyStates(){
  SECTIONS.forEach(id=>{
    const el=document.getElementById("t-"+id);if(!el)return;
    const needs=!!EMPTY_NEEDS_DATA[id];
    const show=needs&&!window.HSBI_HAS_DATA;
    const existing=el.querySelector(":scope > .empty-state");
    if(show){
      if(!existing)el.prepend(buildEmpty(id));
      el.classList.add("is-empty");
    }else{
      el.classList.remove("is-empty");
      if(existing)existing.remove();
    }
  });
}
window.HSBI_APPLY_EMPTY=applyEmptyStates;
function showSection(name){
  if(!canOpenSection(name)){
    const target=document.getElementById('extraArea')||document.getElementById('t-extra');
    if(target){
      const A=window.HSBI_AREAS;
      target.replaceChildren();
      if(A){const b=A.block(target,'حساب مندوب','');b.append(A.node('p','رفع نسخة وقراءة ملف من الجهاز للمالك والمدير بس. حساب المندوب بيشوف الأرقام المعروضة على المنصة.','hint'));}
    }
    SECTIONS.forEach(id=>{const el=$("#t-"+id);if(el)el.classList.toggle('hide',id!=='extra');});
    const pt=document.getElementById('pageTitle');if(pt)pt.textContent='حساب مندوب';
    return;
  }
  if(typeof restoreProfitPeriod==="function"&&name!=="profit")restoreProfitPeriod();
  if(name!=="extra")document.querySelectorAll("#moreAnalyticsNav button").forEach(b=>b.classList.remove("on"));
  SECTIONS.forEach(id=>{const el=$("#t-"+id);if(el)el.classList.toggle("hide",id!==name);});
  applyEmptyStates();
  if(name==='diag'&&window.HSBI_DIAG)window.HSBI_DIAG.mount();
  const navTarget={invoice:'invoices',customer:'customers',item:'inventory'}[name]||name;
  $$("nav [data-t]").forEach(x=>{
    const active=x.dataset.t===navTarget;x.classList.toggle('on',active);
    if(active)x.setAttribute('aria-current','page');else x.removeAttribute('aria-current');
  });
  const T={search:"البحث",home:"الرئيسية",sales:"المبيعات",purchases:"المشتريات",profit:"الربحية",invoices:"الفواتير",invoice:"فاتورة",customers:"العملاء",customer:"حساب العميل",ageing:"أعمار الديون",reports:"التقارير",inventory:"المخازن",item:"صنف",extra:"مراكز التحليل",loginlog:"الدخول",notes:"الملاحظات",treasury:"الخزنة والبنوك",upload:"رفع النسخة",vault:"النسخة المشفرة",diag:"تشخيص النسخة"};
  const pt=document.getElementById("pageTitle");if(pt)pt.textContent=T[name]||"الرئيسية";
  const menu=document.getElementById('classicMore'), more=document.getElementById('navToggle');
  if(more&&menu){menu.hidden=true;more.setAttribute('aria-expanded','false');more.classList.toggle('on',name==='extra'||!!menu.querySelector('[data-t].on'));}
  if(window.HSBI_FIT)setTimeout(window.HSBI_FIT.run,80);
  window.scrollTo({top:0,behavior:"smooth"});
  /* رسم اتعمل والقسم مخفي بيطلع كانفس 0×0 ومش بيرسم لحد ما يحصل resize.
     بنعيد القياس بعد ما القسم يظهر، فالرسم يبان على طول. */
  setTimeout(function(){
    if(!window.Chart) return;
    var inst=Chart.instances||{};
    Object.keys(inst).forEach(function(k){
      var c=inst[k];
      if(c&&c.canvas&&c.canvas.offsetParent){ try{ c.resize(); }catch(e){} }
    });
    if(window.HSBI_STYLE_CHARTS)window.HSBI_STYLE_CHARTS();
  },60);
}
function printElement(el){
  const area=document.getElementById("printArea");area.innerHTML="";
  const clone=el.cloneNode(true);
  clone.querySelectorAll("button, input, .no-print, .toolbar, .back").forEach(n=>n.remove());
  if(D.meta.demo){
    const w=document.createElement("div");w.id="printDemo";
    w.textContent="نسخة تجريبية — أرقام وهمية للاختبار فقط، وليست بيانات الشركة";
    area.appendChild(w);
  }
  area.appendChild(clone);
  document.body.classList.add("printing");
  window.print();
  setTimeout(()=>{document.body.classList.remove("printing");area.innerHTML="";},800);
}
async function shareText(text){
  if(navigator.share){
    try{await navigator.share({title:"الحاج سلامة للمجمدات",text:text});return;}
    catch(e){ if(e && e.name==="AbortError")return; }
  }
  try{await navigator.clipboard.writeText(text);alert("تم نسخ الملخص. الصقه في واتساب.");}
  catch(e){prompt("انسخ الملخص يدويًا:",text);}
}

/* No dashboard data is available before the owner reads a complete Firestore snapshot. */
showSection("upload");
/* ---------- invoices ---------- */
function invoiceSettlement(v){
  const s=v&&window.HSBI_ACCOUNTS?window.HSBI_ACCOUNTS.settlement(v):{available:false};
  if(!s.available)return '<div><small>المدفوع مع الفاتورة</small><b class="mut">غير متاح</b></div><div><small>الباقي</small><b class="mut">غير متاح</b></div>';
  const label=v.kind==='saleback'?'قيمة المرتجع':'المدفوع مع الفاتورة';
  const tail=s.remaining<0
    ? '<div><small>زيادة عن قيمة الفاتورة</small><b style="color:var(--debt)"><bdi>'+money(-s.remaining)+'</bdi></b></div>'
    : '<div><small>الباقي على الفاتورة</small><b><bdi>'+money(s.remaining)+'</bdi></b></div>';
  return '<div><small>'+label+'</small><b><bdi>'+money(s.paid)+'</bdi></b></div>'+tail;
}
function invBadge(v){
  const A=window.HSBI_ACCOUNTS;
  if(!A||!A.settlement)return '';
  let st=null;
  try{st=A.settlement(v);}catch(e){return '';}
  if(!st||!st.available)return '';
  if(Number(st.remaining)<=0)return '<span class="badge ok">مدفوعة</span>';
  if(Number(st.paid)>0)return '<span class="badge part">جزئي</span>';
  return '<span class="badge bad">غير مدفوعة</span>';
}
function invRow(v,date){
  return `<div class="iv" data-action="invoice" data-number="${esc(v.number)}" data-date="${esc(v.date||date)}" data-customer="${esc(v.customer_code)}" data-kind="${esc(v.kind)}">
    <div class="ivh"><span>${v.kind==='saleback'?'مرتجع':'فاتورة'} رقم ${esc(v.number)} ${invBadge(v)}${window.HSBI_INV_NOTES?window.HSBI_INV_NOTES.marker(v):''}</span>
      <span class="hint">${esc(v.customer_name||v.customer_code||"")}</span></div>
    <div class="i3">
      <div><small>قيمتها</small><b>${money(v.total)}</b></div>
      ${invoiceSettlement(v)}
    </div></div>`;
}
function exportInvoices(){
  var rows=(D.invoices||[]).slice();
  var q=($("#invQ").value||"").trim();
  if(q) rows=rows.filter(function(v){return String(v.number).indexOf(q)>=0;});
  var cols=[
    {key:"number",label:"رقم الفاتورة"},
    {key:"date",label:"التاريخ"},
    {key:"customer_name",label:"العميل"},
    {key:"total",label:"القيمة",type:"money"},
    {get:(r)=>window.HSBI_ACCOUNTS.settlement(r).available?window.HSBI_ACCOUNTS.settlement(r).paid:null,label:"المدفوع مع الفاتورة",type:"money"}
  ];
  window.HSBI_EXPORT.download("فواتير-"+(D.meta&&D.meta.source?D.meta.source:"الحاج-سلامة")+".csv",window.HSBI_EXPORT.csv(rows,cols));
}
/* قائمة الفواتير: صفحة 50 سطر مع عدّاد، والفرز والتصفية على المصفوفة كلها
   مش على الصفحة المعروضة. التصدير بياخد كل الصفوف المطابقة، مش الصفحة. */
var INV_PAGE=0, INV_PER=50;
function invRowsFiltered(){
  var q=($("#invQ").value||"").trim();
  var rows=[];
  (D.invoices||[]).forEach(function(v){
    if(!q||String(v.number).includes(q))rows.push({v,date:v.date});
  });
  rows.sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||String(b.v.number).localeCompare(String(a.v.number),'en',{numeric:true}));
  return rows;
}
function loadInvoices(reset){
  if(reset) INV_PAGE=0;
  $("#invMeta").textContent=`${(D.invoices||[]).length} فاتورة ومرتجع`;
  var cb=document.getElementById("invCsv");
  if(cb&&!cb.dataset.bound){ cb.dataset.bound="1"; cb.onclick=exportInvoices;
    document.getElementById('invExports').append(window.HSBI_XLSX.button(function(){
      const q=String($('#invQ').value||'').trim();
      const meta=D.meta||{}, rows=(D.invoices||[]).filter(v=>!q||String(v.number).includes(q));
      return tableModel('الفواتير', [['رقم الفاتورة'],['التاريخ','date'],['العميل'],['النوع'],['قيمة الفاتورة','money']], rows.map(r=>[r.number,r.date,r.customer_name||r.customer_code,r.kind==='saleback'?'مرتجع':'فاتورة',r.total]),{filter:q?'رقم الفاتورة يحتوي '+q:'كل الفواتير',notes:['المصدر: invoices. السداد في جدول مستقل وليس مرتبطًا بفاتورة.']});
    }));
  }
  var rows=invRowsFiltered();
  if(!rows.length){$("#invList").innerHTML='<div class="note warn">لا توجد فواتير مطابقة.</div>';return;}
  var pages=Math.ceil(rows.length/INV_PER);
  if(INV_PAGE>=pages) INV_PAGE=pages-1;
  if(INV_PAGE<0) INV_PAGE=0;
  var from=INV_PAGE*INV_PER, to=Math.min(from+INV_PER, rows.length);
  var slice=rows.slice(from,to);
  var html="", lastDate=null;
  slice.forEach(function(r){
    if(r.date!==lastDate){
      lastDate=r.date;
      html+=`<div class="dh"><b>${esc(arDate(r.date))}</b><span class="hint">${rows.filter(function(x){return x.date===r.date;}).length} فاتورة</span></div>`;
    }
    html+=invRow(r.v,r.date);
  });
  var pager='<div class="pager"><button class="btn ghost" id="invPrev"'+(INV_PAGE===0?' disabled':'')+'>‹ السابق</button>'+
    '<span class="hint" id="invCount">'+(from+1)+'-'+to+' من '+rows.length.toLocaleString("en-US")+'</span>'+
    '<button class="btn ghost" id="invNext"'+(to>=rows.length?' disabled':'')+'>التالي ›</button></div>';
  $("#invList").innerHTML='<div class="day">'+html+'</div>'+pager;
  if(window.HSBI_INV_NOTES)window.HSBI_INV_NOTES.decorate();
  document.getElementById("invPrev").onclick=function(){ if(INV_PAGE>0){ INV_PAGE--; loadInvoices(); } };
  document.getElementById("invNext").onclick=function(){ if(to<rows.length){ INV_PAGE++; loadInvoices(); } };
}
function openInvoice(number){
  const matches=(D.invoices||[]).filter(x=>String(x.number)===String(number));
  return openInvoiceRecord(matches.length===1?matches[0]:null);
}
function openInvoiceRecord(v){
  showSection("invoice");
  const box=$("#invSheet");
  if(!v){box.classList.remove('invoice-paper');box.innerHTML='<button class="back" data-action="invoices-back">‹ رجوع للفواتير</button><div class="note warn">الفاتورة غير موجودة أو رقمها مش كفاية لتحديد نسخة واحدة.</div>';return;}
  const back='<button class="back" data-action="invoices-back">‹ رجوع للفواتير</button>';
  const lines=v.lines||[], validLine=l=>hasAmount(l.line_total);
  const subtotal=lines.length&&lines.every(validLine)?lines.reduce((t,l)=>t+Number(l.line_total),0):null;
  const total=hasAmount(v.total)?Number(v.total):null;
  const mismatches=lines.filter(l=>hasAmount(l.qty)&&hasAmount(l.price)&&validLine(l)&&Math.abs(Number(l.qty)*Number(l.price)-Number(l.line_total))>0.01).length;
  const mismatchNote=subtotal!=null&&total!=null&&Math.abs(subtotal-total)>0.01
    ? `<div class="note warn">إجمالي السطور ${money(subtotal)}، والقيمة المسجلة ${money(total)}. لم نعدّل الأرقام.</div>`:'';
  const checkNote=mismatches?`<div class="note warn">الكمية × السعر لا تساوي القيمة المسجلة في ${mismatches} سطر.</div>`:'';
  const title=v.kind==='saleback'?'مرتجع':'فاتورة';
  const field=x=>hasAmount(x)?money(x):'غير متاح';
  function qty(x){return hasAmount(x)?Number(x).toLocaleString('en-US',{maximumFractionDigits:4}):'غير متاح';}
  const party=v.customer_code?`<button class="link report-row-link" type="button" data-action="customer" data-code="${esc(v.customer_code)}">${esc(v.customer_name||v.customer_code)}</button>`:esc(v.customer_name||'غير متاح');
  const content=lines.length?`<section class="invoice-lines" aria-label="أصناف الفاتورة"><h3>الأصناف · ${lines.length}</h3>
    <table class="invoice-line-table"><colgroup><col style="width:13%"><col style="width:36%"><col style="width:13%"><col style="width:18%"><col style="width:20%"></colgroup>
    <thead><tr><th scope="col">الكود</th><th scope="col">الصنف</th><th scope="col">الكمية</th><th scope="col">السعر</th><th scope="col">القيمة</th></tr></thead>
    <tbody>${lines.map(l=>`<tr><td>${l.item_code?`<button class="link report-row-link" type="button" data-action="item" data-code="${esc(l.item_code)}">${esc(l.item_code)}</button>`:'—'}</td>
      <td>${esc(l.item_name||'—')}</td><td><bdi>${qty(l.qty)}</bdi></td><td><bdi>${field(l.price)}</bdi></td><td><bdi>${field(l.line_total)}</bdi></td></tr>`).join('')}</tbody></table></section>`
    :'<p class="note warn">سطور الأصناف مش موجودة في النسخة المحمّلة، فمش هنعرض أصناف مش عندنا. اضغط «اقرأ نسخة» واختار الملف تاني، والفاتورة هتظهر بأصنافها كاملة. <button class="btn primary" type="button" data-t="upload">اقرأ نسخة</button></p>';
  box.classList.add('invoice-paper');
  box.innerHTML=`<div class="invoice-head"><div><div class="hint">الحاج سلامة للمجمدات</div><h2>${title} رقم <bdi>${esc(v.number)}</bdi></h2></div><img src="logo.jpg" width="63" alt="الحاج سلامة للمجمدات"></div>
    <div class="invoice-sheet-body">${back}<div class="invoice-party"><span>${party}</span><time>${esc(arDate(v.date))}</time></div>
      <div class="invoice-kpis"><div class="invoice-amount"><small>القيمة المسجلة</small><b><bdi>${field(v.total)}</bdi></b></div>${invoiceSettlement(v)}</div>
      ${hasAmount(v.discount)&&Number(v.discount)>0?`<p class="hint">الخصم المسجل: <bdi>${field(v.discount)}</bdi></p>`:''}
      ${mismatchNote}${checkNote}${content}<div id="invoiceReportActions" aria-label="تنزيل ومشاركة الفاتورة"></div>
    </div>`;
  if(window.HSBI_INV_NOTES)window.HSBI_INV_NOTES.mount(box,v);
  document.getElementById('invoiceReportActions').append(window.HSBI_REPORT_UI.actions(window.HSBI_REPORT.invoice(v,D.meta||{}),{share:true}));
}

/* ---------- customers ---------- */
/* ---------- عقد البيانات: القسم اللي جدوله أو عموده ناقص ما بيعرضش رقم ---------- */
function schemaBlocked(key){return !!(window.HSBI_SCHEMA&&D&&window.HSBI_SCHEMA.blocked(D,key));}
function blockSection(key,target){
  var S=window.HSBI_SCHEMA, sec=S?S.section(D,key):null;
  var box=typeof target==='string'?document.querySelector(target):target;
  var why=(sec&&sec.missing&&sec.missing.length)?sec.missing.join(' · '):'';
  if(box)box.innerHTML='<div class="note err" style="margin:0"><b>القسم متوقف.</b> '+esc(sec?sec.label:key)+' بيعتمد على بيانات مش موجودة في النسخة اللي فتحتها: '+esc(why||'جدول أو عمود ناقص')+'.<br><span class="hint">المنصة مش بتكتب صفر مكان رقم مش معروف. اقرأ نسخة كاملة من حساباتي أو راجع فحص الفهرس في قسم «رفع النسخة».</span></div>';
  var x=document.getElementById('customerExcel');if(x&&key==='customers')x.replaceChildren();
  return true;
}
/* شارة حالة العميل: متأخر لو عليه رصيد ومفيش سداد في آخر 30 يوم، منتظم لو بيسدد،
   وله رصيد لو الرصيد بالسالب (سداد أكبر من المبيعات). */
function custStatus(c,balance){
  if(balance==null)return '<span class="badge na">رصيد غير متاح</span>';
  if(Number(balance)<0)return '<span class="badge ok">له رصيد</span>';
  if(Number(balance)===0)return '<span class="badge ok">مسدَّد</span>';
  const last=c.last_payment?Date.parse(c.last_payment+'T00:00:00Z'):NaN;
  const end=D&&D.meta&&D.meta.period_to?Date.parse(D.meta.period_to+'T00:00:00Z'):NaN;
  if(!Number.isFinite(last))return '<span class="badge bad">متأخر</span>';
  const days=Number.isFinite(end)?Math.round((end-last)/86400000):null;
  if(days!=null&&days<=30)return '<span class="badge part">منتظم</span>';
  return '<span class="badge bad">متأخر</span>';
}
function loadCustomers(){
  if(schemaBlocked('customers'))return blockSection('customers','#custBox');
  const q=$("#custQ").value.trim();
  const N=window.HSBI_NAMES, dups=N?N.duplicates(D.customers):new Map();
  const A=window.HSBI_ACCOUNTS;
  const all=(D.customers||[]).filter(c=>!q||String(c.code).indexOf(q)>=0||(N?N.match(q,c.name,c.phone):String(c.name||'').indexOf(q)>=0));
  /* «عميل نقدي» صندوق نقدية مش عميل: مش بيقعد في قائمة العملاء ولا بياخد رقم. */
  const cashRows=A?all.filter(c=>A.isCash(c)):[];
  const rows=A?all.filter(c=>!A.isCash(c)):all;
  const book=window.HSBI_ACCOUNTS?window.HSBI_ACCOUNTS.totals(D):null;
  const bal=c=>book&&book.byCode.has(String(c.code))?book.byCode.get(String(c.code)):null;
  mountExcel("customerExcel",tableModel('العملاء',[['كود العميل'],['اسم العميل'],['رصيد أول المدة','money'],['الرصيد المحسوب','money'],['الهاتف']],rows.map(c=>[c.code,c.name,c.balance,bal(c),c.phone]),{filter:q,notes:['المصدر: openings.amount + invoices.debtor − invoices.creditor − payments.amount. الرصيد بالسالب معناه إن المسجّل عليه سداد أكبر من مبيعاته، فله رصيد دائن مش خطأ.','«عميل نقدي» مش عميل مدين: أرقامه نقدية مسجّلة ومش داخلة في إجمالي أرصدة العملاء.'] }));
  const unknown=book?book.unknown:0;
  const why=unknown?`<p class="hint" style="margin:6px 0 10px">${unknown} عميل رصيدهم «غير متاح»: عندهم رصيد أول مدة مسجّل، ومفيش لهم فواتير أو سداد مسجّل في النسخة (أو فيه سطر مبلغه غير مسجل)، فمش بنكتب صفر مكان رصيد مش معروف. دول مش داخلين في إجمالي الأرصدة.</p>`:'';
  const cashNote=cashRows.map(c=>{const v=bal(c);return `<p class="hint" style="margin:8px 0 0">يشمل عميل نقدي: ${v==null?'غير متاح':'<bdi dir="ltr">'+money(v)+'</bdi>'} — صندوق نقدية مش حساب عميل، ومش داخل في إجمالي أرصدة العملاء ولا في عدّهم.</p>`;}).join('');
  let matchNote='';
  if(q&&rows.length){
    let sum=0,known=0,unknownRows=0;
    for(const c of rows){const v=bal(c);if(v==null){unknownRows++;continue;}sum+=Math.round(v*100);known++;}
    matchNote='<p class="hint" style="margin:6px 0 10px"><b>'+rows.length+'</b> عميل مطابق لـ«'+esc(q)+'» · إجمالي الرصيد المحسوب <b><bdi dir="ltr">'+money(sum/100)+'</bdi></b>'+(unknownRows?' · '+unknownRows+' رصيدهم غير متاح':'')+'.</p>';
  }
  $("#custBox").innerHTML=cashNote+why+matchNote+(rows.length?`<div style="overflow:auto"><table>
    <thead><tr><th>الكود</th><th>الاسم</th><th>رصيد أول المدة</th><th>الرصيد المحسوب</th><th>الهاتف</th></tr></thead>
    <tbody>${rows.map(c=>{const v=bal(c);const st=custStatus(c,v);return `<tr style="cursor:pointer" data-action="customer" data-code="${esc(c.code)}">
      <td data-label="الكود">${esc(c.code)}</td><td data-label="الاسم">${esc(c.name||"—")}${dups.has(String(c.code))?'<span class="badge" title="فيه عميل تاني بنفس الاسم بعد التطبيع: '+esc(dups.get(String(c.code)).codes.join(' · '))+'">اسم متكرر</span>':''}${st}</td><td data-label="رصيد أول المدة"><bdi>${money(c.balance)}</bdi></td><td data-label="الرصيد" class="bal">${v==null?'<span class="mut">غير متاح</span>':'<bdi>'+money(v)+'</bdi>'}</td><td data-label="الهاتف">${esc(c.phone||"—")}</td></tr>`;}).join("")}
    </tbody></table></div>`:'<div class="note warn">لا يوجد عميل مطابق.</div>');
}
function custMetrics(code){
  const c=(D.customers||[]).find(function(x){return String(x.code)===String(code);})||{};
  const mine=(D.invoices||[]).filter(function(v){return String(v.customer_code)===String(code);});
  const total=mine.reduce(function(a,v){return a+(Number(v.total)||0);},0);
  const last=mine.length?mine.map(function(v){return v.date;}).sort().slice(-1)[0]:null;
  return {c:c,mine:mine,total:total,count:mine.length,avg:mine.length?total/mine.length:null,last:last};
}
function openCustomer(code,from,to){
  showSection("customer");
  const box=$("#custPage"), A=window.HSBI_ACCOUNTS;
  const acc=A.account(D,code), c=acc.customer||{};
  const back='<button class="back" data-action="customers-back">‹ رجوع للعملاء</button>';
  if(!acc.customer){
    box.innerHTML=back+'<h2>'+esc(code)+'</h2><div class="note warn">'+esc(acc.reason||'العميل غير موجود في النسخة.')+'</div>';
    return;
  }
  if(A.isCash(c)){
    box.innerHTML=back+'<div class="sheet-h"><div><div class="hint">حساب نقدي</div><h2 style="margin:0">'+esc(c.name||code)+'</h2></div></div>'+
      '<div class="note warn">ده مش حساب عميل: «عميل نقدي» بيجمع مبيعات ومدفوعات نقدية، مش رصيد على حد. صافي المسجّل عليه '+money(acc.closing)+'، ومش داخل في أرصدة العملاء.</div>'+
      '<button class="btn ghost" type="button" data-action="customers-back">افتح قائمة العملاء</button>';
    return;
  }
  const st=A.statement(D,code,from,to);
  if(!st.valid){
    box.innerHTML=back+'<h2>'+esc(c.name||code)+'</h2><div class="note warn">'+esc(st.reason||'كشف الحساب غير متاح.')+'</div>';
    return;
  }
  /* رصيد العميل: نفس منطق القديم — رقم كبير فوق، وتحته معناه */
  const closing=acc.closing;
  const balCls=closing==null?'':(closing>0?' debt':(closing<0?' ok':''));
  const balLab=closing==null?'الرصيد غير معروف في النسخة دي':(closing>0?'المطلوب سداده دلوقتي':(closing<0?'له رصيد عندنا':'رصيد الحساب مقفول'));
  const sales=acc.rows.filter(function(r){return r.type==='sale'||r.type==='saleback';});
  const lastSale=sales.length?sales[sales.length-1]:null;
  /* حركة الحساب بالترتيب + رصيد جاري، عشان كل يوم يوريّه رصيده قبل وبعد */
  let run=acc.opening.available?acc.opening.amount:null;
  const walk=acc.rows.map(function(r){
    const before=run;
    if(run!=null&&r.debit!=null&&r.credit!=null)run=Math.round((run+(r.debit||0)-r.credit)*100)/100;
    return {row:r,before:before,after:run};
  });
  const byDay=new Map();
  for(const w of walk){
    const d=w.row.date||'';
    if(!byDay.has(d))byDay.set(d,{date:d,rows:[],open:w.before,close:w.after,debit:0,credit:0});
    const g=byDay.get(d);g.rows.push(w);g.close=w.after;
    g.debit+=Number(w.row.debit)||0;g.credit+=Number(w.row.credit)||0;
  }
  const days=[].concat(Array.from(byDay.values())).reverse();
  const invoicesHtml=days.length?days.map(function(g){
    const items=g.rows.filter(function(w){return w.row.type==='sale'||w.row.type==='saleback';});
    if(!items.length)return '';
    const isRet=function(w){return w.row.type==='saleback';};
    return '<div class="day-card"><div class="day-head"><b>'+esc(arDate(g.date)||'بدون تاريخ')+'</b><span>رصيده قبل اليوم: <bdi dir="ltr">'+(g.open==null?'غير متاح':money(g.open))+'</bdi></span></div>'+
      items.map(function(w){
        const r=w.row, paid=Number(r.credit)||0, took=Number(r.debit)||0, rest=Math.round((took-paid)*100)/100;
        return '<div class="inv-card"><div class="inv-top"><button class="link report-row-link" type="button" data-action="invoice" data-number="'+esc(r.number)+'" data-date="'+esc(r.date)+'" data-customer="'+esc(code)+'" data-kind="'+esc(r.type)+'">فاتورة '+esc(r.number)+'</button>'+
          (isRet(w)?'<span class="pill warn">مرتجع</span>':'')+'</div>'+
          '<div class="inv-3"><div><small>أخد بـ</small><b><bdi dir="ltr">'+money(took)+'</bdi></b></div>'+
          '<div><small>دفع منها</small><b class="ok"><bdi dir="ltr">'+money(paid)+'</bdi></b></div>'+
          '<div><small>باقي منها</small><b class="'+(rest>0?'debt':'ok')+'"><bdi dir="ltr">'+money(rest)+'</bdi></b></div></div></div>';
      }).join('')+
      '<div class="day-foot"><div>مشتريات اليوم <b><bdi dir="ltr">'+money(g.debit)+'</bdi></b> · مدفوعات اليوم <b><bdi dir="ltr">'+money(g.credit)+'</bdi></b></div>'+
      '<div class="eq" dir="ltr">'+(g.open==null?'?':money(g.open))+' + '+money(g.debit)+' - '+money(g.credit)+' = '+(g.close==null?'?':money(g.close))+'</div>'+
      '<div>رصيده آخر اليوم <b><bdi dir="ltr">'+(g.close==null?'غير متاح':money(g.close))+'</bdi></b></div></div></div>';
  }).join(''):'<div class="note warn">مفيش فواتير مسجّلة على الحساب في النسخة دي.</div>';
  const receipts=walk.filter(function(w){return w.row.type==='receipt';});
  const payHtml=receipts.length?receipts.slice().reverse().map(function(w){
    return '<div class="item"><span>'+esc(arDate(w.row.date)||'بدون تاريخ')+'<br><span class="mut">سداد نقدي'+(w.row.number?' · '+esc(w.row.number):'')+'</span>'+
      '<br><span class="mut">رصيده بعد السداد: <b><bdi dir="ltr">'+(w.after==null?'غير متاح':money(w.after))+'</bdi></b></span></span>'+
      '<b class="ok"><bdi dir="ltr">'+money(w.row.credit)+'</bdi></b></div>';
  }).join(''):'<div class="note warn">مفيش سداد نقدي مسجّل على الحساب في النسخة دي.</div>';
  const tabBar='<div class="tabs2" role="tablist"><button type="button" role="tab" class="tab2 on" data-ctab="invoices" aria-selected="true">الفواتير ('+sales.length+')</button>'+
    '<button type="button" role="tab" class="tab2" data-ctab="payments" aria-selected="false">الدفعات ('+receipts.length+')</button></div>';
  box.innerHTML=back+
    '<div class="card cust-hero">'+
      '<div class="hint" style="margin:0">كود '+esc(code)+(c.phone?' · '+esc(c.phone):'')+'</div>'+
      '<h2 style="margin:2px 0 6px">'+esc(c.name||code)+'</h2>'+
      '<div class="hero-bal'+balCls+'"><bdi dir="ltr">'+(closing==null?'—':money(closing))+'</bdi><span class="cur">جنيه</span></div>'+
      '<div class="hint" style="margin:0">'+esc(balLab)+'</div>'+
      (lastSale?'<div class="hint" style="margin:8px 0 0">آخر فاتورة: '+esc(arDate(lastSale.date))+' بقيمة <bdi dir="ltr">'+money(lastSale.debit)+'</bdi></div>':'')+
      '<div class="cust-actions"><button class="btn primary" type="button" id="custStmtBtn">كشف حساب</button>'+
      '<button class="btn ghost" type="button" id="custPrintBtn">طباعة</button>'+
      '<button class="btn ghost" type="button" id="custExcelBtn">تصدير Excel</button>'+
      '<button class="btn ghost" type="button" id="custNoteBtn">ملاحظة</button></div>'+
      '<div id="custNoteBox" class="hide" style="margin-top:10px"></div>'+
    '</div>'+
    '<div id="custMini" class="mini" style="margin-bottom:10px">'+
      '<div class="box"><div class="l">إجمالي المبيعات</div><div class="v"><bdi dir="ltr">'+money(acc.debit)+'</bdi></div><div class="hint" style="font-size:11px;margin:2px 0 0">مجموع مدين الفواتير</div></div>'+
      '<div class="box"><div class="l">المسدد</div><div class="v ok"><bdi dir="ltr">'+money(acc.credit)+'</bdi></div><div class="hint" style="font-size:11px;margin:2px 0 0">دائن الفواتير + السداد النقدي</div></div>'+
    '</div>'+
    tabBar+
    '<div id="custTabInvoices">'+invoicesHtml+'</div>'+
    '<div id="custTabPayments" class="hide">'+payHtml+'</div>'+
    '<div id="custReportActions"></div>';
  const bar=box.querySelector('.tabs2');
  if(bar)bar.addEventListener('click',function(e){
    const b=e.target.closest('[data-ctab]');if(!b)return;
    bar.querySelectorAll('.tab2').forEach(function(x){x.classList.toggle('on',x===b);x.setAttribute('aria-selected',String(x===b));});
    document.getElementById('custTabInvoices').classList.toggle('hide',b.dataset.ctab!=='invoices');
    document.getElementById('custTabPayments').classList.toggle('hide',b.dataset.ctab!=='payments');
  });
  const nbtn=document.getElementById('custNoteBtn');
  if(nbtn)nbtn.onclick=function(){
    const nb=document.getElementById('custNoteBox');
    if(!nb)return;
    if(!nb.classList.contains('hide')){nb.classList.add('hide');nb.innerHTML='';return;}
    nb.classList.remove('hide');
    nb.innerHTML='<label class="hint" for="custNoteText">ملاحظة على حساب '+esc(c.name||code)+' (بتتحفظ على الجهاز بس)</label>'+
      '<textarea id="custNoteText" rows="3" style="width:100%;padding:10px;border:1px solid var(--line);border-radius:10px;font:inherit;background:var(--card);color:var(--ink)" placeholder="مثال: الرصيد الصح 94,735 بعد مطابقة كشفه"></textarea>'+
      '<div class="toolbar" style="margin:8px 0 0"><button class="btn primary" type="button" id="custNoteSave">حفظ الملاحظة</button></div>'+
      '<div id="custNoteList"></div>';
    const save=document.getElementById('custNoteSave');
    if(save)save.onclick=function(){
      const t=document.getElementById('custNoteText');
      const r=window.HSBI_LOCAL_NOTES.add(code,c.name,t?t.value:'');
      if(!r.ok){alert(r.reason);return;}
      if(t)t.value='';
      drawCustomerNotes(code);
    };
    drawCustomerNotes(code);
  };
  const sbtn=document.getElementById('custStmtBtn');
  if(sbtn)sbtn.onclick=function(){renderStatement(code,'','');};
  const pbtn=document.getElementById('custPrintBtn');
  if(pbtn)pbtn.onclick=function(){window.print();};
  const xbtn=document.getElementById('custExcelBtn');
  if(xbtn)xbtn.onclick=function(){try{if(window.HSBI_XLSX)window.HSBI_XLSX.download(window.HSBI_REPORT.statement(D,code,'',''));}catch(e){}};
  const acts=document.getElementById('custReportActions');
  if(acts&&window.HSBI_REPORT_UI)acts.append(window.HSBI_REPORT_UI.actions(window.HSBI_REPORT.statement(D,code,'',''),{share:true}));
}
/* حقول التاريخ في المتصفح بتتعرض بصيغة الشهر/اليوم، وده بيلخبط. بنكتب الفترة
   بالعربي تحتها، فاللي قدامه يشوف التاريخ اللي اختاره زي ما بيقراه. */
function reportsPeriodLabel(){
  const f=document.getElementById('reportsFrom'), t=document.getElementById('reportsTo'), out=document.getElementById('reportsPeriod');
  if(!out)return;
  const a=f&&f.value, b=t&&t.value;
  /* تواريخ مركز التقارير بتحكم الفترة في كل المنصة، مش تقرير واحد. */
  if(window.HSBI_PERIOD){
    if(a&&b){ const w=window.HSBI_PERIOD.set(a,b,'user'); out.textContent='الفترة المختارة: من '+arDate(w.from)+' إلى '+arDate(w.to)+' — سارية على كل الشاشات.';
      const sb=document.getElementById('sub'); if(sb) sb.textContent='الفترة من '+arDate(w.from)+' إلى '+arDate(w.to)+(w.days?(' · '+w.days+' يوم حركة'):'');
      try{ if(window.HSBI_REFRESH_PERIOD) window.HSBI_REFRESH_PERIOD(); }catch(e){} }
    else { window.HSBI_PERIOD.reset(); out.textContent=(a?('من '+arDate(a)+' — اختار النهاية'):(b?('إلى '+arDate(b)+' — اختار البداية'):('كل الفترة ('+window.HSBI_PERIOD.label()+').'))); }
  } else {
    out.textContent=(a&&b)?('الفترة المختارة: من '+arDate(a)+' إلى '+arDate(b)):(a?('من '+arDate(a)+' — اختار النهاية'):(b?('إلى '+arDate(b)+' — اختار البداية'):'اختار الفترة اللي عايزها.'));
  }
}
function drawCustomerNotes(code){
  const box=document.getElementById('custNoteList');
  if(!box||!window.HSBI_LOCAL_NOTES)return;
  const list=window.HSBI_LOCAL_NOTES.forCustomer(code);
  if(!list.length){box.innerHTML='<p class="hint" style="margin:8px 0 0">مفيش ملاحظات على العميل ده على الجهاز.</p>';return;}
  box.innerHTML='<div style="margin-top:10px">'+list.map(function(n){
    return '<div class="item"><span>'+esc(n.text)+'<br><span class="mut">'+esc(n.by)+' · '+esc(window.HSBI_LOCAL_NOTES.fmt(n.at))+' · على الجهاز</span></span>'+
      '<button class="btn ghost" type="button" style="padding:6px 10px;font-size:12px" data-delnote="'+esc(n.id)+'">حذف</button></div>';
  }).join('')+'</div>';
  box.querySelectorAll('[data-delnote]').forEach(function(b){
    b.onclick=function(){window.HSBI_LOCAL_NOTES.remove(b.dataset.delnote);drawCustomerNotes(code);};
  });
}
function renderLocalNotes(){
  const box=document.getElementById('notesBox');
  if(!box)return;
  if(!window.HSBI_LOCAL_NOTES){box.innerHTML='<div class="note warn">موديول الملاحظات مش محمّل.</div>';return;}
  const list=window.HSBI_LOCAL_NOTES.all();
  if(!list.length){box.innerHTML='<div class="note warn">مفيش ملاحظات محفوظة على الجهاز. افتح حساب عميل واضغط «ملاحظة».</div>';return;}
  const byCustomer=new Map();
  list.forEach(function(n){if(!byCustomer.has(n.code))byCustomer.set(n.code,{code:n.code,name:n.name,items:[]});byCustomer.get(n.code).items.push(n);});
  box.innerHTML=Array.from(byCustomer.values()).map(function(g){
    return '<div class="day-card"><div class="day-head"><b>'+esc(g.name||('كود '+g.code))+'</b><span>'+g.items.length+' ملاحظة</span></div>'+
      g.items.map(function(n){
        return '<div class="item"><span>'+esc(n.text)+'<br><span class="mut">'+esc(n.by)+' · '+esc(window.HSBI_LOCAL_NOTES.fmt(n.at))+'</span></span>'+
          '<span style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn ghost" type="button" style="padding:6px 10px;font-size:12px" data-open-cust="'+esc(n.code)+'">الحساب</button>'+
          '<button class="btn ghost" type="button" style="padding:6px 10px;font-size:12px" data-delnote="'+esc(n.id)+'">حذف</button></span></div>';
      }).join('')+'</div>';
  }).join('')+'<p class="hint">الملاحظات دي محفوظة في المتصفح على الجهاز ده بس. مسح بيانات المتصفح بيمسحها، ومفيش نسخة على أي سيرفر.</p>';
  box.querySelectorAll('[data-open-cust]').forEach(function(b){b.onclick=function(){openCustomer(b.dataset.openCust);};});
  box.querySelectorAll('[data-delnote]').forEach(function(b){b.onclick=function(){window.HSBI_LOCAL_NOTES.remove(b.dataset.delnote);renderLocalNotes();};});
}
function renderStatement(code,from,to){
  const box=$("#custPage"), A=window.HSBI_ACCOUNTS, meta=D.meta||{};
  showSection("customer");
  const acc=A.account(D,code), c=acc.customer||{};
  if(!acc.customer){box.innerHTML='<div class="note warn">العميل غير موجود في النسخة.</div>';return;}
  const back='<button class="back" data-action="customer" data-code="'+esc(code)+'">‹ رجوع لحساب العميل</button>';
  /* الفترة الافتراضية: شهر آخر حركة في النسخة — عشان الكشف يفتح على بيانات فعلية */
  const lastMove=acc.rows.filter(function(r){return r.date;}).map(function(r){return r.date;}).sort().pop()||'';
  const lastDate=lastMove||meta.period_to||'';
  const defFrom=lastDate?lastDate.slice(0,8)+'01':(meta.period_from||'');
  const f=(from==='ALL'?meta.period_from:(from||defFrom)), t=(to==='ALL'?meta.period_to:(to||lastDate));
  const st=A.statement(D,code,f,t);
  if(!st.valid){
    box.innerHTML=back+'<h2>'+esc(c.name||code)+'</h2><div class="note warn">'+esc(st.reason||'كشف الحساب غير متاح.')+'</div>';
    return;
  }
  const brand=(window.HSBI_BRAND_LOGO||'logo.jpg');
  const rows=st.lines.map(function(r){
    const lab=r.type==='opening'?'رصيد أول المدة':r.type==='derived'?'الرصيد قبل الفترة':r.type==='receipt'?'سداد نقدي':r.type==='saleback'?'مرتجع بيع':'فاتورة بيع';
    const doc=(r.number&&(r.type==='sale'||r.type==='saleback'))
      ?'<button class="link report-row-link" type="button" data-action="invoice" data-number="'+esc(r.number)+'" data-date="'+esc(r.date)+'" data-customer="'+esc(code)+'" data-kind="'+esc(r.type)+'">'+lab+' '+esc(r.number)+'</button>'
      :'<span>'+lab+'</span>';
    const shortDate=r.date&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)?(r.date.slice(8,10)+'/'+r.date.slice(5,7)):'';
    return '<tr'+(r.type==='opening'||r.type==='derived'?' class="stmt-open"':'')+'><td class="d" title="'+esc(r.date?arDate(r.date):'')+'">'+esc(shortDate||(r.type==='opening'?'—':''))+'</td><td>'+doc+'</td>'+
      '<td class="n"><bdi dir="ltr">'+(r.debit==null?'':money(r.debit))+'</bdi></td><td class="n"><bdi dir="ltr">'+(r.credit==null?'':money(r.credit))+'</bdi></td>'+
      '<td class="n"><bdi dir="ltr">'+(r.balance==null?'غير متاح':money(r.balance))+'</bdi></td></tr>';
  }).join('');
  const bal=st.closing;
  const bigCls=bal==null?'':(bal>0?' debt':(bal<0?' ok':''));
  box.innerHTML=back+
    '<div class="card">'+
      '<div class="stmt-tools"><label class="hint">من<br><input type="date" id="custFrom" value="'+esc(f)+'"></label>'+
      '<label class="hint">إلى<br><input type="date" id="custTo" value="'+esc(t)+'"></label>'+
      '<button class="btn primary" type="button" data-action="statement" data-code="'+esc(code)+'">اعرض</button>'+
      '<button class="btn ghost" type="button" data-action="statement-all" data-code="'+esc(code)+'">كل الحركة</button></div>'+
      '<div class="hint" style="margin:8px 0 0">الفترة: من '+esc(arDate(f))+' إلى '+esc(arDate(t))+'</div>'+
    '</div>'+
    '<div class="card stmt-sheet" id="stmtSheet">'+
      '<div class="stmt-brand"><img src="'+esc(brand)+'" alt="الحاج سلامة للمجمدات"><b>كشف حساب</b><div>'+esc(c.name||code)+'</div><span class="mut">من '+esc(arDate(f))+' إلى '+esc(arDate(t))+'</span></div>'+
      '<div class="mini stmt-sum">'+
        '<div class="box"><div class="l">المشتريات في الفترة (عليك)</div><div class="v"><bdi dir="ltr">'+money(st.debit||0)+'</bdi></div></div>'+
        '<div class="box"><div class="l">المسدد في الفترة</div><div class="v ok"><bdi dir="ltr">'+money(st.credit||0)+'</bdi></div></div>'+
      '</div>'+
      '<div class="stmt-big"><div class="hint">'+(bal==null?'الرصيد غير معروف':(bal<0?'رصيد لك عندنا':'الرصيد المتبقي المطلوب سداده'))+'</div>'+
        '<div class="hero-bal'+bigCls+'"><bdi dir="ltr">'+(bal==null?'—':money(Math.abs(bal)))+'</bdi><span class="cur">جنيه</span></div></div>'+
      (st.count? '' : '<div class="note warn">مفيش حركة على الحساب في الفترة دي. الرصيد اللي فوق هو رصيده قبل الفترة. اضغط «كل الحركة» تشوف كل الفواتير والسداد.</div>')+
      '<div style="overflow:auto"><table class="stmt-table"><thead><tr><th>التاريخ</th><th>البيان</th><th class="n">المشتريات</th><th class="n">المسدد</th><th class="n">الرصيد</th></tr></thead><tbody>'+
        rows+
        '<tr class="stmt-total"><td colspan="2"><b>الرصيد المتبقي</b></td><td class="n"><b><bdi dir="ltr">'+(st.debit==null?'':money(st.debit))+'</bdi></b></td><td class="n"><b><bdi dir="ltr">'+(st.credit==null?'':money(st.credit))+'</bdi></b></td><td class="n"><b><bdi dir="ltr">'+(bal==null?'غير متاح':money(bal))+'</bdi></b></td></tr>'+
      '</tbody></table></div>'+
      '<p class="hint">الرصيد = رصيد أول المدة + المبيعات − المدفوعات المسجّلة مع الفواتير − السداد النقدي. المرتجع بيتسجل كدفعة. المصدر: نسخة '+esc(meta.period_to||'')+'.</p>'+
    '</div>'+
    '<div id="custReportActions"></div>';
  const acts=document.getElementById('custReportActions');
  if(acts&&window.HSBI_REPORT_UI)acts.append(window.HSBI_REPORT_UI.actions(window.HSBI_REPORT.statement(D,code,f,t),{share:true}));
}
/* ---------- inventory ---------- */
let IGROUP="balances";
function renderInvSummary(){
  const box=document.getElementById('invSummary');
  if(!box)return;
  const items=(D.items||[]).filter(i=>i&&i.code!=null);
  if(!items.length){box.innerHTML='';return;}
  const num=v=>Number(v)||0;
  const qty=i=>num(i.qty), cost=i=>num(i.cost);
  const totalQty=items.reduce((a,i)=>a+qty(i),0);
  let value=items.reduce((a,i)=>a+qty(i)*cost(i),0);
  if(D.inventory&&D.inventory.estimated_value!=null)value=Number(D.inventory.estimated_value);
  /* لو الأرصدة بقت من سطور الحركة والقيمة مش محسوبة، ممنوع نرجع لمجموع من مصدر تاني. */
  if(D.inventory&&D.inventory.value_source==='unavailable')value=null;
  const zero=items.filter(i=>qty(i)===0).length;
  const neg=items.filter(i=>qty(i)<0).length;
  const stale=(D.inventory&&D.inventory.stale&&D.inventory.stale.rows)?D.inventory.stale.rows.length:null;
  const best=items.slice().sort((a,b)=>num(b.sold_qty)-num(a.sold_qty)).slice(0,10);
  const profit=i=>num(i.sold_amount)-num(i.sold_qty)*cost(i);
  const top=items.slice().sort((a,b)=>profit(b)-profit(a)).slice(0,10);
  const card=(l,v,s)=>'<div class="kpi"><div class="lab">'+l+'</div><div class="val"><bdi dir="ltr">'+v+'</bdi></div>'+(s?'<div class="sub">'+s+'</div>':'')+'</div>';
  const list=(title,rows,fmt)=>{
    return '<div class="panel" style="margin:10px 0 0"><h3 style="margin:0 0 6px">'+title+'</h3><div style="overflow:auto"><table><tbody>'+
      rows.map((r,i)=>'<tr><td style="width:26px;color:var(--mut)">'+(i+1)+'</td><td style="white-space:normal">'+esc(r.name||'')+'</td><td class="num"><bdi dir="ltr">'+fmt(r)+'</bdi></td></tr>').join('')+
      '</tbody></table></div></div>';
  };
  box.innerHTML='<div class="grid" style="margin-bottom:10px">'+
    card('قيمة المخزون (تقديرية)',value==null?'غير متاح':money(value),value==null?((D.inventory&&D.inventory.value_reason)||'مفيش مصدر واحد للكمية والتكلفة'):'الكمية × التكلفة — للمقارنة مش للجرد')+
    card('إجمالي الكميات',totalQty.toLocaleString('en-US',{maximumFractionDigits:2}),items.length+' صنف')+
    card('أصناف رصيدها صفر',String(zero),neg?neg+' صنف رصيده سالب':'مفيش رصيد سالب')+
    (stale==null?'':card('أصناف راكدة',String(stale),'من غير بيع في آخر 60 يوم'))+
  '</div>'+
  '<p class="hint" style="margin:0 0 6px">قيمة المخزون = الكمية × التكلفة. الوحدات مختلفة بين الأصناف (كيس/قطعة/كيلو)، فالقيمة دي للمقارنة النسبية بين الأصناف، ومش بديل عن الجرد الفعلي.</p>'+
  list('أكثر 10 أصناف مبيعًا (كمية)',best,i=>num(i.sold_qty).toLocaleString('en-US',{maximumFractionDigits:2}))+
  list('أكثر 10 أصناف ربحًا (قيمة)',top,i=>money(profit(i)));
}
function loadInventory(group){
  if(schemaBlocked('inventory'))return blockSection('inventory','#invBox');
  renderInvSummary();
  if(group)IGROUP=group;
  showSection("inventory");
  const q=$("#invSearch").value.trim();
  const inv=D.inventory||{};
  const g=(inv[IGROUP])||{};
  const rows=(g.rows||[]).filter(r=>!q||String(r.name||"").indexOf(q)>=0||String(r.code||"").indexOf(q)>=0);
  $$("#invSegs .seg").forEach(b=>{
    const k=b.dataset.g, gg=inv[k]||{};
    b.classList.toggle("on",k===IGROUP);
    b.innerHTML=`${{balances:"الأرصدة",shortages:"النواقص",stale:"الراكد",movements:"الحركة"}[k]}<span class="n">${esc(gg.available===false?"—":(gg.count??(gg.rows||[]).length))}</span>`;
  });
  $("#invBoardMeta").textContent=`${inv.item_count||0} صنف`+(sourceLabel(D.meta.source)?` · ${sourceLabel(D.meta.source)}`:"")+(q?" · مصفّى":"");
  $("#invTools").innerHTML=(g.available===false)?"":`<button class="btn primary" data-action="print-inventory">PDF</button>`;
  if(g.available!==false&&rows.length){
    const hidden=!(document.getElementById("invTools"));
    if(!hidden)document.getElementById("invTools").append(window.HSBI_XLSX.button(inventoryModel(IGROUP,rows,q,g)));
  }
  if(g.available===false){$("#invBox").innerHTML=`<div class="note warn">${esc(g.reason)}</div>`;return;}
  let head="", body="";
  if(IGROUP==="balances"){
    head=`<th>كود الصنف</th><th>اسم الصنف</th><th>الوحدة</th><th>الرصيد</th><th>المخزن</th><th>قيمة بالتكلفة المسجلة</th>`;
    body=rows.map(r=>`<tr><td><span class="link" data-action="item" data-code="${esc(r.code)}">${esc(r.code)}</span></td>
      <td>${esc(r.name||"—")}</td><td>${esc(r.unit||"—")}</td><td>${esc(r.qty===null?"—":r.qty)}</td><td>${esc(r.store||"—")}</td><td>${money(r.value)}</td></tr>`).join("");
  } else if(IGROUP==="shortages"){
    head=`<th>كود الصنف</th><th>اسم الصنف</th><th>الوحدة</th><th>الرصيد</th><th>الحد الأدنى</th><th>النقص</th>`;
    body=rows.map(r=>`<tr><td><span class="link" data-action="item" data-code="${esc(r.code)}">${esc(r.code)}</span></td>
      <td>${esc(r.name||"—")}</td><td>${esc(r.unit||"—")}</td><td>${esc(r.qty)}</td><td>${esc(r.limit)}</td><td>${money(r.gap)}</td></tr>`).join("");
  } else if(IGROUP==="stale"){
    head=`<th>كود الصنف</th><th>اسم الصنف</th><th>الرصيد</th><th>آخر حركة</th><th>أيام بلا حركة</th>`;
    body=rows.map(r=>`<tr><td><span class="link" data-action="item" data-code="${esc(r.code)}">${esc(r.code)}</span></td>
      <td>${esc(r.name||"—")}</td><td>${esc(r.qty===null?"—":r.qty)}</td><td>${esc(r.last||"لا حركة مسجّلة")}</td><td>${esc(r.days===null?"—":r.days)}</td></tr>`).join("");
  } else {
    head=`<th>التاريخ</th><th>رقم الفاتورة</th><th>كود الصنف</th><th>الكمية</th><th>قيمة السطر</th>`;
    body=rows.map(r=>`<tr><td>${esc(r.date||"—")}</td><td><span class="link" data-action="invoice" data-number="${esc(r.invoice)}" data-date="${esc(r.date)}" data-customer="${esc(r.customer_code)}">${esc(r.invoice)}</span></td>
      <td><span class="link" data-action="item" data-code="${esc(r.code)}">${esc(r.code)}</span></td><td>${esc(r.qty===null?"—":r.qty)}</td><td>${money(r.amount)}</td></tr>`).join("");
  }
  const extra=[g.note,(IGROUP==="stale"&&g.window_days?`المدة: ${esc(g.window_days)} يومًا بلا حركة.`:""),
               (IGROUP==="shortages"&&g.unknown_threshold?`${esc(g.unknown_threshold)} صنف بدون حد أدنى مسجّل، فلا يمكن الحكم عليه بالنقص أو بعده.`:"")]
              .filter(Boolean).map(n=>`<div class="note warn">${esc(n)}</div>`).join("");
  const kpis=IGROUP==="balances"?`<div class="grid" style="margin-bottom:10px">
      <div class="kpi"><div class="lab">عدد الأصناف</div><div class="val">${esc(inv.item_count||0)}</div></div>
      <div class="kpi"><div class="lab">قيمة المخزون بالتكلفة المسجلة</div><div class="val">غير متاح</div><div class="src">الكميات والوحدات مش متسقة</div></div>
    </div>
    <p class="hint" style="margin:0 0 12px">${inv.estimated_value==null?esc(inv.value_reason||'قيمة المخزون مش محسوبة.'):('لو ضربت رصيد كل صنف في تكلفته المسجلة يطلع '+money(inv.estimated_value)+'، ومش بنعرضه كقيمة مخزون لأن الكميات أو الوحدات مش متسقة: مثلاً 4,320 قطعة لانشون بتكلفة 1,080 للقطعة. راجع الوحدة والتكلفة قبل أي استخدام.')}</p>`:"";
  $("#invBox").innerHTML=kpis+(rows.length?`<div style="overflow:auto"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`:
    `<div class="note warn">${IGROUP==="shortages"?"لا توجد أصناف تحت الحد الأدنى المسجّل.":IGROUP==="stale"?"لا توجد أصناف راكدة خلال المدة المحددة.":"لا توجد حركة مسجّلة."}</div>`)+extra;
}
function openItem(code, back){
  showSection("item");
  const box=$("#itemPage");
  const it=(D.items||[]).find(x=>String(x.code)===String(code));
  const backBtn=`<button class="back" data-action="inventory-back">‹ رجوع للمخزون</button>`;
  if(!it){box.innerHTML=backBtn+'<div class="note warn">الصنف غير موجود.</div>';return;}
  const mine=(D.movements||[]).filter(m=>String(m.code)===String(code));
  const state=it.state==="ناقص"?'<b class="debt">ناقص</b>':it.state==="كافٍ"?'<b class="ok">كافٍ</b>':"<b>غير محدد</b>";
  window.SHARE_TXT=`الصنف ${it.name||code}\nالرصيد: ${it.qty===null?"—":it.qty}\nالحد الأدنى: ${it.limit===null||it.limit===undefined?"غير محدد":it.limit}\nالحالة: ${it.state||"—"}`+(D.meta.demo?"\n(نسخة تجريبية — أرقام وهمية)":"");
  const mv=mine.length?`<h3 style="margin:16px 0 6px;font-size:15px">حركة الصنف</h3>
    <div style="overflow:auto"><table><thead><tr><th>التاريخ</th><th>رقم الفاتورة</th><th>العميل</th><th>الكمية</th><th>قيمة السطر</th></tr></thead>
    <tbody>${mine.map(m=>`<tr><td>${esc(m.date||"—")}</td><td><span class="link" data-action="invoice" data-number="${esc(m.invoice)}" data-date="${esc(m.date)}" data-customer="${esc(m.customer_code)}">${esc(m.invoice)}</span></td>
      <td>${esc(m.customer_name||"—")}</td><td>${esc(m.qty===null?"—":m.qty)}</td><td>${money(m.amount)}</td></tr>`).join("")}</tbody></table></div>`
    :'<div class="note warn">لا توجد حركة مسجّلة لهذا الصنف.</div>';
  box.innerHTML=backBtn+`<div class="toolbar" id="itemExports">
      <button class="btn primary" data-action="print-item">PDF</button>
      <button class="btn ghost" data-action="share-item">مشاركة</button>
    </div>
    <div class="sheet-h"><div><div class="hint">صنف</div><h2 style="margin:0">${esc(it.name||code)}</h2>
      <div class="hint">${esc(code)}${it.last_movement?" · آخر حركة "+esc(arDate(it.last_movement)):""}</div></div></div>
    <div class="i3" style="margin:6px 0 14px">
      <div><small>الرصيد</small><b>${esc(it.qty===null?"—":it.qty)}</b></div>
      <div><small>الحد الأدنى</small><b>${esc(it.limit===null||it.limit===undefined?"غير محدد":it.limit)}</b></div>
      <div><small>الحالة</small>${state}</div>
    </div>
    <div class="grid">
      <div class="kpi"><div class="lab">المخزن</div><div class="val" style="font-size:16px">${esc(it.store||"—")}</div></div>
      <div class="kpi"><div class="lab">سعر البيع المسجل</div><div class="val" style="font-size:16px">${money(it.price)}</div></div>
      <div class="kpi"><div class="lab">سعر الشراء المسجل</div><div class="val" style="font-size:16px">${money(it.cost)}</div></div>
      <div class="kpi"><div class="lab">المبيع المسجل</div><div class="val" style="font-size:16px">${money(it.sold_amount)}</div><div class="src">مجموع قيمة الأسطر</div></div>
    </div>${mv}`;
  if(mine.length)document.getElementById("itemExports").append(window.HSBI_XLSX.button(tableModel('حركة صنف '+(it.name||it.code),[['التاريخ','date'],['رقم الفاتورة'],['العميل'],['الكمية','number'],['قيمة السطر','money']],mine.map(r=>[r.date,r.invoice,r.customer_name,r.qty,r.amount]),{notes:['المصدر: movements.']})));
}

$("#invQ").oninput=function(){ loadInvoices(true); };
$("#custQ").oninput=loadCustomers;
$("#invSearch").oninput=()=>loadInventory(IGROUP);
$$("#invSegs .seg").forEach(b=>b.onclick=()=>loadInventory(b.dataset.g));
/* ---------- the two buttons ---------- */
const IS_REF=false;
function actStatus(t){const el=$("#actStatus");if(el)el.textContent=t||"";}
/* the old local-server buttons (upload, reference, pin, phone file) were removed:
   the «ارفع نسخة» area replaces them, and nothing else depended on them. */
/* ---------- المبيعات ---------- */
var SCHART=null;
/* الربحية على تكلفة الفاتورة المسجلة؛ شاشة مستقلة عن نافذة لوحة التحكم. */
var PROFIT_GROUP="byItem", PROFIT_PAGE=0, PROFIT_DATA=null, PROFIT_PERIOD_ORIG=null;
/* سطور الفواتير اللي من غير كود صنف بتطلع باسم زي 0-0-0. بنسميها باللي هي. */
function profitLabel(r){const n=String(r&&r.name||'').trim();return (!n||/^0+(-0+)*$/.test(n))?'سطور بدون كود صنف':n;}
function restoreProfitPeriod(){
  var subtitle=document.getElementById("sub");
  if(subtitle&&PROFIT_PERIOD_ORIG!==null){ subtitle.textContent=PROFIT_PERIOD_ORIG;PROFIT_PERIOD_ORIG=null; }
}
function profitPct(n){return (100*n).toLocaleString("en-US",{minimumFractionDigits:1,maximumFractionDigits:1})+"%";}
function profitCount(n){return Number(n).toLocaleString("en-US");}
function profitReason(r,grouped){return window.HSBI_PROFIT.reason(r,grouped);}
function renderProfitTable(){
  var table=document.getElementById("profitTable"), A=PROFIT_DATA;
  if(!table||!A) return;
  var all=A[PROFIT_GROUP], per=30, end=Math.min((PROFIT_PAGE+1)*per,all.length), from=PROFIT_PAGE*per;
  if(!all.length){table.textContent="لا توجد سطور للعرض.";mountExcel("profitExcel",null);return;}
  mountExcel("profitExcel",tableModel('الربحية '+(PROFIT_GROUP==='byItem'?'حسب الصنف':'حسب العميل'),[['الكود'],['الاسم'],['صافي البيع المحسوب','money'],['مجمل الربح','money'],['الهامش','ratio'],['السطور الصالحة','number'],['كل السطور','number'],['تغطية القيمة','ratio'],['سبب عدم توفر الربح']],all.map(r=>{
    const why=profitReason(r,true), p=r.netRevenue-r.cost, c=window.HSBI_PROFIT.coverage(r);
    return [r.code,profitLabel(r),r.valid?r.netRevenue:null,why?null:p,why||r.netRevenue<=0?null:p/r.netRevenue,r.valid,r.lines,c,why||null];
  }),{from:A.from,to:A.to,notes:['المصدر: قيمة سطر الفاتورة وكميته وتكلفة الشراء المسجّلة عليه؛ نفس قواعد الاستبعاد والتغطية على الشاشة.']}));
  document.getElementById("profitItems").setAttribute("aria-pressed",String(PROFIT_GROUP==="byItem"));
  document.getElementById("profitCustomers").setAttribute("aria-pressed",String(PROFIT_GROUP==="byCustomer"));
  var cells=all.slice(from,end).map(function(r){
    var why=profitReason(r,true), coverage=window.HSBI_PROFIT.coverage(r), profit=r.netRevenue-r.cost;
    return '<tr><td>'+esc(profitLabel(r))+'</td><td class="num opt">'+(r.valid?money(r.netRevenue):'غير متاح')+'</td><td>'+
      (why?'<strong class="na">غير متاح</strong><div class="hint">'+esc(why)+'</div>':'<strong class="num">'+money(profit)+'</strong><div class="hint">'+(r.netRevenue>0?'هامش <bdi dir="ltr">'+profitPct(profit/r.netRevenue)+'</bdi>':'الهامش غير متاح: صافي البيع ليس موجبًا.')+'</div>')+
      '</td><td><span class="num">'+(coverage===null?'غير متاح':profitPct(coverage))+'</span><div class="hint">'+profitCount(r.valid)+' من '+profitCount(r.lines)+' سطر</div></td></tr>';
  }).join("");
  table.innerHTML='<div class="tblwrap"><table class="tbl"><thead><tr><th>'+(PROFIT_GROUP==="byItem"?'الصنف':'العميل')+'</th><th class="opt">صافي البيع المحسوب</th><th>الربح المحسوب</th><th>التغطية</th></tr></thead><tbody>'+cells+'</tbody></table></div>'+
    '<div class="pager"><button class="btn ghost" id="profitPrev"'+(!PROFIT_PAGE?' disabled':'')+'>‹ السابق</button><span class="hint"><bdi dir="ltr">'+(from+1)+'-'+end+'</bdi> من '+profitCount(all.length)+'</span><button class="btn ghost" id="profitNext"'+(end>=all.length?' disabled':'')+'>التالي ›</button></div>';
  document.getElementById("profitPrev").onclick=function(){ if(PROFIT_PAGE>0){PROFIT_PAGE--;renderProfitTable();} };
  document.getElementById("profitNext").onclick=function(){if(end<all.length){PROFIT_PAGE++;renderProfitTable();}};
}
/* جسر بين رقمين بيبانوا مختلفين: صافي البيع الكلي في النسخة وصافي البيع اللي دخل
   حساب الربح. من غير السطر ده المستخدم بيشوف رقمين ومش عارف ليه. */
function bridgeLine(R){
  try{
    var meta=(D&&D.meta)||{};
    var all=Number(meta.sales_total)-Number(meta.returns_total);
    if(!isFinite(all)||all<=0)return '';
    var inProfit=Number(R.netRevenue||0);
    var out=Math.round((all-inProfit)*100)/100;
    if(!(out>0.01))return '';
    return '<p class="hint">صافي البيع الكلي في النسخة <bdi dir="ltr">'+money(all)+'</bdi> · اللي دخل حساب الربح <bdi dir="ltr">'+money(inProfit)+'</bdi> · الفرق <bdi dir="ltr">'+money(out)+'</bdi> لأنه سطور من غير تكلفة أو بتكلفة بديلة (الشرح تحت).</p>';
  }catch(e){return '';}
}
function renderProfit(){
  if(schemaBlocked('lines')||schemaBlocked('items'))return blockSection('lines','#profitTable');
  var box=document.getElementById("profitSummary"), detail=document.getElementById("profitDetails"), api=window.HSBI_PROFIT;
  if(!box||!detail||!api) return;
  var meta=D.meta||{}, sourceForDate=String(meta.source||"").match(/^\d{4}-\d{2}-\d{2}(?=--)/);
  var fixture=window.HSBI_BUILD==="dev-fixture"&&(!D._source||D._source==="local")&&window.HSBI_PROFIT_DEV;
  var src=fixture||D.profitSource;
  var rows=src?src.invoices:(D.invoices||[]);
  var A=PROFIT_DATA=api.calculate(rows,src?src.cutoff:(meta.period_to||(sourceForDate&&sourceForDate[0])));
  var R=A.total, reason=!A.to?'تاريخ النسخة غير مسجل.':!A.from?'لا توجد سطور مبيعات صالحة للعرض.':profitReason(R,false);
  var heading='<h2>الربح على التكلفة المسجلة في الفاتورة</h2>';
  detail.classList.toggle("hide",!!reason);
  var subtitle=document.getElementById("sub");
  if(A.from&&A.to&&subtitle){if(PROFIT_PERIOD_ORIG===null) PROFIT_PERIOD_ORIG=subtitle.textContent;subtitle.textContent='من '+arDate(A.from)+' إلى '+arDate(A.to)+(sourceLabel(meta.source)?' · '+sourceLabel(meta.source):'');}
  if(reason){box.innerHTML=heading+'<p class="note warn">غير متاح: '+esc(reason)+'</p>';return;}
  var profit=R.netRevenue-R.cost, c=api.coverage(R), pct=R.netRevenue>0?profitPct(profit/R.netRevenue):'غير متاح';
  function kpi(label,value){return '<div class="kpi"><div class="lab">'+label+'</div><div class="val"><bdi dir="ltr">'+value+'</bdi></div></div>';}
  box.innerHTML=heading+'<div class="profit-grid">'+kpi('مجمل الربح المحسوب',money(profit))+kpi('صافي البيع المحسوب',money(R.netRevenue))+kpi('هامش الربح',pct)+'</div>'+
    '<p><strong>محسوب على '+profitCount(R.valid)+' سطر من '+profitCount(R.lines)+' (<bdi dir="ltr">'+profitPct(c)+'</bdi> من قيمة البيع والمرتجعات).</strong> <span class="hint">مستبعد '+profitCount(R.placeholder)+' بتكلفة بديلة و'+profitCount(R.missing)+' بلا تكلفة.</span></p>'+
    bridgeLine(R)+
    '<p class="hint">الربح بيتقاس على الفترة المختارة من مركز التقارير (افتراضيًا كل الفترة المسجلة في النسخة)، وتقدر تضيّقها من هناك.</p>'+
    (pct==='غير متاح'?'<p class="hint">الهامش غير متاح لأن صافي البيع المحسوب ليس أكبر من صفر.</p>':'')+
    '<details class="hint"><summary>مصدر الأرقام وطريقة الحساب</summary><p>صافي البيع المحسوب: مجموع <bdi>قيمة السطر</bdi> للسطور المقبولة بعد خصم المرتجع. مجمل الربح: صافي البيع ناقص مجموع <bdi>الكمية × تكلفة الشراء</bdi> بنفس اتجاه السطر. الهامش: مجمل الربح ÷ صافي البيع المحسوب. التغطية: قيمة السطور المقبولة ÷ قيمة كل السطور، بدون المقاصة بين البيع والمرتجع. تاريخ النهاية: '+arDate(A.to)+'.'+
      (A.future||A.badDate||A.otherKind?' سطور خارج الحساب: '+profitCount(A.future)+' بعد تاريخ النسخة، '+profitCount(A.badDate)+' بدون تاريخ صالح، '+profitCount(A.otherKind)+' ليست حركة بيع أو مرتجع.':'')+'</p></details>';
  document.getElementById("profitFloor").textContent='الربح لكل صف غير متاح لو أقل من '+api.MIN_GROUP_LINES+' سطور صالحة أو تغطيته أقل من '+profitPct(api.MIN_GROUP_COVERAGE)+' من قيمة البيع والمرتجعات. السطور الصالحة نفسها داخلة في المجمل فوق.';
  document.getElementById("profitItems").onclick=function(){PROFIT_GROUP="byItem";PROFIT_PAGE=0;renderProfitTable();};
  document.getElementById("profitCustomers").onclick=function(){PROFIT_GROUP="byCustomer";PROFIT_PAGE=0;renderProfitTable();};
  PROFIT_PAGE=0;renderProfitTable();
}
/* أعمار الديون: بنقسّم أرصدة العملاء على شرائح عمرية.
   الأساس: رصيد العميل المسجّل وعمره من آخر حركة مسجّلة
   ليه (movements أو payments، وأحدث تاريخ فيهم)، مش من تاريخ كل فاتورة —
   لأن البرنامج الأصلي مابيحتفظش بتخصيص الرصيد على الفواتير. */
var AGE_PAGE=0, AGE_PER=50;
function ageDate(d){
  if(typeof d!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(d)) return NaN;
  var ts=Date.parse(d+"T00:00:00Z");
  return Number.isFinite(ts)&&new Date(ts).toISOString().slice(0,10)===d?ts:NaN;
}
function ageBandsData(){
  var END=(D.meta&&D.meta.period_to)||"", end=ageDate(END), last=Object.create(null);
  function remember(m){
    if(m.customer_code==null||m.customer_code==="") return;
    if(ageDate(m.date)<=end&&m.date>(last[m.customer_code]||"")) last[m.customer_code]=m.date;
  }
  ((D.activity&&D.activity.movements)||D.movements||[]).forEach(remember);
  ((D.activity&&D.activity.payments)||D.payments||[]).forEach(remember);
  var rows=[], balances=0, missing=0, creditN=0, creditSum=0;
  var book=window.HSBI_ACCOUNTS?window.HSBI_ACCOUNTS.totals(D):null;
  (D.customers||[]).forEach(function(c){
    if(book&&book.cashCodes&&book.cashCodes.indexOf(String(c.code))>=0)return;
    var computed=book&&book.byCode.has(String(c.code))?book.byCode.get(String(c.code)):null;
    if(computed==null){missing++;return;}
    balances++;
    var bal=Number(computed);
    /* A credit balance is a real figure, but it is not aged debt: it is counted
       here so the screen can reconcile with the net customer total. */
    if(bal<0&&!(book&&book.cashCodes&&book.cashCodes.indexOf(String(c.code))>=0)){creditN++;creditSum+=bal;}
    if(!(bal>0)) return;
    var d=last[c.code]||(ageDate(c.last_purchase)<=end?c.last_purchase:"");
    var days=d?(end-ageDate(d))/86400000:null;
    var band=days===null?"بلا حركة":(days<=30?"0-30":days<=60?"31-60":days<=90?"61-90":"+90");
    rows.push({code:c.code,name:c.name,balance:bal,last:d,days:days,band:band});
  });
  rows.sort(function(a,b){return b.balance-a.balance;});
  var bands={"0-30":{n:0,t:0},"31-60":{n:0,t:0},"61-90":{n:0,t:0},"+90":{n:0,t:0},"بلا حركة":{n:0,t:0}};
  var total=0;
  rows.forEach(function(r){ bands[r.band].n++; bands[r.band].t+=r.balance; total+=r.balance; });
  return {rows:rows,bands:bands,total:total,end:END,hasEnd:Number.isFinite(end),balances:balances,missing:missing,
    credits:{n:creditN,amount:Math.round(creditSum*100)/100},
    net:book&&typeof book.closing==='number'?book.closing:null};
}
function renderAgeing(){
  if(schemaBlocked('customers'))return blockSection('customers','#ageTable');
  var bandBox=document.getElementById("ageBands"), basis=document.getElementById("ageBasis"), table=document.getElementById("ageTable");
  if(!bandBox||!basis||!table) return;
  var A=ageBandsData();
  if(!A.balances||!A.hasEnd){
    bandBox.innerHTML=""; table.innerHTML="";mountExcel("ageExcel",null);
    basis.textContent="غير متاح: "+(!A.balances?"لا توجد أرصدة عملاء في النسخة.":"تاريخ نهاية الفترة غير مسجل في النسخة.");
    return;
  }
  var order=["0-30","31-60","61-90","+90"];
  var labels={"0-30":"0-30 يوم","31-60":"31-60 يوم","61-90":"61-90 يوم","+90":"أكثر من 90 يوم","بلا حركة":"بلا حركة مسجلة"};
  bandBox.innerHTML=order.map(function(k){
    var b=A.bands[k];
    return '<div class="kpi"><div class="lab">'+labels[k]+'</div><div class="val">'+money(b.t)+'</div>'+
      '<div class="sub">'+b.n+' عميل · رصيد محسوب</div></div>';
  }).join("");
  basis.textContent='أرصدة موجبة فقط، والعمر من آخر حركة أو سداد حتى '+arDate(A.end)+'.'+
    (A.bands['بلا حركة'].n?' بلا حركة: '+A.bands['بلا حركة'].n+' عميل.':'')+
    (A.missing?' '+A.missing+' عميل رصيدهم غير متاح (عندهم رصيد أول مدة مسجّل، بس مفيش لهم فواتير ولا سداد)، فمش داخلين في الشرائح.':'')+
    (A.credits&&A.credits.n?' '+A.credits.n+(A.credits.n>=3&&A.credits.n<=10?' عملاء':' عميل')+' عليهم رصيد دائن '+money(Math.abs(A.credits.amount))+' مش داخلين في الإجمالي لأنه مش دين.':'')+
    (A.net!=null?' صافي أرصدة العملاء بعد الدائن: '+money(A.net)+'.':'');
  if(!A.rows.length){ table.textContent="لا توجد أرصدة مدينة في النسخة.";mountExcel("ageExcel",null); return; }
  mountExcel("ageExcel",tableModel('أعمار الديون حسب العميل',[['كود العميل'],['العميل'],['الرصيد','money'],['الشريحة'],['آخر حركة أو شراء','date'],['العمر بالأيام','number']],A.rows.map(r=>[r.code,r.name,r.balance,labels[r.band],r.last,r.days]),{to:A.end,totals:[['إجمالي الأرصدة',A.total]],notes:[basis.textContent]}));
  var pages=Math.max(1,Math.ceil(A.rows.length/AGE_PER));
  if(AGE_PAGE>=pages) AGE_PAGE=pages-1; if(AGE_PAGE<0) AGE_PAGE=0;
  var from=AGE_PAGE*AGE_PER, to=Math.min(from+AGE_PER,A.rows.length);
  var body=A.rows.slice(from,to).map(function(r){
    return '<tr><td>'+esc(r.name||r.code)+'</td><td class="num">'+money(r.balance)+'</td>'+
      '<td>'+labels[r.band]+'</td><td class="opt">'+(r.last?arDate(r.last):"غير متاح")+'</td>'+
      '<td class="num opt">'+(r.days===null?"غير متاح":r.days)+'</td></tr>';
  }).join("");
  document.getElementById("ageTable").innerHTML=
    '<div class="tblwrap"><table class="tbl"><thead><tr><th>العميل</th><th>الرصيد</th><th>الشريحة</th><th class="opt">آخر حركة</th><th class="num opt">العمر (يوم)</th></tr></thead><tbody>'+body+'</tbody><tfoot><tr><th scope="row">الإجمالي ('+A.rows.length+' عميل)</th><td class="num"><b>'+money(A.total)+'</b></td><td></td><td class="opt"></td><td class="opt"></td></tr></tfoot></table></div>'+
    '<div class="pager"><button class="btn ghost" id="agePrev"'+(AGE_PAGE===0?' disabled':'')+'>‹ السابق</button>'+
    '<span class="hint">'+(from+1)+'-'+to+' من '+A.rows.length+'</span>'+
    '<button class="btn ghost" id="ageNext"'+(to>=A.rows.length?' disabled':'')+'>التالي ›</button></div>';
  document.getElementById("agePrev").onclick=function(){ if(AGE_PAGE>0){AGE_PAGE--;renderAgeing();} };
  document.getElementById("ageNext").onclick=function(){ if(to<A.rows.length){AGE_PAGE++;renderAgeing();} };
}
function hasAmount(value){return (typeof value==='number'||(typeof value==='string'&&value.trim()))&&Number.isFinite(Number(value));}
function sumKnown(rows,pick){return rows.length&&rows.every(r=>hasAmount(pick(r)))?rows.reduce((n,r)=>n+Number(pick(r)),0):null;}
function signedSale(v){return hasAmount(v.total)?(v.kind==='saleback'?-1:1)*Number(v.total):null;}
function monthLabel(key){return key?(AR_MONTHS[Number(key.slice(5,7))-1]||'')+' '+key.slice(0,4):'غير متاح';}
function periodLabel(meta){return meta.period_from&&meta.period_to?'من '+arDate(meta.period_from)+' إلى '+arDate(meta.period_to):'الفترة غير متاحة';}
let REPS_PAYLOAD=null;
function repAggregate(payload){
  const sold=(D.invoices||[]).filter(v=>v.kind==='sale');
  const byCode=new Map();
  let noSeller=0, withSeller=0, missing=0;
  for(const v of sold){
    const num=String(v.number||'');
    const has=(payload&&payload.numbers&&(num in payload.numbers));
    let code=has?payload.numbers[num]:null;
    if(has)withSeller++;else missing++;
    if(code==null){noSeller++;code=1;/* القاعدة: الفواتير اللي بلا مندوب تتحسب «الشيخ رمضان» */}
    const e=byCode.get(code)||{code:code,count:0,total:0,last:''};
    e.count++;e.total+=Number(v.total)||0;
    if(v.date&&v.date>e.last)e.last=v.date;
    byCode.set(code,e);
  }
  const rows=Array.from(byCode.values()).sort((a,b)=>b.total-a.total);
  const total=rows.reduce((x,r)=>x+r.total,0);
  return {rows:rows,total:total,noSeller:noSeller,withSeller:withSeller,missing:missing};
}
function renderReps(){
  const box=document.getElementById('salesReps');
  if(!box)return;
  if(!window.HSBI_REPS){box.innerHTML='<div class="note warn">موديول أسماء البائعين مش محمّل.</div>';return;}
  const draw=function(payload){
    REPS_PAYLOAD=payload;
    const agg=repAggregate(payload);
    if(!agg.rows.length){box.innerHTML='<div class="note warn">مفيش فواتير بيع في النسخة.</div>';return;}
    const ramadan=payload?window.HSBI_REPS.nameOf(payload,1):'الشيخ رمضان';
    const body=agg.rows.map(function(r){
      const name=r.code===1?ramadan+' <span class="pill">يشمل بلا مندوب</span>':(payload?esc(window.HSBI_REPS.nameOf(payload,r.code)):('مندوب '+r.code));
      const share=agg.total?((r.total/agg.total)*100):0;
      return '<div class="day-card"><div class="day-head"><b>'+name+'</b><span>'+share.toFixed(1)+'% من المبيعات</span></div>'+
        '<div class="inv-3"><div><small>فواتير</small><b>'+r.count+'</b></div>'+
        '<div><small>صافي البيع</small><b><bdi dir="ltr">'+money(r.total)+'</bdi></b></div>'+
        '<div><small>متوسط الفاتورة</small><b><bdi dir="ltr">'+money(r.count?r.total/r.count:0)+'</bdi></b></div></div>'+
        '<div class="day-foot">آخر بيع '+(r.last?esc(arDate(r.last)):'—')+'</div></div>';
    }).join('');
    box.innerHTML='<div class="mini" style="margin-bottom:10px"><div class="box"><div class="l">إجمالي المبيعات</div><div class="v"><bdi dir="ltr">'+money(agg.total)+'</bdi></div></div>'+
      '<div class="box"><div class="l">فواتير بلا مندوب</div><div class="v">'+agg.noSeller+'</div><div class="hint" style="font-size:11px;margin:2px 0 0">اتحسبت على «'+esc(ramadan)+'»</div></div></div>'+
      body+
      '<p class="hint">فواتير من غير مندوب مسجّل: <b>'+agg.noSeller+'</b> — اتحسبت على «'+esc(ramadan)+'» صراحةً. '+
      (payload?('فواتير ليها اسم بائع في سطور الفواتير: '+agg.withSeller+(agg.missing?' · '+agg.missing+' فاتورة مش موجودة في جدول السطور':'')):'')+'</p>';
  };
  window.HSBI_REPS.cached().then(function(cached){
    const file=window.HSBI_LAST_FILE;
    if(cached&&(!file||cached.key===window.HSBI_REPS.key(file))){draw(cached);return;}
    box.innerHTML='<div class="note warn">أسماء البائعين لسه ما اتقروش من النسخة دي. اضغط «استخرج أسماء البائعين» مرة واحدة، والمنصة هتقرأ الفواتير وتسمّي البائع في كل فاتورة.</div>'+
      (file?'<div class="toolbar"><button class="btn primary" type="button" id="repsBuild">استخرج أسماء البائعين</button></div><div id="repsMsg" class="hint"></div>'
           :'<div class="hint">افتح النسخة من جديد من قسم «ارفع نسخة» عشان نقدر نقرأ الأسماء.</div>');
    const b=document.getElementById('repsBuild');
    if(b)b.onclick=async function(){
      const msg=document.getElementById('repsMsg');
      b.disabled=true;b.textContent='بنقرأ…';
      try{
        const payload=await window.HSBI_REPS.build(file,function(t){if(msg)msg.textContent=t;});
        draw(payload);
      }catch(e){
        if(msg)msg.textContent='تعذر استخراج الأسماء: '+(e&&e.message||'خطأ');
        b.disabled=false;b.textContent='جرّب تاني';
      }
    };
  });
}
/* تاريخ ISO موحّد: بيقبل 2026/12/07 و2026-12-7 ويرفض 2026-13-40. */
function isoD(d){
  if(d==null||d==='') return '';
  var t=String(d).trim().replace(/\//g,'-');
  var m=t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if(!m) return '';
  var y=+m[1],mo=+m[2],da=+m[3];
  if(mo<1||mo>12||da<1||da>31) return '';
  return m[1]+'-'+('0'+mo).slice(-2)+'-'+('0'+da).slice(-2);
}
function renderSales(){
  if(schemaBlocked('sales'))return blockSection('sales','#salesTable');
  var days=(D.days||[]).slice(), inv=(D.invoices||[]).filter(v=>v.kind==='sale'||v.kind==='saleback'), meta=D.meta||{};
  var asc=days.slice().sort(function(a,b){var x=isoD(a.date)||String(a.date), y=isoD(b.date)||String(b.date);return x<y?-1:(x>y?1:0);});
  var num=function(v){return Number(v)||0;};
  var sum=function(a,f){return a.reduce(function(x,v){return x+num(f(v));},0);};
  var na=function(t){return '<div class="val na">غير متاح</div><div class="sub">'+t+'</div>';};
  var byM={};
  inv.forEach(function(v){var m=String(v.date||"").slice(0,7); if(!m)return; if(!byM[m])byM[m]={n:0,t:0}; byM[m].n++; const a=signedSale(v); if(a==null||byM[m].t==null)byM[m].t=null;else byM[m].t+=a;});
  var months=Object.keys(byM).sort();
  var lastMonth=months.length?months[months.length-1]:null;
  var lastDay=asc.length?asc[asc.length-1]:null;
  var last30=asc.slice(-30), prev30=asc.slice(-60,-30);
  var t30=sumKnown(last30,d=>d.total), tPrev=sumKnown(prev30,d=>d.total);
  var invCount30=sum(last30,function(d){return (d.invoices||[]).length;});
  var sold=inv.filter(v=>v.kind==='sale'), gross=sumKnown(sold,v=>v.total);
  var _WS=(window.HSBI_PERIOD&&window.HSBI_PERIOD.window())||{from:'',to:''};
  var _winSold=sold.filter(function(v){var k=isoD(v.date);return !k||!(_WS.from&&_WS.to)||(k>=_WS.from&&k<=_WS.to);});
  var _winGross=sumKnown(_winSold,v=>v.total);
  var avgAll=_winGross==null?null:(_winSold.length?_winGross/_winSold.length:null);
  /* The home card reports the period; the sales screen has to say the same number
     with the same window, or the two screens look like two different shops. */
  /* نافذة الفترة = آخر 30 يوم حركة فعلية (زي ما اللافتة بتقول)، مش كل تاريخ الملف. */
  var _W=(window.HSBI_PERIOD&&window.HSBI_PERIOD.window())||{from:'',to:'',days:null};
  var from=_W.from||'', to=_W.to||'', winDays=_W.days||0;
  /* فلتر الفترة لازم يشتغل على تواريخ ISO في الطرفين. أي تاريخ خام (سلاش أو غير صالح)
     كان بيخلي المقارنة النصية تسمح بكل الفواتير، فتطلع بطاقة الفترة = إجمالي كل الزمن. */
  var inWin=function(dt){ if(!from||!to) return true; var d=isoD(dt); if(!d) return false; return d>=from&&d<=to; };
  var inPeriod=inv.filter(v=>inWin(v.date));
  var periodTotal=sumKnown(inPeriod,v=>signedSale(v));
  var periodDays=winDays;
  /* فحص ذاتي: بطاقة مكتوب عليها فترة ما يصحّ تساوي إجمالي كل الزمن وفيه أيام خارجة عن الفترة. */
  var allTime=sumKnown(inv,v=>signedSale(v));
  var outside=inv.filter(v=>{var d=isoD(v.date);return d&&(d<from||d>to);}).length;
  var selfCheck=(window.HSBI_PERIOD&&window.HSBI_PERIOD.selfCheck)?window.HSBI_PERIOD.selfCheck(periodTotal,allTime,inv,'date'):((periodTotal!=null&&allTime!=null&&outside>0&&Math.abs(periodTotal-allTime)<1)?'period-equals-alltime':'');
  if(selfCheck){ try{ console.error('HSBI self-check: بطاقة «صافي البيع في الفترة» طلعت مساوية لإجمالي كل الزمن مع وجود '+outside+' فاتورة خارج الفترة'); }catch(e){} }

  var cards=[
    {l:"صافي البيع في الفترة",v:periodTotal,s:(from&&to?(arDate(from)+" إلى "+arDate(to)):"")+(periodDays?" · "+periodDays+" يوم حركة":""),src:"invoices.total − المرتجع"},
    {l:"صافي البيع آخر يوم مسجل",v:lastDay?dayTotal(lastDay.date):null,s:lastDay?(arDate(lastDay.date)+" · "+inv.filter(function(v){return isoD(v.date)===isoD(lastDay.date);}).length+" بيع ومرتجع"):"",src:"invoices.total (يوم واحد)"},
    {l:"صافي البيع آخر شهر",v:lastMonth?byM[lastMonth].t:null,s:lastMonth?(monthLabel(lastMonth)+" · "+byM[lastMonth].n+" بيع ومرتجع"):"",src:"invoices.total"},
    {l:"صافي البيع آخر 30 يوم حركة",v:last30.length?t30:null,s:last30.length?("من "+arDate(last30[0].date)+" إلى "+arDate(last30[last30.length-1].date)):"",src:"days.total"},
    {l:"متوسط قيمة الفاتورة (قبل المرتجع)",v:avgAll,s:(_winSold.length?_winSold.length+" فاتورة بيع في الفترة":"")+" · المجموع ÷ العدد",src:"invoices.total"}
  ];
  function dayTotal(dstr){ var k=isoD(dstr); if(!k) return null; return sumKnown(inv.filter(function(v){return isoD(v.date)===k;}),v=>signedSale(v)); }
  document.getElementById("salesKpis").innerHTML=cards.map(function(c){
    var val=(c.v===null||c.v===undefined)?na("لا يوجد ما يُحسب"):('<div class="val">'+money(c.v)+'</div>');
    return '<div class="kpi"><div class="lab">'+c.l+'</div>'+val+(c.s?'<div class="sub" title="'+esc(c.s)+'">'+esc(c.s)+'</div>':'')+'</div>';
  }).join("");
  if(selfCheck==='period-equals-alltime'){
    var kb=document.getElementById('salesKpis');
    var wn=document.createElement('div');
    wn.className='note warn';
    wn.textContent='تنبيه بيانات: بطاقة «صافي البيع في الفترة» طلعت مساوية لإجمالي كل الزمن مع وجود '+outside+' فاتورة بتاريخ خارج الفترة — الفلتر محتاج مراجعة قبل الاعتماد على الرقم.';
    kb.parentNode.insertBefore(wn, kb.nextSibling);
  }

  // comparison
  var box=document.getElementById("salesCmp");
  if(last30.length<30||prev30.length<30||t30==null||tPrev==null){
    box.innerHTML='<div class="note warn">غير متاح: المقارنة تحتاج قيم مكتملة في 60 يوم حركة مسجل.</div>'+
      '<div class="hint">الجدول days · العمود total · المقارنة = مجموع آخر 30 يومًا مقابل الـ30 السابقة.</div>';
  }else{
    var diff=t30-tPrev, pct=tPrev?((diff/tPrev)*100):null;
    var up=diff>=0;
    var dm=function(d){d=String(d||""); return d.slice(8,10)+"/"+d.slice(5,7);};
    var row=function(name,rng,val,cnt){
      return '<tr><td style="white-space:normal;line-height:1.45">'+name+'<div class="hint" style="margin:2px 0 0;font-size:11px;white-space:normal">'+esc(rng)+'</div></td>'+
             '<td class="num" style="white-space:nowrap">'+money(val)+'</td>'+
             '<td class="num" style="white-space:nowrap">'+cnt+'</td></tr>';
    };
    box.innerHTML='<table style="table-layout:auto"><thead><tr><th>الفترة</th><th class="num">المبيعات</th><th class="num">الفواتير</th></tr></thead><tbody>'+
      row("آخر 30 يوم حركة", "من "+arDate(last30[0].date)+" إلى "+arDate(last30[last30.length-1].date), t30, invCount30)+
      row("الـ30 يوم حركة السابقة", "من "+arDate(prev30[0].date)+" إلى "+arDate(prev30[prev30.length-1].date), tPrev, sum(prev30,function(d){return (d.invoices||[]).length;}))+
      '<tr><td><b>الفرق</b></td><td class="num" style="white-space:nowrap"><b style="color:'+(diff===0?"#5b7085":up?"#1b7f3b":"#b4321f")+'">'+(up?"+":"")+money(diff)+'</b></td>'+
      '<td class="num" style="white-space:nowrap">'+(pct===null?"غير متاح":((up?"+":"")+pct.toFixed(1)+"%"))+'</td></tr>'+
      '</tbody></table><div class="hint">من صافي كل يوم مسجّل · الفرق = مجموع الفترة − مجموع الفترة السابقة. الأرقام من أيام مسجلة، لا تقديرات.</div>';
  }

  // monthly table
  mountExcel("salesExcel",tableModel('المبيعات بالشهر',[['الشهر'],['سجلات البيع والمرتجعات','number'],['صافي البيع','money']],months.slice().reverse().map(m=>[monthLabel(m),byM[m].n,byM[m].t]),{notes:['المصدر: invoices.date وinvoices.total، وطريقة الحساب كما في الجدول.']}));
  var tb=document.getElementById("salesTable");
  if(!months.length){ tb.innerHTML='<div class="note warn">غير متاح: لا توجد فواتير في الملف.</div>'; }
  else{
    tb.innerHTML='<div style="overflow:auto"><table><thead><tr><th>الشهر</th><th class="num">الفواتير</th><th class="num">صافي البيع</th></tr></thead><tbody>'+
      months.slice().reverse().map(function(m){
        var o=byM[m];
        return '<tr><td>'+esc(monthLabel(m))+'</td><td class="num">'+o.n+'</td><td class="num">'+money(o.t)+'</td></tr>';
      }).join("")+'</tbody></table></div>'+
      '<div class="hint">من تاريخ الفاتورة وقيمتها ونوعها · صافي البيع = البيع ناقص المرتجعات.</div>';
  }

  renderReps();
  var cv=document.getElementById("salesMChart");
  if(cv&&window.Chart){
    if(SCHART)SCHART.destroy();
    SCHART=new Chart(cv,{type:"bar",
      data:{labels:months.map(monthLabel),datasets:[{data:months.map(function(m){return byM[m].t;}),backgroundColor:"#0f3d5c",borderRadius:5,maxBarThickness:34}]},
      options:{responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{display:false},
        tooltip:{callbacks:{label:function(x){return money(x.parsed.y);}}}},
        scales:{x:{grid:{display:false},ticks:{font:{size:11},color:"#5b7085"}},
                y:{grid:{color:"#eef2f7"},ticks:{maxTicksLimit:5,font:{size:11},color:"#5b7085",callback:function(v){return (window.HSBI_SHORT_NUM||function(n){return Number(n).toLocaleString("en-US");})(Number(v));}}}}}});
  }
}

/* ---------- dashboard ---------- */
var CHART=null,CHART2=null;
function esc(x){return String(x==null?"":x).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;", "'":"&#39;"})[c]);} /* var: hoisted so the early init call can see it */
function money2(n){return n===null||n===undefined?"—":Number(n).toLocaleString("en-US",{maximumFractionDigits:0});}
function spark(vals,color){
  const v=(vals||[]).filter(x=>typeof x==="number"&&isFinite(x));
  if(v.length<2)return "";
  const w=120,h=32,min=Math.min.apply(null,v),max=Math.max.apply(null,v),rng=(max-min)||1;
  const pts=v.map(function(y,i){return (i*(w/(v.length-1))).toFixed(1)+","+(h-2-((y-min)/rng)*(h-6)).toFixed(1);}).join(" ");
  return '<svg class="spark" viewBox="0 0 '+w+' '+h+'" preserveAspectRatio="none"><polyline points="'+pts+'" fill="none" stroke="'+color+'" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg>';
}
function kpiCard(o){
  const val=o.na?'<div class="val na">غير متاح</div>':'<div class="val">'+(o.count?String(o.count):money(o.value))+'</div>';
  return '<div class="kpi"><div class="lab">'+o.label+'</div>'+val+(o.sub?'<div class="sub">'+o.sub+'</div>':'')+(o.spark||'');
}
function renderHome(){
  const meta=D.meta||{}, days=(D.days||[]).slice(), inv=D.invoices||[], cust=D.customers||[];
  const sum=function(a,f){return a.reduce(function(x,v){return x+(Number(f(v))||0);},0);};
  /* آخر يوم مسجل = أكبر تاريخ فعلي (ISO)، ومجموعه بيتحسب من الفواتير نفسها. */
  const _daySorted=days.slice().sort(function(a,b){var x=isoD(a.date)||String(a.date),y=isoD(b.date)||String(b.date);return x<y?1:(x>y?-1:0);});
  const lastDay=_daySorted.length?_daySorted[0].date:null;
  /* نفس نافذة شاشة المبيعات: آخر 30 يوم حركة. */
  const _PW=(window.HSBI_PERIOD&&window.HSBI_PERIOD.window())||{from:'',to:''};
  const _winFrom=_PW.from||'', _winTo=_PW.to||'';
  const monthKey=lastDay?String(lastDay).slice(0,7):null;
  const monthInv=monthKey?inv.filter(function(v){return String(v.date||"").slice(0,7)===monthKey;}):[];
  const asc=days.slice().sort(function(a,b){var x=isoD(a.date)||String(a.date),y=isoD(b.date)||String(b.date);return x<y?-1:(x>y?1:0);});
  const book=window.HSBI_ACCOUNTS?window.HSBI_ACCOUNTS.totals(D):null;
  const debt=book?book.closing:null;
  const debtors=book?book.debtors:0;
  const stockVal=D.inventory?D.inventory.estimated_value:null;
  const sh=D.inventory&&D.inventory.shortages?D.inventory.shortages:null;
  const payOK=!!meta.payments_available;
  const cards=[
    {label:"صافي البيع",value:sumKnown(days.filter(function(d){var k=isoD(d.date);return !k||(k>=_winFrom&&k<=_winTo);}),d=>d.total),sub:((_winFrom&&_winTo)?(arDate(_winFrom)+" إلى "+arDate(_winTo)+" · البيع ناقص المرتجع"):(periodLabel(meta)+" · البيع ناقص المرتجع")),spark:spark(asc.filter(function(d){var k=isoD(d.date);return !k||!(_winFrom&&_winTo)||(k>=_winFrom&&k<=_winTo);}).map(function(d){return d.total;}),"#0f3d5c")},
    {label:"أرصدة العملاء",value:debt,sub:book?(book.known+" عميل برصيد محسوب"+(book.unknown?" · "+book.unknown+" رصيدهم غير متاح":"")):"غير متاح"},
    (stockVal!=null?{label:"قيمة المخزون التقديرية",value:stockVal,sub:"الكمية × تكلفة الصنف — تقدير للمقارنة، مش قيمة بيع"}:{label:"قيمة المخزون التقديرية",na:true,sub:(D.inventory&&D.inventory.value_reason)||"الرصيد × تكلفة الصنف. مش موثوقة: الكميات والوحدات مش متسقة"}),
    (function(){var _in=function(dt){var k=isoD(dt);return !k||!(_winFrom&&_winTo)||(k>=_winFrom&&k<=_winTo);};
      var pm=(D.payments||[]).filter(function(p){return _in(p.date);});
      var emb=(D.invoices||[]).filter(function(v){return v.kind==='sale'&&_in(v.date)&&typeof v.creditor==='number';});
      var embSum=emb.reduce(function(a,v){return a+v.creditor;},0);
      var stdSum=pm.reduce(function(a,p){return a+Number(p.amount||0);},0);
      if(!payOK&&!emb.length)return {label:"تحصيلات الفترة",na:true,sub:"جدول السداد غير موجود في هذه النسخة"};
      return {label:"تحصيلات الفترة",value:embSum+stdSum,sub:"مع الفواتير "+money(embSum)+" · سداد مستقل "+money(stdSum)}; })(),
    {label:"عملاء عليهم رصيد",count:book?book.debtors:null,sub:"من "+cust.length+" عميل · الرصيد موجب"},
    {label:"صافي البيع في الفترة",value:sumKnown(inv.filter(function(v){var k=isoD(v.date);return (v.kind==='sale'||v.kind==='saleback')&&(!k||!(_winFrom&&_winTo)||(k>=_winFrom&&k<=_winTo));}),signedSale),sub:(_winFrom&&_winTo)?(_winFrom+" → "+_winTo+" · البيع ناقص المرتجع"):"—",spark:spark(asc.filter(function(d){var k=isoD(d.date);return !k||!(_winFrom&&_winTo)||(k>=_winFrom&&k<=_winTo);}).map(function(d){return d.total;}),"#0f3d5c")},
    {label:"صافي البيع آخر يوم مسجل",value:(function(){var k=isoD(lastDay);if(!k)return null;return sumKnown(inv.filter(function(v){return isoD(v.date)===k;}),signedSale);})(),sub:lastDay?(arDate(lastDay)+" · البيع ناقص المرتجع"):"لا توجد بيانات",spark:spark(asc.slice(-14).map(function(d){return d.total;}),"#0f3d5c")},
    (sh&&sh.available)?{label:"أصناف تحت الحد الأدنى",count:sh.count,sub:"من المخزون"}
         :{label:"أصناف تحت الحد الأدنى",na:true,sub:"لا يوجد عمود حد أدنى للأصناف"}
  ];
  cards.forEach(function(c,i){
    var n=i+1, L=document.getElementById("k"+n+"_l"), V=document.getElementById("k"+n+"_v"), S=document.getElementById("k"+n+"_s"), X=document.getElementById("k"+n+"_x");
    if(!L)return;
    L.textContent=c.label;
    V.textContent=c.na?"غير متاح":(c.count!=null?String(c.count):c.value==null?"غير متاح":money(c.value));
    V.className="val"+(c.na?" na":"");
    S.textContent=c.sub||""; S.title=c.sub||"";
    X.innerHTML=c.spark||"";
  });
  window.dispatchEvent(new Event("resize"));

  const series=asc;
  const c1=document.getElementById("salesChart");
  if(c1&&window.Chart){
    if(CHART)CHART.destroy();
    CHART=new Chart(c1,{type:"line",
      data:{labels:series.map(function(d){return Number(String(d.date).slice(8,10))+" "+(AR_MONTHS[Number(String(d.date).slice(5,7))-1]||"");}),
            datasets:[{data:series.map(function(d){return d.total;}),borderColor:"#0f3d5c",backgroundColor:"rgba(15,61,92,.10)",fill:true,tension:.32,pointRadius:0,borderWidth:2}]},
      options:{responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{display:false},
                 tooltip:{callbacks:{label:function(x){return money(x.parsed.y);}}}},
               scales:{x:{grid:{display:false},ticks:{maxTicksLimit:7,font:{size:11},color:"#5b7085"}},
                       y:{grid:{color:"#eef2f7"},ticks:{maxTicksLimit:5,font:{size:11},color:"#5b7085",callback:function(v){return (window.HSBI_SHORT_NUM||function(n){return Number(n).toLocaleString("en-US");})(Number(v));}}}}}});
    if(document.getElementById("chartTitle"))document.getElementById("chartTitle").textContent="صافي البيع يوم بيوم · "+periodLabel(meta);
  }
  const topItems=(D.items||[]).slice().sort(function(a,b){return (b.sold_amount||0)-(a.sold_amount||0);}).slice(0,8);
  const c2=document.getElementById("itemsChart");
  if(c2&&window.Chart){
    if(CHART2)CHART2.destroy();
    CHART2=new Chart(c2,{type:"bar",
      data:{labels:topItems.map(function(i){return String(i.name||i.code).slice(0,16);}),
            datasets:[{data:topItems.map(function(i){return i.sold_amount||0;}),backgroundColor:"#c8a24a",borderRadius:5,maxBarThickness:18}]},
      options:{indexAxis:"y",responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{display:false},
                 tooltip:{callbacks:{label:function(x){return money(x.parsed.x);}}}},
               scales:{x:{grid:{color:"#eef2f7"},ticks:{maxTicksLimit:4,font:{size:10},color:"#5b7085",callback:function(v){return (window.HSBI_SHORT_NUM||function(n){return Number(n).toLocaleString("en-US");})(Number(v));}}},
                       y:{grid:{display:false},ticks:{font:{size:11},color:"#12263a"}}}}});
  }
  const topCust=(book?(D.customers||[]).filter(c=>!window.HSBI_ACCOUNTS.isCash(c)).map(c=>({code:c.code,name:c.name,phone:c.phone,balance:book.byCode.has(String(c.code))?book.byCode.get(String(c.code)):null})).filter(c=>c.balance!=null&&c.balance>0):[]).sort(function(a,b){return b.balance-a.balance;}).slice(0,8);
  mountExcel("homeExcel",tableModel('أكبر مديونيات العملاء',[['العميل'],['الكود'],['الرصيد','money']],topCust.map(c=>[c.name,c.code,c.balance]),{notes:['المصدر: رصيد أول المدة + الفواتير + المرتجعات + السداد المستقل. حساب «عميل نقدي» مستبعد من مديونية العملاء.']}));
  $("#topCust").innerHTML=topCust.length?('<div style="overflow:auto"><table class="tbl"><thead><tr><th>العميل</th><th>الكود</th><th class="num">الرصيد</th><th>الحالة</th></tr></thead><tbody>'+
    topCust.map(function(c){return '<tr class="clickable" data-action="customer" data-code="'+esc(c.code)+'"><td>'+esc(c.name||"—")+'</td><td>'+esc(c.code)+'</td><td class="num"><b>'+money(c.balance)+'</b></td><td>'+(Number(c.balance)>0?'<span class="pill bad">عليه مديونية</span>':'<span class="pill neu">لا مديونية</span>')+'</td></tr>';}).join("")+
    '</tbody></table></div>'):'<div class="note warn">لا توجد بيانات عملاء.</div>';

  const notes=[];
  if(meta.demo)notes.push("بيانات تجريبية — الأرقام ليست بيانات الشركة.");
  if(payOK)notes.push("التحصيلات من جدول السداد ("+(meta.payments_count||(D.payments||[]).length)+" سداد بقيمة "+money(meta.payments_total||0)+")، وليست مرتبطة بفاتورة. لذلك «الفواتير غير المسددة» غير متاحة.");
  else notes.push("التحصيلات غير متاحة: ملف الاستخراج لا يحتوي جدول السداد.");
  if(!(sh&&sh.available))notes.push("النواقص غير متاحة: "+((sh&&sh.reason)||"لا يوجد حد أدنى مسجل للأصناف."));
  if(meta.dropped_future_dates&&meta.dropped_future_dates.length)notes.push("فواتير بتاريخ "+meta.dropped_future_dates.map(arDate).join("، ")+" بعد تاريخ النسخة؛ محفوظة للمراجعة ولا تدخل إجماليات الفترة.");
  if(meta.source_table_count)notes.push("فهرس الباك يحتوي "+meta.source_table_count+" جدولًا؛ "+(meta.unmapped_source_table_count||0)+" جدولًا مفهرسًا يحتاج ربطًا قبل ظهور بياناته في التحليلات.");
  if(meta.warnings&&meta.warnings.length)notes.push(plainNote(meta.warnings[0]));
  $("#dashNotes").innerHTML=notes.map(function(n){return '<div class="row" style="cursor:default"><span class="n">'+esc(n)+'</span></div>';}).join("")||'<div class="row" style="cursor:default"><span class="n">لا ملاحظات.</span></div>';

  if(window.HSBI_DECISION_ENGINE&&typeof window.HSBI_DECISION_ENGINE.preview==="function")window.HSBI_DECISION_ENGINE.preview(D);

  const pl=document.getElementById("periodLine");
  if(pl)pl.innerHTML="الفترة المعروضة<br><b style='color:#fff'>من "+esc(arDate(meta.period_from))+" إلى "+esc(arDate(meta.period_to))+"</b><br>"+(sourceLabel(meta.source)?("نسخة: "+esc(sourceLabel(meta.source))):"")+(meta.generated?("<br>استُخرجت: "+esc(meta.generated)):"");
  const sub=document.getElementById("sub");
  /* العنوان الفرعي يتبع نفس نافذة الفترة اللي الكروت بتقرأ منها. */
  var _w=(window.HSBI_PERIOD&&window.HSBI_PERIOD.window())||null;
  if(sub){
    if(_w&&_w.from&&_w.to){
      sub.textContent="الفترة من "+arDate(_w.from)+" إلى "+arDate(_w.to)+(_w.days?(" · "+_w.days+" يوم حركة"):"")+(sourceLabel(meta.source)?" · المصدر "+sourceLabel(meta.source):"")+(meta.demo?" · بيانات تجريبية":"");
    }else{
      sub.textContent="الفترة من "+arDate(meta.period_from)+" إلى "+arDate(meta.period_to)+(sourceLabel(meta.source)?" · المصدر "+sourceLabel(meta.source):"")+(meta.demo?" · بيانات تجريبية":"");
    }
  }
}


function tableModel(title,header,rows,opts){
  const meta=D.meta||{}, widths=1/header.length;
  return window.HSBI_REPORT.report(title,meta,Object.assign({from:meta.period_from,to:meta.period_to},opts,
    {columns:header.map(c=>({label:c[0],type:c[1]||'text',width:widths})),rows}));
}
function mountExcel(id,model){
  const box=document.getElementById(id);
  if(box&&window.HSBI_XLSX)box.replaceChildren(...(model&&model.rows.length?[window.HSBI_XLSX.button(model)]:[]));
}
function inventoryModel(group,rows,q,g){
  const specs={
    balances:['أرصدة المخزون',[['كود الصنف','text','code'],['الصنف','text','name'],['الوحدة','text','unit'],['الرصيد','number','qty'],['المخزن','text','store'],['القيمة التقديرية','money','value']]],
    shortages:['نواقص المخزون',[['كود الصنف','text','code'],['الصنف','text','name'],['الرصيد','number','qty'],['الحد الأدنى','number','limit'],['النقص','number','gap']]],
    stale:['الأصناف الراكدة',[['كود الصنف','text','code'],['الصنف','text','name'],['الرصيد','number','qty'],['آخر حركة','date','last'],['أيام بلا حركة','number','days']]],
    movements:['حركات المخزون',[['التاريخ','date','date'],['الفاتورة','text','invoice'],['كود الصنف','text','code'],['الكمية','number','qty'],['القيمة','money','amount']]]
  };
  const s=specs[group];if(!s)return null;
  return tableModel(s[0],s[1],rows.map(r=>s[1].map(c=>r[c[2]])),{filter:q,notes:['المصدر: سجل المخزون ('+({balances:'الأرصدة',shortages:'النواقص',stale:'الراكد',movements:'الحركة'}[group]||group)+'). '+(g.note||'')]});
}
/* بحث المبيعات: عميل بالاسم أو الكود، أو فاتورة برقمها. النتايج كروت، والضغط
   على العميل بيفتح كشفه، وعلى الفاتورة بيفتحها. الأرقام من نفس بيانات الشاشة. */
function salesSearchRows(q){
  q=String(q||'').trim();
  if(q.length<2)return [];
  const N=window.HSBI_NAMES, A=window.HSBI_ACCOUNTS;
  const from=(D.meta&&D.meta.period_from)||'', to=(D.meta&&D.meta.period_to)||'';
  const salesBy=new Map();
  for(const v of (D.invoices||[])){
    if(v.kind!=='sale')continue;
    if(from&&v.date<from)continue;
    if(to&&v.date>to)continue;
    const c=String(v.customer_code);
    salesBy.set(c,(salesBy.get(c)||0)+(Number(v.total)||0));
  }
  const book=A&&A.totals?A.totals(D):null;
  const bal=c=>book&&book.byCode&&book.byCode.has(String(c))?book.byCode.get(String(c)):null;
  const out=[];
  for(const c of (D.customers||[])){
    if(A&&A.isCash&&A.isCash(c))continue;
    const hitCode=String(c.code).indexOf(q)>=0;
    const hitName=N&&N.match?N.match(q,c.name,c.phone):String(c.name||'').indexOf(q)>=0;
    if(!hitCode&&!hitName)continue;
    out.push({type:'customer',code:c.code,name:c.name||('عميل '+c.code),balance:bal(c),sales:salesBy.get(String(c.code))||0});
    if(out.length>=12)break;
  }
  for(const v of (D.invoices||[])){
    if(String(v.number).indexOf(q)<0)continue;
    out.push({type:'invoice',number:v.number,date:v.date,customer:v.customer_name||v.customer_code,total:v.total});
    if(out.length>=18)break;
  }
  return out;
}
function renderSalesSearch(){
  const box=document.getElementById('salesQResults'), input=document.getElementById('salesQ');
  if(!box||!input)return;
  const q=input.value;
  if(!window.HSBI_HAS_DATA||String(q).trim().length<2){box.hidden=true;box.innerHTML='';return;}
  const rows=salesSearchRows(q);
  box.hidden=false;
  if(!rows.length){box.innerHTML='<p class="hint" style="margin:0">مفيش نتايج لـ«'+esc(q)+'».</p>';return;}
  box.innerHTML=rows.map(function(r){
    if(r.type==='customer'){
      return '<button type="button" class="sq-card" data-code="'+esc(r.code)+'">'+
        '<span class="sq-name">'+esc(r.name)+'</span>'+
        '<span class="sq-meta">كود '+esc(r.code)+' · مبيعات الفترة <bdi dir="ltr">'+money(r.sales)+'</bdi></span>'+
        '<span class="sq-bal">'+(r.balance==null?'غير متاح':money(r.balance))+'</span></button>';
    }
    return '<button type="button" class="sq-card sq-inv" data-inv="'+esc(r.number)+'">'+
      '<span class="sq-name">فاتورة '+esc(r.number)+'</span>'+
      '<span class="sq-meta">'+esc(r.date||'')+' · '+esc(r.customer||'')+'</span>'+
      '<span class="sq-bal">'+money(r.total)+'</span></button>';
  }).join('');
  box.querySelectorAll('.sq-card').forEach(function(b){
    b.onclick=function(){
      if(b.dataset.code){if(window.openCustomer)window.openCustomer(b.dataset.code);return;}
      const n=b.dataset.inv;
      const inv=(D.invoices||[]).filter(function(v){return String(v.number)===String(n);})[0];
      if(inv&&window.openInvoiceRecord)window.openInvoiceRecord(inv);
    };
  });
}
function renderReportCenter(){
  var form=document.getElementById("reportsForm"), target=document.getElementById("reportCenter"), meta=D.meta||{};
  if(!form||!target)return;
  var q=document.getElementById("reportsQuery"), from=document.getElementById("reportsFrom"), to=document.getElementById("reportsTo");
  if(!from.value)from.value=meta.period_from||"";
  if(!to.value)to.value=meta.period_to||"";
  form.onsubmit=function(e){e.preventDefault();draw();};
  if(from.addEventListener){from.addEventListener('change',reportsPeriodLabel);to.addEventListener('change',reportsPeriodLabel);}
  reportsPeriodLabel();
  function draw(){reportsPeriodLabel();window.HSBI_REPORT_UI.mount(window.HSBI_REPORT.sales(D,from.value,to.value,window.HSBI_SEARCH.normal(q.value)),target);}
  draw();
}
/* البحث بيستخدم بيانات الشاشة الحالية، من غير طلبات أو حفظ لكلمات البحث. */
(function(){
  var open=document.getElementById("globalSearchOpen"), input=document.getElementById("globalQuery");
  var count=document.getElementById("globalCount"), list=document.getElementById("globalResults"), filters=$$("[data-search-kind]");
  var kind="", index=null, source=null, hits=[], shown=0, step=30;
  var types={customer:"عميل",item:"صنف",invoice:"فاتورة"};
  function select(r){
    if(r.type==="customer") openCustomer(r.record.code);
    if(r.type==="item") openItem(r.record.code);
    if(r.type==="invoice") openInvoiceRecord(r.record);
  }
  function more(){
    var button=list.querySelector('[data-more]');if(button)button.remove();
    var end=Math.min(shown+step,hits.length), first=null;
    for(;shown<end;shown++){
      var r=hits[shown], row=document.createElement("button"), tag=document.createElement("span"), txt=document.createElement("span");
      row.type="button";row.className="search-result";
      tag.className="pill na";tag.textContent=types[r.type];row.append(tag,txt);
      var name=document.createElement("strong"), detail=document.createElement("span");
      name.textContent=r.type==="invoice"?'فاتورة '+r.code:r.name;
      detail.className="hint";detail.textContent=r.type==="invoice"?r.name+' · '+arDate(r.record.date):r.code?'الكود: '+r.code:'';
      txt.append(name,detail); row.onclick=select.bind(null,r);list.append(row);if(!first)first=row;
    }
    if(shown<hits.length){button=document.createElement("button");button.type="button";button.dataset.more="1";button.className="btn ghost";button.textContent="عرض نتائج أكتر";button.onclick=function(){var next=more();if(next)next.focus();};list.append(button);}
    return first;
  }
  function render(){
    if(!input||!input.isConnected)return;
    if(source!==D){source=D;index=window.HSBI_SEARCH.build(D);}
    list.replaceChildren();shown=0;hits=window.HSBI_SEARCH.find(index,input.value,kind);
    count.textContent=input.value.trim()?(hits.length?'النتائج: '+hits.length.toLocaleString('en-US'):'لا توجد نتائج مطابقة في النسخة المعروضة.'):'اكتب كلمة البحث. تقدر تبحث باسم العميل أو رقمه، باسم الصنف أو رقمه، أو برقم الفاتورة.';
    more();
  }
  function enter(){
    if(!window.HSBI_HAS_DATA){showSection("upload");return;}
    showSection("search");render();if(input&&input.isConnected)input.focus();
  }
  if(open)open.onclick=enter;
  if(input){input.addEventListener("input",render);input.addEventListener("keydown",function(e){if(e.key==="ArrowDown"){var first=list.querySelector('.search-result');if(first){e.preventDefault();first.focus();}}});}
  filters.forEach(function(b){b.onclick=function(){kind=b.dataset.searchKind;filters.forEach(function(x){x.setAttribute('aria-pressed',String(x===b));});render();};});
  document.addEventListener("keydown",function(e){if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();enter();}});
})();
document.addEventListener("click",function(e){
  const b=e.target.closest&&e.target.closest("[data-action]");if(!b)return;
  const a=b.dataset, fn=a.action;
  if(fn==="customer"){if((D.customers||[]).some(c=>String(c.code)===a.code))openCustomer(a.code);return;}
  if(fn==="item"){openItem(a.code);return;}
  if(fn==="invoice"){
    const rows=(D.invoices||[]).filter(v=>String(v.number)===a.number&&(!a.date||v.date===a.date)&&(!a.customer||String(v.customer_code)===a.customer)&&(!a.kind||v.kind===a.kind));
    openInvoiceRecord(rows.length===1?rows[0]:null);return;
  }
  if(fn==="invoices-back"){loadInvoices();showSection("invoices");}
  if(fn==="customers-back"){loadCustomers();showSection("customers");}
  if(fn==="inventory-back")loadInventory();
  if(fn==="statement"){var cf=document.getElementById('custFrom'),ct=document.getElementById('custTo');renderStatement(a.code,cf?cf.value:'',ct?ct.value:'');return;}
  if(fn==="statement-all"){renderStatement(a.code,'ALL','ALL');return;}
  if(fn==="cust-print"){window.print();return;}
  if(fn==="cust-excel"){
    if(!window.HSBI_XLSX)return;
    try{window.HSBI_XLSX.download(window.HSBI_REPORT.statement(D,a.code,'',''));}catch(e){}
    return;
  }
  if(fn==="print-inventory")printElement(document.getElementById("invBox"));
  if(fn==="print-item")printElement(document.getElementById("itemPage"));
  if(fn==="share-item")shareText(window.SHARE_TXT||"");
});
window.HSBI_OWNER_AREA=showSection;
window.HSBI_GET_DATA=()=>D;
window.HSBI_USE_DATA=function(next,source){
  if(!['firestore','encrypted-local','local-file'].includes(source)||!next||!next.meta||next.meta.ok!==true)throw Error('Invalid analytics dataset');
  D=next;D._source=source;window.HSBI_HAS_DATA=true;
  var sub=document.getElementById('sub'), tech=document.getElementById('techBtn');
  if(tech)tech.onclick=()=>document.body.classList.toggle('tech-on');
  if(sub)sub.textContent=source==='firestore'?'نسخة محفوظة أونلاين':'نسخة على الجهاز فقط';
  const from=document.getElementById('reportsFrom'), to=document.getElementById('reportsTo');
  if(from)from.value='';if(to)to.value='';
  document.body.classList.toggle('demo',!!D.meta.demo);document.getElementById('demoBar').classList.toggle('hide',!D.meta.demo);
  var xb=document.getElementById('excelBar');if(xb)xb.classList.toggle('hide',!D.meta.excel_mode);
  renderHome();showSection('home');loadInvoices(true);
  try{
    var banner=document.getElementById('schemaBanner');
    if(!banner){banner=document.createElement('div');banner.id='schemaBanner';var main=document.querySelector('main');if(main)main.insertBefore(banner,main.firstChild);}
    if(D.schema&&D.schema.ok===false){
      var msgs=(D.schema.messages||[]).slice(0,4);
      banner.className='note err';banner.innerHTML='<b>النسخة دي ناقصة أجزاء:</b> '+msgs.map(function(m){return esc(m);}).join('<br>');
    }else if(D.schema&&D.schema.ok===true){
      banner.className='hide';banner.innerHTML='';
    }else{banner.className='hide';banner.innerHTML='';}
  }catch(e){}
  applyEmptyStates();
  window.dispatchEvent(new Event('hsbi-local-data'));
  if(window.HSBI_APPLY_ROLE_NAV)window.HSBI_APPLY_ROLE_NAV();
};
const __salesQ=document.getElementById('salesQ');
if(__salesQ){let __sqT=null;__salesQ.addEventListener('input',function(){clearTimeout(__sqT);__sqT=setTimeout(renderSalesSearch,140);});}
const __vaultLink=document.getElementById('openVaultTab');
if(__vaultLink)__vaultLink.onclick=()=>{const t=document.querySelector('nav .classic-tabs [data-t="vault"]');if(t)t.click();};
const __nt=document.getElementById('navToggle'), __more=document.getElementById('classicMore');
if(__nt&&__more){
  __nt.onclick=()=>{__more.hidden=!__more.hidden;__nt.setAttribute('aria-expanded',String(!__more.hidden));};
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!__more.hidden){__more.hidden=true;__nt.setAttribute('aria-expanded','false');__nt.focus();}});
}
$$("nav [data-t]").forEach(b=>b.onclick=()=>{
  if(b.dataset.t==="loginlog"){showSection("loginlog");if(window.HSBI_OPEN_LOGIN_LOG)window.HSBI_OPEN_LOGIN_LOG();return;}
  if(b.dataset.t==="vault"){showSection("vault");if(window.HSBI_VAULT_REFRESH)window.HSBI_VAULT_REFRESH();return;}
  if(b.dataset.t==="home"){renderHome();showSection("home");}
  if(b.dataset.t==="sales"){renderSales();showSection("sales");}
  if(b.dataset.t==="reports"){showSection("reports");renderReportCenter();if(window.HSBI_FOLLOWUPS)window.HSBI_FOLLOWUPS.render(document.getElementById("followupReports"));}
  if(b.dataset.t==="purchases"){showSection("purchases");if(window.HSBI_AREAS&&window.HSBI_AREAS.mount)window.HSBI_AREAS.mount("purchases","purchasesArea");}
  if(b.dataset.t==="treasury"){showSection("treasury");if(window.HSBI_TREASURY)window.HSBI_TREASURY.render(document.getElementById("treasuryArea"));}
  if(b.dataset.t==="profit"){showSection("profit");renderProfit();}
  if(b.dataset.t==="ageing"){renderAgeing();showSection("ageing");}
  if(b.dataset.t==="invoices"){loadInvoices();showSection("invoices");}
  if(b.dataset.t==="customers"){loadCustomers();showSection("customers");}
  if(b.dataset.t==="inventory"){loadInventory(IGROUP);}
  if(b.dataset.t==="notes"){renderLocalNotes();showSection("notes");}
  if(b.dataset.t==="upload"){showSection("upload");}
  if(b.dataset.t==="diag"){showSection("diag");if(window.HSBI_DIAG)window.HSBI_DIAG.mount();}
});


/* آخر تحديث في الهيدر */
(function(){
  var el=document.getElementById('mastUpdated');
  if(!el) return;
  try{
    var d=new Date();
    el.textContent='آخر تحديث '+d.toLocaleDateString('ar-EG',{day:'numeric',month:'long',year:'numeric'});
  }catch(e){}
})();
