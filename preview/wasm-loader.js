/* محرّك قراءة الباك أب: Go wasm، بيشتغل على الجهاز وبس */
window.HSBI_PARSE_READY=(function(){
  function waitGlobals(){
    return new Promise(function(res,rej){
      var t=0, iv=setInterval(function(){
        if(typeof window.probeHeader==="function"){clearInterval(iv);res(true);}
        else if((t+=100)>90000){clearInterval(iv);rej(new Error("timeout"));}
      },100);
    });
  }
  try{
    if(typeof Go!=="function") return Promise.reject(new Error("wasm_exec.js مش محمّل"));
    var go=new Go();
    var start=function(){
      return fetch("parse.wasm").then(function(r){return r.arrayBuffer();})
        .then(function(b){return WebAssembly.instantiate(b,go.importObject);})
        .then(function(r){ go.run(r.instance); return waitGlobals(); });
    };
    if(WebAssembly.instantiateStreaming){
      return WebAssembly.instantiateStreaming(fetch("parse.wasm"),go.importObject)
        .then(function(r){ go.run(r.instance); return waitGlobals(); })
        .catch(start);
    }
    return start();
  }catch(e){ return Promise.reject(e); }
})();
