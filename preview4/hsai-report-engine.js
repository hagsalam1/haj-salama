/* HAJ SALAMA AI — Smart Report Generator
   Produces printable, structured Arabic ERP reports directly from deterministic analytics. */
(function (root) {
  'use strict';

  function m(v) {
    if (v == null || !isFinite(Number(v))) return 'غير متاح';
    return (window.__hsxFmt2 ? window.__hsxFmt2(v) : Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  }
  function c(v) {
    if (v == null || !isFinite(Number(v))) return 'غير متاح';
    return Number(v).toLocaleString('en-US');
  }

  var CATALOG = [
    { id: 'executive',  label: 'التقرير التنفيذي الشامل' },
    { id: 'daily',      label: 'تقرير اليوم' },
    { id: 'monthly',    label: 'التقرير الشهري' },
    { id: 'sales',      label: 'تقرير المبيعات' },
    { id: 'collections',label: 'تقرير التحصيلات' },
    { id: 'debtors',    label: 'تقرير المديونيات' },
    { id: 'customers',  label: 'تقرير العملاء' },
    { id: 'suppliers',  label: 'تقرير الموردين' },
    { id: 'reps',       label: 'تقرير المندوبين' },
    { id: 'inventory',  label: 'تقرير المخزون' },
    { id: 'prices',     label: 'تقرير الأسعار' },
    { id: 'decisions',  label: 'تقرير القرارات والتوصيات' }
  ];

  function generate(reportId, state) {
    var P = root.HSAI_PERMISSIONS;
    if (P && !P.can('reports', state && state.ctx && state.ctx.role)) {
      return { ok: false, title: 'صلاحية غير متاحة', rows: [], note: 'التقارير الإدارية الكاملة متاحة للمالك والمدير فقط.' };
    }
    if (!state || !state.ctx || !state.ctx.hasData) {
      return { ok: false, title: 'لا توجد بيانات محمّلة', rows: [], note: 'ارفع نسخة باك أب نشطة أولًا لتوليد التقرير بالأرقام الفعلية.' };
    }
    var a = state.analytics;
    var meta = state.ctx.meta;
    var titleObj = CATALOG.filter(function (x) { return x.id === reportId; })[0] || CATALOG[0];
    var rows = [];
    var note = 'المصدر: ' + meta.source + ' · الفترة: ' + (meta.periodFrom || '—') + ' إلى ' + (meta.periodTo || '—');

    if (reportId === 'executive' || reportId === 'daily' || reportId === 'monthly') {
      rows = [
        ['إجمالي المبيعات قبل المرتجعات', m(a.sales.salesTotal)],
        ['المرتجعات', m(a.sales.returnsTotal)],
        ['صافي بعد المرتجعات', m(a.sales.netSales)],
        ['إجمالي التحصيلات', m(a.sales.totalCollected)],
        ['نسبة التحصيل', a.sales.collectionRatio != null ? (a.sales.collectionRatio + '%') : 'غير متاح'],
        ['إجمالي مديونيات العملاء', a.customers.totalClosing == null ? 'غير متاح' : m(a.customers.totalClosing)],
        ['مستحق للموردين (علينا)', m(a.suppliers.totalDue)],
        ['الأصناف الناقصة', c(a.inventory.available ? a.inventory.missing.length : null)],
        ['الأصناف ذات الرصيد السالب', c(a.inventory.available ? a.inventory.negative.length : null)],
        ['الأصناف الراكدة', c(a.inventory.available ? a.inventory.stale.length : null)],
        ['عدد التنبيهات النشطة', c(state.anomalies.length)]
      ];
    } else if (reportId === 'sales' || reportId === 'collections') {
      rows = [
        ['عدد فواتير البيع', c(a.sales.saleCount)],
        ['إجمالي المبيعات قبل المرتجعات', m(a.sales.salesTotal)],
        ['صافي بعد المرتجعات', m(a.sales.netSales)],
        ['المدفوع داخل الفواتير', m(a.sales.invoicePaid)],
        ['التحصيلات المستقلة', m(a.sales.separateReceipts)],
        ['إجمالي التحصيلات', m(a.sales.totalCollected)],
        ['نسبة التحصيل', a.sales.collectionRatio != null ? (a.sales.collectionRatio + '%') : 'غير متاح'],
        ['المرتجعات', m(a.sales.returnsTotal)],
        ['آخر شهر مسجّل', a.sales.latestMonth ? (a.sales.latestMonth.month + ' : ' + m(a.sales.latestMonth.sales)) : 'غير متاح']
      ];
    } else if (reportId === 'debtors') {
      rows = (a.customers.topDebtors || []).map(function (x) { return [x.name + ' (كود ' + x.code + ')', m(x.closing)]; });
      if (!rows.length) rows = [['لا توجد مديونيات مسجّلة', '0.00']];
    } else if (reportId === 'customers') {
      rows = (a.customers.all || []).map(function (x) {
        var st = x.closing == null ? 'غير متاح' : (x.closing > 0.01 ? 'عليه' : (x.closing < -0.01 ? 'له' : 'صفري'));
        return [x.name + ' (كود ' + x.code + ' · ' + st + ')', x.closing == null ? 'غير متاح' : m(x.closing)];
      });
      if (!rows.length) rows = [['لا يوجد عملاء مسجّلون', '0.00']];
    } else if (reportId === 'suppliers') {
      rows = (a.suppliers.rows || []).slice(0, 20).map(function (x) { return [x.name + ' (كود ' + (x.code || '—') + ')', m(x.balance)]; });
    } else if (reportId === 'reps') {
      rows = [
        ['إجمالي المبيعات قبل المرتجعات', m(a.sales.salesTotal)],
        ['صافي بعد المرتجعات', m(a.sales.netSales)]
      ].concat((a.sales.reps || []).map(function (r) { return ['مبيعات المندوب قبل المرتجعات: ' + r.name + ' (' + r.invoices + ' فاتورة)', m(r.sales)]; }));
    } else if (reportId === 'inventory') {
      rows = [
        ['أصناف متاحة', c(a.inventory.availableCount)],
        ['أصناف ناقصة', c(a.inventory.missing.length)],
        ['أصناف سالبة', c(a.inventory.negative.length)],
        ['أصناف راكدة (60+ يوم)', c(a.inventory.stale.length)]
      ];
    } else if (reportId === 'prices') {
      rows = [
        ['إجمالي الأصناف المسعّرة', c(a.prices.total)],
        ['أصناف بهامش أقل من 10%', c(a.prices.lowMargin.length)],
        ['أصناف بدون سعر شراء/تكلفة', c(a.prices.missingCostCount)]
      ];
    } else if (reportId === 'decisions') {
      rows = (state.decisions || []).map(function (d) { return ['[' + d.severityLabel + '] ' + d.title, d.confidence]; });
    }

    return { ok: true, id: reportId, title: titleObj.label, rows: rows, note: note, generatedAt: new Date().toISOString() };
  }

  root.HSAI_REPORTS = Object.freeze({ CATALOG: CATALOG, generate: generate });
})(typeof window !== 'undefined' ? window : globalThis);
