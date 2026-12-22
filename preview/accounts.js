/* Customer account: the undated opening record, sales, credits recorded with the
   invoice, and separately typed cash receipts. Every figure comes from a named
   source field; nothing is invented to make a balance close. */
(function(root){
  'use strict';
  const NA='غير متاح';
  const num=x=>typeof x==='number'?x:(typeof x==='string'&&x.trim()!==''&&Number.isFinite(Number(x))?Number(x):null);
  const round=x=>x==null?null:Math.round(x*100)/100;
  const iso=x=>{if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x))return '';const t=Date.parse(x+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===x?x:'';};
  function openingOf(D,code){
    const matches=(D.openings||[]).filter(o=>normCode(o.customer_code)===normCode(code));
    if(!matches.length)return {available:false,amount:null,record:null,reason:'سجل رصيد أول المدة غير موجود.'};
    if(matches.length!==1)return {available:false,amount:null,record:null,reason:'يوجد أكثر من سجل رصيد أول مدة لنفس كود العميل.'};
    const rec=matches[0], amount=num(rec.amount);
    return {available:amount!=null,amount:amount==null?null:round(amount),record:rec,reason:amount==null?'قيمة رصيد أول المدة غير صالحة.':''};
  }
  /* سطر «رصيد سابق» هو رصيد أول المدة مكتوب كفاتورة. البرنامج بيستثنيه من رصيد العميل
     وبياخد الافتتاحي من العمود، فلو احنا عدّيناه كان الافتتاحي بيتضاعف. */
  /* سطر الافتتاحي شكله بنيوي: رأس فاتورة بمبلغ ومفيش عليه أي سطر صنف. النص لوحده
     مش دليل كفاية — فاتورة حقيقية ممكن يكون في وصفها «رصيد سابق» فتتشال بالغلط. */
  function isOpeningRow(v){
    if(!v)return false;
    const hasLines=Array.isArray(v.lines)&&v.lines.length>0;
    const textMark=(function(){
      const t=[v.type_label,v.statement,v.type,v.status].map(x=>String(x==null?'':x));
      if(t.some(x=>x.indexOf('رصيد سابق')>=0))return true;
      if(Array.isArray(v.slots)&&v.slots.some(x=>String(x==null?'':x).indexOf('رصيد سابق')>=0))return true;
      return false;
    })();
    if(v.is_opening_row&&!hasLines)return true;
    return textMark&&!hasLines;
  }
  /* إحصاء السطور المستثناة: عدد وقيمة — عشان تظهر في التشخيص وما تتشالش في صمت. */
  function openingRowsStats(D){
    const out={count:0,value:0,rows:[]};
    for(const v of ((D&&(D.allInvoices||D.invoices))||[])){
      if(v&&(v.kind==='sale'||v.kind==='saleback')&&isOpeningRow(v)){
        out.count++;out.value+=(Number(v.debtor)||0)-(Number(v.creditor)||0);
        if(out.rows.length<5)out.rows.push({number:v.number,date:v.date,customer:v.customer_name||v.customer_code});
      }
    }
    out.value=Math.round(out.value*100)/100;
    return out;
  }
  function movements(D,code){
    const out=[];
    for(const v of (D.allInvoices||D.invoices||[])){
      if(normCode(v.customer_code)!==normCode(code)||(v.kind!=='sale'&&v.kind!=='saleback'))continue;
      if(isOpeningRow(v))continue;
      const debit=num(v.debtor), credit=num(v.creditor);
      out.push({date:iso(v.date)||'',type:v.kind,number:String(v.number),debit:debit==null?null:round(debit),credit:credit==null?null:round(credit),invoice:v});
    }
    for(const p of (D.allPayments||D.payments||[])){
      if(normCode(p.customer_code)!==normCode(code))continue;
      const amount=num(p.amount);
      out.push({date:iso(p.date)||'',type:'receipt',number:'',debit:null,credit:amount==null?null:round(amount),payment:p});
    }
    out.sort((a,b)=>{if(a.date!==b.date)return a.date<b.date?-1:1;const ar=a.type==='receipt'?1:0,br=b.type==='receipt'?1:0;if(ar!==br)return ar-br;return String(a.number).localeCompare(String(b.number),'en',{numeric:true});});
    return out;
  }
  function unresolvedDateRows(D,code){
    const out=[];
    for(const v of (D.invalidDateInvoices||[])){
      if(normCode(v.customer_code)!==normCode(code)||(v.kind!=='sale'&&v.kind!=='saleback'))continue;
      const debit=num(v.debtor),credit=num(v.creditor);
      out.push({date:'',type:'unresolved',number:String(v.number||''),debit:debit==null?null:round(debit),credit:credit==null?null:round(credit),invoice:v,reason:'تاريخ الفاتورة غير صالح'});
    }
    for(const p of (D.invalidDatePayments||[])){
      if(normCode(p.customer_code)!==normCode(code))continue;
      const amount=num(p.amount);
      out.push({date:'',type:'unresolved',number:'',debit:null,credit:amount==null?null:round(amount),payment:p,reason:'تاريخ السداد غير صالح'});
    }
    return out;
  }
  /* A missing amount is never treated as zero: the total is withheld and the
     missing rows are counted instead. */
  function sum(list,key,only){let t=0,n=0,missing=0;for(const r of list){if(only&&r.type!==only)continue;if(r[key]==null){missing++;continue;}t+=r[key];n++;}return {total:n?round(t):null,missing};}
  function account(D,code){
    const matches=(D.customers||[]).filter(c=>normCode(c.code)===normCode(code));
    const customer=matches.length===1?matches[0]:null;
    const opening=openingOf(D,code), rows=movements(D,code), unresolved=unresolvedDateRows(D,code);
    if(matches.length!==1)return {customer:null,opening,rows,debit:null,credit:null,missing:0,closing:null,count:rows.length,reason:matches.length?'كود العميل مكرر في جدول العملاء.':'العميل غير موجود في النسخة.'};
    const debit=sum(rows.filter(r=>r.type!=='receipt'),'debit'), credit=sum(rows,'credit');
    /* The backup contains the complete historical invoice/payment sets. If a
       customer has no movements, the verified opening balance carries forward
       unchanged; an empty side in a populated ledger is also zero. Missing amounts
       on actual rows still withhold the closing balance. */
    const debitTotal=debit.total==null&&!debit.missing?0:debit.total;
    const creditTotal=credit.total==null&&!credit.missing?0:credit.total;
    const closing=opening.available&&!unresolved.length&&!debit.missing&&!credit.missing&&debitTotal!=null&&creditTotal!=null?round(opening.amount+debitTotal-creditTotal):null;
    return {customer,opening,rows,unresolved,debit:debit.total,credit:credit.total,missing:debit.missing+credit.missing+unresolved.length,closing,count:rows.length,complete:!unresolved.length&&!debit.missing&&!credit.missing,
      reason:unresolved.length?'توجد حركات بتاريخ غير صالح؛ الرصيد النهائي غير معتمد.':(debit.missing||credit.missing?'توجد مبالغ غير صالحة؛ الرصيد النهائي غير معتمد.':'')};
  }
  /* Rows carry their running balance; the undated opening is always first and has
     no invented date. A range shows a derived opening that says it is derived. */
  function statement(D,code,from,to){
    const acc=account(D,code);
    if(!acc.customer)return {valid:false,reason:'العميل غير موجود في النسخة.'};
    if(!acc.opening.available)return {valid:false,reason:'لا يوجد سجل رصيد أول المدة لهذا العميل في هذه النسخة.'};
    const start=iso(from), end=iso(to), full=!start&&!end;
    if((from&&!start)||(to&&!end)||(start&&end&&start>end))return {valid:false,reason:'اختار تاريخًا صحيحًا، وخلي تاريخ البداية قبل النهاية.'};
    const before=full||!start?[]:acc.rows.filter(r=>r.date&&r.date<start);
    const inside=full?acc.rows:acc.rows.filter(r=>r.date&&(!start||r.date>=start)&&(!end||r.date<=end));
    const bd=sum(before.filter(r=>r.type!=='receipt'),'debit'), bc=sum(before,'credit');
    const openingBalance=full?acc.opening.amount:(bd.missing||bc.missing?null:round(acc.opening.amount+(bd.total||0)-(bc.total||0)));
    const lines=[];
    if(full)lines.push({date:'',type:'opening',number:'',debit:null,credit:null,balance:acc.opening.amount,opening:true});
    else lines.push({date:'',type:'derived',number:'',debit:null,credit:null,balance:openingBalance,derived:true});
    let run=openingBalance;
    let runningKnown=openingBalance!=null;
    let missing=bd.missing+bc.missing+acc.unresolved.length;
    for(const r of inside){
      if((r.type!=='receipt'&&r.debit==null)||r.credit==null){runningKnown=false;lines.push(Object.assign({},r,{balance:null}));missing++;continue;}
      if(runningKnown)run=round(run+(r.debit||0)-r.credit);
      lines.push(Object.assign({},r,{balance:runningKnown?run:null}));
    }
    if(acc.unresolved.length){
      runningKnown=false;
      for(const r of acc.unresolved)lines.push(Object.assign({},r,{date:'تاريخ غير صالح',balance:null}));
    }
    const creditWithInvoice=round(inside.filter(r=>r.type==='sale').reduce((t,r)=>t+(r.credit||0),0));
    const returns=round(inside.filter(r=>r.type==='saleback').reduce((t,r)=>t+(r.credit||0),0));
    const receipts=round(inside.filter(r=>r.type==='receipt').reduce((t,r)=>t+(r.credit||0),0));
    return {valid:true,customer:acc.customer,opening:acc.opening.amount,openingRecord:acc.opening.record,openingBalance,missing,
      lines,closing:missing||!runningKnown?null:run,complete:missing===0&&runningKnown,full,from:start,to:end,debit:sum(inside.filter(r=>r.type!=='receipt'),'debit').total,credit:sum(inside,'credit').total,
      creditWithInvoice,returns,receipts,count:inside.length};
  }
  function closing(D,code){return account(D,code).closing;}
  /* One pass for the whole book: opening + sales − credits − receipts per customer. */
  /* A walk-in cash bucket is not a receivable: its rows are cash taken, not debt. */
  /* الأكواد بتيجي من الإكسل بأشكال مختلفة: رقم 444، نص '444'، '444.0'، أو أرقام عربية.
     نوحّدها قبل أي مقارنة عشان ما نضيّعش عميل زي كود 444. */
  function normCode(v){
    let s=String(v==null?'':v).trim();
    s=s.replace(/[\u0660-\u0669]/g,d=>String(d.charCodeAt(0)-0x0660));
    s=s.replace(/[\u06F0-\u06F9]/g,d=>String(d.charCodeAt(0)-0x06F0));
    if(/^-?\d+\.0+$/.test(s))s=s.replace(/\.0+$/,'');
    return s;
  }
  function isCash(c){const name=String(c&&c.name||'').trim().replace(/[\u064B-\u065F\u0670]/g,'').replace(/ى/g,'ي').replace(/\s+/g,' ');return name==='عميل نقدي';}
  function totals(D){
    const customers=D.customers||[], byCode=new Map(), codeCounts=new Map();
    /* الكود بيتوحّد قبل العدّ والمقارنة: 444 و'444' و'444.0' و'٤٤٤' عميل واحد،
       وإلا رصيده بيتجمع أكتر من مرة في الإجمالي. */
    for(const c of customers)codeCounts.set(normCode(c.code),(codeCounts.get(normCode(c.code))||0)+1);
    let opening=0,closing=0,known=0,debtors=0,unknown=0,cash=0,cashCodes=[];
    const seen=new Set();
    for(const c of customers){
      const code=normCode(c.code);
      const setBal=function(v){byCode.set(code,v);const raw=String(c.code);if(raw!==code)byCode.set(raw,v);};
      if(seen.has(code))continue;seen.add(code);
      if(codeCounts.get(code)!==1){unknown++;setBal(null);continue;}
      const acc=account(D,code);
      if(!acc.opening.available||acc.closing==null){unknown++;setBal(null);continue;}
      setBal(acc.closing);
      if(isCash(c)){cash+=acc.closing;cashCodes.push(code);continue;}
      opening+=acc.opening.amount;known++;closing+=acc.closing;if(acc.closing>0)debtors++;
    }
    return {opening:round(opening),closing:round(closing),known,debtors,unknown,count:customers.length,byCode,cash:round(cash),cashCodes};
  }
  /* Account depth for the customer page: how often he buys, how much each time,
     when he started and when he last moved, and which invoices still carry a
     balance. Everything is read from the rows already on the statement. */
  function profile(D,code){
    const acc=account(D,code);
    if(!acc.customer)return {available:false,reason:'العميل غير موجود في النسخة.'};
    const sales=acc.rows.filter(r=>r.type==='sale');
    const amounts=sales.map(r=>r.debit).filter(v=>v!=null);
    const dates=acc.rows.map(r=>r.date).filter(Boolean).sort();
    const end=(D.meta||{}).period_to||'';
    const endTs=end?Date.parse(end+'T00:00:00Z'):NaN;
    const lastSale=sales.map(r=>r.date).filter(Boolean).sort().slice(-1)[0]||'';
    const daysSinceLast=lastSale&&Number.isFinite(endTs)?Math.round((endTs-Date.parse(lastSale+'T00:00:00Z'))/86400000):null;
    const unpaid=[];
    let missingPaid=0;
    for(const r of sales){
      const s=settlement(r.invoice);
      if(!s.available){missingPaid++;continue;}
      if(s.remaining>0)unpaid.push({number:r.number,date:r.date,remaining:s.remaining,total:r.debit,paid:s.paid});
    }
    unpaid.sort((a,b)=>a.date<b.date?-1:1);
    const unpaidTotal=unpaid.reduce((t,u)=>t+u.remaining,0);
    const months=dates.length?Math.max(1,Math.round((Date.parse(dates[dates.length-1]+'T00:00:00Z')-Date.parse(dates[0]+'T00:00:00Z'))/2592000000)):null;
    /* زيارات الشراء: الأيام اللي فيها فاتورة بيع، والفرق بين كل زيارة واللي بعدها.
       الرقم ده من الفواتير نفسها، مش من تسجيل زيارات المندوب. */
    const visitDates=[...new Set(sales.map(r=>r.date).filter(Boolean))].sort();
    const gaps=[];
    for(let i=1;i<visitDates.length;i++){
      const days=Math.round((Date.parse(visitDates[i]+'T00:00:00Z')-Date.parse(visitDates[i-1]+'T00:00:00Z'))/86400000);
      gaps.push({from:visitDates[i-1],to:visitDates[i],days});
    }
    const longest=gaps.slice().sort((a,b)=>b.days-a.days)[0]||null;
    const visits={count:visitDates.length,recent:visitDates.slice(-8),avgGap:gaps.length?Math.round(gaps.reduce((t,g)=>t+g.days,0)/gaps.length*10)/10:null,longest};
    return {available:true,customer:acc.customer,invoices:sales.length,avg:amounts.length?round(amounts.reduce((t,v)=>t+v,0)/amounts.length):null,
      first:dates[0]||'',last:dates[dates.length-1]||'',lastSale,daysSinceLast,months,
      unpaid,unpaidTotal:round(unpaidTotal),unpaidMissing:missingPaid,visits};
  }
  /* What the invoice itself records: the debt it created and the payment typed with it. */
  function settlement(v){
    const debit=num(v&&v.debtor), credit=num(v&&v.creditor);
    if(debit==null||credit==null)return {available:false,paid:null,remaining:null,over:null};
    return {available:true,paid:round(credit),remaining:round(debit-credit),over:credit>debit?round(credit-debit):0};
  }
  root.HSBI_ACCOUNTS={normCode,account,statement,closing,totals,settlement,profile,openingOf,isCash,isOpeningRow,openingRowsStats,NA};
})(typeof window==='undefined'?module.exports:window);
