/* Arabic names as he types them: أ إ آ ى ة ه and tashkeel are folded, spaces and
   tatweel collapse. Two customers whose names fold to the same key are flagged,
   never merged: they may be different people. */
(function(root){
  'use strict';
  const DIACRITICS=/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g;
  function norm(x){
    return String(x==null?'':x)
      .replace(DIACRITICS,'')
      .replace(/\u0640/g,'')
      .replace(/[\u0623\u0625\u0622\u0671]/g,'\u0627')
      .replace(/\u0649/g,'\u064A')
      .replace(/\u0629/g,'\u0647')
      .replace(/[\u0624]/g,'\u0648')
      .replace(/[^\p{L}\p{N}]+/gu,' ')
      .trim().replace(/\s+/g,' ').toLowerCase();
  }
  function digits(x){return String(x==null?'':x).replace(/[^\d]/g,'');}
  function match(query,text,phone){
    const q=norm(query);if(!q)return true;
    if(norm(text).includes(q))return true;
    const d=digits(query);return !!d&&digits(phone).includes(d);
  }
  /* key → codes sharing that folded name, only for keys with more than one code */
  function duplicates(customers){
    const by=new Map();
    for(const c of customers||[]){const k=norm(c.name);if(!k)continue;(by.get(k)||by.set(k,[]).get(k)).push(String(c.code));}
    const out=new Map();
    for(const [k,codes] of by)if(codes.length>1)for(const code of codes)out.set(code,{key:k,codes});
    return out;
  }
  root.HSBI_NAMES={norm,digits,match,duplicates};
})(typeof window==='undefined'?module.exports:window);
