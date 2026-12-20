(function(){
  'use strict';
  // Never place a development data fixture behind a service worker.
  if(window.HSBI_BUILD!=='deploy'||!('serviceWorker' in navigator))return;
  const install=document.getElementById('installApp'), status=document.getElementById('offlineBanner');
  let pending=null;
  function network(){status.hidden=navigator.onLine;}
  network();addEventListener('online',network);addEventListener('offline',network);
  addEventListener('beforeinstallprompt',e=>{e.preventDefault();pending=e;install.classList.remove('hide');});
  addEventListener('appinstalled',()=>{pending=null;install.classList.add('hide');});
  install.onclick=async()=>{
    const offer=pending;pending=null;install.classList.add('hide');
    if(offer)try{await offer.prompt();}catch{}
  };
  navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).catch(()=>{});
})();
