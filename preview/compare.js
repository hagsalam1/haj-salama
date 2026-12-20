/* Compare two within-copy periods without mixing retention or ledger scope. */
(function(root){
  'use strict';
  function summarize(D,from,to){
    const m=D.meta||{};const iso=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
    if(!iso(from)||!iso(to)||from>to||from<m.period_from||to>m.period_to)return null;
    const within=x=>x.date>=from&&x.date<=to;
    const iv=(D.invoices||[]).filter(x=>within(x)&&(x.kind==='sale'||x.kind==='saleback'));
    const pay=(D.payments||[]).filter(within), days=(Date.parse(to+'T00:00:00Z')-Date.parse(from+'T00:00:00Z'))/86400000+1;
    const valid=(x)=>x!=null&&x!==''&&Number.isFinite(Number(x));
    const sales=iv.length&&iv.every(i=>valid(i.total))?iv.reduce((n,i)=>n+(i.kind==='saleback'?-1:1)*Number(i.total),0):null;
    return {from,to,days,count:iv.length,sales,perDay:sales==null?null:sales/days,paid:m.payments_available&&pay.every(p=>valid(p.amount))?pay.reduce((n,p)=>n+Number(p.amount),0):null};
  }
  root.HSBI_COMPARE={summarize};
  if(!root.HSBI_AREAS)return;
  root.HSBI_AREAS.add('compare','مقارنة الفترات','اختار فترتين من النسخة نفسها. كل فترة تظهر بعدد أيامها قبل مقارنة النتائج.',function(target,D,A){
    const m=D.meta||{}, q=A.node('form',null,'report-filters'), output=A.node('div');
    const R=root.HSBI_REPORT;
    function datePicker(label,value){const l=A.node('label',label), n=A.node('input');n.type='date';n.required=true;n.min=m.period_from||'';n.max=m.period_to||'';n.value=value||'';l.append(n);q.append(l);return n;}
    const middle=m.period_to&&m.period_from?new Date((Date.parse(m.period_to)+Date.parse(m.period_from))/2).toISOString().slice(0,10):'';
    const next=middle&&new Date(Date.parse(middle)+86400000).toISOString().slice(0,10);
    const f1=datePicker('الفترة الأولى من',m.period_from), t1=datePicker('إلى',middle), f2=datePicker('الفترة الثانية من',next&&next<=m.period_to?next:m.period_from), t2=datePicker('إلى',m.period_to);
    const b=A.node('button','قارن','btn primary');b.type='submit';q.append(b);target.append(q,output);
    /* The screen opens on the two half-periods already compared. */
    function render(){
      output.replaceChildren();const x=summarize(D,f1.value,t1.value),y=summarize(D,f2.value,t2.value);
      if(!x||!y){A.warn(output,'اختار فترتين بترتيب صحيح داخل الفترة المتاحة.');return;}
      const d=(a,b)=>a==null||b==null?null:b-a;
      const rows=[['عدد أيام التقويم',x.days,y.days,d(x.days,y.days)],['عدد سجلات البيع والمرتجع',x.count,y.count,d(x.count,y.count)],['صافي البيع',x.sales,y.sales,d(x.sales,y.sales)],['صافي البيع لكل يوم تقويمي',x.perDay,y.perDay,d(x.perDay,y.perDay)],['السداد المسجل',x.paid,y.paid,d(x.paid,y.paid)]];
      const note='الأولى من '+R.date(x.from)+' إلى '+R.date(x.to)+'، والثانية من '+R.date(y.from)+' إلى '+R.date(y.to)+'.';
      A.table(output,A.model(D,'مقارنة الفترات',[['البند','text',.4],['الفترة الأولى','number',.2],['الفترة الثانية','number',.2],['الفرق','number',.2]],rows,{filter:note,notes:['مصدر المبيعات invoices.total وinvoices.kind؛ التحصيلات payments.amount؛ الفرق = الثانية ناقص الأولى. المقارنة لكل يوم تقويمي، وليست تنبؤًا.']}));
    }
    q.onsubmit=e=>{e.preventDefault();render();};render();
  });
})(typeof window==='undefined'?module.exports:window);
