/* HAJ SALAMA AI — Context-Aware Smart Chat (Egyptian & Modern Standard Arabic)
   - Reads strictly from HSAI_ENGINE deterministic state (never invents numbers).
   - Remembers conversation context (e.g., "حلل أول ثلاثة" after "من أكبر العملاء مديونية؟").
   - Strictly refuses ANY write/create/update/delete/approve/transfer request. */
(function (root) {
  'use strict';

  var HISTORY = [];
  var LAST_LIST = null; // { kind: 'debtors'|'buyers'|'stopped'|'suppliers'|'missing'|'stale'|'reps', items: [...] }

  function m(v) {
    if (v == null || !isFinite(Number(v))) return 'غير متاح';
    return Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function c(v) {
    if (v == null || !isFinite(Number(v))) return 'غير متاح';
    return Number(v).toLocaleString('en-US');
  }

  function reset() {
    HISTORY = [];
    LAST_LIST = null;
  }

  function ask(question, state) {
    var q = String(question || '').trim();
    if (!q) return null;
    var P = root.HSAI_PERMISSIONS;
    var role = (state && state.ctx && state.ctx.role) || (P ? P.currentRole() : 'local');
    var srcNote = state && state.ctx && state.ctx.hasData
      ? ('المصدر: ' + state.ctx.meta.source + (state.ctx.meta.periodTo ? (' · حتى ' + state.ctx.meta.periodTo) : ''))
      : 'لا توجد نسخة بيانات نشطة محمّلة.';

    /* 1. Hard Read-Only Enforcement inside chat */
    if (P && P.isWriteRequest(q)) {
      var refuse = {
        role: 'assistant',
        text: 'غير مسموح: HAJ SALAMA AI يعمل في وضع القراءة والتحليل فقط (READ-ONLY). لا أستطيع إنشاء أو تعديل أو حذف أو اعتماد أي بيانات داخل المنصة. يمكنك تنفيذ التعديل بنفسك من الشاشة المخصصة أو من برنامج المصدر.',
        source: 'سياسة الأمان الإلزامية',
        at: new Date().toISOString()
      };
      HISTORY.push({ role: 'user', text: q, at: refuse.at }, refuse);
      return refuse;
    }

    if (!state || !state.ctx || !state.ctx.hasData) {
      var noData = {
        role: 'assistant',
        text: 'لا توجد نسخة بيانات نشطة محمّلة حاليًا، لذلك لا أستطيع تقديم أرقام فعلية. ارفع ملف الباك أب من قسم «الرقابة والنسخ» وسأبدأ التحليل فورًا.',
        source: srcNote,
        at: new Date().toISOString()
      };
      HISTORY.push({ role: 'user', text: q, at: noData.at }, noData);
      return noData;
    }

    var a = state.analytics;
    var answer = '';

    /* 2. Context-aware follow-up ("حلل أول ثلاثة" / "أول 3" / "تفاصيل أول واحد") */
    if (/اول|أول/.test(q) && /(واحد|اثنين|اتنين|ثلاث|تلات|خمس|1|2|3|5)/.test(q) && LAST_LIST && LAST_LIST.items.length) {
      var n = /خمس|5/.test(q) ? 5 : (/ثلاث|تلات|3/.test(q) ? 3 : (/اثنين|اتنين|2/.test(q) ? 2 : 1));
      var slice = LAST_LIST.items.slice(0, n);
      if (LAST_LIST.kind === 'debtors' || LAST_LIST.kind === 'buyers' || LAST_LIST.kind === 'stopped') {
        answer = 'تحليل أول ' + slice.length + ' عملاء من القائمة السابقة:\n' +
          slice.map(function (x, i) {
            return (i + 1) + '. ' + x.name + ' (كود ' + x.code + ') — الرصيد: ' + m(x.closing) + ' · المبيعات: ' + m(x.sales) + ' · التحصيل: ' + m(x.totalCollected) + ' · عدد الفواتير: ' + c(x.invoiceCount) + (x.lastDate ? (' · آخر حركة: ' + x.lastDate) : '');
          }).join('\n');
      } else if (LAST_LIST.kind === 'reps') {
        answer = 'تحليل أول ' + slice.length + ' مناديب:\n' +
          slice.map(function (r, i) {
            return (i + 1) + '. ' + r.name + ' — مبيعات: ' + m(r.sales) + ' · فواتير: ' + c(r.invoices) + ' · متوسط الفاتورة: ' + m(r.avgInvoice) + ' · عملاء نشطين: ' + c(r.activeCustomers);
          }).join('\n');
      } else {
        answer = 'تفاصيل أول ' + slice.length + ' عناصر:\n' +
          slice.map(function (x, i) { return (i + 1) + '. ' + (x.name || x.code) + (x.qty != null ? (' — الكمية: ' + x.qty + ' ' + (x.unit || '')) : ''); }).join('\n');
      }
    }
    /* 3. Company status / Executive summary */
    else if (/(حالة الشركة|تقرير تنفيذي|ملخص|الوضع اليوم)/.test(q)) {
      if (P && !P.can('executive', role)) {
        answer = 'التقرير التنفيذي الشامل متاح للمالك والمدير فقط.';
      } else {
        answer = 'ملخص حالة الشركة:\n' +
          '• إجمالي المبيعات: ' + m(a.sales.salesTotal) + ' (' + c(a.sales.saleCount) + ' فاتورة)\n' +
          '• التحصيلات: ' + m(a.sales.totalCollected) + (a.sales.collectionRatio != null ? (' (' + a.sales.collectionRatio + '%)') : '') + '\n' +
          '• مديونيات العملاء: ' + (a.customers.totalClosing == null ? 'غير متاح' : m(a.customers.totalClosing)) + ' (' + c(a.customers.debtorsCount) + ' عميل مدين)\n' +
          '• مستحق للموردين: ' + m(a.suppliers.totalDue) + '\n' +
          '• المخزون: ناقص ' + c(a.inventory.available ? a.inventory.missing.length : null) + ' · سالب ' + c(a.inventory.available ? a.inventory.negative.length : null) + ' · راكد ' + c(a.inventory.available ? a.inventory.stale.length : null) + '\n' +
          '• التنبيهات النشطة: ' + c(state.anomalies.length) + '.';
      }
    }
    /* 4. Top debtors */
    else if (/(اكبر|أكبر|اعلى|أعلى|مديون|عليهم فلوس)/.test(q) && /(عميل|عملاء|مديون)/.test(q)) {
      var list = a.customers.topDebtors || [];
      LAST_LIST = { kind: 'debtors', items: list };
      answer = list.length
        ? ('أكبر ' + list.length + ' عملاء مديونية (استبعاد «عميل نقدي»):\n' + list.map(function (x, i) { return (i + 1) + '. ' + x.name + ' (كود ' + x.code + '): ' + m(x.closing); }).join('\n') + '\nيمكنك سؤالي: «حلل أول ثلاثة».')
        : 'لا توجد مديونيات مسجّلة على العملاء غير النقديين.';
    }
    /* 5. Stopped customers */
    else if (/(توقف|متوقف|بطلوا|مبيشتروش|مفيش حرك)/.test(q)) {
      var st = a.customers.stopped || [];
      LAST_LIST = { kind: 'stopped', items: st };
      answer = st.length
        ? ('عدد العملاء المتوقفين (> 45 يومًا): ' + a.customers.stoppedCount + '. أبرزهم:\n' + st.slice(0, 8).map(function (x, i) { return (i + 1) + '. ' + x.name + ' — آخر حركة: ' + x.lastDate + ' (' + x.daysSinceLast + ' يوم)'; }).join('\n'))
        : 'لا يوجد عملاء متوقفون عن الشراء لأكثر من 45 يومًا.';
    }
    /* 6. Representatives */
    else if (/(مندوب|مناديب|مبيعات كل)/.test(q)) {
      if (P && !P.can('allReps', role)) {
        answer = 'مقارنة أداء جميع المندوبين متاحة للمالك والمدير فقط.';
      } else {
        var reps = a.sales.reps || [];
        LAST_LIST = { kind: 'reps', items: reps };
        answer = reps.length
          ? ('أداء المندوبين (الأعلى إلى الأقل مبيعًا):\n' + reps.slice(0, 10).map(function (r, i) { return (i + 1) + '. ' + r.name + ' — مبيعات: ' + m(r.sales) + ' · فواتير: ' + c(r.invoices); }).join('\n'))
          : 'لا توجد بيانات مناديب مرتبطة بالفواتير.';
      }
    }
    /* 7. Suppliers */
    else if (/(مورد|موردين|علينا|مشتري)/.test(q)) {
      var sups = (a.suppliers.rows || []).filter(function (x) { return x.balance > 0.01; }).sort(function (x, y) { return y.balance - x.balance; });
      LAST_LIST = { kind: 'suppliers', items: sups };
      answer = 'إجمالي المشتريات: ' + m(a.suppliers.totalPurchases) + ' · المدفوع: ' + m(a.suppliers.totalPaid) + ' · المستحق علينا للموردين: ' + m(a.suppliers.totalDue) +
        (sups.length ? ('\nالأكبر استحقاقًا: ' + sups.slice(0, 5).map(function (s, i) { return (i + 1) + '. ' + s.name + ': ' + m(s.balance); }).join('\n')) : '');
    }
    /* 8. Inventory / Stale / Missing / Negative */
    else if (/(راكد)/.test(q)) {
      var stale = a.inventory.stale || [];
      LAST_LIST = { kind: 'stale', items: stale };
      answer = stale.length
        ? ('عدد الأصناف الراكدة (60+ يوم): ' + stale.length + '. أول 8:\n' + stale.slice(0, 8).map(function (x, i) { return (i + 1) + '. ' + x.name + ' — كمية: ' + x.qty + ' ' + (x.unit || ''); }).join('\n'))
        : 'لا توجد أصناف راكدة حاليًا.';
    }
    else if (/(ناقص|اعادة شراء|إعادة شراء|خلص|نفاد|مخزون|مخزن|سالب)/.test(q)) {
      if (!a.inventory.available) {
        answer = 'بيانات حركة المخزون غير متاحة في النسخة الحالية.';
      } else {
        var miss = a.inventory.missing || [];
        LAST_LIST = { kind: 'missing', items: miss };
        answer = 'حالة المخزون:\n• ناقص/حد إعادة الطلب: ' + miss.length + ' صنف\n• رصيد سالب: ' + a.inventory.negative.length + ' صنف\n• راكد: ' + a.inventory.stale.length + ' صنف' +
          (miss.length ? ('\nأول 5 أصناف ناقصة:\n' + miss.slice(0, 5).map(function (x, i) { return (i + 1) + '. ' + x.name + ' (' + x.qty + ' ' + (x.unit || '') + ')'; }).join('\n')) : '');
      }
    }
    /* 9. Profits & Margins */
    else if (/(ربح|أرباح|ارباح|مكسب|هامش|تكلف)/.test(q)) {
      if (P && !P.can('profits', role)) {
        answer = 'بيانات الأرباح والتكاليف متاحة للمالك والمدير فقط.';
      } else if (!a.profit || a.profit.grossProfit == null) {
        answer = 'بيانات التكلفة غير مكتملة في النسخة، لذلك لا يمكن احتساب مجمل الربح بشكل موثوق.';
      } else {
        answer = 'تحليل الربح (من التكلفة المسجلة فقط):\n• صافي المبيعات: ' + m(a.profit.netSales) + '\n• تكلفة البضاعة المباعة: ' + m(a.profit.costOfGoods) + '\n• مجمل الربح: ' + m(a.profit.grossProfit) + (a.profit.incompleteCost ? '\nتنبيه: الربح غير مكتمل لوجود أصناف بلا تكلفة شراء (' + m(a.profit.noCostQty) + ').' : '');
      }
    }
    /* 10. Month comparison */
    else if (/(قارن|الشهر السابق|تحسن|انخفض)/.test(q)) {
      if (a.sales.latestMonth && a.sales.prevMonth) {
        answer = 'مقارنة آخر شهرين:\n• ' + a.sales.latestMonth.month + ': ' + m(a.sales.latestMonth.sales) + '\n• ' + a.sales.prevMonth.month + ': ' + m(a.sales.prevMonth.sales) + '\n• التغير: ' + (a.sales.monthChangePct != null ? (a.sales.monthChangePct + '%') : 'غير متاح') + '.';
      } else {
        answer = 'لا توجد بيانات لشهرين كاملين للمقارنة في النسخة الحالية.';
      }
    }
    /* 11. Decisions / Biggest problem */
    else if (/(قرار|توصية|توصيات|اكبر مشكلة|أكبر مشكلة|تنبيه)/.test(q)) {
      var decs = state.decisions || [];
      answer = decs.length
        ? ('أهم القرارات والتوصيات المقترحة (تتطلب موافقة المالك):\n' + decs.slice(0, 5).map(function (d, i) { return (i + 1) + '. [' + d.severityLabel + '] ' + d.title + ' — بناءً على: ' + d.basedOn; }).join('\n'))
        : 'لا توجد قرارات عاجلة مستخرجة حاليًا.';
    }
    /* 12. Sales & Collection general */
    else if (/(مبيعات|تحصيل)/.test(q)) {
      answer = 'المبيعات والتحصيل:\n• إجمالي المبيعات: ' + m(a.sales.salesTotal) + '\n• المرتجعات: ' + m(a.sales.returnsTotal) + '\n• التحصيلات: ' + m(a.sales.totalCollected) + (a.sales.collectionRatio != null ? (' (نسبة التحصيل ' + a.sales.collectionRatio + '%)') : '') + '.';
    }
    else {
      answer = 'فهمت سؤالك لكن يفضّل تحديد الموضوع، مثل:\n• ما حالة الشركة اليوم؟\n• من أكبر عشرة عملاء مديونية؟\n• ما العملاء الذين توقفوا عن الشراء؟\n• ما أفضل مندوب؟\n• ما الأصناف الناقصة أو الراكدة؟\n• قارن هذا الشهر بالشهر السابق.\n• ما أهم القرارات المقترحة؟';
    }

    var reply = { role: 'assistant', text: answer, source: srcNote, at: new Date().toISOString() };
    HISTORY.push({ role: 'user', text: q, at: reply.at }, reply);
    if (HISTORY.length > 30) HISTORY = HISTORY.slice(-30);
    return reply;
  }

  function history() { return HISTORY.slice(); }

  root.HSAI_CHAT = Object.freeze({ ask: ask, history: history, reset: reset });
})(typeof window !== 'undefined' ? window : globalThis);
