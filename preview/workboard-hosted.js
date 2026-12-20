/* Owner's working list is separate from both accounting slots. No messages are sent. */
(function(root){
  'use strict';
  root.HSBI_AREAS.add('workboard','متابعة الشغل','قائمة خاصة بالمالك على المنصة، منفصلة عن النسخ المحاسبية. مفيش إرسال أو مشاركة مع حد.',function(target,D,A){
    const session=root.HSBI_OWNER_SESSION();
    if(!session){A.warn(target,'سجّل الدخول لفتح متابعة الشغل.');return;}
    const fb=session.fb, ref=fb.doc(fb.db,'admin/data/meta','workboard'), fieldLimit=100;
    const form=A.node('form',null,'report-filters'), label=A.node('label','المهمة'), input=A.node('input');
    input.required=true;input.maxLength=140;input.placeholder='مثال: مراجعة كشف الحساب';label.append(input);
    const pl=A.node('label','الأولوية'), priority=A.node('select');
    for(const [v,l] of [['normal','عادية'],['high','عالية']]){const o=A.node('option',l);o.value=v;priority.append(o);}pl.append(priority);
    const submit=A.node('button','أضف مهمة','btn primary');submit.type='submit';form.append(label,pl,submit);
    const status=A.node('p','بنقرأ المهام…','hint');status.setAttribute('role','status');const list=A.node('div');target.append(form,status,list);
    let rows=[], busy=true, loaded=false;
    const current=()=>list.isConnected&&root.HSBI_OWNER_SESSION()===session;
    function decode(s){
      if(!s.exists())return [];
      const tasks=s.data().tasks;
      if(!Array.isArray(tasks)||tasks.length>fieldLimit||tasks.some(x=>!x||typeof x.id!=='string'||typeof x.title!=='string'||typeof x.done!=='boolean'||typeof x.high!=='boolean'))throw Error('Invalid task list');
      return tasks;
    }
    async function commit(apply){
      if(busy||!loaded||!current())return false;
      busy=true;render();status.textContent='بنحفظ…';
      try{
        const updated=await fb.runTransaction(fb.db,async tx=>{
          const tasks=decode(await tx.get(ref)), next=apply(tasks);
          if(next.length>fieldLimit){const e=Error('Task limit');e.code='hsbi/task-limit';throw e;}
          tx.set(ref,{tasks:next});return next;
        });
        if(!current())return false;
        rows=updated;status.textContent='اتحفظت على المنصة.';return true;
      }catch(e){if(current())status.textContent=e?.code==='hsbi/task-limit'?'الحد الأقصى 100 مهمة.':'تعذر حفظ التغيير. راجع الاتصال وحاول تاني.';return false;}
      finally{busy=false;if(current())render();}
    }
    function render(){
      submit.disabled=busy||!loaded;list.replaceChildren();if(!loaded)return;
      if(!rows.length){list.append(A.node('p','مفيش مهام مسجلة.','hint'));return;}
      for(const task of rows.slice().sort((a,b)=>Number(a.done)-Number(b.done)||Number(b.high)-Number(a.high))){
        const b=A.block(list,task.title,(task.high?'أولوية عالية':'أولوية عادية')+' · '+(task.done?'تمت':'مفتوحة'));
        const actions=A.node('div',null,'area-actions');b.append(actions);
        const done=A.action(task.done?'إعادة فتح':'تمت',()=>commit(ts=>ts.map(t=>t.id===task.id?{...t,done:!task.done}:t)));
        const remove=A.action('احذف',()=>{if(!busy&&confirm('تحذف المهمة دي من قائمة متابعة الشغل؟'))commit(ts=>ts.filter(t=>t.id!==task.id));});
        done.disabled=remove.disabled=busy;actions.append(done,remove);
      }
    }
    form.onsubmit=async e=>{e.preventDefault();const title=input.value.trim();if(!title||busy)return;
      const task={id:crypto.randomUUID(),title,high:priority.value==='high',done:false};
      if(await commit(ts=>[task,...ts]))input.value='';
    };render();
    (async()=>{
      try{const data=decode(await fb.getDoc(ref));if(!current())return;rows=data;loaded=true;status.textContent='';}
      catch{if(current())status.textContent='البيانات المحفوظة للمهام غير متاحة. لم نعرض قائمة فاضية بدلها.';}
      finally{busy=false;if(current())render();}
    })();
  });
})(window);
