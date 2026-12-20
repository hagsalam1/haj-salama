/* A fresh WASM runtime per .bak. It never contacts the data backend. */
'use strict';
self.window=self;
importScripts('wasm_exec.js','driver.js','wasm-loader.js');
let opened=null;
self.onmessage=async function(event){
  const {id,operation,file,from,to}=event.data||{};
  try{
    if(operation==='open'){
      if(opened)throw Error('اختار ملف واحد في كل مرة.');
      await self.HSBI_PARSE_READY;
      opened=await self.parseBackup(file,{gcPercent:10,onProgress:(step,done,total)=>self.postMessage({id,progress:{step,done,total}})});
      const names=new Set();
      for(const batch of opened.batches(500))for(const row of batch)names.add(row.c);
      self.postMessage({id,value:{documentCount:opened.documentCount,summary:opened.summary,tables:Array.from(names),sourceTables:opened.tableCatalog||[]}});
      return;
    }
    if(operation==='rows'&&opened&&Number.isInteger(from)&&Number.isInteger(to)&&from>=0&&to>=from&&to-from<=500&&to<=opened.documentCount){
      self.postMessage({id,value:opened.documents(from,to)});
      return;
    }
    throw Error('البيانات المطلوبة من الملف غير متاحة.');
  }catch(e){self.postMessage({id,error:{message:e?.message||'تعذر قراءة الباك أب.',code:e?.code||'hsbi/parser-failed'}});}
};
