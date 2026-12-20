/* إعدادات Chart.js مرة واحدة لكل الرسوم: عربي RTL، خط التطبيق، أرقام لاتينية.
   قاعدة مستفادة بالطريقة الصعبة: عيّن خصائص، وما تستبدلش كائنات الإعدادات.
   Chart.defaults.animation = {duration:0} بيمسح الرسم كله، و
   Chart.defaults.resizeDelay = 100 بيمسحه كمان — من غير أي خطأ في الكونسول،
   الكانفس بيفضل فاضي والمستخدم شايف تحميل بطيء. عيّن خاصية جوه الكائن بس:
   Chart.defaults.animation.duration = 0. وفي test_charts بيمسك الحالة دي. */
(function(){
  if(typeof Chart==="undefined") return;
  var F='"IBM Plex Sans Arabic",Cairo,system-ui,Tahoma,sans-serif';
  Chart.defaults.font.family=F;
  Chart.defaults.font.size=12;
  Chart.defaults.locale="ar-EG-u-nu-latn";
  Chart.defaults.plugins.legend.rtl=true;
  Chart.defaults.plugins.legend.textDirection="rtl";
  Chart.defaults.plugins.tooltip.rtl=true;
  Chart.defaults.plugins.tooltip.textDirection="rtl";
  Chart.defaults.plugins.tooltip.locale="ar-EG-u-nu-latn";
  Chart.defaults.animation.duration=0;      /* خاصية، مش استبدال الكائن */
  /* أرقام المحور بالعربي المختصر: مليون وألف، بدل 4,000,000 على كل علامة. */
  /* الكانفس بيرسم باتجاه RTL، فالسطر «4 مليون» كان بيطلع «مليون 4». علامة
     LTR حوالين النص بتخلّي الرقم على الشمال والكلمة على اليمين، زي أي رقم عربي. */
  function ltr(t){return '\u202A'+t+'\u202C';}
  function shortNum(v){
    const n=Math.abs(v);
    if(n>=1e6){const x=v/1e6;return ltr((Math.abs(x)>=10?Math.round(x):Math.round(x*10)/10).toString().replace(/\.0$/,'')+' مليون');}
    if(n>=1e4){const x=v/1e3;return ltr((Math.abs(x)>=100?Math.round(x):Math.round(x*10)/10).toString().replace(/\.0$/,'')+' ألف');}
    return ltr(Math.round(v).toLocaleString('en-US'));
  }
  window.HSBI_SHORT_NUM=shortNum;
  /* المحاور الرقمية بتتولد بعد الإعداد ده، فالتقصير بيتحط على الافتراضي مش على
     كل رسمة وقت التلوين. */
  const tickShort=function(v){return typeof v==='number'?shortNum(v):v;};
  for(const kind of ['linear','logarithmic']){
    const sc=Chart.defaults.scales&&Chart.defaults.scales[kind];
    if(sc&&sc.ticks&&!sc.ticks.callback)sc.ticks.callback=tickShort;
  }

  /* قيمة فوق كل عمود، بخط التطبيق. بتظهر لما الأعمدة قليلة والمساحة تسمح،
     وبتختفي لوحدها على الشاشات الضيقة أو لو الأعمدة كتير. */
  const valueLabels={
    id:'hsbiValueLabels',
    afterDatasetsDraw(chart){
      const labels=chart.data.labels||[];
      const width=(chart.canvas&&chart.canvas.clientWidth)||0;
      if(labels.length>6||width<320)return;
      const ctx=chart.ctx, dark=document.documentElement.dataset.theme==='dark';
      ctx.save();
      ctx.font='600 11px "IBM Plex Sans Arabic",Cairo,system-ui,Tahoma,sans-serif';
      ctx.textAlign='center';ctx.textBaseline='bottom';
      ctx.fillStyle=dark?'#c6d6df':'#41627c';
      for(const ds of chart.data.datasets){
        const meta=chart.getDatasetMeta(chart.data.datasets.indexOf(ds));
        (meta.data||[]).forEach((el,i)=>{
          const v=ds.data[i];
          if(typeof v!=='number'||!Number.isFinite(v))return;
          const y=el.y-(v>=0?6:14);
          ctx.fillText(shortNum(v),el.x,y);
        });
      }
      ctx.restore();
    }
  };
  Chart.register(valueLabels);
  Chart.defaults.plugins.hsbiValueLabels=true;
  function recolor(){
    const dark=document.documentElement.dataset.theme==='dark';
    Chart.defaults.color=dark?'#c6d6df':'#5b7085';
    for(const chart of Object.values(Chart.instances||{})){
      for(const s of Object.values(chart.options.scales||{})){
        if(s.ticks){s.ticks.color=dark?'#c6d6df':'#5b7085';if(!s.ticks.callback)s.ticks.callback=tickShort;}
        if(s.grid)s.grid.color=dark?'#35505e':'#dcebf4';
      }
      for(const d of chart.data.datasets||[]){
        if(d.borderColor==='#0f3d5c'||d.borderColor==='#a0cfff')d.borderColor=dark?'#a0cfff':'#0f3d5c';
        if(d.backgroundColor==='#0f3d5c'||d.backgroundColor==='#8fc5f0')d.backgroundColor=dark?'#8fc5f0':'#0f3d5c';
        if(d.backgroundColor==='rgba(15,61,92,.10)'||d.backgroundColor==='rgba(160,207,255,.16)')d.backgroundColor=dark?'rgba(160,207,255,.16)':'rgba(15,61,92,.10)';
      }
      if(chart.canvas.offsetParent)chart.update('none');
    }
  }
  window.HSBI_STYLE_CHARTS=recolor;addEventListener('hsbi-theme',recolor);recolor();
})();
