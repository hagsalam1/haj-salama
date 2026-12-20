(function(root){
  'use strict';
  const $=id=>document.getElementById(id), auth=root.HSBI_OWNER, snapshots=root.HSBI_SNAP;
  const form=$('ownerForm');
  const switches={main:[$('switchMain')],daily:[$('switchDaily')]};
  let conn=null, init=null, session=null, submitted=false, busy=false, chosen=null;
  const showStatus=s=>{$('copyStatus').textContent=s;};
  const gateStatus=s=>{$('ownerLoginStatus').textContent=s;};
  const slotName=s=>s==='main'?'النسخة الأساسية':'النسخة اليومية';
  function renderSlots(sl){
    for(const name of ['main','daily'])for(const button of switches[name]){
      button.disabled=busy||!sl?.[name]?.active;
      button.setAttribute('aria-pressed',String(chosen===name));
    }
    const first=$('bakWriteMain');
    first.classList.toggle('hide',!!sl?.main?.active);
  }
  function valid(s){return s===session;}
  /* بدون جلسة التطبيق بيفتح على شاشاته مباشرة، والدخول اختيار جوه. */
  function openReading(){
    document.body.dataset.mode='local';
    if(root.HSBI_APPLY_ROLE_NAV)setTimeout(()=>root.HSBI_APPLY_ROLE_NAV(),0);
    const login=$('ownerOpenLogin');if(login)login.classList.remove('hide');
    if(root.HSBI_OWNER_AREA)root.HSBI_OWNER_AREA('upload');
  }
  function gate(){
    document.body.dataset.mode='gate'; session=null; chosen=null; busy=false;
    root.HSBI_SET_FB(null);renderSlots(null);
  }
  async function readAndShow(s,slot){
    const data=await root.HSBI_DATASET.fromSnapshot(s.fb,slot);
    if(!valid(s))return false;
    if(!data)throw new Error('النسخة المختارة فاضية.');
    root.HSBI_USE_DATA(data,'firestore');chosen=data.meta.slot;
    showStatus('المعروض: '+slotName(chosen)+'.');return true;
  }
  async function prepare(s){
    busy=true;renderSlots(s.slots);showStatus('بنتأكد من النسخ المحفوظة…');
    try{
      const sl=await snapshots.slots(s.fb);
      // A missing document is normal; a denied read is not an empty installation.
      await s.fb.getDoc(s.fb.doc(s.fb.db,'company/data/snapshots','capability-check'));
      if(!valid(s))return;
      s.slots=sl;
      const selected=sl[sl.view]?.active?sl.view:sl.daily?.active?'daily':sl.main?.active?'main':null;
      if(selected)await readAndShow(s,selected);
      else{root.HSBI_OWNER_AREA('upload');showStatus('مفيش نسخ محفوظة. اختار ملف الباك أب عشان تبدأ.');}
    }catch(e){
      if(!valid(s))return;
      showStatus(e?.code==='permission-denied'?'قواعد المنصة لا تسمح بفتح النسخ أو حفظها حاليًا. لم نعرض بيانات ناقصة.':'تعذر قراءة النسخ. لم نعرض أي نسخة جديدة.');
    }finally{
      if(valid(s)){busy=false;renderSlots(s.slots);root.HSBI_SET_FB(s.slots?s.fb:null,s.slots);}
    }
  }
  async function switchCopy(slot){
    const s=session;if(!s||busy||!s.slots?.[slot]?.active||slot===chosen)return;
    const upload=$('bakWriteWrap');if(upload.dataset.busy==='true'){showStatus('استنى لحد ما الحفظ الحالي يخلص.');return;}
    busy=true;renderSlots(s.slots);showStatus('بنقرأ '+slotName(slot)+'…');
    try{
      if(await readAndShow(s,slot)){
        try{await snapshots.setView(s.fb,slot);}catch{if(valid(s))showStatus('المعروض: '+slotName(slot)+'. تعذر حفظ اختيارك للمرة الجاية.');}
      }
    }catch(e){if(valid(s))showStatus('لم نتمكن من فتح '+slotName(slot)+'. '+(chosen?'فضلت '+slotName(chosen)+' معروضة.':'لم نعرض بيانات ناقصة.'));}
    finally{if(valid(s)){busy=false;renderSlots(s.slots);}}
  }
  for(const [slot,buttons] of Object.entries(switches))for(const button of buttons)button.onclick=()=>switchCopy(slot);
  let signingUp=false;
  async function enter(user,explicit){
    if(signingUp)return;
    if(!user){if(session){gate();root.location.reload();return;}openReading();return;}
    if(session){if(session.uid===user.uid)return;gate();root.location.reload();return;}
    const fb=conn.fb, profile=await auth.readOwner(fb,user.uid);
    /* أول دخول للمالك الأساسي في المشروع الحقيقي: نثبّت دوره على مستنده هو. */
    if(user.uid===auth.ADMIN_UID&&(profile.role!=='owner'||profile.active!==true||profile.status!=='approved')){
      try{await fb.setDoc(fb.doc(fb.db,'users',user.uid),{role:'owner',active:true,status:'approved'},{merge:true});
        profile.role='owner';profile.active=true;profile.status='approved';}catch{}
    }
    const s={uid:user.uid,fb,profile,slots:null};session=s;
    const role=auth.roleOfProfile(profile,user.uid);
    const isOwner=role==='owner'&&auth.isOwnerProfile(profile,user.uid);
    document.body.dataset.mode=isOwner?'owner':(role==='rep'?'rep':'manager');
    for(const id of ['bakWrite','bakWriteMain','openMainCopy','openDailyCopy']){
      const el=$(id);if(el&&!isOwner)el.classList.add('hide');
    }
    if(!isOwner){
      const note=$('bakStage');
      if(note)note.textContent=role==='rep'?'حساب مندوب: قراءة فقط بالكامل. ممنوع رفع النسخ أو إضافة أو تعديل أو حذف أي بيانات.':'حساب مدير: قراءة فقط. الحفظ والموافقة وتغيير الأدوار للمالك.';
      if(role==='rep'){for(const id of ['bakFile','bakGo','saveLocalCopy','deleteLocalCopy']){const x=$(id);if(x)x.disabled=true;}}
    }root.HSBI_WORKSPACE_SCOPE='owner:'+user.uid;
    $('ownerExit').classList.remove('hide');const logNav=$('ownerLoginNav');if(logNav)logNav.classList.toggle('hide',!(isOwner||role==='manager'));const lb=$('ownerOpenLogin');if(lb)lb.classList.add('hide');
    gateStatus('');
    if(root.HSBI_APPLY_ROLE_NAV)root.HSBI_APPLY_ROLE_NAV();
    root.HSBI_OWNER_AREA('upload');
    if(explicit)auth.writeLogin(fb,user,{name:profile.name||profile.email||'',email:profile.email||''}).catch(()=>{if(valid(s))$('loginLogNotice').textContent='الدخول تم، لكن التسجيل في القائمة لم يكتمل.';});
    await prepare(s);
  }
  async function authError(e){
    gate();gateStatus(auth.errorText(e));
    if(e?.code==='hsbi/not-owner'&&conn)await conn.logout().catch(()=>{});
  }
  function start(){
    if(!init)init=import('./vendor/firebase-owner.mjs').then(async c=>{
      conn=c;
      await c.watch(user=>{if(!submitted)enter(user,false).catch(authError);});
      return c;
    }).catch(e=>{init=null;throw e;});
    return init;
  }
  form.onsubmit=async e=>{
    e.preventDefault();if(submitted)return;
    submitted=true;$('ownerSubmit').disabled=true;gateStatus('بنراجع بيانات الدخول…');
    const field=$('ownerPassword'), password=field.value;field.value='';
    try{const c=await start();const user=await c.login($('ownerEmail').value.trim(),password);await enter(user,true);}
    catch(e){await authError(e);}
    finally{submitted=false;$('ownerSubmit').disabled=false;}
  };
  $('ownerExit').onclick=async()=>{
    if(!conn)return;
    if($('bakWriteWrap').dataset.busy==='true'){showStatus('استنى لحد ما الحفظ الحالي يخلص قبل الخروج.');return;}
    try{await conn.logout();gate();root.location.reload();}catch{showStatus('الخروج ما تمش. حاول تاني.');}
  };
  async function log(){
    const s=session;if(!s)return;
    const list=$('loginLogRows'), status=$('loginLogStatus');list.replaceChildren();status.textContent='بنقرأ القائمة…';
    try{
      const {rows,limited}=await auth.readLog(s.fb);if(!valid(s))return;
      const table=auth.tableRows(rows,s.uid,s.profile.name||s.profile.email||'');
      const accounts=new Set(table.map(r=>r.label)).size;
      status.textContent=(rows.length?rows.length+' عملية دخول ظاهرة'+(accounts?' على '+accounts+' حساب':'')+(table.length>accounts?' و'+table.length+' جهاز':'')+'. العدد لكل حساب بيخص السطور المقروءة.':limited?'مفيش عمليات دخول ضمن النطاق المقروء.':'مفيش عمليات دخول مسجلة لحد دلوقتي.')+(limited?' القراءة مقتصرة على أحدث المستندات المؤرخة.':'');
      const when=new Intl.DateTimeFormat('ar-EG-u-nu-latn',{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit',timeZone:'Africa/Cairo'});
      for(const row of table){
        const box=document.createElement('div'), top=document.createElement('div'), name=document.createElement('span'), count=document.createElement('span'), meta=document.createElement('div');
        box.className='logrow';top.className='logtop';name.className='logname';count.className='logcount';meta.className='logmeta';
        name.textContent=row.label;
        count.textContent=row.count===1?'دخول واحد':row.count===2?'دخولين':row.count+' دخول';
        meta.textContent=(row.device||'جهاز غير معروف')+' — آخر دخول '+when.format(row.last);
        top.append(name,count);box.append(top,meta);list.append(box);
      }
    }catch{if(valid(s))status.textContent='القائمة غير متاحة: لم نتمكن من قراءة السجلات.';}
  }
  $('loginLogRefresh').onclick=log;root.HSBI_OPEN_LOGIN_LOG=log;
  root.HSBI_OWNER_SESSION=()=>session&&session.slots?session:null;
  root.HSBI_SESSION_ANY=()=>session&&session.fb?session:null;
  /* دور الجلسة: owner أو manager أو rep. بدون جلسة (ملف على الجهاز) = local. */
  root.HSBI_SESSION_ROLE=()=>{
    if(!session||!session.fb)return 'local';
    const p=session.profile||{};
    const r=auth.roleOfProfile?auth.roleOfProfile(p,session.uid):(p.role||'rep');
    return r==='owner'?'owner':r==='manager'?'manager':'rep';
  };
  root.HSBI_HOSTED_REFRESH=async()=>{const s=session;if(s&&!busy)await prepare(s);};
  root.HSBI_HOSTED_LOAD_SAVED=async(published)=>{
    const s=session;if(!s)throw new Error('الجلسة انتهت. سجّل الدخول لفتح النسخة المحفوظة.');
    s.slots=await snapshots.slots(s.fb);if(!valid(s))return;
    renderSlots(s.slots);root.HSBI_SET_FB(s.fb,s.slots);
    if(!await readAndShow(s,published))throw new Error('لم نتمكن من فتح النسخة المحفوظة.');
    renderSlots(s.slots);
  };
  /* النسخة المشفرة على الجهاز: بتتفتح بعبارة السر، بدون إنترنت وبدون حساب. */
  const loginBtn=$('ownerOpenLogin');
  if(loginBtn)loginBtn.onclick=()=>{document.body.dataset.mode='gate';loginBtn.classList.add('hide');gateStatus('');};
  /* تسجيل حساب جديد: بيتعمل على نفس المشروع، وبيقعد pending لحد ما المالك يوافق. */
  const KEY='AIzaSyCT9k-dwBJ85S6nnidcxqScwVQND_KyWpA';
  const suToggle=$('signupToggle'), suForm=$('signupForm');
  if(suToggle&&suForm){
    const suNote=t=>{const n=$('suStatus');if(n)n.textContent=t||'';};
    suToggle.onclick=()=>{suForm.classList.toggle('hide');suNote('');};
    suForm.onsubmit=async e=>{
      e.preventDefault();
      const name=$('suName').value.trim(), email=$('suEmail').value.trim(), phone=$('suPhone').value.trim(), pass=$('suPass').value;
      if(name.length<2){suNote('اكتب الاسم.');return;}
      const btn=$('suSubmit');btn.disabled=true;suNote('بنعمل الحساب…');
      signingUp=true;
      try{
        const r=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key='+KEY,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password:pass,returnSecureToken:true})});
        const j=await r.json().catch(()=>({}));
        if(!r.ok){
          const code=(j&&j.error&&j.error.message)||'';
          throw new Error(/EMAIL_EXISTS/.test(code)?'البريد ده مسجّل قبل كده. سجّل دخول أو استخدم بريد تاني.'
            :/WEAK_PASSWORD/.test(code)?'كلمة السر قصيرة. خليها 6 حروف أو أكتر.'
            :/INVALID_EMAIL/.test(code)?'البريد مش مظبوط.'
            :'التسجيل ما تمش. حاول تاني.');
        }
        const uid=j.localId;
        const c=await start();
        await c.login(email,pass);
        await c.fb.setDoc(c.fb.doc(c.fb.db,'users',uid),{email,name:name.slice(0,80),phone:phone.slice(0,20),status:'pending',createdAt:Date.now()});
        await c.logout();
        suNote('تم إرسال طلبك. المالك هو اللي يوافق على الحساب، وبعد الموافقة تقدر تسجّل دخول.');
        suForm.reset();
      }catch(err){suNote(err&&err.message?err.message:'التسجيل ما تمش. حاول تاني.');}
      finally{signingUp=false;btn.disabled=false;}
    };
  }
  const backBtn=$('backToRead');
  if(backBtn)backBtn.onclick=openReading;
  if(navigator.onLine)start().catch(()=>{});
})(window);
