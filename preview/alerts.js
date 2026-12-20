/* Rules for local review alerts, never an automatic notification or message.
   Every alert carries: title, summary, level, source, confidence, impact, action, status, area. */
(function(root){
  'use strict';
  function calculate(D,aging){
    const out=[], meta=D.meta||{};
    const checks=root.HSBI_REVIEW?root.HSBI_REVIEW.inspect(D):{flags:[]};
    const flags=checks.flags||[];

    const price=flags.filter(x=>x.type.startsWith('كمية'));
    if(price.length)out.push({
      title:'سطور بيع محتاجة مراجعة سعر أو وحدة',
      summary:price.length+' فاتورة ظهر فيها فرق بين كمية × سعر وإجمالي السطر، بعد التقريب للقرش.',
      level:'مراجعة',confidence:'مرتفعة',impact:'قد يؤثر على دقة قيمة السطر وهامش الربح.',
      action:'راجع خصومات السطر أو معامل التحويل بين الوحدات في البرنامج الأصلي.',
      status:'بانتظار المراجعة',source:'invoices.lines.qty / price / line_total',area:'review'
    });

    const hdrMismatch=flags.filter(x=>x.type==='إجمالي الفاتورة لا يطابق سطورها');
    if(hdrMismatch.length)out.push({
      title:'فواتير يختلف إجماليها عن مجموع السطور',
      summary:hdrMismatch.length+' فاتورة ظهر فيها فرق بين إجمالي رأس الفاتورة ومجموع قيم السطور.',
      level:'أولوية',confidence:'مرتفعة',impact:'يؤثر على مطابقة المبيعات مع حركة الأصناف.',
      action:'تحقق من الخصم الإجمالي أو الضريبة أو تداخل أرقام الفواتير بين عميلين.',
      status:'بانتظار المراجعة',source:'invoices.total مقابل sum(lines.line_total)',area:'review'
    });

    const future=flags.filter(x=>x.type==='فاتورة بتاريخ بعد تاريخ ملف النسخة');
    if(future.length)out.push({
      title:'فواتير بتاريخ لاحق لتاريخ النسخة الاحتياطية',
      summary:future.length+' فاتورة بتاريخ يتجاوز تاريخ ملف الباك أب ('+(meta.backup_cutoff||'غير محدد')+').',
      level:'أولوية',confidence:'مرتفعة',impact:'قد يُشَوِّه تقارير الفترة وأعمار الديون إذا أُدرجت دون مراجعة.',
      action:'راجع تاريخ الإدخال في البرنامج الأصلي قبل اعتماد مؤشرات الفترة.',
      status:'بانتظار المراجعة',source:'invoices.date مقابل meta.backup_cutoff',area:'review'
    });

    const dupNames=flags.filter(x=>x.type==='اسم عميل متكرر بأكواد مختلفة');
    if(dupNames.length)out.push({
      title:'أسماء عملاء مكررة بأكواد مختلفة',
      summary:dupNames.length+' اسم عميل ظهر بأكثر من كود. لم يتم دمج أي حساب تلقائيًا.',
      level:'مراجعة',confidence:'متوسطة',impact:'قد يتوزع رصيد عميل واحد على أكثر من كود أو يشير لعميلين بنفس الاسم.',
      action:'راجع الحسابات في البرنامج الأصلي لتأكيد الهوية قبل أي ربط.',
      status:'بانتظار المراجعة',source:'customers.name وcustomers.code',area:'review'
    });

    const negBal=flags.filter(x=>x.type==='رصيد محسوب بالسالب'||x.type==='رصيد مخزون بالسالب');
    if(negBal.length)out.push({
      title:'أرصدة سالبة ظاهرة في النسخة',
      summary:negBal.length+' سجل برصيد سالب (عميل أو مخزون). لم يتم تصفير أي رصيد تلقائيًا.',
      level:'مراجعة',confidence:'مرتفعة',impact:'قد يمثل سدادًا مقابل فواتير قديمة أو حركة مخزنية قبل التوريد.',
      action:'راجع كشف الحساب أو حركة المخزن والوحدات في المصدر.',
      status:'بانتظار المراجعة',source:'accounts.closing / inventory.qty',area:'review'
    });

    const dec=root.HSBI_DECISION&&typeof root.HSBI_DECISION.recommend==='function'?root.HSBI_DECISION.recommend(D,aging):null;
    if(dec&&dec.type==='debt')out.push({
      title:'أرصدة بلا حركة حديثة',
      summary:dec.count+' عميل بقالهم أكتر من 90 يوم من آخر حركة معروفة (مع استبعاد «عميل نقدي»). ده مش ميعاد استحقاق.',
      level:'أولوية',confidence:'متوسطة',impact:'ارتفاع احتمالية تعثر التحصيل أو الحاجة للمتابعة الميدانية.',
      action:'راجع كشف حساب كل عميل وتواصل مع المندوب المسؤول.',
      status:'بانتظار المراجعة',source:dec.source,area:'ageing'
    });

    const stock=D.inventory&&D.inventory.shortages;
    if(stock&&stock.available!==false&&stock.rows&&stock.rows.length)out.push({
      title:'أصناف تحت الحد الأدنى المسجل',
      summary:stock.rows.length+' صنف مطابق لقاعدة النقص من المصدر. راجع الوحدة والرصيد الفعلي.',
      level:'مراجعة',confidence:'متوسطة',impact:'احتمال نفاد الصنف وتوقف البيع.',
      action:'راجع الرصيد الفعلي بالمخزن وحد إعادة الطلب.',
      status:'بانتظار المراجعة',source:'inventory.shortages',area:'inventory'
    });

    if(root.HSBI_PROFIT&&typeof root.HSBI_PROFIT.calculate==='function'&&(meta.backup_cutoff||meta.period_to)){
      const prof=root.HSBI_PROFIT.calculate(D.allInvoices||D.invoices||[],meta.backup_cutoff||meta.period_to);
      const t=prof&&prof.total;
      if(t&&(t.placeholder>0||t.missing>0)){
        const cov=root.HSBI_PROFIT.coverage(t);
        out.push({
          title:'نقص في بيانات تكلفة الأصناف (الربحية جزئية)',
          summary:t.placeholder+' سطر بتكلفة افتراضية ('+root.HSBI_PROFIT.PLACEHOLDER_PRICE_BUY+') و'+t.missing+' سطر بلا تكلفة صالحة. نسبة التغطية المقبولة: '+(cov!=null?Math.round(cov*10000)/100+'%':'غير متاحة')+'.',
          level:'بيانات',confidence:'مرتفعة',impact:'لا يمكن اعتماد صافي الربح قبل استكمال التكاليف الفعلية والمصروفات.',
          action:'استبعد السطور ذات التكلفة الافتراضية من الربح المعتمد وراجع تكاليف الشراء الفعلية.',
          status:'بانتظار استكمال البيانات',source:'invoices.lines.price_buy',area:'profit'
        });
      }
    }

    const active=root.HSBI_ACTIVITY&&typeof root.HSBI_ACTIVITY.analyze==='function'?root.HSBI_ACTIVITY.analyze(D).c2:[];
    if(active.length)out.push({
      title:'عملاء آخر شراء لهم قبل الفترة',
      summary:active.length+' عميل غير ظاهر في فواتير البيع للفترة، مع آخر شراء معروف. عدم الحركة ليس دليل تقصير وحده.',
      level:'متابعة',confidence:'منخفضة',impact:'قد يشير لتوقف التعامل أو لموسمية النشاط.',
      action:'راجع طبيعة نشاط العميل والفترة الزمنية مع المندوب.',
      status:'بانتظار المتابعة',source:'customers.last_purchase وinvoices',area:'activity'
    });

    const month=(meta.period_to||'').slice(0,7);
    if(month&&!meta.payments_available)out.push({
      title:'التحصيلات غير متاحة',
      summary:'ما نقدرش نراجع التحصيلات أو نعتبرها صفر لأن بيانات السداد مش متوفرة للتحليل.',
      level:'بيانات',confidence:'مرتفعة',impact:'يمنع مطابقة أرصدة العملاء والسيولة.',
      action:'تأكد من اكتمال استخراج جدول السداد من النسخة الاحتياطية.',
      status:'بانتظار استكمال البيانات',source:'payments',area:'collections'
    });

    const unmapped=Number(meta.unmapped_source_table_count||0);
    if(unmapped>0)out.push({
      title:'جداول مصدر مفهرسة لم يُستكمل استخراجها',
      summary:unmapped+' جدولًا مفهرسًا في قاعدة البيانات لم يُحوَّل بعد إلى سجلات تحليلية معتمدة (مثل المشتريات والموردين والخزنة والبنوك والمصروفات).',
      level:'بيانات',confidence:'مرتفعة',impact:'الأقسام المرتبطة بها غير معتمدة محاسبيًا ولا تُعرض لها أرقام صافي ربح أو أرصدة نهائية.',
      action:'راجع صفحة «مصادر وأقسام ناقصة» للاطلاع على قائمة الجداول المطلوب ربطها.',
      status:'قيد الاستكمال',source:'meta.source_tables',area:'coverage'
    });

    return out;
  }
  root.HSBI_ALERTS={calculate};
  if(root.HSBI_AREAS){
    root.HSBI_AREAS.add('alerts','التنبيهات','مؤشرات رقابية للمراجعة في النسخة المعروضة. كل تنبيه مربوط بمصدر ودرجة ثقة وإجراء مقترح، ولا يتم تعديل أي سجل تلقائيًا.',function(target,D,A){
      const r=calculate(D,root.ageBandsData?root.ageBandsData():null);
      if(!r.length)target.append(A.node('p','مفيش تنبيه من القواعد اللي نقدر نتحقق منها. ده مش معناه إن كل الفحوص اتعملت.','note warn'));
      for(const x of r){
        const b=A.block(target,x.title,x.summary);
        b.append(A.node('p',x.level+' · الثقة: '+(x.confidence||'متوسطة')+' · الحالة: '+(x.status||'بانتظار المراجعة')+' · '+A.period(D.meta),'hint'));
        if(x.impact)b.append(A.node('p','الأثر المحتمل: '+x.impact,'hint'));
        if(x.action)b.append(A.node('p','الإجراء المقترح: '+x.action,'hint'));
        b.append(A.node('p','المصدر: '+x.source,'hint'));
        if(x.area)b.append(A.action('افتح التفاصيل',()=>A.open(x.area)));
      }
    });
  }
})(typeof window==='undefined'?module.exports:window);
