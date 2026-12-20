/* A real coverage report, not placeholders posing as working dashboards. */
(function(root){
  'use strict';
  root.HSBI_AREAS.add('coverage','مصادر وأقسام ناقصة','الفصل بين اللي ظهر في النسخة المستخرجة والبيانات اللي لسه لازم نثبت مصدرها.',function(target,D,A){
    const count=rows=>Array.isArray(rows)?rows.length:null;
    const m=D.meta||{}, p=A.block(target,'الموجود في النسخة المعروضة',A.period(m));
    const entries=[['فواتير الفترة',D.invoices,'invoices'],['فواتير النسخة حتى تاريخ الباك',D.allInvoices,'invoices بعد استبعاد التواريخ اللاحقة'],['عملاء',D.customers,'customers'],['أرصدة أول المدة',D.openings,'openings'],['السداد المستقل في الفترة',D.payments,'payments'],['السداد المستقل في كامل النسخة',D.allPayments,'payments قبل تصفية الفترة'],['أصناف',D.items,'items'],['حركات الأصناف في الفترة',D.movements,'movements'],['سجلات دفتر العميل المستخرجة',D.ledgers,'ledgers (مساندة للمراجعة وليست بديلًا عن الحساب)']];
    A.table(p,A.model(D,'تغطية البيانات',[['الجدول'],['السجلات','number'],['المصدر']],entries.map(([title,rows,source])=>[title,count(rows),source]),{notes:['فواتير الفترة هي اللي الشاشات بتقراها؛ فواتير النسخة كلها هي اللي الربحية بتشتغل عليها. الاتنين من نفس الملف.']}));
    const src=A.block(target,'مصادر الأرقام المستخدمة');
    const lineCosts=(D.sourceInvoices||D.allInvoices||[]).flatMap(v=>v.lines||[]);
    const placeholder590=lineCosts.filter(l=>Number(l.price_buy)===590).length;
    const zeroItemCost=(D.items||[]).filter(i=>Number(i.cost)===0).length;
    const noMin=(D.items||[]).filter(i=>i.limit==null||!Number.isFinite(Number(i.limit))).length;
    const accountBook=root.HSBI_ACCOUNTS?root.HSBI_ACCOUNTS.totals(D):null;
    const customerBalances=(D.customers||[]).filter(c=>!(root.HSBI_ACCOUNTS&&root.HSBI_ACCOUNTS.isCash(c))).map(c=>accountBook&&accountBook.byCode.has(String(c.code))?accountBook.byCode.get(String(c.code)):null);
    const positiveCustomers=customerBalances.filter(v=>v!==null&&v>0).length;
    const zeroCustomers=customerBalances.filter(v=>v!==null&&v===0).length;
    const negativeCustomers=customerBalances.filter(v=>v!==null&&v<0).length;
    const positiveTotal=customerBalances.filter(v=>v!==null&&v>0).reduce((n,v)=>n+v,0);
    const negativeTotal=customerBalances.filter(v=>v!==null&&v<0).reduce((n,v)=>n+v,0);
    A.table(src,A.model(D,'مصدر كل رقم',[['الرقم'],['المصدر'],['ملاحظة']],[
      ['رصيد أول المدة','openings.amount','سجل «رصيد سابق» بدون تاريخ، ونفس قيمة customers.balance'],
      ['المبيعات','invoices.debtor','القيمة المسجلة ناقص الخصم المسجّل'],
      ['السداد المسجّل مع الفاتورة','invoices.creditor','سداد متسجل مع الفاتورة؛ مش موزّع على فاتورة قديمة بعينها'],
      ['مرتجع البيع','invoices.creditor على فواتير المرتجع','بيقلل الرصيد'],
      ['السداد النقدي المستقل','payments.amount','صفوف «سداد نقدي» منفصلة'],
      ['الرصيد المحسوب','الأربعة مع بعض','رصيد أول المدة + مدين الفواتير − دائن الفواتير − السداد المستقل؛ الحساب غير متاح إذا كان الافتتاحي أو أي مبلغ لازم ناقصًا'],
      ['حركة الأصناف','movements','كمية وقيمة السطر'],
      ['تكلفة الصنف الحالية','items.cost','قيمة مسجلة على بطاقة الصنف؛ '+zeroItemCost+' أصناف تكلفتها صفر. لا تعتبر تاريخ شراء.'],
      ['تكلفة سطر الفاتورة','invoices.lines.price_buy','عدد '+placeholder590.toLocaleString('en-US')+' سطرًا يحمل 590؛ المحرك يتعامل معها كقيمة افتراضية ولا يحسبها تكلفة موثوقة.'],
      ['حد إعادة الطلب','items.limit',noMin+' من '+(D.items||[]).length+' صنف بلا حد أدنى مسجل؛ لا يمكن إعلان النواقص بدقة.']
    ],{notes:['الأرقام دي هي اللي بتتستخدم في الشاشات والتقارير. أي قيمة غير مؤكدة تظهر كتنبيه ولا تتحول إلى قرار شراء أو ربح نهائي.']}),{});
    const balances=A.block(target,'ملخص أرصدة العملاء','أرصدة محسوبة من رصيد أول المدة والحركات المتاحة، مع استبعاد الحساب النقدي.');
    A.table(balances,A.model(D,'توزيع أرصدة العملاء',[['الحالة'],['عدد العملاء','number'],['الإجمالي','money']],[
      ['عليهم رصيد محسوب',positiveCustomers,positiveTotal],
      ['رصيدهم صفر محسوب',zeroCustomers,0],
      ['رصيد دائن محسوب',negativeCustomers,negativeTotal]
    ],{notes:['الأرصدة هنا محسوبة من رصيد أول المدة والحركات المتاحة، وليست من حقل بطاقة العميل وحده. حساب «عميل نقدي» مستبعد من مديونية العملاء. الأرصدة غير المكتملة لا تتحول إلى صفر. لا يتم دمج عميلين لمجرد تشابه الاسم؛ كود العميل هو أساس التمييز.']}));
    const catalog=Array.isArray(m.source_tables)?m.source_tables:[];
    if(catalog.length){
      const mapped=catalog.filter(x=>x.status==='mapped').length;
      const indexed=catalog.filter(x=>Number(x.header)>0).length;
      const b=A.block(target,'فهرس جداول قاعدة البيانات',catalog.length+' جدولًا معروفًا في الباك · '+indexed+' لها رأس مفهرس · '+mapped+' مرتبطة بالاستخراج الحالي.');
      A.table(b,A.model(D,'تغطية جداول الباك',[['اسم الجدول'],['المجال'],['حالة السجلات'],['رأس الفهرس','number']],catalog.map(x=>[
        x.name,x.domain||'غير مصنف',x.row_extraction==='structured'?'سجلات منظمة مستخرجة':(Number(x.header)>0?'لم تُستخرج السجلات بعد':'رأس البيانات غير متاح'),Number(x.header)||0
      ]),{notes:['وجود اسم الجدول في فهرس SQL لا يعني أن سجلاته استُخرجت. حاليًا المحرك المنظم يدعم العملاء والأصناف والفواتير وتفاصيل البيع فقط؛ بقية الجداول لا تدخل التحليلات حتى يتوفر قارئ سجلات عام ومحلل أعمدة مختبر.']}));
    } else A.warn(target,'فهرس جداول قاعدة البيانات غير محفوظ في هذه النسخة؛ أعد استيراد الباك بعد تحديث محرك القراءة.');
    const future=D.futureInvoices||[];
    if(future.length){
      const b=A.block(target,'فواتير بتاريخ بعد تاريخ ملف النسخة',future.length+' فاتورة موجودة في الباك لكن تاريخها بعد تاريخ النسخة في اسم الملف. محفوظة للمراجعة ولا تدخل إجماليات الفترة حتى اعتماد تاريخها.');
      A.table(b,A.model(D,'فواتير تحتاج مراجعة التاريخ',[['رقم الفاتورة'],['التاريخ','date'],['العميل'],['القيمة','money']],future.map(x=>[x.number,x.date,x.customer_name||x.customer_code,x.total]),{notes:['لا نحذف هذه الفواتير ولا نضمها تلقائيًا إلى إجماليات الفترة؛ راجع تاريخ النسخة وتاريخ الفاتورة في البرنامج الأصلي.']}));
    }
    const absent=[
      ['المناديب','جدول الموظفين ظاهر في فهرس الباك، لكن لا توجد بيانات مندوبين مربوطة بالفواتير في الاستخراج الحالي. لا يمكن ترتيب المناديب أو حساب تحصيلاتهم من هذه النسخة.'],
      ['الموردون والمشتريات','جدولا supplier وinvoice_buy ظاهران في فهرس الباك، لكن سجلات الموردين وفواتير الشراء لم تُحوّل إلى بيانات تحليلية بعد. لا يمكن مقارنة أسعار الموردين أو تكلفة الشراء تاريخيًا.'],
      ['الخزنة والبنك','جداول الخزنة والبنك ظاهرة في فهرس القاعدة، لكن حركاتها وأرصدتها غير ممثلة في الاستخراج الحالي. لا نعرض رصيد خزنة أو بنك غير موثق.'],
      ['المصروفات وصافي الربح','جدولا expenses وexpenses2 ظاهران في فهرس القاعدة، لكن المصروفات لم تُستخرج. شاشة الربحية الحالية لا تمثل صافي الربح بعد المصروفات.'],
      ['الآجل والمستحقات','السداد المستقل لا يحدد دائمًا الفاتورة التي يخصم منها؛ أعمار الديون مؤشرات متابعة وليست توزيعًا مؤكدًا للسداد على كل فاتورة.'],
      ['حدود إعادة الطلب','كل الأصناف الـ'+(D.items||[]).length+' بلا حد أدنى موثق في البيانات الحالية؛ لذلك لا يمكن تحديد الناقص الحقيقي اعتمادًا على حد غير موجود.']
    ];
    for(const [title,reason] of absent){const b=A.block(target,title);A.warn(b,reason);}
  });
})(window);
