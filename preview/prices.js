/* Observed sale-price ranges by item and day, not a like-for-like change in list price. */
(function(root){
  'use strict';
  function observe(D){
    const m=D.meta||{}, by=new Map();
    for(const v of D.invoices||[]){
      if(v.kind!=='sale'||!v.date||v.date<m.period_from||v.date>m.period_to)continue;
      for(const l of v.lines||[]){
        if(l.item_code==null||l.item_code===''||l.price==null||!(Number(l.price)>0))continue;
        const key=String(l.item_code), o=by.get(key)||{code:key,name:l.item_name||key,days:new Map(),value:0,missing:0,lines:0};
        const d=o.days.get(v.date)||{low:Infinity,high:-Infinity};
        d.low=Math.min(d.low,Number(l.price));d.high=Math.max(d.high,Number(l.price));o.days.set(v.date,d);
        if(l.line_total!=null&&l.line_total!==''&&Number.isFinite(Number(l.line_total)))o.value+=Number(l.line_total);else o.missing++;
        o.lines++;by.set(key,o);
      }
    }
    return [...by.values()].map(o=>{const dates=[...o.days.keys()].sort();return {code:o.code,name:o.name,first:dates[0],last:dates.at(-1),early:o.days.get(dates[0]),late:o.days.get(dates.at(-1)),observations:o.lines,days:dates.length,value:o.missing?null:o.value};});
  }
  function searchLinks(name,unit,quality){
    const query=[name,unit,quality,'مصر'].map(x=>String(x||'').trim()).filter(Boolean).join(' '),q=encodeURIComponent(query);
    return {query,links:[['Google Shopping','https://www.google.com/search?tbm=shop&q='+q],['Jumia Egypt','https://www.jumia.com.eg/catalog/?q='+q],['Noon Egypt','https://www.noon.com/egypt-en/search/?q='+q],['Amazon Egypt','https://www.amazon.eg/s?k='+q]]};
  }
  root.HSBI_PRICES={observe,searchLinks};
  if(!root.HSBI_AREAS)return;
  root.HSBI_AREAS.add('prices','الأسعار وحركة الأصناف','مشاهدات من فواتير البيع. وحدات التعبئة قد تختلف، فالسعر المسجل مش بالضرورة سعر قائمة ثابت.',function(target,D,A){
    const r=observe(D), p=A.block(target,'أسعار مُسجلة في أول وآخر يوم بيع','بيع فقط، بدون المرتجعات. لو فيه أكثر من سعر في نفس اليوم بنعرض النطاق، مش بنختار سعر واحد.');
    const fmt=root.HSBI_REPORT.fmt;
    const range=d=>d.low===d.high?fmt(d.low,'money'):'من '+fmt(d.low,'money')+' إلى '+fmt(d.high,'money');
    /* A price that multiplies between the first and last sale is usually a unit
       change (kilo vs piece), and he should see that before he trusts the column. */
    const jumped=r.filter(x=>x.early&&x.late&&x.early.low>0&&x.late.low>0&&(x.late.low>=x.early.high*2||x.early.low>=x.late.high*2));
    if(jumped.length){
      const top=jumped.slice().sort((a,b)=>(b.value??0)-(a.value??0)).slice(0,5).map(x=>x.name);
      p.append(A.node('p',jumped.length+' صنف السعر المسجّل بتاعهم اتغير أكتر من الضعف بين أول وآخر يوم بيع — غالبًا تغيير وحدة (كيلو/قطعة) مش زيادة سعر. أولهم: '+top.join(' · ')+'.','hint'));
    }
    A.table(p,A.model(D,'سجل أسعار البيع الملاحظة',[['الصنف'],['أول يوم بيع','date'],['نطاق السعر'],['آخر يوم بيع','date'],['نطاق السعر'],['أيام مشهودة','number']],r.sort((a,b)=>(b.value??-Infinity)-(a.value??-Infinity)).map(x=>[x.name,x.first,range(x.early),x.last,range(x.late),x.days]),{notes:['المصدر: invoices.date وinvoices.lines.price. النطاقات ليست مقارنة بين وحدات متطابقة.']}));
    const m=A.block(target,'حركة البيع بالقيمة','الترتيب بقيمة سطور البيع، مش بالكميات، لأن وحدات الأصناف مختلفة. الأصناف اللي ما اتحركتش موجودة في قسم الراكد بالمخزون.');
    A.table(m,A.model(D,'حركة الأصناف حسب قيمة البيع',[['الصنف'],['قيمة سطور البيع','money'],['عدد السطور','number']],r.map(x=>[x.name,x.value,x.observations]),{notes:['المصدر: قيمة سطر الفاتورة. الصفوف هنا تخص أصناف لها سعر بيع مسجل وصالح.']}));
    const purchase=A.block(target,'مقارنة أسعار الشراء بين الموردين');A.warn(purchase,'المشتريات وربطها بالمورد والوحدة مش موجودين في البيانات المستخرجة الحالية. تكلفة البيع المسجلة مش بديل عن فاتورة شراء.');
    const market=A.block(target,'البحث عن بدائل بنفس المواصفات في السوق','بحث خارجي مباشر. المنصة لا تسحب سعرًا لحظيًا ولا تؤكد الجودة أو توافر المخزون؛ افتح النتائج وقارن العبوة والوزن والمنشأ والصلاحية والشحن قبل اعتماد أي بديل.');
    const form=A.node('form',null,'report-filters'), itemSelect=A.node('select'), quality=A.node('input'), unit=A.node('input'), ceiling=A.node('input'), links=A.node('div');
    itemSelect.required=true;itemSelect.setAttribute('aria-label','الصنف المطلوب');
    const blank=A.node('option','اختار الصنف');blank.value='';itemSelect.append(blank);
    const items=(D.items||[]).slice().sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'ar'));
    items.forEach(it=>{const o=A.node('option',(it.name||it.code||'صنف بدون اسم')+' · '+(it.code||''));o.value=String(it.code);itemSelect.append(o);});
    const preferred=items.find(it=>/فيروز/.test(String(it.name||''))&&/جبن/.test(String(it.name||'')));
    if(preferred){itemSelect.value=String(preferred.code);quality.value='نفس الجودة';if(/1\s*(?:ك|كيلو)/.test(String(preferred.name||'')))unit.value='1 كيلو';}
    quality.type='text';quality.maxLength=100;quality.placeholder='الجودة أو النوع المطلوب (اختياري)';quality.setAttribute('aria-label','الجودة المطلوبة');
    unit.type='text';unit.maxLength=60;unit.placeholder='الوزن / العبوة (مثال: 1 كيلو)';unit.setAttribute('aria-label','الوزن أو العبوة');
    ceiling.type='number';ceiling.min='0';ceiling.step='0.01';ceiling.placeholder='أقصى سعر مستهدف بالجنيه (اختياري)';ceiling.setAttribute('aria-label','أقصى سعر مستهدف بالجنيه');
    itemSelect.onchange=()=>{const chosen=items.find(x=>String(x.code)===itemSelect.value);if(!chosen)return;const nm=String(chosen.name||'');unit.value=/1\s*(?:ك|كيلو)/.test(nm)?'1 كيلو':(/200/.test(nm)?'200 جرام':'');if(!quality.value)quality.value='نفس الجودة';};
    const label=(txt,input)=>{const l=A.node('label',txt);l.append(input);form.append(l);};
    label('الصنف من بياناتك',itemSelect);label('الجودة أو المواصفة',quality);label('الوزن / العبوة',unit);label('السعر المستهدف بالجنيه',ceiling);
    const submit=A.node('button','ابحث عن بدائل','btn primary');submit.type='submit';form.append(submit);market.append(form,links);
    form.onsubmit=e=>{
      e.preventDefault();links.replaceChildren();
      const it=items.find(x=>String(x.code)===itemSelect.value);if(!it){A.warn(links,'اختار صنفًا أولًا.');return;}
      const search=searchLinks(it.name||it.code,unit.value,quality.value), query=search.query, urls=search.links;
      const title=A.node('p','نتائج بحث عن: '+query,'hint');links.append(title);
      const targetPrice=ceiling.value.trim();if(targetPrice)links.append(A.node('p','السقف السعري الذي أدخلته: '+Number(targetPrice).toLocaleString('en-US',{maximumFractionDigits:2})+' جنيه. قارن السعر النهائي بعد الشحن والضرائب.','hint'));
      const row=A.node('div',null,'toolbar');urls.forEach(([name,url])=>{const a=A.node('a',name,'btn ghost');a.href=url;a.target='_blank';a.rel='noopener noreferrer';row.append(a);});links.append(row);
      const hist=r.find(x=>String(x.code)===String(it.code));
      if(hist&&hist.late)links.append(A.node('p','آخر سعر بيع مسجل في فواتيرك: '+range(hist.late)+'، بتاريخ '+fmt(hist.last,'date')+'. ده سعر بيع تاريخي من بياناتك، مش سعر شراء أو سعر سوق حالي.','hint'));
      links.append(A.node('p','قبل اختيار البديل: طابق الوزن الصافي، نوع المنتج، بلد المنشأ، العلامة التجارية، شروط التخزين، تاريخ الصلاحية، وسعر الكرتونة مقابل سعر الوحدة.','note warn'));
    };
  });
})(typeof window==='undefined'?module.exports:window);
