/* HAJ SALAMA AI — Context-Aware Smart Chat (Egyptian & Modern Standard Arabic)
   - Reads strictly from HSAI_ENGINE deterministic state (never invents numbers).
   - Remembers conversation context (e.g., "حلل أول ثلاثة" after "من أكبر العملاء مديونية؟").
   - Strictly enforces role permissions (rep cannot see profits, suppliers, expenses, reconciliation, executive).
   - Strictly refuses ANY write/create/update/delete/approve/transfer request. */
(function (root) {
  'use strict';

  var HISTORY = [];
  var LAST_LIST = null; // { kind: 'debtors'|'buyers'|'stopped'|'suppliers'|'missing'|'stale'|'reps'|'topItems'|'reprice', items: [...] }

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

  function computeTopItemsFromInvoices(invoices) {
    var byItem = new Map();
    (invoices || []).forEach(function (v) {
      if (!v || v.kind !== 'sale' || !Array.isArray(v.lines)) return;
      v.lines.forEach(function (ln) {
        if (!ln) return;
        var key = String(ln.code || ln.item_code || ln.name || ln.item_name || '').trim();
        if (!key) return;
        var cur = byItem.get(key) || { code: String(ln.code || ln.item_code || ''), name: String(ln.name || ln.item_name || key), qty: 0, sales: 0 };
        var qty = Number(ln.qty || 0);
        var total = ln.total != null ? Number(ln.total) : (qty * Number(ln.price || 0));
        if (isFinite(qty)) cur.qty += qty;
        if (isFinite(total)) cur.sales += total;
        byItem.set(key, cur);
      });
    });
    return Array.from(byItem.values()).sort(function (a, b) { return b.sales - a.sales; });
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
      } else if (LAST_LIST.kind === 'topItems') {
        answer = 'تحليل أول ' + slice.length + ' أصناف أكثر مبيعًا:\n' +
          slice.map(function (it, i) {
            return (i + 1) + '. ' + it.name + (it.code ? (' (كود ' + it.code + ')') : '') + ' — كمية مباعة: ' + c(it.qty) + ' · مبيعات: ' + m(it.sales);
          }).join('\n');
      } else {
        answer = 'تفاصيل أول ' + slice.length + ' عناصر:\n' +
          slice.map(function (x, i) { return (i + 1) + '. ' + (x.name || x.code) + (x.qty != null ? (' — الكمية: ' + x.qty + ' ' + (x.unit || '')) : ''); }).join('\n');
      }
    }
    /* 3. Data Reconciliation / Mismatches */
    else if (/(غير متطابق|مطابق|تعارض|فروق|فحص البيانات|جودة البيانات)/.test(q)) {
      if (P && !P.can('executive', role)) {
        answer = 'تقرير المطابقة الرقمية وفحص سلامة البيانات متاح للمالك والمدير فقط.';
      } else {
        var rec = state.reconciliation || (root.HSAI_RECONCILIATION ? root.HSAI_RECONCILIATION.reconcile(state.ctx, a) : null);
        if (!rec) {
          answer = 'محرك المطابقة غير متاح حاليًا.';
        } else {
          var covStr = rec.tableCoverage && rec.tableCoverage.discoveredCount > 0
            ? (' · تغطية الجداول: ' + rec.tableCoverage.extractedCount + '/' + rec.tableCoverage.discoveredCount + ' (' + rec.tableCoverage.coveragePct + '%)')
            : '';
          answer = 'نتيجة المطابقة الرقمية: ' + rec.statusLabel + covStr + '\n' +
            '• حرجة: ' + c(rec.issueCounts.critical) + ' · تحذيرات: ' + c(rec.issueCounts.warning) + ' · ملاحظات: ' + c(rec.issueCounts.info) +
            (rec.issues && rec.issues.length
              ? ('\n' + rec.issues.slice(0, 6).map(function (it, i) { return (i + 1) + '. [' + it.severity + '] ' + it.title + ' — ' + it.detail; }).join('\n'))
              : '\nلم تُرصد فروق رقمية أو تكرارات في النسخة الحالية.');
        }
      }
    }
    /* 4. Company status / Executive summary */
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
    /* 5. Top debtors */
    else if (/(اكبر|أكبر|اعلى|أعلى|مديون|عليهم فلوس)/.test(q) && /(عميل|عملاء|مديون)/.test(q)) {
      var list = a.customers.topDebtors || [];
      LAST_LIST = { kind: 'debtors', items: list };
      answer = list.length
        ? ('أكبر ' + list.length + ' عملاء مديونية (استبعاد «عميل نقدي»):\n' + list.map(function (x, i) { return (i + 1) + '. ' + x.name + ' (كود ' + x.code + '): ' + m(x.closing); }).join('\n') + '\nيمكنك سؤالي: «حلل أول ثلاثة».')
        : 'لا توجد مديونيات مسجّلة على العملاء غير النقديين.';
    }
    /* 6. Stopped customers */
    else if (/(توقف|متوقف|بطلوا|مبيشتروش|مفيش حرك)/.test(q)) {
      var st = a.customers.stopped || [];
      LAST_LIST = { kind: 'stopped', items: st };
      answer = st.length
        ? ('عدد العملاء المتوقفين (> 45 يومًا): ' + a.customers.stoppedCount + '. أبرزهم:\n' + st.slice(0, 8).map(function (x, i) { return (i + 1) + '. ' + x.name + ' — آخر حركة: ' + x.lastDate + ' (' + x.daysSinceLast + ' يوم)'; }).join('\n'))
        : 'لا يوجد عملاء متوقفون عن الشراء لأكثر من 45 يومًا.';
    }
    /* 7. Top-selling items */
    else if (/(الاكثر مبيعا|الأكثر مبيعا|الأكثر مبيعًا|اكثر مبيعا|أفضل صنف|افضل صنف|اعلى صنف|أعلى صنف)/.test(q)) {
      var IT = (root.HSBI_ITEMS && root.HSBI_ITEMS.analyze) ? root.HSBI_ITEMS.analyze({ staleDays: 180 }) : null;
      if (IT) {
        LAST_LIST = { kind: 'topItems', items: IT.topQty };
        answer = 'أكثر الأصناف مبيعًا (الكمية بوحدتها — مفيش جمع بين وحدات):\n' +
          IT.topQty.slice(0, 10).map(function (it, i) { return (i + 1) + '. ' + it.name + ' — ' + c(it.qty) + ' ' + (it.unit || '') + ' · قيمة: ' + m(it.value); }).join('\n') +
          '\nوبالقيمة: ' + IT.topValue.slice(0, 3).map(function (it) { return it.name + ' (' + m(it.value) + ')'; }).join(' · ');
        return answer;
      }
      var topItems = (a.sales && Array.isArray(a.sales.topItems) && a.sales.topItems.length)
        ? a.sales.topItems
        : computeTopItemsFromInvoices(state.ctx.invoices);
      LAST_LIST = { kind: 'topItems', items: topItems };
      answer = topItems.length
        ? ('أكثر الأصناف مبيعًا:\n' + topItems.slice(0, 10).map(function (it, i) { return (i + 1) + '. ' + it.name + ' — كمية: ' + c(it.qty) + ' · مبيعات: ' + m(it.sales); }).join('\n') + '\nيمكنك سؤالي: «حلل أول ثلاثة».')
        : 'لا توجد سطور أصناف كافية داخل فواتير البيع لترتيب الأكثر مبيعًا.';
    }
    /* 8. Purchase price changes & repricing */
    else if (/(تغير أسعار|تغير اسعار|إعادة تسعير|اعادة تسعير|أسعار الشراء|اسعار الشراء|ارتفع سعر)/.test(q)) {
      if (P && !P.can('profits', role)) {
        answer = 'بيانات أسعار الشراء وإعادة التسعير متاحة للمالك والمدير فقط.';
      } else {
        var pr = a.prices || {};
        var changes = pr.changes || pr.priceChanges || [];
        var reprice = pr.needsRepricing || pr.reprice || pr.belowCost || [];
        LAST_LIST = { kind: 'reprice', items: reprice.length ? reprice : changes };
        if (changes.length || reprice.length) {
          answer = 'تحليل الأسعار والتسعير:\n' +
            (changes.length ? ('• أصناف تغير سعر شرائها: ' + c(changes.length) + '\n' + changes.slice(0, 5).map(function (x, i) { return (i + 1) + '. ' + (x.name || x.code) + (x.changePct != null ? (' (' + x.changePct + '%)') : ''); }).join('\n')) : '• لا توجد تغيرات مسجلة في أسعار الشراء.') +
            (reprice.length ? ('\n• أصناف تحتاج مراجعة/إعادة تسعير: ' + c(reprice.length) + '\n' + reprice.slice(0, 5).map(function (x, i) { return (i + 1) + '. ' + (x.name || x.code); }).join('\n')) : '');
        } else {
          answer = 'لا توجد مقارنة تاريخية كافية لأسعار الشراء في النسخة الحالية لتحديد الأصناف التي تحتاج إعادة تسعير.';
        }
      }
    }
    /* 9. Expenses */
    else if (/(مصروف|المصروفات|مصاريف)/.test(q)) {
      if (P && !P.can('profits', role)) {
        answer = 'بيانات المصروفات متاحة للمالك والمدير فقط.';
      } else {
        var exps = Array.isArray(state.ctx.expenses) ? state.ctx.expenses : [];
        if (!exps.length) {
          answer = 'لا توجد بيانات مصروفات مفصلة مسجّلة في النسخة الحالية.';
        } else {
          var expTotal = 0;
          exps.forEach(function (e) { expTotal += Number((e && (e.amount != null ? e.amount : e.total)) || 0); });
          answer = 'ملخص المصروفات المسجلة:\n• عدد البنود: ' + c(exps.length) + '\n• إجمالي المصروفات: ' + m(expTotal);
        }
      }
    }
    /* 10. Representatives */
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
    /* 11. Suppliers */
    else if (/(مورد|موردين|علينا|مشتري)/.test(q)) {
      if (P && !P.can('profits', role)) {
        answer = 'بيانات الموردين والمشتريات متاحة للمالك والمدير فقط.';
      } else {
        var sups = (a.suppliers.rows || []).filter(function (x) { return x.balance > 0.01; }).sort(function (x, y) { return y.balance - x.balance; });
        LAST_LIST = { kind: 'suppliers', items: sups };
        answer = 'إجمالي المشتريات: ' + m(a.suppliers.totalPurchases) + ' · المدفوع: ' + m(a.suppliers.totalPaid) + ' · صافي المستحق للموردين: ' + m(a.suppliers.totalNet != null ? a.suppliers.totalNet : a.suppliers.totalDue) + (a.suppliers.totalForUs ? (' (منهم ' + m(a.suppliers.totalForUs) + ' لصالحنا)') : '') +
          (sups.length ? ('\nالأكبر استحقاقًا: ' + sups.slice(0, 5).map(function (s, i) { return (i + 1) + '. ' + s.name + ': ' + m(s.balance); }).join('\n')) : '');
      }
    }
    /* 12. Inventory / Stale / Missing / Negative */
    else if (/(راكد)/.test(q)) {
      var IT2 = (root.HSBI_ITEMS && root.HSBI_ITEMS.analyze) ? root.HSBI_ITEMS.analyze({ staleDays: 180 }) : null;
      if (IT2) {
        LAST_LIST = { kind: 'stale', items: IT2.stagnant };
        return 'الراكد (مخزون > 0 ومفيش بيع في آخر ' + IT2.staleDays + ' يوم): ' + IT2.stagnantCount + ' صنف.' +
          (IT2.stagnant.length ? ('\nأول 8:\n' + IT2.stagnant.slice(0, 8).map(function (x, i) { return (i + 1) + '. ' + x.name + ' — ' + c(x.qty) + ' ' + (x.unit || '') + (x.days != null ? (' · آخر بيع ' + x.days + ' يوم') : ' · مفيش بيع'); }).join('\n')) : '');
      }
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
    /* 13. Profits & Margins */
    else if (/(ربح|أرباح|ارباح|مكسب|هامش|تكلف)/.test(q)) {
      if (P && !P.can('profits', role)) {
        answer = 'بيانات الأرباح والتكاليف متاحة للمالك والمدير فقط.';
      } else if (!a.profit || a.profit.grossProfit == null) {
        answer = 'بيانات التكلفة غير مكتملة في النسخة، لذلك لا يمكن احتساب مجمل الربح بشكل موثوق.';
      } else {
        var pr0 = null;
        try { pr0 = (root.HSBI_NET_PROFIT && root.HSBI_NET_PROFIT.calc) ? root.HSBI_NET_PROFIT.calc() : null; } catch (e) { pr0 = null; }
        var pct0 = pr0 && pr0.cov ? pr0.cov.pct : null;
        answer = 'تحليل الربح (بتكلفة كتالوج الأصناف الحالية):\n• صافي المبيعات: ' + m(pr0 ? pr0.net : a.profit.netSales) +
          '\n• تكلفة البضاعة المباعة: ' + m(pr0 ? pr0.cost : a.profit.costOfGoods) +
          '\n• مجمل الربح: ' + m(pr0 ? pr0.gross : a.profit.grossProfit) +
          (pr0 && pr0.tier === 'low' ? '\nتنبيه: الربح غير مكتمل — الرقم مبالغ فيه لأن تكلفة سطور مش محسوبة.' : '') +
          (pct0 != null ? ('\nتغطية التكلفة: ' + pct0 + '% · ' + ((pr0.cov.unavailable) || 0) + ' سطر غير متاح.') : '');
      }
    }
    /* 14. Month comparison */
    else if (/(قارن|الشهر السابق|تحسن|انخفض)/.test(q)) {
      if (a.sales.latestMonth && a.sales.prevMonth) {
        answer = 'مقارنة آخر شهرين:\n• ' + a.sales.latestMonth.month + ': ' + m(a.sales.latestMonth.sales) + '\n• ' + a.sales.prevMonth.month + ': ' + m(a.sales.prevMonth.sales) + '\n• التغير: ' + (a.sales.monthChangePct != null ? (a.sales.monthChangePct + '%') : 'غير متاح') + '.';
      } else {
        answer = 'لا توجد بيانات لشهرين كاملين للمقارنة في النسخة الحالية.';
      }
    }
    /* 15. Decisions / Biggest problem */
    else if (/(قرار|توصية|توصيات|اكبر مشكلة|أكبر مشكلة|تنبيه)/.test(q)) {
      var decs = state.decisions || [];
      answer = decs.length
        ? ('أهم القرارات والتوصيات المقترحة (تتطلب موافقة المالك):\n' + decs.slice(0, 5).map(function (d, i) { return (i + 1) + '. [' + d.severityLabel + '] ' + d.title + ' — بناءً على: ' + d.basedOn; }).join('\n'))
        : 'لا توجد قرارات عاجلة مستخرجة حاليًا.';
    }
    /* 16. Sales & Collection general */
    else if (/(مبيعات|تحصيل)/.test(q)) {
      answer = 'المبيعات والتحصيل:\n• إجمالي المبيعات: ' + m(a.sales.salesTotal) + '\n• المرتجعات: ' + m(a.sales.returnsTotal) + '\n• التحصيلات: ' + m(a.sales.totalCollected) + (a.sales.collectionRatio != null ? (' (نسبة التحصيل ' + a.sales.collectionRatio + '%)') : '') + '.';
    }
    else {
      answer = 'فهمت سؤالك لكن يفضّل تحديد الموضوع، مثل:\n• ما حالة الشركة اليوم؟\n• هل توجد بيانات غير متطابقة؟\n• من أكبر عشرة عملاء مديونية؟\n• ما العملاء الذين توقفوا عن الشراء؟\n• ما الأصناف الأكثر مبيعًا؟\n• ما الأصناف التي تحتاج إعادة تسعير؟\n• ما المصروفات المسجلة؟\n• ما الأصناف الناقصة أو الراكدة؟\n• قارن هذا الشهر بالشهر السابق.';
    }

    var reply = { role: 'assistant', text: answer, source: srcNote, at: new Date().toISOString() };
    HISTORY.push({ role: 'user', text: q, at: reply.at }, reply);
    if (HISTORY.length > 30) HISTORY = HISTORY.slice(-30);
    return reply;
  }

  function history() { return HISTORY.slice(); }

  root.HSAI_CHAT = Object.freeze({ ask: ask, history: history, reset: reset });
})(typeof window !== 'undefined' ? window : globalThis);
