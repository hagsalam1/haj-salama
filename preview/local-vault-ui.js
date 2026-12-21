(function(root){
  'use strict';
  const $=id=>document.getElementById(id), form=$('localVaultForm');
  if(!form||!root.HSBI_LOCAL)return;
  const fx=root.HSBI_LOCAL;
  function note(s){$('localVaultStatus').textContent=s;}
  async function draw(){
    $('saveLocalCopy').disabled=!root.HSBI_HAS_DATA||!['local-file','encrypted-local'].includes(root.HSBI_GET_DATA()._source);
    try{
      const info=await fx.info();
      $('restoreLocalCopy').disabled=!info;$('deleteLocalCopy').disabled=!info;
      const st=$('localVaultInfo');
      if(st){
        if(!info)st.textContent='';
        else{
          const d=info.savedAt?new Date(info.savedAt):null;
          const till=info.periodTo?new Date(info.periodTo+'T00:00:00Z'):null;
          const tillText=till&&!isNaN(till)?till.toLocaleDateString('ar-EG-u-nu-latn',{day:'numeric',month:'long',year:'numeric'}):'';
          st.textContent='فيه نسخة على الجهاز'+(d&&!isNaN(d)?' من '+d.toLocaleDateString('ar-EG-u-nu-latn',{day:'numeric',month:'long',year:'numeric'}):'')+(tillText?'، لبيانات حتى '+tillText:'')+' · '+Math.round(info.bytes/1048576*10)/10+' ميجا مشفرة.';
        }
      }
    }
    catch{$('restoreLocalCopy').disabled=true;$('deleteLocalCopy').disabled=true;}
  }
  form.onsubmit=e=>e.preventDefault();
  function pass(){const a=$('localVaultPass'), value=a.value; a.value='';return value;}
  function busy(on){for(const b of form.querySelectorAll('button'))b.disabled=on;}
  $('saveLocalCopy').onclick=async()=>{
    const D=root.HSBI_GET_DATA();if(!root.HSBI_HAS_DATA||!['local-file','encrypted-local'].includes(D._source))return;
    if(!form.reportValidity())return;
    const p=pass();busy(true);note('بنشفر النسخة ونتأكد منها…');
    try{
      if(await fx.exists()&&!confirm('فيه نسخة مشفرة محفوظة على الجهاز. تحفظ الجديدة مكانها؟ النسخة القديمة هتتمسح.')){note('النسخة القديمة ما اتغيرتش.');return;}
      const size=await fx.save(D,p);note('اتحفظت نسخة مشفرة على المتصفح ده ('+Math.round(size/1024).toLocaleString('en-US')+' كيلوبايت).');
    }catch{note('النسخة لم تحفظ. راجع عبارة السر ومساحة التخزين وحاول تاني.');}
    finally{busy(false);draw();}
  };
  $('restoreLocalCopy').onclick=async()=>{
    if(!form.reportValidity())return;const p=pass();busy(true);note('بنفتح النسخة المشفرة…');
    try{const D=await fx.restore(p);root.HSBI_USE_DATA(D,'encrypted-local');note('تم فتح النسخة المشفرة على الجهاز.');}
    catch(e){note(e.message||'النسخة لم تُفتح.');}
    finally{busy(false);draw();}
  };
  $('deleteLocalCopy').onclick=async()=>{
    if(!confirm('تمسح النسخة المشفرة من المتصفح ده؟ مش هينفع ترجعها بعد كده، والنسخ المحفوظة على المنصة مش هتتغير.'))return;
    busy(true);try{await fx.remove();note('اتمسحت النسخة من التخزين المحلي.');}catch{note('النسخة لم تُمسح. حاول تاني.');}finally{busy(false);draw();}
  };
  root.HSBI_VAULT_REFRESH=draw;
  addEventListener('hsbi-local-data',draw);draw();
})(window);
