/* HAJ SALAMA AI — Unified Read-Only Data Adapter
   Connects strictly to real platform hooks (HSBI_GET_DATA, HSBI_ACCOUNTS,
   HSBI_CUSTOMERS, HSBI_SUPPLIERS, HSBI_WAREHOUSE, HSBI_NET_PROFIT, HSBI_POLICY, etc.).
   Never fabricates missing records; explicitly reports unavailable sources. */
(function (root) {
  'use strict';

  function safeArr(v) { return Array.isArray(v) ? v : []; }

  function rawData() {
    try {
      if (typeof root.HSBI_GET_DATA === 'function') {
        var d = root.HSBI_GET_DATA();
        if (d && typeof d === 'object') return d;
      }
      if (root.HSBI_LAST_RAW && typeof root.HSBI_LAST_RAW === 'object') return root.HSBI_LAST_RAW;
    } catch (e) {}
    return null;
  }

  function fingerprintOf(meta, D) {
    if (meta && meta.fingerprint) return String(meta.fingerprint);
    var c = safeArr(D && D.customers).length;
    var i = safeArr(D && (D.allInvoices || D.invoices)).length;
    var it = safeArr(D && D.items).length;
    var p = safeArr(D && (D.allPayments || D.payments)).length;
    return 'fp_' + (meta && meta.source ? meta.source : 'none') + '_' + (meta && meta.period_to ? meta.period_to : '') + '_' + c + '_' + i + '_' + it + '_' + p;
  }

  function collect() {
    var P = root.HSAI_PERMISSIONS;
    var role = P ? P.currentRole() : 'local';
    var D = rawData();
    var hasData = !!(D && D.meta);
    var meta = hasData ? D.meta : {};
    var ext = (D && D.ext) || (root.HSBI_LAST_RAW && root.HSBI_LAST_RAW.ext) || {};
    var policy = null;
    try {
      if (root.HSBI_POLICY && typeof root.HSBI_POLICY.loadState === 'function') {
        policy = root.HSBI_POLICY.loadState();
      }
    } catch (e) {}

    var customers = safeArr(D && D.customers);
    var invoices = safeArr(D && (D.allInvoices || D.invoices));
    var payments = safeArr(D && (D.allPayments || D.payments));
    var openings = safeArr(D && D.openings);
    var items = safeArr(D && D.items);
    var movements = safeArr(D && D.movements);
    var suppliersTable = safeArr(ext.suppliers);
    var buyInvoices = safeArr(ext.buy_invoices || ext.buyInvoices);
    var itemPrices = safeArr(ext.item_prices);
    var employees = safeArr(ext.employees);
    var stores = safeArr(ext.stores);
    var expenses = safeArr(D && (D.expenses_list || ext.expenses));
    var treasury = (D && D.treasury) || (root.HSBI_TREASURY && root.HSBI_TREASURY.last) || null;

    var sources = {
      customers: { available: customers.length > 0, count: customers.length, label: 'العملاء' },
      invoices:  { available: invoices.length > 0,  count: invoices.length,  label: 'الفواتير' },
      payments:  { available: payments.length > 0,  count: payments.length,  label: 'التحصيلات المستقلة' },
      openings:  { available: openings.length > 0,  count: openings.length,  label: 'أرصدة أول المدة' },
      items:     { available: items.length > 0 || itemPrices.length > 0, count: Math.max(items.length, itemPrices.length), label: 'الأصناف' },
      movements: { available: movements.length > 0, count: movements.length, label: 'حركة المخزون' },
      suppliers: { available: suppliersTable.length > 0 || buyInvoices.length > 0, count: Math.max(suppliersTable.length, buyInvoices.length), label: 'الموردون والمشتريات' },
      prices:    { available: itemPrices.length > 0 || items.length > 0, count: Math.max(itemPrices.length, items.length), label: 'قوائم الأسعار' },
      expenses:  { available: expenses.length > 0,  count: expenses.length,  label: 'المصروفات' },
      treasury:  { available: !!treasury,           count: treasury ? 1 : 0, label: 'الخزينة والبنوك' },
      employees: { available: employees.length > 0, count: employees.length, label: 'الموظفون والمناديب' },
      stores:    { available: stores.length > 0,    count: stores.length,    label: 'المخازن' }
    };

    var missingSources = Object.keys(sources)
      .filter(function (k) { return !sources[k].available; })
      .map(function (k) { return sources[k].label; });

    /* Scope invoices for rep role if restricted */
    var scopedInvoices = invoices;
    if (role === 'rep' && P && typeof P.currentRepId === 'function') {
      var repId = P.currentRepId();
      if (repId) {
        scopedInvoices = invoices.filter(function (v) {
          var vRep = String((v && (v.rep || v.rep_id || v.rep_name || v.employee || v.salesman)) || '');
          return !vRep || vRep === repId;
        });
      }
    }

    var out = {
      hasData: hasData,
      role: role,
      raw: D,
      ext: ext,
      meta: {
        source: meta.source || (policy && policy.daily && policy.daily.fileName) || 'غير محمّل',
        periodFrom: meta.period_from || meta.first_invoice_date || '',
        periodTo: meta.period_to || meta.last_invoice_date || meta.backup_cutoff || '',
        generated: meta.generated || '',
        fingerprint: fingerprintOf(meta, D),
        updatedAt: new Date().toISOString()
      },
      policy: policy,
      sources: sources,
      missingSources: missingSources,
      customers: customers,
      invoices: scopedInvoices,
      payments: payments,
      openings: openings,
      items: items,
      movements: movements,
      suppliersTable: suppliersTable,
      buyInvoices: buyInvoices,
      itemPrices: itemPrices,
      employees: employees,
      stores: stores,
      expenses: expenses,
      treasury: treasury
    };

    return P ? P.readOnlyView(out) : out;
  }

  root.HSAI_ADAPTER = Object.freeze({ collect: collect, fingerprintOf: fingerprintOf });
})(typeof window !== 'undefined' ? window : globalThis);
