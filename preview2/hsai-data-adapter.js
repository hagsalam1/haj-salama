/* HAJ SALAMA AI — Unified Read-Only Data Adapter
   Connects strictly to real platform hooks (HSBI_GET_DATA, HSBI_ACCOUNTS,
   HSBI_CUSTOMERS, HSBI_SUPPLIERS, HSBI_WAREHOUSE, HSBI_NET_PROFIT, HSBI_POLICY, etc.).
   Never fabricates missing records; explicitly reports unavailable sources.
   Security: strictly scopes rep-role views so owner financials never leak. */
(function (root) {
  'use strict';

  function safeArr(v) { return Array.isArray(v) ? v : []; }

  function normCode(v) {
    var s = String(v == null ? '' : v).trim();
    s = s.replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); });
    s = s.replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); });
    if (/^-?\d+\.0+$/.test(s)) s = s.replace(/\.0+$/, '');
    return s;
  }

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
    /* مفيش cutoff خفي: أي فاتورة بعد آخر يوم في النسخة داخلة في المجاميع
       (كانت مستبعدة فالمبيعات تطلع ناقصة 3,060 بالظبط). */
    var invoices = safeArr(D && (D.allInvoices || D.invoices)).concat(safeArr(D && D.futureInvoices));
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

    var scopedCustomers = customers;
    var scopedInvoices = invoices;
    var scopedPayments = payments;
    var scopedOpenings = openings;
    var scopedSuppliers = suppliersTable;
    var scopedBuyInvoices = buyInvoices;
    var scopedEmployees = employees;
    var scopedExpenses = expenses;
    var scopedTreasury = treasury;
    var scopedExt = ext;

    /* Strict RBAC isolation for rep role: never leak other reps' or owner-only financials */
    if (role === 'rep') {
      var repId = (P && typeof P.currentRepId === 'function') ? String(P.currentRepId() || '').trim() : '';
      var allowedCustomerCodes = new Set();

      if (repId) {
        scopedInvoices = invoices.filter(function (v) {
          var vRep = String((v && (v.rep || v.rep_id || v.rep_name || v.employee || v.salesman)) || '').trim();
          return vRep === repId;
        });
        scopedInvoices.forEach(function (v) {
          var kc = normCode(v && v.customer_code);
          if (kc) allowedCustomerCodes.add(kc);
        });
        scopedCustomers = customers.filter(function (c) {
          var kc = normCode(c && c.code);
          var cRep = String((c && (c.rep || c.rep_id || c.rep_name || c.salesman)) || '').trim();
          return (cRep && cRep === repId) || (kc && allowedCustomerCodes.has(kc));
        });
        scopedCustomers.forEach(function (c) {
          var kc = normCode(c && c.code);
          if (kc) allowedCustomerCodes.add(kc);
        });
        scopedPayments = payments.filter(function (p) {
          var kp = normCode(p && p.customer_code);
          var pRep = String((p && (p.rep || p.rep_id || p.rep_name || p.salesman)) || '').trim();
          return (pRep && pRep === repId) || (kp && allowedCustomerCodes.has(kp));
        });
        scopedOpenings = openings.filter(function (o) {
          var ko = normCode(o && (o.customer_code != null ? o.customer_code : o.code));
          return ko && allowedCustomerCodes.has(ko);
        });
        scopedEmployees = employees.filter(function (e) {
          return e && (String(e.id || '') === repId || String(e.name || '').trim() === repId);
        });
      } else {
        scopedInvoices = [];
        scopedCustomers = [];
        scopedPayments = [];
        scopedOpenings = [];
        scopedEmployees = [];
      }

      /* Strip owner-sensitive financial datasets from rep context */
      scopedSuppliers = [];
      scopedBuyInvoices = [];
      scopedExpenses = [];
      scopedTreasury = null;
      scopedExt = {
        item_prices: itemPrices,
        stores: stores,
        employees: scopedEmployees
      };
    }

    var sources = {
      customers: { available: scopedCustomers.length > 0, count: scopedCustomers.length, label: 'العملاء' },
      invoices:  { available: scopedInvoices.length > 0,  count: scopedInvoices.length,  label: 'الفواتير' },
      payments:  { available: scopedPayments.length > 0,  count: scopedPayments.length,  label: 'التحصيلات المستقلة' },
      openings:  { available: scopedOpenings.length > 0,  count: scopedOpenings.length,  label: 'أرصدة أول المدة' },
      items:     { available: items.length > 0 || itemPrices.length > 0, count: Math.max(items.length, itemPrices.length), label: 'الأصناف' },
      movements: { available: movements.length > 0, count: movements.length, label: 'حركة المخزون' },
      suppliers: { available: scopedSuppliers.length > 0 || scopedBuyInvoices.length > 0, count: Math.max(scopedSuppliers.length, scopedBuyInvoices.length), label: 'الموردون والمشتريات' },
      prices:    { available: itemPrices.length > 0 || items.length > 0, count: Math.max(itemPrices.length, items.length), label: 'قوائم الأسعار' },
      expenses:  { available: scopedExpenses.length > 0,  count: scopedExpenses.length,  label: 'المصروفات' },
      treasury:  { available: !!scopedTreasury,           count: scopedTreasury ? 1 : 0, label: 'الخزينة والبنوك' },
      employees: { available: scopedEmployees.length > 0, count: scopedEmployees.length, label: 'الموظفون والمناديب' },
      stores:    { available: stores.length > 0,          count: stores.length,          label: 'المخازن' }
    };

    var missingSources = Object.keys(sources)
      .filter(function (k) { return !sources[k].available; })
      .map(function (k) { return sources[k].label; });

    var out = {
      hasData: hasData,
      role: role,
      raw: role === 'rep' ? null : D,
      ext: scopedExt,
      meta: {
        source: meta.source || (policy && policy.daily && policy.daily.fileName) || 'غير محمّل',
        periodFrom: meta.period_from || meta.first_invoice_date || '',
        periodTo: meta.period_to || meta.last_invoice_date || meta.backup_cutoff || '',
        generated: meta.generated || '',
        fingerprint: fingerprintOf(meta, D),
        updatedAt: new Date().toISOString()
      },
      policy: role === 'rep' ? null : policy,
      sources: sources,
      missingSources: missingSources,
      customers: scopedCustomers,
      invoices: scopedInvoices,
      payments: scopedPayments,
      openings: scopedOpenings,
      /* الفواتير المستقبلية: داخلة في الأرصدة (قرار المستخدم — مفيش cutoff خفي) */
      futureInvoices: safeArr(D && D.futureInvoices),
      items: items,
      movements: movements,
      suppliersTable: scopedSuppliers,
      buyInvoices: scopedBuyInvoices,
      itemPrices: itemPrices,
      employees: scopedEmployees,
      stores: stores,
      expenses: scopedExpenses,
      treasury: scopedTreasury
    };

    return P ? P.readOnlyView(out) : out;
  }

  root.HSAI_ADAPTER = Object.freeze({ collect: collect, fingerprintOf: fingerprintOf });
})(typeof window !== 'undefined' ? window : globalThis);
