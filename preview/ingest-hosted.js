(function(root){
  'use strict';
  root.HSBI_INGEST=async function(file,onProgress){
    let worker;
    try{worker=new Worker('./ingest-worker.js');}
    catch{throw Error('محرّك القراءة مش متاح في المتصفح ده. جرّب Chrome أو Edge حديث.');}
    let seq=0, stopped=false;const pending=new Map();
    function stop(error){
      if(stopped)return;stopped=true;worker.terminate();
      for(const request of pending.values()){clearTimeout(request.timer);request.reject(error||Error('قراءة الملف انتهت.'));}
      pending.clear();
    }
    worker.onmessage=function(event){
      const {id,error,value,progress}=event.data||{}, p=pending.get(id);if(!p)return;
      if(progress){onProgress?.(progress.step,progress.done,progress.total);return;}
      clearTimeout(p.timer);pending.delete(id);
      if(error){const e=Error(error.message);e.code=error.code;p.reject(e);}else p.resolve(value);
    };
    worker.onerror=()=>stop(Error('محرّك القراءة توقف. جرّب ملف صحيح ومتصفح حديث.'));
    worker.onmessageerror=()=>stop(Error('النسخة المقروءة مش كاملة. اختار الملف مرة تانية.'));
    function call(operation,params,timeout){
      return new Promise((resolve,reject)=>{
        if(stopped){reject(Error('قراءة الملف انتهت.'));return;}
        const id=++seq, timer=setTimeout(()=>stop(Error('محرّك القراءة ما ردش. اقفل الصفحات التانية وحاول مرة تانية.')),timeout);
        pending.set(id,{resolve,reject,timer});worker.postMessage(Object.assign({id,operation},params));
      });
    }
    try{
      const info=await call('open',{file},180000);
      return Object.assign(info,{rows:(from,to)=>call('rows',{from,to},60000),dispose:()=>stop()});
    }catch(e){stop(e);throw e;}
  };
})(window);
