/* تفقيط الجنيه المصري والقرش. القيم ليست ناتج أي نموذج خارجي. */
(function(root){
  'use strict';
  const ONES=['','واحد','اثنان','ثلاثة','أربعة','خمسة','ستة','سبعة','ثمانية','تسعة'];
  const TEENS=['عشرة','أحد عشر','اثنا عشر','ثلاثة عشر','أربعة عشر','خمسة عشر','ستة عشر','سبعة عشر','ثمانية عشر','تسعة عشر'];
  const TENS=['','','عشرون','ثلاثون','أربعون','خمسون','ستون','سبعون','ثمانون','تسعون'];
  const HUNDREDS=['','مائة','مائتان','ثلاثمائة','أربعمائة','خمسمائة','ستمائة','سبعمائة','ثمانمائة','تسعمائة'];
  const SCALES=[null,['ألف','ألفان','آلاف','ألفًا'],['مليون','مليونان','ملايين','مليونًا'],['مليار','ملياران','مليارات','مليارًا']];
  const EGP=['جنيه مصري','جنيهان مصريان','جنيهات مصرية','جنيهًا مصريًا'];
  const CENT=['قرش','قرشان','قروش','قرشًا'];
  const and=a=>a.filter(Boolean).join(' و');
  function small(n){
    const h=Math.floor(n/100), r=n%100;
    if(r<10)return and([HUNDREDS[h],ONES[r]]);
    if(r<20)return and([HUNDREDS[h],TEENS[r-10]]);
    return and([HUNDREDS[h],and([ONES[r%10],TENS[Math.floor(r/10)]])]);
  }
  function integer(n){
    if(n===0)return 'صفر';
    const parts=[];
    for(let scale=0;n>0;scale++,n=Math.floor(n/1000)){
      const v=n%1000;
      if(!v)continue;
      if(!scale)parts.unshift(small(v));
      else{
        const [one,two,plural,acc]=SCALES[scale], tail=v%100;
        parts.unshift(v===1?one:v===2?two:tail===1?and([small(v-1),one+' واحد']):tail===2?and([small(v-2),two]):small(v)+' '+(!tail?one:tail<=10?plural:acc));
      }
    }
    return and(parts);
  }
  function unit(n,labels){
    if(n===0)return 'صفر '+labels[0];
    if(n===1)return labels[0]+' واحد';
    if(n===2)return labels[1];
    const tail=n%100;
    if(tail===1||tail===2)return and([integer(n-tail),tail===1?labels[0]+' واحد':labels[1]]);
    return integer(n)+' '+(!tail?labels[0]:tail<=10?labels[2]:labels[3]);
  }
  function egp(amount){
    if((typeof amount!=='number'&&typeof amount!=='string')||String(amount).trim()==='')return '';
    const n=Number(amount);
    if(!Number.isFinite(n)||Math.abs(n)>=1e12)return '';
    const a=Math.abs(n), text=String(a);
    let pounds=Math.trunc(a), q=0;
    if(text.includes('.')){
      const f=text.split('.')[1].padEnd(3,'0');q=Number(f.slice(0,2))+(Number(f[2])>=5?1:0);
      if(q===100){pounds++;q=0;}
    }
    if(pounds>=1e12)return '';
    let out;
    if(pounds===0&&q>0)out=unit(q,CENT);
    else out=and([unit(pounds,EGP),q&&unit(q,CENT)]);
    return ((n<0&&(pounds||q))?'سالب ':'')+out+' فقط لا غير';
  }
  root.HSBI_TAFQEET={egp};
})(typeof window==='undefined'?module.exports:window);
