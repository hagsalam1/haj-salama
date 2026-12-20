/* Team accounts and rep notes.
   Pure rules first (tested without a network), then thin Firestore calls that
   take the firebase helper object as an argument so the offline build never
   needs it. Roles: owner, manager, rep. Status: pending, approved, rejected,
   disabled. `active:true` on older documents counts as approved. */
(function(root){
  'use strict';
  const STATUSES=['pending','approved','rejected','disabled'];
  const ROLES=['owner','manager','rep'];
  const NA='غير متاح';

  function statusOf(p){
    if(!p)return 'missing';
    if(STATUSES.indexOf(p.status)>=0)return p.status;
    return p.active===true?'approved':'pending';
  }
  /* الحساب الأساسي في المشروع الحقيقي معروف بالـ uid ومستنده ممكن يكون من غير دور. */
  const ADMIN_UID='frjHQvIvlYWFnkAbEwxOfzxOdOz2';
  function roleOf(p){if(p&&p.uid===ADMIN_UID)return 'owner';return p&&ROLES.indexOf(p.role)>=0?p.role:'rep';}
  function isActive(p){return statusOf(p)==='approved';}
  function isOwner(p){return isActive(p)&&roleOf(p)==='owner';}
  function isManager(p){return isActive(p)&&(roleOf(p)==='owner'||roleOf(p)==='manager');}
  function statusLabel(s){return {pending:'بانتظار الموافقة',approved:'مفعّل',rejected:'مرفوض',disabled:'موقوف',missing:'مش موجود'}[s]||s;}
  function roleLabel(r){return {owner:'مالك',manager:'مدير',rep:'مندوب'}[r]||r;}

  /* Who may do what. The server rules say the same thing; this copy exists so
     the screen can hide a button instead of letting it fail, and so the guard
     is testable without a project. */
  function guard(actor,target,action){
    if(!isOwner(actor))return {ok:false,reason:'الموافقة وتغيير الأدوار للمالك فقط.'};
    const uid=target&&target.uid, mine=actor&&actor.uid;
    if(!uid)return {ok:false,reason:'المستخدم غير محدد.'};
    if(action==='approve'||action==='reject'||action==='disable'){
      if(uid===mine)return {ok:false,reason:'ما ينفعش تغيّر حالة حسابك أنت.'};
      if(roleOf(target)==='owner')return {ok:false,reason:'حساب المالك ما يتغيّرش.'};
      return {ok:true};
    }
    if(action==='promote-manager'||action==='demote-manager'){
      if(uid===mine)return {ok:false,reason:'ما ينفعش تغيّر دورك أنت.'};
      if(roleOf(target)==='owner')return {ok:false,reason:'حساب المالك ما يتغيّرش.'};
      return {ok:true};
    }
    if(action==='delete'){
      if(uid===mine)return {ok:false,reason:'ما ينفعش تحذف حسابك أنت.'};
      if(roleOf(target)==='owner')return {ok:false,reason:'حساب المالك ما يتحذفش.'};
      return {ok:true};
    }
    return {ok:false,reason:'إجراء غير معروف.'};
  }

  function nextStatus(current,action){
    if(action==='approve')return 'approved';
    if(action==='reject')return 'rejected';
    if(action==='disable')return 'disabled';
    return current;
  }

  function sortUsers(rows){
    const order={pending:0,approved:1,rejected:2,disabled:3,missing:4};
    return (rows||[]).slice().sort(function(a,b){
      const d=(order[statusOf(a)]??9)-(order[statusOf(b)]??9);
      if(d)return d;
      return String(a.name||a.email||'').localeCompare(String(b.name||b.email||''),'ar');
    });
  }
  function pendingCount(rows){return (rows||[]).filter(function(p){return statusOf(p)==='pending';}).length;}
  function unreadCount(notes,uid){
    return (notes||[]).filter(function(n){return !Array.isArray(n.readBy)||n.readBy.indexOf(uid)<0;}).length;
  }

  /* ---------- Firestore ---------- */
  function rowsFrom(snap){
    return (snap&&snap.docs?snap.docs:[]).map(function(d){
      const data=d.data()||{};data.uid=d.id;return data;
    });
  }
  async function listUsers(fb){
    const snap=await fb.getDocs(fb.collection(fb.db,'users'));
    return sortUsers(rowsFrom(snap));
  }
  async function writeUser(fb,uid,patch){
    const ref=fb.doc(fb.db,'users',uid);
    const cur=await fb.getDoc(ref);
    if(!cur.exists())throw new Error('المستخدم مش موجود.');
    await fb.setDoc(ref,patch,{merge:true});
    return true;
  }
  async function setStatus(fb,uid,status){
    if(STATUSES.indexOf(status)<0)throw new Error('حالة غير معروفة.');
    return writeUser(fb,uid,{status:status,active:status==='approved'});
  }
  async function setRole(fb,uid,role){
    if(role!=='manager'&&role!=='rep')throw new Error('دور غير معروف.');
    return writeUser(fb,uid,{role:role});
  }
  async function listNotes(fb,max){
    const q=fb.query(fb.collection(fb.db,'company/data/notes'),fb.orderBy('at','desc'),fb.limit(max||50));
    return rowsFrom(await fb.getDocs(q));
  }
  async function addNote(fb,profile,text){
    const body=String(text||'').trim();
    if(!body)throw new Error('الرسالة فاضية.');
    if(body.length>500)throw new Error('الرسالة أطول من 500 حرف.');
    const id='note_'+String(Date.now()).padStart(13,'0')+'_'+Math.random().toString(36).slice(2,8);
    await fb.setDoc(fb.doc(fb.db,'company/data/notes',id),{
      text:body,by:(profile&&profile.uid)||'',byName:(profile&&(profile.name||profile.email))||'',
      at:Date.now(),readBy:[]
    });
    return id;
  }
  async function markRead(fb,note,uid){
    if(!note||!note.id)throw new Error('الرسالة غير محددة.');
    const list=Array.isArray(note.readBy)?note.readBy.slice():[];
    if(list.indexOf(uid)<0)list.push(uid);
    await fb.setDoc(fb.doc(fb.db,'company/data/notes',note.id),{readBy:list},{merge:true});
    return list;
  }

  root.HSBI_TEAM={STATUSES,ROLES,statusOf,roleOf,isActive,isOwner,isManager,statusLabel,roleLabel,
    guard,nextStatus,sortUsers,pendingCount,unreadCount,listUsers,setStatus,setRole,listNotes,addNote,markRead,NA};
})(typeof window==='undefined'?module.exports:window);
