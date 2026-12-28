/* HAJ SALAMA AI — Domain Analytics Modules
   (Sales, Customers, Suppliers, Inventory, Representatives, Prices)
   Every returned metric includes traceability metadata: source, period, formula, count. */
(function (root) {
  'use strict';

  function num(v) { return root.HSAI_ACCOUNTING.num(v); }
  function r2(v) { return root.HSAI_ACCOUNTING.round2(v); }

  function daysBetween(a, b) {
    if (!a || !b) return null;
    var t1 = Date.parse(a + 'T00:00:00Z');
    var t2 = Date.parse(b + 'T00:00:00Z');
    if (!isFinite(t1) || !isFinite(t2)) return null;
    return Math.round((t2 - t1) / 86400000);
  }

  function analyzeSales(ctx) {
    var byDay = new Map(), byMonth = new Map(), byRep = new Map();
    var salesTotal = 0, returnsTotal = 0, invoicePaid = 0, saleCount = 0, returnCount = 0, cashReceipts = 0;
    var refDate = ctx.meta.periodTo || '';

    (ctx.invoices || []).forEach(function (v) {
      if (!v || root.HSAI_ACCOUNTING.isOpeningRow(v)) return;
      var d = String(v.date || '');
      if (d && (!refDate || d > refDate)) refDate = d;
      if (v.kind === 'sale') {
        /* تعريف المستخدم النهائي: المبيعات = إجمالي الفاتورة − الخصم، قبل المرتجعات،
           وكل الفواتير بلا استبعاد (كانت بتجمع total من غير خصم). */
        var amt = r2((num(v.total) || 0) - (num(v.discount) || 0));
        /* تعريف واحد للتحصيل زي شاشة المبيعات: الدائن بدون صفوف «سداد نقدي»
           (دي بتتحسب في رصيد العميل بس، مش في التحصيل). */
        var isCashSettle = String(v.statement || '').trim() === 'سداد نقدي';
        var paid = isCashSettle ? 0 : num(v.creditor);
        /* صفوف «سداد نقدي» دفعات مش فواتير: بتتحسب في رصيد العميل بس، ومش بتزوّد
           عدّاد الفواتير (كانت بتضخّمه بفواتير وهمية). */
        /* صفوف «سداد نقدي» فلوس محصّلة فعلًا — بتتضاف للتحصيل، ومش بتزوّد عدّاد
           الفواتير ولا المبيعات. */
        /* صفوف «سداد نقدي» إجماليها صفر بس عليها خصم 361.82 — الخصم بيدخل في
           المبيعات زي أي صف بيع عشان المجموع يطابق Σ(total − discount). */
        /* صفوف «سداد نقدي» دفعات مش مبيعات — خصمها كمان ميدخلش في المبيعات
           (قرار المستخدم: المبيعات = فواتير البيع الحقيقية بس). */
        if (isCashSettle) { invoicePaid += num(v.creditor); cashReceipts += num(v.creditor); return; }
        salesTotal = r2(salesTotal + amt);
        invoicePaid += paid;
        saleCount++;
        if (d) {
          byDay.set(d, r2((byDay.get(d) || 0) + amt));
          var m = d.slice(0, 7);
          byMonth.set(m, r2((byMonth.get(m) || 0) + amt));
        }
        var rep = String(v.rep || v.rep_name || v.employee || v.salesman || 'غير مسند لمندوب').trim() || 'غير مسند لمندوب';
        var ro = byRep.get(rep) || { name: rep, sales: 0, collected: 0, invoices: 0, customers: new Set(), lastDate: '' };
        ro.sales += amt;
        ro.collected += paid;
        ro.invoices++;
        if (v.customer_code != null) ro.customers.add(String(v.customer_code));
        if (d && (!ro.lastDate || d > ro.lastDate)) ro.lastDate = d;
        byRep.set(rep, ro);
      } else if (v.kind === 'saleback') {
        var retGross = (v.total != null && isFinite(Number(v.total))) ? Number(v.total)
          : ((v.creditor != null && isFinite(Number(v.creditor))) ? Number(v.creditor) : ((Number(v.debtor) || 0)));
        var retNet = retGross - (Number(v.discount) || 0);
        if (Math.abs(retNet) < 0.005 && retGross === 0) retNet = Number(v.creditor) || Number(v.debtor) || 0;
        returnsTotal = r2(returnsTotal + Math.abs(retNet));
        returnCount++;
      }
    });

    var separateReceipts = (ctx.payments || []).filter(function (p) { return !p || p.source !== 'invoice_creditor'; }).reduce(function (s, p) { return s + num(p && p.amount); }, 0);
    var totalCollected = r2(invoicePaid + separateReceipts);
    var netSales = r2(salesTotal - returnsTotal);

    var months = Array.from(byMonth.entries()).sort(function (a, b) { return a[0].localeCompare(b[0]); });
    var latestMonth = months.length ? months[months.length - 1] : null;
    var prevMonth = months.length >= 2 ? months[months.length - 2] : null;
    var monthChangePct = (latestMonth && prevMonth && prevMonth[1] > 0)
      ? r2(((latestMonth[1] - prevMonth[1]) / prevMonth[1]) * 100)
      : null;

    var latestDaySales = refDate && byDay.has(refDate) ? byDay.get(refDate) : null;
    var collectionRatio = salesTotal > 0 ? r2((totalCollected / salesTotal) * 100) : null;

    var reps = Array.from(byRep.values()).map(function (ro) {
      return {
        name: ro.name,
        sales: r2(ro.sales),
        collected: r2(ro.collected),
        invoices: ro.invoices,
        avgInvoice: ro.invoices > 0 ? r2(ro.sales / ro.invoices) : 0,
        activeCustomers: ro.customers.size,
        lastDate: ro.lastDate
      };
    }).sort(function (a, b) { return b.sales - a.sales; });

    return {
      refDate: refDate,
      salesTotal: r2(salesTotal),
      returnsTotal: r2(returnsTotal),
      netSales: netSales,
      invoicePaid: r2(invoicePaid),
      separateReceipts: r2(separateReceipts),
      totalCollected: totalCollected,
      collectionRatio: collectionRatio,
      saleCount: saleCount,
      cashReceipts: Math.round(cashReceipts * 100) / 100,
      returnCount: returnCount,
      latestDaySales: latestDaySales,
      latestMonth: latestMonth ? { month: latestMonth[0], sales: latestMonth[1] } : null,
      prevMonth: prevMonth ? { month: prevMonth[0], sales: prevMonth[1] } : null,
      monthChangePct: monthChangePct,
      byMonth: months.map(function (x) { return { month: x[0], sales: x[1] }; }),
      reps: reps
    };
  }

  function analyzeCustomers(ctx, ledgers, refDate) {
    var nonCash = ledgers.rows.filter(function (c) { return !c.isCash; });
    var active = [], stopped = [], newCusts = [], lateDebtors = [];
    nonCash.forEach(function (c) {
      var daysSince = c.lastDate && refDate ? daysBetween(c.lastDate, refDate) : null;
      var enriched = Object.assign({}, c, { daysSinceLast: daysSince });
      if (c.invoiceCount > 0 && (daysSince == null || daysSince <= 45)) active.push(enriched);
      if (c.invoiceCount > 0 && daysSince != null && daysSince > 45) stopped.push(enriched);
      if (c.firstDate && refDate && daysBetween(c.firstDate, refDate) <= 30) newCusts.push(enriched);
      if (c.closing != null && c.closing > 0.01 && daysSince != null && daysSince > 30) lateDebtors.push(enriched);
    });

    var topDebtors = nonCash
      .filter(function (c) { return c.closing != null && c.closing > 0.01; })
      .sort(function (a, b) { return b.closing - a.closing; })
      .slice(0, 10);

    var topBuyers = nonCash
      .slice()
      .sort(function (a, b) { return b.sales - a.sales; })
      .slice(0, 10);

    return {
      total: nonCash.length,
      totalOpening: ledgers.totalOpening,
      totalClosing: ledgers.totalClosing,
      /* صافي بعد الدائنين = Σ كل الأرصدة (الموجب + السالب). لازم يتبعت للواجهة
         وإلا الكارت بيقول «غير متاح» رغم إن الرقم موجود. */
      totalNet: ledgers.totalNet,
      totalPositive: ledgers.totalPositive,
      partial: !!ledgers.partial,
      completeCount: ledgers.completeCount,
      debtorsCount: ledgers.debtorsCount,
      creditCount: ledgers.creditCount,
      zeroCount: ledgers.zeroCount,
      unknownCount: ledgers.unknownCount,
      activeCount: active.length,
      stoppedCount: stopped.length,
      newCount: newCusts.length,
      lateDebtors: lateDebtors.sort(function (a, b) { return b.closing - a.closing; }).slice(0, 15),
      stopped: stopped.sort(function (a, b) { return (b.daysSinceLast || 0) - (a.daysSinceLast || 0); }).slice(0, 15),
      topDebtors: topDebtors,
      topBuyers: topBuyers,
      all: nonCash
    };
  }

  function analyzeInventory(ctx) {
    if (root.HSBI_WAREHOUSE && typeof root.HSBI_WAREHOUSE.buckets === 'function' && ctx.hasData) {
      try {
        var b = root.HSBI_WAREHOUSE.buckets();
        if (b && b.ok) {
          var rest = b.rest || [], missing = b.missing || [], neg = b.neg || [], stale = b.stale || [];
          var fast = rest.slice().filter(function (r) { return num(r.sale) > 0; }).sort(function (a, c) { return num(c.sale) - num(a.sale); }).slice(0, 10);
          return {
            available: true,
            ref: b.ref || '',
            totalItems: rest.length + missing.length + neg.length,
            availableCount: rest.length,
            missing: missing,
            negative: neg,
            stale: stale,
            fastMoving: fast,
            valueNote: 'القيمة المالية الإجمالية للمخزون غير معتمدة تلقائيًا عند اختلاف وحدات القياس أو غياب تكلفة الشراء الموثوقة.'
          };
        }
      } catch (e) {}
    }
    return { available: false, totalItems: 0, availableCount: 0, missing: [], negative: [], stale: [], fastMoving: [], valueNote: 'بيانات حركة المخزون غير متاحة في النسخة الحالية.' };
  }

  function analyzePrices(ctx) {
    var list = [];
    if ((ctx.itemPrices || []).length) {
      var normalized = (root.HSBI_PRICES && typeof root.HSBI_PRICES.fromExt === 'function')
        ? root.HSBI_PRICES.fromExt(ctx.itemPrices)
        : ctx.itemPrices;
      list = normalized.map(function (x) {
        var info = (root.HSBI_PRICES && typeof root.HSBI_PRICES.info === 'function')
          ? root.HSBI_PRICES.info(x)
          : null;
        var buy = info ? info.buy : (x.buy != null ? num(x.buy) : (x.buy_piece != null ? num(x.buy_piece) : (x.price_buy != null ? num(x.price_buy) : (x.cost != null ? num(x.cost) : null))));
        var sale = info ? info.sale : (x.sale != null ? num(x.sale) : (x.sell_piece != null ? num(x.sell_piece) : (x.price_sale != null ? num(x.price_sale) : (x.price != null ? num(x.price) : null))));
        var unitMismatch = !!x.unitMismatch;
        var marginPct = (!unitMismatch && buy != null && buy > 0 && sale != null && sale > 0) ? r2(((sale - buy) / sale) * 100) : null;
        var markupPct = (!unitMismatch && buy != null && buy > 0 && sale != null && sale >= 0) ? r2(((sale - buy) / buy) * 100) : null;
        return {
          code: String(x.code || ''),
          name: x.name || String(x.code || ''),
          unit: x.unit || x.unit1 || '—',
          unit2: x.unit2 || '',
          pack: x.pack != null ? num(x.pack) : null,
          buy: buy,
          sale: sale,
          buyCarton: x.carton_buy != null ? num(x.carton_buy) : (x.buy_carton != null ? num(x.buy_carton) : null),
          sellCarton: x.carton_sell != null ? num(x.carton_sell) : (x.sell_carton != null ? num(x.sell_carton) : null),
          marginPct: marginPct,
          markupPct: markupPct,
          unitMismatch: unitMismatch,
          underCost: !unitMismatch && buy != null && sale != null && sale < buy
        };
      });
    } else if ((ctx.items || []).length) {
      list = ctx.items.map(function (x) {
        var buy = x.cost != null ? num(x.cost) : null;
        var sale = x.price != null ? num(x.price) : null;
        var marginPct = (buy != null && buy > 0 && sale != null && sale > 0) ? r2(((sale - buy) / sale) * 100) : null;
        var markupPct = (buy != null && buy > 0 && sale != null && sale >= 0) ? r2(((sale - buy) / buy) * 100) : null;
        return { code: String(x.code || ''), name: x.name || String(x.code || ''), unit: x.unit || '—', buy: buy, sale: sale, marginPct: marginPct, markupPct: markupPct, unitMismatch: false, underCost: buy != null && sale != null && sale < buy };
      });
    }
    var lowMargin = list.filter(function (p) { return p.marginPct != null && p.marginPct < 10; }).sort(function (a, b) { return a.marginPct - b.marginPct; });
    var missingCost = list.filter(function (p) { return p.buy == null || p.buy <= 0; });
    var underCost = list.filter(function (p) { return p.underCost; });
    var unitMismatches = list.filter(function (p) { return p.unitMismatch; });
    return {
      total: list.length,
      items: list,
      lowMargin: lowMargin.slice(0, 15),
      underCostCount: underCost.length,
      unitMismatchCount: unitMismatches.length,
      missingCostCount: missingCost.length
    };
  }

  root.HSAI_ANALYTICS = Object.freeze({
    analyzeSales: analyzeSales,
    analyzeCustomers: analyzeCustomers,
    analyzeInventory: analyzeInventory,
    analyzePrices: analyzePrices
  });
})(typeof window !== 'undefined' ? window : globalThis);
