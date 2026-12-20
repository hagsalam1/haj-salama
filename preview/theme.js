/* Only the appearance setting is saved; there are no accounting records here. */
(function(){
  'use strict';
  const root=document.documentElement, setting='hsbi-appearance-v1', media=matchMedia('(prefers-color-scheme: dark)');
  function saved(){try{return localStorage.getItem(setting);}catch{return null;}}
  let choice=saved();if(choice!=='dark'&&choice!=='light')choice=null;
  function apply(){
    const dark=(choice||(media.matches?'dark':'light'))==='dark';
    root.dataset.theme=dark?'dark':'light';
    document.querySelectorAll('[data-theme-switch]').forEach(btn=>{
      btn.setAttribute('aria-pressed',String(dark));
      btn.setAttribute('aria-label',dark?'تفعيل الوضع النهاري':'تفعيل الوضع الليلي');
      btn.textContent=dark?'الوضع النهاري':'الوضع الليلي';
    });
    dispatchEvent(new CustomEvent('hsbi-theme',{detail:{dark}}));
  }
  function toggle(){choice=root.dataset.theme==='dark'?'light':'dark';try{localStorage.setItem(setting,choice);}catch{}apply();}
  apply();media.addEventListener('change',()=>{if(!choice)apply();});
  document.addEventListener('DOMContentLoaded',()=>{
    document.querySelectorAll('[data-theme-switch]').forEach(btn=>btn.onclick=toggle);apply();
  });
})();
