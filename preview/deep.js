/* «تحليل أعمق»: قراءة الأرقام مش عرضها. كل سطر بيقول اللي اتغير، ومين حرّكه،
   وإزاي اتحسب، من غير توقع ولا توصية تنفيذية. */
(function(root){
  'use strict';
  const NA='غير متاح';
  const num=x=>typeof x==='number'?x:(typeof x==='string'&&x.trim()!==''&&Number.isFinite(Number(x))?Number(x):null);
  const round=x=>x==null?null:Math.round(x*100)/100;
  const monthOf=d=>/^\d{4}-\d{2}/.test(String(d||''))?String(d).slice(0,7):'';
  const AR=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  const monthLabel=k=>{const p=String(k||'').split('-');const m=Number(p[1]);return (AR[m-1]||k)+' '+p[0];};
  const sign=x=>x>0?'+':'';

  /* ---------- البيع ---------- */
  function byMonth(list){
    const map=new Map();
    for(const v of list||[]){
      if(v.kind!=='sale'&&v.kind!=='saleback')continue;
      const k=monthOf(v.date);if(!k)continue;
      const t=num(v.total);
      const m=map.get(k)||{month:k,net:0,gross:0,returns:0,count:0,missing:0};
      if(t==null){m.missing++;}else{
        if(v.kind==='saleback'){m.net-=t;m.returns+=t;}else{m.net+=t;m.gross+=t;}
        m.count++;
      }
      map.set(k,m);
    }
    return [...map.values()].sort((a,b)=>a.month<b.month?-1:1);
  }
  function lastDayOfMonth(k){
    const [y,m]=String(k).split('-').map(Number);
    return new Date(Date.UTC(y,m,0)).toISOString().slice(0,10);
  }
  function trend(D){
    const rows=byMonth(D.allInvoices||D.invoices||[]);
    if(!rows.length)return {available:false,reason:'مفيش فواتير بتواريخ صالحة في النسخة.'};
    const end=(D.meta||{}).period_to||'';
    const complete=rows.filter(r=>end?end>=lastDayOfMonth(r.month):true);
    const last=complete[complete.length-1]||null, prev=complete[complete.length-2]||null;
    const partial=rows.length&&end&&end<lastDayOfMonth(rows[rows.length-1].month)?rows[rows.length-1]:null;
    const change=last&&prev?round(last.net-prev.net):null;
    const pct=last&&prev&&prev.net?round((last.net-prev.net)/Math.abs(prev.net)*100):null;
    return {available:true,rows,last,prev,change,pct,partial,
      months:rows.length,complete:complete.length};
  }
  /* ---------- المرتجعات ---------- */
  function returns(D){
    const list=D.allInvoices||D.invoices||[];
    let gross=0,ret=0,missing=0;
    for(const v of list){
      if(v.kind!=='sale'&&v.kind!=='saleback')continue;
      const t=num(v.total);if(t==null){missing++;continue;}
      if(v.kind==='saleback')ret+=t;else gross+=t;
    }
    if(!gross&&!ret)return {available:false,reason:'مفيش فواتير بيع أو مرتجع بقيم صالحة.'};
    return {available:true,gross:round(gross),returns:round(ret),share:gross?round(ret/gross*100):null,missing};
  }
  /* ---------- تركيز العملاء ---------- */
  function concentration(D,n){
    const list=D.invoices||[];
    const map=new Map(), names=new Map((D.customers||[]).map(c=>[String(c.code),c]));
    let total=0,missing=0;
    for(const v of list){
      if(v.kind!=='sale'&&v.kind!=='saleback')continue;
      const t=num(v.total);if(t==null){missing++;continue;}
      const c=String(v.customer_code);
      const rec=map.get(c)||{code:c,value:0,count:0};
      rec.value+=(v.kind==='saleback'?-t:t);rec.count++;map.set(c,rec);
      total+=(v.kind==='saleback'?-t:t);
    }
    const rows=[...map.values()].filter(r=>r.value>0).sort((a,b)=>b.value-a.value)
      .map(r=>({code:r.code,name:(names.get(r.code)||{}).name||r.code,value:round(r.value),count:r.count}));
    const top=rows.slice(0,n||10), topSum=round(top.reduce((s,r)=>s+r.value,0));
    const once=rows.filter(r=>r.count===1).length;
    const all=(D.customers||[]).length;
    return {available:!!rows.length,rows,top,topSum,total:round(total),
      share:total>0?round(topSum/total*100):null,once,buyers:rows.length,all,missing};
  }
  /* ---------- فين الفلوس واقفة ---------- */
  function debt(D,n){
    const A=root.HSBI_ACCOUNTS;
    if(!A||!A.totals)return {available:false,reason:'حساب الأرصدة غير محمّل.'};
    const t=A.totals(D);
    const names=new Map((D.customers||[]).map(c=>[String(c.code),c]));
    const rows=[...t.byCode.entries()].filter(([,v])=>v!=null&&v>0)
      .map(([code,v])=>({code,name:(names.get(code)||{}).name||code,balance:round(v),customer:names.get(code)||null}))
      .sort((a,b)=>b.balance-a.balance);
    const top=rows.slice(0,n||10), topSum=round(top.reduce((s,r)=>s+r.balance,0));
    const end=(D.meta||{}).period_to||'';
    const endTs=end?Date.parse(end+'T00:00:00Z'):NaN;
    let stale=0,staleSum=0,noDate=0;
    for(const r of rows){
      const last=r.customer&&r.customer.last_purchase;
      if(!last){noDate++;continue;}
      const days=Math.round((endTs-Date.parse(last+'T00:00:00Z'))/86400000);
      if(Number.isFinite(days)&&days>90){stale++;staleSum+=r.balance;}
    }
    return {available:true,total:t.closing,count:rows.length,top,topSum,
      share:t.closing?round(topSum/t.closing*100):null,stale,staleSum:round(staleSum),noDate,unknown:t.unknown,cash:t.cash};
  }
  /* ---------- الأصناف ---------- */
  /* Item value comes from invoice lines, not from the item record: the record
     carries no sales value, the lines do. Returns reduce the line's value. */
  function items(D,n){
    const list=(D.profitSource&&D.profitSource.invoices)||D.allInvoices||D.invoices||[];
    const map=new Map();
    let total=0,missing=0,lines=0;
    for(const v of list){
      if(v.kind!=='sale'&&v.kind!=='saleback')continue;
      if(!Array.isArray(v.lines))continue;
      const sign=v.kind==='saleback'?-1:1;
      for(const l of v.lines){
        const t=num(l.line_total);
        if(t==null){missing++;continue;}
        const k=String(l.item_code==null?'':l.item_code);
        const r=map.get(k)||{code:k,name:l.item_name||k||'بلا كود مسجل',value:0,lines:0};
        r.value+=sign*Math.abs(t);r.lines++;lines++;
        map.set(k,r);total+=sign*Math.abs(t);
      }
    }
    const rows=[...map.values()].filter(r=>r.value>0).sort((a,b)=>b.value-a.value);
    if(!rows.length)return {available:false,reason:'مفيش سطور فواتير بقيمة مسجلة للأصناف في النسخة.'};
    const top=rows.slice(0,n||5), topSum=top.reduce((s,r)=>s+r.value,0);
    return {available:true,count:rows.length,total:round(total),top,topSum:round(topSum),
      share:total>0?round(topSum/total*100):null,missing,lines};
  }
  /* ---------- أيام الأسبوع ---------- */
  function weekdays(D){
    const list=D.invoices||[];
    const names=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
    const map=new Map();
    for(const v of list){
      if(v.kind!=='sale'&&v.kind!=='saleback')continue;
      const t=num(v.total);if(t==null)continue;
      const d=Date.parse(v.date+'T00:00:00Z');if(!Number.isFinite(d))continue;
      const w=names[new Date(d).getUTCDay()];
      const rec=map.get(w)||{day:w,net:0,count:0};
      rec.net+=(v.kind==='saleback'?-t:t);rec.count++;map.set(w,rec);
    }
    const rows=[...map.values()];
    if(!rows.length)return {available:false,reason:'مفيش أيام بيع كاملة في الفترة.'};
    const best=rows.slice().sort((a,b)=>b.net-a.net)[0], worst=rows.slice().sort((a,b)=>a.net-b.net)[0];
    return {available:true,rows,best,worst};
  }
  root.HSBI_DEEP={byMonth,trend,returns,concentration,debt,items,weekdays,monthLabel};

  if(!root.HSBI_AREAS)return;
  const fmt=(x,t)=>root.HSBI_REPORT?root.HSBI_REPORT.fmt(x,t||'money'):String(x);
  const pc=x=>x==null?NA:x.toFixed(1)+'%';

  root.HSBI_AREAS.add('deep','تحليل أعمق','القراءة اللي بعد الأرقام: إيه اللي اتغير، مين حرّكه، وفين الفلوس واقفة. كل سطر مكتوب جنبه إزاي اتحسب.',function(target,D,A){
    /* 1) البيع: الشهر الأخير الكامل مقابل اللي قبله */
    const t=trend(D);
    if(!t.available){A.warn(target,t.reason);return;}
    const b1=A.block(target,'البيع: الشهر الأخير الكامل');
    if(t.last&&t.prev){
      const dir=t.change>0?'زاد':t.change<0?'قلّ':'ما اتغيرش';
      b1.append(A.node('p','صافي بيع '+monthLabel(t.last.month)+' '+fmt(t.last.net)+
        (t.change==null?'':'، '+dir+' '+fmt(Math.abs(t.change))+(t.pct==null?'':' ('+sign(t.pct)+pc(t.pct)+')'))+
        ' عن '+monthLabel(t.prev.month)+' اللي كان '+fmt(t.prev.net)+'.','big'));
      b1.append(A.node('p','المقارنة بين شهرين كاملين بس. الشهر الناقص مش داخل في المقارنة.','hint'));
    }else if(t.last){
      b1.append(A.node('p','أول شهر كامل في النسخة هو '+monthLabel(t.last.month)+' بصافي '+fmt(t.last.net)+'، ومفيش شهر كامل قبله نقارن بيه.','big'));
    }
    const monthRows=t.rows.map(r=>[monthLabel(r.month),r.count,r.gross,r.returns,r.net]);
    const first=t.rows[0].month+'-01', lastDay=(D.meta||{}).period_to||'';
    A.table(target,A.model(D,'صافي البيع بالشهر',[['الشهر','text'],['فواتير','number'],['بيع','money'],['مرتجعات','money'],['الصافي','money']],monthRows,{from:first,to:lastDay}),{});
    b1.append(A.node('p','جدول الشهور تحت بيغطي كل الشهور المسجلة في النسخة ('+t.months+' شهر)، والمقارنة في السطر الأول بين آخر شهرين كاملين منهم بس.','hint'));
    if(t.partial)b1.append(A.node('p',monthLabel(t.partial.month)+' ناقص في النسخة ('+fmt(t.partial.net)+' لحد آخر يوم مسجل)، فمش داخل في المقارنة.','hint'));

    /* 2) المرتجعات */
    const r=returns(D);
    const b2=A.block(target,'المرتجعات');
    if(r.available&&r.returns>0){
      b2.append(A.node('p','المرتجعات '+fmt(r.returns)+'، يعني '+pc(r.share)+' من إجمالي البيع قبل الخصم. أي رقم بيع بتقارنه بحاجة برة التطبيق لازم يبقى صافي بعد الخصم ده.','big'));
    }else if(r.available){
      b2.append(A.node('p','مفيش مرتجعات مسجلة في الفترة. البيع المسجل هو الصافي.','big'));
    }else A.warn(target,r.reason);

    /* 3) تركيز العملاء */
    const c=concentration(D,10);
    const b3=A.block(target,'مين بيحرك البيع');
    if(c.available){
      b3.append(A.node('p','أكبر 10 عملاء عملوا '+fmt(c.topSum)+' من '+fmt(c.total)+'، يعني '+pc(c.share)+' من بيع الفترة. و'+c.buyers+' عميل اشتروا في الفترة، منهم '+c.once+' عميل فاتورة واحدة بس.','big'));
      b3.append(A.node('p','من '+c.all+' عميل في القائمة، '+Math.max(0,c.all-c.buyers)+' عميل مفيش لهم فاتورة في الفترة.','hint'));
    }else A.warn(target,'مفيش فواتير كافية لحساب التركيز.');

    /* 4) فين الفلوس واقفة */
    const d=debt(D,10);
    const b4=A.block(target,'فين الفلوس واقفة');
    if(d.available){
      b4.append(A.node('p','أكبر 10 مديونيات '+fmt(d.topSum)+' من '+fmt(d.total)+'، يعني '+pc(d.share)+' من أرصدة العملاء على '+d.count+' عميل.','big'));
      b4.append(A.node('p',d.stale+' عميل منهم بقالهم أكتر من 90 يوم من غير شراء، عليهم '+fmt(d.staleSum)+'.'+(d.noDate?(' و'+d.noDate+' عميل رصيده موجب ومفيش له تاريخ شراء مسجل.'):'')+(d.unknown?(' و'+d.unknown+' عميل رصيدهم '+NA+'.'):''),'hint'));
    }else A.warn(target,d.reason);

    /* 5) الأصناف */
    const it=items(D,5);
    const b5=A.block(target,'الأصناف');
    if(it.available){
      b5.append(A.node('p','أكبر 5 أصناف بالقيمة '+fmt(it.topSum)+'، يعني '+pc(it.share)+' من قيمة مبيعات الأصناف في '+it.count+' صنف.','big'));
    }else A.warn(target,it.reason);

    /* 6) أيام الأسبوع */
    const w=weekdays(D);
    const b6=A.block(target,'أيام الأسبوع');
    if(w.available){
      b6.append(A.node('p','أقوى يوم '+w.best.day+' بصافي '+fmt(w.best.net)+'، وأضعف يوم '+w.worst.day+' بصافي '+fmt(w.worst.net)+'.','big'));
    }else A.warn(target,w.reason);

    /* ما التطبيق مش عارفه */
    const unk=A.block(target,'حدود التحليل');
    unk.append(A.node('p','التحليل ده بيقرأ اللي في النسخة بس. مفيش فيه توقع، ولا سبب من بره الملف (منافسة، أسعار السوق، موسم)، ولا مقارنة بسنة فاتت لو مش موجودة في النسخة.','hint'));
    unk.append(A.node('p','الأرصدة محسوبة من الملف، فأي سداد مسجّل في البرنامج ومش في الملف يخلّي الرصيد أعلى من الحقيقي.','hint'));
  });
})(typeof window==='undefined'?module.exports:window);
