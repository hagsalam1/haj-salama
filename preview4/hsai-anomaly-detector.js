/* HAJ SALAMA AI — Anomaly, Risk & Opportunity Detector
   Every finding contains all 10 required analytical attributes and explicitly
   distinguishes verified accounting facts from probabilistic estimates. */
(function (root) {
  'use strict';

  function money(v) {
    return (window.__hsxFmt2 ? window.__hsxFmt2(v) : Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  }

  function detect(ctx, analytics) {
    var P = root.HSAI_PERMISSIONS;
    var role = ctx.role || 'local';
    var canSensitive = !P || P.can('sensitiveAlerts', role);
    var out = [];
    var period = (ctx.meta.periodFrom && ctx.meta.periodTo)
      ? ('من ' + ctx.meta.periodFrom + ' إلى ' + ctx.meta.periodTo)
      : (ctx.meta.periodTo ? ('حتى ' + ctx.meta.periodTo) : 'كل الملف');

    if (!ctx.hasData) {
      out.push({
        id: 'no_data',
        category: 'بيانات',
        severity: 'high',
        severityLabel: 'عاجل',
        title: 'لا توجد نسخة بيانات نشطة محمّلة',
        description: 'المدير الذكي يعمل بدون أرقام وهمية وينتظر تحميل ملف الباك أب النشط.',
        data: { source: ctx.meta.source },
        period: 'الحالة الحالية',
        likelyCause: 'لم يتم رفع نسخة يومية أو فتح النسخة المحفوظة على الجهاز بعد.',
        confidence: 'مرتفعة (100%)',
        factVsForecast: 'حقيقة تشغيلية',
        recommendation: 'افتح قسم «الرقابة والنسخ» وقم بتحميل نسخة الباك أب النشطة.',
        expectedImpact: 'تفعيل جميع المؤشرات والتنبيهات والتحليل المحاسبي الكامل.',
        risksAndAssumptions: 'لا توجد تحليلات مالية تُعرض قبل التحقق من سلامة المصدر.'
      });
      return out;
    }

    var sales = analytics.sales;
    var cust = analytics.customers;
    var sup = analytics.suppliers;
    var inv = analytics.inventory;
    var prices = analytics.prices;
    var profit = analytics.profit;

    /* 1. Missing sources / incomplete data */
    if (ctx.missingSources && ctx.missingSources.length) {
      out.push({
        id: 'missing_sources',
        category: 'بيانات غير مكتملة',
        severity: 'medium',
        severityLabel: 'مراجعة',
        title: 'بعض مصادر البيانات غير متاحة في النسخة الحالية',
        description: 'المصادر غير المتوفرة: ' + ctx.missingSources.join('، ') + '.',
        data: { missingCount: ctx.missingSources.length, missing: ctx.missingSources },
        period: period,
        likelyCause: 'الجداول غير مستخرجة بالكامل أو غير مسجّلة في برنامج المصدر.',
        confidence: 'مرتفعة',
        factVsForecast: 'حقيقة محاسبية',
        recommendation: 'لا تعتمد على المؤشرات المرتبطة بهذه المصادر كتحليل نهائي قبل استكمالها.',
        expectedImpact: 'منع اتخاذ قرارات مبنية على بيانات ناقصة.',
        risksAndAssumptions: 'التحليل الحالي يقتصر على المصادر المتوفرة فقط.'
      });
    }

    /* 2. Sales drop month-over-month */
    if (sales.monthChangePct != null && sales.monthChangePct <= -10) {
      out.push({
        id: 'sales_drop',
        category: 'مبيعات',
        severity: sales.monthChangePct <= -25 ? 'high' : 'medium',
        severityLabel: sales.monthChangePct <= -25 ? 'عاجل' : 'مراجعة',
        title: 'انخفاض المبيعات بنسبة ' + Math.abs(sales.monthChangePct) + '% عن الشهر السابق',
        description: 'مبيعات ' + sales.latestMonth.month + ' بلغت ' + money(sales.latestMonth.sales) + ' مقابل ' + money(sales.prevMonth.sales) + ' في ' + sales.prevMonth.month + '.',
        data: { latest: sales.latestMonth, previous: sales.prevMonth, changePct: sales.monthChangePct },
        period: sales.prevMonth.month + ' ← ' + sales.latestMonth.month,
        likelyCause: 'قد يعود لتوقف عملاء رئيسيين أو نقص أصناف مطلوبة أو تغيّر الأسعار.',
        confidence: 'متوسطة (تحليل مقارن)',
        factVsForecast: 'حقيقة مقارنة + سبب احتمالي',
        recommendation: 'مراجعة العملاء المتوقفين وأداء المندوبين والأصناف الناقصة في نفس الفترة.',
        expectedImpact: 'تحديد سبب التراجع واستعادة حجم المبيعات الطبيعي.',
        risksAndAssumptions: 'يفترض اكتمال فواتير الشهر الأخير في النسخة.'
      });
    }

    /* 3. Low collection ratio */
    if (sales.collectionRatio != null && sales.collectionRatio < 70 && sales.salesTotal > 0) {
      out.push({
        id: 'low_collection',
        category: 'تحصيل ومالية',
        severity: sales.collectionRatio < 50 ? 'high' : 'medium',
        severityLabel: sales.collectionRatio < 50 ? 'عاجل' : 'مراجعة',
        title: 'نسبة التحصيل منخفضة (' + sales.collectionRatio + '%)',
        description: 'إجمالي التحصيلات ' + money(sales.totalCollected) + ' من أصل مبيعات ' + money(sales.salesTotal) + '.',
        data: { collected: sales.totalCollected, sales: sales.salesTotal, ratioPct: sales.collectionRatio },
        period: period,
        likelyCause: 'زيادة البيع الآجل أو تأخر سداد عملاء كبار أو عدم تسجيل تحصيلات مستقلة.',
        confidence: 'مرتفعة',
        factVsForecast: 'حقيقة محاسبية',
        recommendation: 'مراجعة أكبر 10 عملاء مديونية وتفعيل متابعة التحصيل الأسبوعية.',
        expectedImpact: 'تحسين السيولة النقدية وتقليل مخاطر التعثر.',
        risksAndAssumptions: 'لا يشمل التحصيلات غير المرحلة بعد تاريخ النسخة.'
      });
    }

    /* 4. Late debtors */
    if (cust.lateDebtors.length > 0) {
      var lateSum = cust.lateDebtors.reduce(function (a, c) { return a + c.closing; }, 0);
      out.push({
        id: 'late_debtors',
        category: 'العملاء',
        severity: 'high',
        severityLabel: 'عاجل',
        title: cust.lateDebtors.length + ' عميل مديون بدون حركة سداد منذ أكثر من 30 يومًا',
        description: 'إجمالي الأرصدة المستحقة لهؤلاء العملاء: ' + money(lateSum) + '.',
        data: { count: cust.lateDebtors.length, totalDue: lateSum, sample: cust.lateDebtors.slice(0, 5) },
        period: 'حتى ' + (sales.refDate || period),
        likelyCause: 'تأخر في التحصيل أو خلاف على فاتورة/مرتجع أو توقف تعامل.',
        confidence: 'مرتفعة',
        factVsForecast: 'حقيقة محاسبية',
        recommendation: 'التواصل المباشر مع أعلى 5 عملاء مديونية ومطابقة كشوف حسابهم.',
        expectedImpact: 'استرداد جزء كبير من المديونيات المتأخرة.',
        risksAndAssumptions: 'التأخر محسوب من تاريخ آخر حركة مسجّلة في الملف.'
      });
    }

    /* 5. Stopped customers */
    if (cust.stoppedCount > 0) {
      out.push({
        id: 'stopped_customers',
        category: 'العملاء',
        severity: 'medium',
        severityLabel: 'مراجعة',
        title: cust.stoppedCount + ' عميل متوقف عن الشراء منذ أكثر من 45 يومًا',
        description: 'فرصة لاستعادة عملاء سابقين سبق تعاملهم مع الشركة.',
        data: { count: cust.stoppedCount, sample: cust.stopped.slice(0, 5) },
        period: 'حتى ' + (sales.refDate || period),
        likelyCause: 'تحول لمنافس، اختلاف سعر، أو عدم متابعة من المندوب.',
        confidence: 'متوسطة',
        factVsForecast: 'تحليل احتمالي',
        recommendation: 'تكليف المندوبين بمتابعة أسباب التوقف وتقديم عرض مناسب.',
        expectedImpact: 'استعادة مبيعات متكررة دون تكلفة اكتساب عملاء جدد.',
        risksAndAssumptions: 'يستبعد حساب النقدية من حساب العملاء المتوقفين.'
      });
    }

    /* 6. Inventory negative stock */
    if (inv.available && inv.negative.length > 0) {
      out.push({
        id: 'negative_stock',
        category: 'المخزون',
        severity: 'high',
        severityLabel: 'عاجل',
        title: inv.negative.length + ' صنف برصيد مخزني سالب',
        description: 'ظهور رصيد سالب يدل على مبيعات قبل تسجيل فاتورة الشراء أو خطأ إدخال/وحدة قياس.',
        data: { count: inv.negative.length, items: inv.negative.slice(0, 8) },
        period: inv.ref ? ('حتى ' + inv.ref) : period,
        likelyCause: 'فواتير شراء غير مسجّلة أو اختلاف معامل التحويل بين الوحدات.',
        confidence: 'مرتفعة',
        factVsForecast: 'حقيقة تشغيلية',
        recommendation: 'مراجعة فواتير الشراء وحركة الصنف لهذه الأصناف قبل اعتماد الجرد.',
        expectedImpact: 'ضبط دقة المخزون ومنع حساب تكلفة/ربح غير صحيح.',
        risksAndAssumptions: 'الأرصدة السالبة مستبعدة من إجماليات الكميات الموجبة.'
      });
    }

    /* 7. Low stock */
    if (inv.available && inv.missing.length > 0) {
      out.push({
        id: 'low_stock',
        category: 'المخزون',
        severity: 'medium',
        severityLabel: 'مراجعة',
        title: inv.missing.length + ' صنف ناقص أو وصل لحد إعادة الطلب',
        description: 'أصناف كميتها صفر أو أقل من الحد الأدنى المسجّل.',
        data: { count: inv.missing.length, items: inv.missing.slice(0, 8) },
        period: inv.ref ? ('حتى ' + inv.ref) : period,
        likelyCause: 'ارتفاع الطلب أو تأخر أمر الشراء من المورد.',
        confidence: 'مرتفعة',
        factVsForecast: 'حقيقة تشغيلية',
        recommendation: 'مراجعة الأصناف الأسرع حركة وإصدار أوامر شراء للأولوية الأولى.',
        expectedImpact: 'تجنب فقدان المبيعات بسبب نفاد الأصناف.',
        risksAndAssumptions: 'لا يتم اقتراح كمية شراء تلقائية إلا مع توفر معدل استهلاك موثوق.'
      });
    }

    /* 8. Stale stock */
    if (inv.available && inv.stale.length > 0) {
      out.push({
        id: 'stale_stock',
        category: 'المخزون',
        severity: 'low',
        severityLabel: 'معلوماتي',
        title: inv.stale.length + ' صنف راكد بدون حركة منذ 60 يومًا أو أكثر',
        description: 'رأس مال مجمّد في أصناف بطيئة الدوران داخل المخزن.',
        data: { count: inv.stale.length, items: inv.stale.slice(0, 8) },
        period: inv.ref ? ('حتى ' + inv.ref) : period,
        likelyCause: 'ضعف طلب، ارتفاع سعر بيع، أو عدم ترويج الصنف.',
        confidence: 'مرتفعة',
        factVsForecast: 'حقيقة تشغيلية',
        recommendation: 'مراجعة تسعير الأصناف الراكدة أو تقديم عروض تصفية قبل انتهاء الصلاحية.',
        expectedImpact: 'تحرير سيولة ومساحة تخزين في الثلاجات.',
        risksAndAssumptions: 'تُراجع تواريخ الصلاحية يدويًا من المخزن.'
      });
    }

    /* 9. Sensitive owner/manager alerts (Profit & Margin) */
    if (canSensitive && profit && profit.allowed && profit.incompleteCost) {
      out.push({
        id: 'incomplete_cost',
        category: 'الأرباح والتسعير',
        severity: 'medium',
        severityLabel: 'مراجعة',
        title: 'بيانات التكلفة غير مكتملة — الربح المعروض جزئي',
        description: 'توجد أصناف بكمية ' + money(profit.noCostQty) + ' بدون تكلفة شراء مسجلة.',
        data: { noCostQty: profit.noCostQty, coveredQty: profit.coveredQty },
        period: period,
        likelyCause: 'غياب فواتير شراء لبعض الأصناف أو عدم ربط التكلفة بسطر البيع.',
        confidence: 'مرتفعة',
        factVsForecast: 'حقيقة محاسبية',
        recommendation: 'استكمال أسعار التكلفة الفعلية قبل اعتماد صافي الربح النهائي.',
        expectedImpact: 'قياس حقيقي لهامش الربح ومنع البيع بخسارة.',
        risksAndAssumptions: 'لا يخترع النظام أي تكلفة افتراضية للأصناف المفقودة.'
      });
    }

    if (canSensitive && prices.lowMargin.length > 0) {
      out.push({
        id: 'low_margin',
        category: 'الأسعار',
        severity: 'medium',
        severityLabel: 'مراجعة',
        title: prices.lowMargin.length + ' صنف بهامش ربح أقل من 10%',
        description: 'أصناف يحتاج تسعيرها إلى مراجعة مقارنة بسعر الشراء المسجّل.',
        data: { count: prices.lowMargin.length, items: prices.lowMargin.slice(0, 6) },
        period: period,
        likelyCause: 'زيادة سعر الشراء من المورد دون تحديث سعر البيع.',
        confidence: 'متوسطة',
        factVsForecast: 'حقيقة مقارنة',
        recommendation: 'مراجعة قائمة أسعار البيع لهذه الأصناف مع الحفاظ على التنافسية.',
        expectedImpact: 'حماية هامش الربح الإجمالي للشركة.',
        risksAndAssumptions: 'الهامش محسوب من آخر سعر شراء وسعر بيع مسجلين فقط.'
      });
    }

    /* 10. Supplier missing openings */
    if (sup.missingOpening > 0) {
      out.push({
        id: 'supplier_missing_opening',
        category: 'الموردون',
        severity: 'medium',
        severityLabel: 'مراجعة',
        title: sup.missingOpening + ' مورد بدون رصيد أول المدة مسجّل',
        description: 'قد لا يعكس الرصيد النهائي لهؤلاء الموردين إجمالي الالتزام الفعلي.',
        data: { count: sup.missingOpening },
        period: period,
        likelyCause: 'عمود الرصيد السابق فارغ في جدول الموردين بالنسخة.',
        confidence: 'مرتفعة',
        factVsForecast: 'حقيقة محاسبية',
        recommendation: 'مراجعة أرصدة أول المدة للموردين ومطابقتها مع كشوفهم.',
        expectedImpact: 'دقة كاملة في صافي الالتزامات.',
        risksAndAssumptions: 'لا يتم افتراض صفر مكان الرصيد المفقود.'
      });
    }

    var rank = { high: 0, medium: 1, low: 2 };
    out.sort(function (a, b) { return (rank[a.severity] - rank[b.severity]); });
    return out;
  }

  root.HSAI_ANOMALIES = Object.freeze({ detect: detect });
})(typeof window !== 'undefined' ? window : globalThis);
