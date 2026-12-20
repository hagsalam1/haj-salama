/* Approved owner, manager, and rep sign in. Writes and publishing remain owner-only. */
(function(root){
  'use strict';
  const PREFIX='login_';
  // Approved managers and reps may sign in to read. Publishing and account changes stay owner-only.
  /* الحساب الأساسي في المشروع الحقيقي معروف بالـ uid، ومستنده ممكن يكون من غير دور. */
  const ADMIN_UID='frjHQvIvlYWFnkAbEwxOfzxOdOz2';
  function activeOf(p){return !!p&&(p.active===true||p.status==='approved');}
  function roleOfProfile(p,uid){return uid===ADMIN_UID?'owner':(p&&p.role)||'rep';}
  function owner(profile,uid){
    if(!profile)return false;
    return activeOf(profile)&&(roleOfProfile(profile,uid)==='owner'||roleOfProfile(profile,uid)==='manager');
  }
  function isOwnerProfile(profile,uid){return activeOf(profile)&&roleOfProfile(profile,uid)==='owner';}
  function newId(now,uuid){return PREFIX+String((now||new Date()).getTime()).padStart(13,'0')+'_'+uuid;}
  function errorText(e){
    switch(e&&e.code){
      case 'auth/invalid-credential':case 'auth/wrong-password':case 'auth/user-not-found':case 'auth/invalid-email':return 'البريد الإلكتروني أو كلمة السر غير صحيحين.';
      case 'auth/too-many-requests':return 'محاولات كثيرة. استنى شوية وحاول تاني.';
      case 'auth/network-request-failed':case 'unavailable':return 'الاتصال غير متاح. تأكد إن الجهاز متصل بالإنترنت وحاول تاني.';
      case 'permission-denied':return 'لا يمكن قراءة البيانات بالحساب ده.';
      case 'hsbi/not-owner':return 'الحساب ده مش حساب نشط على المنصة.';
      default:return 'الدخول ما تمش. راجع اتصال الإنترنت وحاول تاني.';
    }
  }
  async function readOwner(fb,uid){
    const s=await fb.getDoc(fb.doc(fb.db,'users',uid));
    const p=s.exists()?s.data():null;
    const role=roleOfProfile(p,uid);
    /* المندوب المعتمد يدخل للقراءة فقط؛ المالك وحده يرفع ويعتمد ويغيّر الحسابات. */
    if(!activeOf(p)||['owner','manager','rep'].indexOf(role)<0){const e=new Error('not active');e.code='hsbi/not-owner';throw e;}
    return p;
  }
  async function writeLogin(fb,user){
    if(!user||!user.uid)throw Error('missing owner');
    const id=newId(new Date(),crypto.randomUUID());
    await fb.setDoc(fb.doc(fb.db,'admin/data/meta',id),{uid:user.uid,at:fb.serverTimestamp(),kind:'owner_login'});
    return id;
  }
  async function readLog(fb){
    // Order by the existing indexed timestamp, not descending document keys.
    // Keep unrelated meta documents out of the UI even if they carry an `at` field.
    const rows=[], collection=fb.collection(fb.db,'admin/data/meta'), pageSize=50, maxPages=5;
    let cursor=null, limited=false;
    for(let page=0;page<maxPages;page++){
      const filters=[fb.orderBy('at','desc')];if(cursor)filters.push(fb.startAfter(cursor));filters.push(fb.limit(pageSize));
      const result=await fb.getDocs(fb.query(collection,...filters));
      for(const doc of result.docs){
        if(!doc.id.startsWith(PREFIX))continue;
        const d=doc.data();if(d.kind==='owner_login'&&typeof d.uid==='string'&&d.at&&typeof d.at.toDate==='function')rows.push({uid:d.uid,at:d.at.toDate()});
        if(rows.length===50)return {rows,limited:false};
      }
      if(result.docs.length<pageSize)break;
      cursor=result.docs[result.docs.length-1];if(page===maxPages-1)limited=true;
    }
    return {rows,limited};
  }
  /* البرنامج الشغّال كان بيعرض سجل الدخول لكل حساب: عدد المرات وآخر دخول.
     اللي عندنا أحداث، فبنجمّعها هنا؛ والعدد بيخص السطور اللي اتقريت، والشاشة بتقول كده. */
  function summarize(rows){
    const map=new Map();
    for(const r of rows||[]){
      /* The timestamp may come from another frame, so test its shape, not `instanceof`. */
      const ms=r&&r.at&&typeof r.at.getTime==='function'?r.at.getTime():NaN;
      if(!r||typeof r.uid!=='string'||!Number.isFinite(ms))continue;
      const at=new Date(ms), cur=map.get(r.uid)||{uid:r.uid,count:0,first:at,last:at};
      cur.count++;
      if(ms<cur.first.getTime())cur.first=at;
      if(ms>cur.last.getTime())cur.last=at;
      map.set(r.uid,cur);
    }
    return Array.from(map.values()).sort((a,b)=>b.last-a.last);
  }
  function tableRows(rows,ownUid,ownName){
    return summarize(rows).map(function(r){
      return {label:r.uid===ownUid?(ownName||'حسابك'):'حساب مالك',count:r.count,last:r.last};
    });
  }
  root.HSBI_OWNER={ADMIN_UID,owner,isOwnerProfile,roleOfProfile,activeOf,newId,errorText,readOwner,writeLogin,readLog,summarize,tableRows};
})(typeof window==='undefined'?module.exports:window);
