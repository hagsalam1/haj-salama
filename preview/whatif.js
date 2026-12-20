/* In-memory arithmetic only. No scenario modifies a balance, price or forecast. */
(function(root){
  'use strict';
  function project(base,change,min,max){
    if(base==null||change==null||String(change).trim()===''||!Number.isFinite(Number(base))||!Number.isFinite(Number(change))||Number(change)<min||Number(change)>max)return null;
    return Number(base)*Number(change)/100;
  }
  root.HSBI_WHATIF={project};
  if(!root.HSBI_AREAS)return;
  root.HSBI_AREAS.add('whatif','ماذا لو؟','محاكاة حسابية فقط. لا تحفظ المدخلات ولا تعدل النسخة، ومش توقع أو أمر دفع.',function(target,D,A){
    const m=D.meta||{}, s=root.HSBI_COMPARE.summarize(D,m.period_from,m.period_to), age=root.ageBandsData(), F=root.HSBI_REPORT.fmt;
    function form(label,source,base,min,max,body){
      const b=A.block(target,label,source);if(base==null){A.warn(b,'أساس الحساب غير متاح في النسخة.');return;}
      const f=A.node('form',null,'report-filters'), l=A.node('label','النسبة المئوية'), x=A.node('input');x.type='number';x.min=min;x.max=max;x.step='.1';x.required=true;l.append(x);
      const run=A.node('button','احسب','btn primary');run.type='submit';const reset=A.node('button','امسح المحاكاة','btn ghost');reset.type='reset';
      const status=A.node('p');status.setAttribute('aria-live','polite');f.append(l,run,reset);b.append(f,status);
      f.onsubmit=e=>{e.preventDefault();const n=project(base,x.value,min,max);status.textContent=n==null?'اكتب نسبة في الحدود المعروضة.':body(n);};
      f.onreset=()=>{status.textContent='';};
    }
    form('ماذا لو اتغير صافي البيع؟','صافي البيع في النسخة: '+F(s&&s.sales,'money')+' من فواتير الفترة بعد استبعاد المرتجعات. النسبة من سالب 100 إلى 100.',s&&s.sales,-100,100,n=>'الفرق النظري '+F(n,'money')+'، وصافي البيع بعد التغيير '+F(s.sales+n,'money')+'. مش توقع ربح.');
    form('ماذا لو اتحصلت نسبة من الأرصدة؟','الأرصدة الموجبة المسجلة: '+F(age.balances?age.total:null,'money')+' من customers.balance. النسبة من صفر إلى 100.',age.balances?age.total:null,0,100,n=>'المبلغ النظري '+F(n,'money')+'، والرصيد النظري الباقي '+F(age.total-n,'money')+'. مش وعد بالتحصيل.');
  });
})(typeof window==='undefined'?module.exports:window);
