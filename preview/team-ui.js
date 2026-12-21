/* «الفريق» و«الرسائل»: شاشتان على المنصة المتصلة فقط.
   القراءة المحلية من ملف على الجهاز ما بتحتاجش حسابات، فبتقول السطر ده وخلاص. */
(function(root){
  'use strict';
  function session(){return root.HSBI_SESSION_ANY?root.HSBI_SESSION_ANY():null;}
  function profileOf(s){return Object.assign({uid:s.uid},s.profile||{});}
  /* A file on the device has no accounts and no messages, so each screen says
     what it would do online instead of only saying it is unavailable. */
  function offline(A,target,what){
    A.warn(target,what+' والقراءة من ملف على الجهاز ما بتحتاجش حسابات.');
  }

  if(root.HSBI_AREAS)root.HSBI_AREAS.add('team','الفريق','حسابات المنصة: الموافقة على المندوبين وتغيير الدور. للمالك فقط.',function(target,D,A){
    const s=session(), T=root.HSBI_TEAM;
    if(!s||!T){offline(A,target,'الموافقة على مندوب أو تغيير دوره محتاجة دخول المالك على النسخة المتصلة،');return;}
    const me=profileOf(s);
    if(!T.isOwner(me)){A.warn(target,'الشاشة دي للمالك.');return;}
    const status=A.node('p','بنقرأ الحسابات…','hint');status.setAttribute('role','status');
    const list=A.node('div');target.append(status,list);
    let rows=[],busy=false;
    const live=()=>list.isConnected&&session()===s;
    let logins=new Map(), logLimited=false, sortBy='logins';
    function loginOf(u){ return logins.get(String(u.uid)) || {count:0,last:null}; }
    function fmtAt(d){ if(!d) return '—'; try{ return d.toLocaleDateString('ar-EG')+' '+d.toLocaleTimeString('ar-EG',{hour:'2-digit',minute:'2-digit'}); }catch(e){ return String(d); } }
    function render(){
      list.replaceChildren();
      if(!rows.length){list.append(A.node('p','مفيش حسابات مسجلة.','hint'));return;}
      const order=rows.slice().sort(function(x,y){
        const px=T.statusOf(x)==='pending'?0:1, py=T.statusOf(y)==='pending'?0:1;
        if(px!==py)return px-py;
        if(sortBy==='logins'){ const d=loginOf(y).count-loginOf(x).count; if(d)return d; }
        return String(x.name||x.email||'').localeCompare(String(y.name||y.email||''),'ar');
      });
      const bar0=A.node('div','','toolbar');
      bar0.append(A.node('span','الدخول: '+logins.size+' حساب'+(logLimited?' (آخر 50 عملية)':'')+' · '+(T.statusLabel('pending'))+': '+rows.filter(u=>T.statusOf(u)==='pending').length,'hint'));
      bar0.append(A.action(sortBy==='logins'?'ترتيب: عدد الدخول ✓':'ترتيب: عدد الدخول',function(){sortBy='logins';render();},'ghost'));
      bar0.append(A.action(sortBy==='name'?'ترتيب: الاسم ✓':'ترتيب: الاسم',function(){sortBy='name';render();},'ghost'));
      list.append(bar0);
      for(const u of order){
        const lg=loginOf(u);
        const b=A.block(list,(T.statusOf(u)==='pending'?'⏳ ':'')+(u.name||u.email||u.uid));
        b.append(A.node('p',T.roleLabel(T.roleOf(u))+' · '+T.statusLabel(T.statusOf(u))+' · '+(u.email||u.phone||'')+' · دخول: '+lg.count+' مرة · آخر دخول: '+fmtAt(lg.last)));
        const bar=A.node('div','','toolbar');
        const add=(label,act,cls)=>{
          const g=T.guard(me,u,act);if(!g.ok)return;
          bar.append(A.action(label,()=>run(u,act),cls||'ghost'));
        };
        if(T.statusOf(u)==='pending')add('وافق','approve','primary');
        else if(T.statusOf(u)!=='approved')add('فعّل','approve','primary');
        if(T.statusOf(u)!=='rejected')add('ارفض','reject');
        if(T.statusOf(u)!=='disabled')add('أوقف','disable');
        if(T.roleOf(u)==='rep'&&T.statusOf(u)==='approved')add('خليه مدير','promote-manager');
        if(T.roleOf(u)==='manager')add('رجّعه مندوب','demote-manager');
        if(bar.childNodes.length)b.append(bar);
      }
    }
    async function run(u,action){
      if(busy)return;
      const g=T.guard(me,u,action);
      if(!g.ok){status.textContent=g.reason;return;}
      busy=true;status.textContent='بنحفظ…';
      try{
        if(action==='promote-manager')await T.setRole(s.fb,u.uid,'manager');
        else if(action==='demote-manager')await T.setRole(s.fb,u.uid,'rep');
        else await T.setStatus(s.fb,u.uid,T.nextStatus(T.statusOf(u),action));
        if(!live())return;
        await load();
        if(live())status.textContent='اتحفظ على المنصة.';
      }catch(e){
        if(live())status.textContent=e&&e.code==='permission-denied'?'المنصة رفضت التغيير. راجع إن حسابك مالك نشط.':'التغيير ما اتحفظش. راجع الاتصال وحاول تاني.';
      }finally{busy=false;if(live())render();}
    }
    async function load(){
      try{
        rows=await T.listUsers(s.fb);
        try{
          const lg=root.HSBI_OWNER&&root.HSBI_OWNER.readLog?await root.HSBI_OWNER.readLog(s.fb):null;
          if(lg&&lg.rows){
            logLimited=!!lg.limited;
            logins=new Map();
            for(const r of lg.rows){
              const k=String(r.uid), cur=logins.get(k)||{count:0,last:null};
              cur.count++; if(!cur.last||(r.at&&r.at>cur.last))cur.last=r.at;
              logins.set(k,cur);
            }
          }
        }catch(e){}
        if(!live())return;
        const p=T.pendingCount(rows);
        status.textContent=rows.length?('الحسابات: '+rows.length+(p?' · بانتظار الموافقة: '+p:'')):'مفيش حسابات مسجلة.';
        render();
      }catch(e){
        if(live())status.textContent='الحسابات غير متاحة: '+(e&&e.code==='permission-denied'?'المنصة مش سامحة للحساب ده.':'راجع الاتصال وحاول تاني.');
      }
    }
    load();
  });

  if(root.HSBI_AREAS)root.HSBI_AREAS.add('messages','الرسائل','ملاحظات المندوبين للمدير. المندوب يكتب، والمدير يقرأ ويعلّم مقروء.',function(target,D,A){
    const s=session(), T=root.HSBI_TEAM;
    if(!s||!T){offline(A,target,'الرسائل بتتكتب وتتقري على النسخة المتصلة،');return;}
    const me=profileOf(s), manager=T.isManager(me);
    if(!T.isActive(me)){A.warn(target,'الحساب مش مفعّل.');return;}
    if(!manager){A.warn(target,'حساب مندوب: قراءة فقط. لا توجد صلاحية لإضافة أو تعديل أو حذف أي بيانات أو رسائل.');return;}
    const form=A.node('form',null,'report-filters'), label=A.node('label','رسالة للمدير');
    const box=A.node('textarea');box.rows=3;box.maxLength=500;box.required=true;box.placeholder='مثال: عميل طلب تأجيل السداد أسبوع';
    label.append(box);const send=A.node('button','ابعت','btn primary');send.type='submit';form.append(label,send);
    const status=A.node('p','','hint');status.setAttribute('role','status');
    const list=A.node('div');target.append(form,status);
    if(manager)target.append(list);
    let notes=[],filter='all',busy=false;
    const live=()=>target.isConnected&&session()===s;
    function render(){
      list.replaceChildren();
      if(!manager)return;
      const chips=A.node('div','','chips');
      for(const [k,l] of [['all','الكل ('+notes.length+')'],['unread','غير مقروءة ('+T.unreadCount(notes,me.uid)+')']]){
        const c=A.node('button',l,'chip');c.type='button';c.setAttribute('aria-pressed',String(filter===k));
        c.onclick=()=>{filter=k;render();};chips.append(c);
      }
      list.append(chips);
      const shown=filter==='unread'?notes.filter(n=>!Array.isArray(n.readBy)||n.readBy.indexOf(me.uid)<0):notes;
      if(!shown.length){list.append(A.node('p','مفيش رسائل.','hint'));return;}
      for(const n of shown){
        const unread=!Array.isArray(n.readBy)||n.readBy.indexOf(me.uid)<0;
        const b=A.block(list,(n.byName||'مندوب')+(unread?' · جديدة':''),when(n.at));
        b.append(A.node('p',n.text));
        if(unread)b.append(A.action('علّمها مقروءة',async()=>{
          if(busy)return;busy=true;
          try{await T.markRead(s.fb,n,me.uid);if(!live())return;await load();if(live())status.textContent='اتعلّمت مقروءة.';}
          catch{if(live())status.textContent='ما اتحفظتش. حاول تاني.';}
          finally{busy=false;}
        }));
      }
    }
    function when(at){
      if(!at)return '';
      try{return new Intl.DateTimeFormat('ar-EG-u-nu-latn',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Cairo'}).format(new Date(at));}catch{return '';}
    }
    async function load(){
      try{
        notes=await T.listNotes(s.fb,50);
        if(!live())return;
        status.textContent=notes.length?'':'مفيش رسائل لسه.';
        render();
      }catch(e){
        if(live())status.textContent='الرسائل غير متاحة: '+(e&&e.code==='permission-denied'?'القراءة للمدير بس.':'راجع الاتصال وحاول تاني.');
      }
    }
    form.onsubmit=async e=>{
      e.preventDefault();if(busy)return;
      busy=true;send.disabled=true;status.textContent='بنبعت…';
      try{
        await T.addNote(s.fb,me,box.value);
        box.value='';if(!live())return;
        status.textContent=manager?'اتبعتت.':'اتبعتت للمدير.';
        if(manager)await load();
      }catch(err){if(live())status.textContent=(err&&err.message)||'الرسالة ما اتبعتتش.';}
      finally{busy=false;send.disabled=false;}
    };
    if(manager)load();else status.textContent='رسالتك بتوصل للمدير، ومش بتتعرض لمندوب تاني.';
  });
})(typeof window==='undefined'?module.exports:window);
