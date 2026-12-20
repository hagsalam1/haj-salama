/* Ranked triage over the user's own figures. Rules, not predictions: every line
   carries the number it came from, and the app states what it cannot know. */
(function(root){
  'use strict';
  const MAX=3;
  function money(x){return root.HSBI_REPORT?root.HSBI_REPORT.fmt(x,'money'):String(x);}
  function date(x){return root.HSBI_REPORT?root.HSBI_REPORT.date(x):String(x||'');}
  function candidates(D,age){
    const out=[];
    if(age&&age.hasEnd){
      for(const r of age.rows){
        if(r.balance==null||!(r.balance>0))continue;
        if(r.days===null){
          out.push({kind:'no-date',title:'رصيد بلا تاريخ حركة يحدد عمره',name:r.name,code:r.code,
            money:r.balance,urgency:0,evidence:'رصيد '+money(r.balance)+' · مفيش تاريخ حركة أو شراء صالح',
            fields:'openings.amount + invoices.debtor − invoices.creditor − payments.amount؛ movements.date؛ payments.date'});
          continue;
        }
        if(r.days>90)out.push({kind:'old-debt',title:'رصيد بقاله '+Math.round(r.days)+' يوم بلا حركة',name:r.name,code:r.code,
          money:r.balance,urgency:Math.min(Number(r.days),365),
          evidence:'رصيد '+money(r.balance)+' · آخر حركة '+date(r.last)+' ('+Math.round(r.days)+' يوم)',
          fields:'رصيد محسوب؛ آخر حركة من movements.date أو payments.date أو customers.last_purchase'});
      }
    }
    const sh=D.inventory&&D.inventory.shortages;
    if(sh&&sh.available!==false){
      const rows=(sh.rows||[]).filter(r=>r.qty!=null&&r.limit!=null&&Number(r.limit)>Number(r.qty));
      for(const r of rows){
        const gap=Number(r.limit)-Number(r.qty);
        out.push({kind:'stock',title:'صنف تحت الحد الأدنى',name:r.name,code:r.code,money:null,urgency:0,
          evidence:'الرصيد '+r.qty+' والحد الأدنى '+r.limit+' · النقص '+gap,
          fields:'inventory.shortages: items.qty مقابل الحد الأدنى المسجّل'});
      }
    }
    return out;
  }
  function rank(list){
    /* money at stake first, then how long it has been sitting. Stock has no
       money figure, so it never outranks a debt with a real amount. */
    return list.slice().sort(function(a,b){
      const am=a.money==null?-1:a.money, bm=b.money==null?-1:b.money;
      if(am!==bm)return bm-am;
      if(a.urgency!==b.urgency)return b.urgency-a.urgency;
      return String(a.code).localeCompare(String(b.code),'en',{numeric:true});
    });
  }
  function recommend(D,age){
    const all=rank(candidates(D,age));
    return {list:all.slice(0,MAX),total:all.length,age:age};
  }
  root.HSBI_DECISION={recommend,candidates,rank};
  if(!root.HSBI_AREAS)return;
  root.HSBI_AREAS.add('decision','أفضل قرار','مرتّب بالمبلغ اللي على المحك وبمدة بقائه، من أرقام النسخة نفسها. مش توقع نتيجة ولا تنفيذ تلقائي.',function(target,D,A){
    const r=recommend(D,root.ageBandsData()), fmt=root.HSBI_REPORT.fmt;
    if(!r.list.length){A.warn(target,'مفيش قاعدة من القواعد المتاحة طلعت قرار للأرقام دي. مفيش توصية مصطنعة.');return;}
    const known=r.list.filter(x=>x.money!=null).reduce((n,x)=>n+x.money,0);
    const head=A.block(target,'الترتيب',r.total>r.list.length
      ? 'أعلى '+r.list.length+' من '+r.total+' حالة. الترتيب بالمبلغ اللي على المحك، وبعده مدة بقاء الرصيد بلا حركة.'
      : r.total+' حالة، وكلها معروضة. الترتيب بالمبلغ اللي على المحك، وبعده مدة بقاء الرصيد بلا حركة.');
    if(known>0)head.append(A.node('p','إجمالي المبالغ في الترتيب: '+fmt(known,'money')+'.','hint'));
    r.list.forEach(function(x,i){
      const b=A.block(target,(i+1)+'. '+x.title+(x.name?' — '+x.name:''));
      b.append(A.node('p',x.evidence));
      const bar=A.node('div',null,'area-actions');
      if(x.kind==='stock')bar.append(A.action('افتح المخزون',()=>A.open('inventory'),'primary'));
      else bar.append(A.action('افتح كشف العميل',()=>root.openCustomer(x.code),'primary'),A.action('افتح أعمار الديون',()=>A.open('ageing')));
      b.append(bar);
    });
    const unk=A.block(target,'اللي التطبيق مش عارفه');
    unk.append(A.node('p','الأرصدة محسوبة من الملف: رصيد أول المدة + المبيعات − السداد المسجّل. أي سداد مسجّل في البرنامج ومش موجود في الملف يخلّي الرصيد أعلى من الحقيقي، فأي قرار تحصيل مبني عليه لازم يتراجع على كشف العميل قبل التحرك.'));
    if(r.list.some(x=>x.kind==='stock')&&r.list.some(x=>x.money!=null))
      unk.append(A.node('p','تعارض محتمل: شراء الأصناف الناقصة بيفتح فلوس، والتحصيل بيقفلها. التطبيق مش عارف رصيد الخزنة، فمش بيقول أي واحد يبدأ.'));
    unk.append(A.node('p','مفيش هنا توقع لسلوك عميل ولا تقدير ربح. القرارات دي قواعد على أرقام موجودة.','hint'));
  });
})(typeof window==='undefined'?module.exports:window);
