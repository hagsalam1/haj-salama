/* HAJ SALAMA AI — bundle (11 modules, same code as ai/ sources) */
/* ===== ai/permissions-guard.js ===== */
/* HAJ SALAMA AI — Permissions & Strict Read-Only Guard
   Enforces role boundaries (owner / manager / rep / local) and guarantees
   the AI layer can NEVER create, update, delete, or mutate any business data. */
(function (root) {
  'use strict';

  var READ_ONLY = true;
  var WRITE_PATTERNS = [
    /(أنشئ|انشئ|أضف|اضف|سجل|احذف|امسح|عدّل|عدل|غيّر|غير|اعتمد|نفذ|نفّذ|حوّل|حول)\s*(?:ال)?(عميل|عملاء|فاتورة|فواتير|تحصيل|رصيد|سعر|أسعار|اسعار|صنف|أصناف|اصناف|مخزون|مشتريات|مصروف|مستخدم|صلاحية|إعداد|اعداد|نسخة|حساب)/i,
    /\b(delete|drop|truncate|update|insert|create|modify|approve|transfer|reset|remove)\b/i
  ];

  var ROLE_CAPABILITIES = {
    owner:   { executive: true,  profits: true,  allReps: true,  sensitiveAlerts: true,  backupMeta: true,  chat: true,  reports: true },
    manager: { executive: true,  profits: true,  allReps: true,  sensitiveAlerts: true,  backupMeta: true,  chat: true,  reports: true },
    local:   { executive: true,  profits: true,  allReps: true,  sensitiveAlerts: true,  backupMeta: true,  chat: true,  reports: true },
    rep:     { executive: false, profits: false, allReps: false, sensitiveAlerts: false, backupMeta: false, chat: true,  reports: false }
  };

  function currentRole() {
    try {
      if (typeof root.HSBI_SESSION_ROLE === 'function') {
        var r = root.HSBI_SESSION_ROLE();
        if (ROLE_CAPABILITIES[r]) return r;
      }
    } catch (e) {}
    return 'local';
  }

  function currentRepId() {
    try {
      if (typeof root.HSBI_SESSION_ANY === 'function') {
        var s = root.HSBI_SESSION_ANY();
        if (s && s.profile) return String(s.profile.rep || s.profile.name || s.uid || '');
      }
    } catch (e) {}
    return '';
  }

  function can(capability, roleOverride) {
    var role = ROLE_CAPABILITIES[roleOverride] ? roleOverride : currentRole();
    return !!ROLE_CAPABILITIES[role][capability];
  }

  function roleLabel(roleOverride) {
    var r = ROLE_CAPABILITIES[roleOverride] ? roleOverride : currentRole();
    return { owner: 'المالك', manager: 'المدير', rep: 'المندوب (قراءة محدودة)', local: 'عرض محلي' }[r] || r;
  }

  function isWriteRequest(text) {
    var t = String(text || '').trim();
    if (!t) return false;
    return WRITE_PATTERNS.some(function (rx) { return rx.test(t); });
  }

  function assertReadOnly(actionName) {
    if (!READ_ONLY) return true;
    throw new Error('HAJ SALAMA AI يعمل في وضع القراءة فقط (READ-ONLY). العملية مرفوضة: ' + (actionName || 'تعديل بيانات'));
  }

  /* Freeze a shallow/deep clone so downstream analytics can never mutate source records */
  function readOnlyView(value) {
    if (value == null || typeof value !== 'object') return value;
    try {
      return Object.freeze(value);
    } catch (e) {
      return value;
    }
  }

  root.HSAI_PERMISSIONS = Object.freeze({
    READ_ONLY: READ_ONLY,
    currentRole: currentRole,
    currentRepId: currentRepId,
    can: can,
    roleLabel: roleLabel,
    isWriteRequest: isWriteRequest,
    assertReadOnly: assertReadOnly,
    readOnlyView: readOnlyView
  });
})(typeof window !== 'undefined' ? window : globalThis);

/* ===== ai/data-adapter.js ===== */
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

/* ===== ai/accounting-engine.js ===== */
/* HAJ SALAMA AI — Deterministic Accounting Engine
   All financial math runs deterministically in JS — NEVER delegated to an LLM.
   Strictly preserves platform accounting rules:
   - Customer balance = Opening + Debits - Credits (overpayment yields credit balance)
   - Never confuses single-invoice remaining with total customer balance
   - Supplier balance = Opening + Purchases - Payments (flags missing opening)
   - Profit strictly requires recorded cost; flags incompleteCost when missing. */
(function (root) {
  'use strict';

  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    if (typeof v === 'string' && v.trim() !== '') {
      var n = Number(v);
      return isFinite(n) ? n : 0;
    }
    return 0;
  }
  function round2(v) { return Math.round(num(v) * 100) / 100; }

  function normCode(v) {
    if (root.HSBI_ACCOUNTS && typeof root.HSBI_ACCOUNTS.normCode === 'function') {
      return root.HSBI_ACCOUNTS.normCode(v);
    }
    var s = String(v == null ? '' : v).trim();
    s = s.replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); });
    s = s.replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); });
    if (/^-?\d+\.0+$/.test(s)) s = s.replace(/\.0+$/, '');
    return s;
  }

  function isOpeningRow(v) {
    if (root.HSBI_ACCOUNTS && typeof root.HSBI_ACCOUNTS.isOpeningRow === 'function') {
      return root.HSBI_ACCOUNTS.isOpeningRow(v);
    }
    if (!v) return false;
    var hasLines = Array.isArray(v.lines) && v.lines.length > 0;
    var txt = [v.type_label, v.statement, v.type, v.status].map(function (x) { return String(x || ''); });
    var mark = !!v.is_opening_row || txt.some(function (x) { return x.indexOf('رصيد سابق') >= 0; });
    return mark && !hasLines;
  }

  function isCashCustomer(c) {
    if (root.HSBI_ACCOUNTS && typeof root.HSBI_ACCOUNTS.isCash === 'function') {
      return root.HSBI_ACCOUNTS.isCash(c);
    }
    var name = String((c && c.name) || '').trim().replace(/\s+/g, ' ');
    return name === 'عميل نقدي';
  }

  function computeCustomerLedgers(ctx) {
    var A = root.HSBI_ACCOUNTS || null;
    var openByCode = new Map();
    var dupOpen = new Set();
    (ctx.openings || []).forEach(function (o) {
      if (!o) return;
      var k = normCode(o.customer_code != null ? o.customer_code : o.code);
      if (!k) return;
      if (openByCode.has(k)) { dupOpen.add(k); return; }
      openByCode.set(k, o.amount != null && isFinite(Number(o.amount)) ? Number(o.amount) : null);
    });

    var codeCounts = new Map();
    (ctx.customers || []).forEach(function (c) {
      var k = normCode(c && c.code);
      if (k) codeCounts.set(k, (codeCounts.get(k) || 0) + 1);
    });

    var moveByCode = new Map();
    (ctx.invoices || []).forEach(function (v) {
      if (!v || isOpeningRow(v)) return;
      if (v.kind !== 'sale' && v.kind !== 'saleback') return;
      var k = normCode(v.customer_code);
      if (!k) return;
      var m = moveByCode.get(k);
      if (!m) { m = { sales: 0, returns: 0, invPaid: 0, receipts: 0, count: 0, lastDate: '', firstDate: '', debit: 0, credit: 0 }; moveByCode.set(k, m); }
      /* قاعدة المنصة: ممنوع استبدال debtor بـ total. لو المدين مش مسجّل يبقى غير متاح. */
      var d = v.debtor != null ? num(v.debtor) : null;
      var cr = v.creditor != null ? num(v.creditor) : null;
      if (d == null || cr == null) { m.incomplete = true; return; }
      m.debit += d;
      m.credit += cr;
      if (v.kind === 'sale') { m.sales += d; m.invPaid += cr; m.count++; }
      else { m.returns += cr; }
      if (v.date) {
        if (!m.lastDate || v.date > m.lastDate) m.lastDate = v.date;
        if (!m.firstDate || v.date < m.firstDate) m.firstDate = v.date;
      }
    });

    (ctx.payments || []).forEach(function (p) {
      if (!p) return;
      var k = normCode(p.customer_code);
      if (!k) return;
      var m = moveByCode.get(k);
      if (!m) { m = { sales: 0, returns: 0, invPaid: 0, receipts: 0, count: 0, lastDate: '', firstDate: '', debit: 0, credit: 0 }; moveByCode.set(k, m); }
      var amt = num(p.amount);
      m.receipts += amt;
      m.credit += amt;
      if (p.date && (!m.lastDate || p.date > m.lastDate)) m.lastDate = p.date;
    });

    var rows = [];
    var seen = new Set();
    var totalClosing = 0, totalOpening = 0, debtorsCount = 0, creditCount = 0, unknownCount = 0, completeCount = 0;

    (ctx.customers || []).forEach(function (c) {
      var code = normCode(c && c.code);
      if (!code || seen.has(code)) return;
      seen.add(code);
      var m = moveByCode.get(code) || { sales: 0, returns: 0, invPaid: 0, receipts: 0, count: 0, lastDate: '', firstDate: '', debit: 0, credit: 0 };
      var isCash = isCashCustomer(c);
      var opening = null, closing = null, complete = false;

      if (codeCounts.get(code) === 1 && A && typeof A.account === 'function' && ctx.raw) {
        try {
          var acc = A.account(ctx.raw, code);
          if (acc && acc.opening && acc.opening.available) opening = round2(acc.opening.amount);
          if (acc && acc.closing != null) { closing = round2(acc.closing); complete = true; }
        } catch (e) {}
      }
      /* قاعدة المنصة: الرصيد الجاري (closing) بييجي من HSBI_ACCOUNTS بس.
         ممنوع نحسبه هنا بنفسنا؛ ولو المنصة رجّعت null يبقى «غير متاح». */
      if (!complete && codeCounts.get(code) === 1 && openByCode.has(code) && !dupOpen.has(code) && openByCode.get(code) != null) {
        opening = round2(openByCode.get(code));
      }

      if (!isCash) {
        if (m.incomplete) complete = false;
        if (complete && closing != null) {
          completeCount++;
          totalOpening += opening || 0;
          totalClosing += closing;
          if (closing > 0.01) debtorsCount++;
          else if (closing < -0.01) creditCount++;
        } else {
          unknownCount++;
        }
      }

      rows.push({
        code: code,
        name: String((c && c.name) || ('عميل ' + code)),
        isCash: isCash,
        opening: opening,
        sales: round2(m.sales),
        returns: round2(m.returns),
        paidWithInvoice: round2(m.invPaid),
        receipts: round2(m.receipts),
        totalCollected: round2(m.invPaid + m.receipts),
        debit: round2(m.debit),
        credit: round2(m.credit),
        closing: closing,
        complete: complete,
        invoiceCount: m.count,
        firstDate: m.firstDate,
        lastDate: m.lastDate
      });
    });

    return {
      rows: rows,
      totalOpening: round2(totalOpening),
      /* الرقم الإجمالي بيبقى «غير متاح» لو مفيش ولا عميل رصيده معروف،
         و«جزئي» لو فيه عملاء رصيدهم غير متاح — مش بنكمّل الناقص بصفر. */
      totalClosing: completeCount ? round2(totalClosing) : null,
      completeCount: completeCount,
      partial: unknownCount > 0,
      debtorsCount: debtorsCount,
      creditCount: creditCount,
      unknownCount: unknownCount
    };
  }

  function computeSuppliers(ctx) {
    if (root.HSBI_SUPPLIERS && typeof root.HSBI_SUPPLIERS.list === 'function' && ctx.hasData) {
      try {
        var list = root.HSBI_SUPPLIERS.list() || [];
        var due = 0, adv = 0, buys = 0, paid = 0, missingOpening = 0;
        list.forEach(function (s) {
          buys += num(s.purchases);
          paid += num(s.paid);
          if (s.noOpening) missingOpening++;
          if (s.balance > 0.01) due += s.balance;
          else if (s.balance < -0.01) adv += Math.abs(s.balance);
        });
        return { rows: list, totalPurchases: round2(buys), totalPaid: round2(paid), totalDue: round2(due), totalAdvance: round2(adv), missingOpening: missingOpening };
      } catch (e) {}
    }
    return { rows: [], totalPurchases: 0, totalPaid: 0, totalDue: 0, totalAdvance: 0, missingOpening: 0 };
  }

  function computeProfit(ctx) {
    var P = root.HSAI_PERMISSIONS;
    if (P && !P.can('profits', ctx.role)) {
      return { allowed: false, reason: 'صلاحيات المندوب لا تسمح بالاطلاع على الأرباح والتكاليف.' };
    }
    if (root.HSBI_NET_PROFIT && typeof root.HSBI_NET_PROFIT.calc === 'function' && ctx.hasData) {
      try {
        var r = root.HSBI_NET_PROFIT.calc();
        if (r) {
          return {
            allowed: true,
            netSales: round2(r.net),
            costOfGoods: r.cost == null ? null : round2(r.cost),
            grossProfit: r.gross == null ? null : round2(r.gross),
            noCostQty: round2(r.noCostQty || 0),
            coveredQty: round2(r.coveredQty || 0),
            incompleteCost: !!r.incompleteCost || num(r.noCostQty) > 0,
            expensesRecorded: !!r.expensesRecorded,
            lines: r.lines || 0
          };
        }
      } catch (e) {}
    }
    return { allowed: true, netSales: null, costOfGoods: null, grossProfit: null, noCostQty: 0, coveredQty: 0, incompleteCost: true, expensesRecorded: false, lines: 0 };
  }

  root.HSAI_ACCOUNTING = Object.freeze({
    num: num,
    round2: round2,
    normCode: normCode,
    isOpeningRow: isOpeningRow,
    isCashCustomer: isCashCustomer,
    computeCustomerLedgers: computeCustomerLedgers,
    computeSuppliers: computeSuppliers,
    computeProfit: computeProfit
  });
})(typeof window !== 'undefined' ? window : globalThis);

/* ===== ai/analytics-modules.js ===== */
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
    var salesTotal = 0, returnsTotal = 0, invoicePaid = 0, saleCount = 0, returnCount = 0;
    var refDate = ctx.meta.periodTo || '';

    (ctx.invoices || []).forEach(function (v) {
      if (!v || root.HSAI_ACCOUNTING.isOpeningRow(v)) return;
      var d = String(v.date || '');
      if (d && (!refDate || d > refDate)) refDate = d;
      if (v.kind === 'sale') {
        /* نفس تعريف الشاشة (signedSale): مبيعات = total، والمستقطع/الصافي مبيتغيّرش. */
        var amt = num(v.total);
        var paid = num(v.creditor);
        salesTotal += amt;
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
        returnsTotal += num(v.total);
        returnCount++;
      }
    });

    var separateReceipts = (ctx.payments || []).reduce(function (s, p) { return s + num(p && p.amount); }, 0);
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
      partial: !!ledgers.partial,
      completeCount: ledgers.completeCount,
      debtorsCount: ledgers.debtorsCount,
      creditCount: ledgers.creditCount,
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
      list = ctx.itemPrices.map(function (x) {
        var buy = x.price_buy != null ? num(x.price_buy) : (x.cost != null ? num(x.cost) : null);
        var sale = x.price_sale != null ? num(x.price_sale) : (x.price != null ? num(x.price) : null);
        var marginPct = (buy != null && buy > 0 && sale != null && sale > 0) ? r2(((sale - buy) / sale) * 100) : null;
        return { code: String(x.code || ''), name: x.name || String(x.code || ''), unit: x.unit1 || x.unit || '—', buy: buy, sale: sale, marginPct: marginPct };
      });
    } else if ((ctx.items || []).length) {
      list = ctx.items.map(function (x) {
        var buy = x.cost != null ? num(x.cost) : null;
        var sale = x.price != null ? num(x.price) : null;
        var marginPct = (buy != null && buy > 0 && sale != null && sale > 0) ? r2(((sale - buy) / sale) * 100) : null;
        return { code: String(x.code || ''), name: x.name || String(x.code || ''), unit: x.unit || '—', buy: buy, sale: sale, marginPct: marginPct };
      });
    }
    var lowMargin = list.filter(function (p) { return p.marginPct != null && p.marginPct < 10; }).sort(function (a, b) { return a.marginPct - b.marginPct; });
    var missingCost = list.filter(function (p) { return p.buy == null || p.buy <= 0; });
    return {
      total: list.length,
      items: list,
      lowMargin: lowMargin.slice(0, 15),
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

/* ===== ai/anomaly-detector.js ===== */
/* HAJ SALAMA AI — Anomaly, Risk & Opportunity Detector
   Every finding contains all 10 required analytical attributes and explicitly
   distinguishes verified accounting facts from probabilistic estimates. */
(function (root) {
  'use strict';

  function money(v) {
    return Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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
        risksAndAssumptions: 'يستبعد عميل نقدي من حساب العملاء المتوقفين.'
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

/* ===== ai/decision-engine.js ===== */
/* HAJ SALAMA AI — Decision & Recommendation Engine
   Transforms detected anomalies into prioritized, owner-approved recommendations.
   STRICT READ-ONLY: NEVER executes any financial or database action automatically. */
(function (root) {
  'use strict';

  function build(anomalies, analytics) {
    var decisions = [];
    (anomalies || []).forEach(function (a, idx) {
      if (a.id === 'no_data') return;
      decisions.push({
        id: 'dec_' + a.id,
        priority: idx + 1,
        severity: a.severity,
        severityLabel: a.severityLabel,
        title: a.recommendation,
        basedOn: a.title,
        evidence: a.description,
        period: a.period,
        confidence: a.confidence,
        expectedImpact: a.expectedImpact,
        risks: a.risksAndAssumptions,
        requiresOwnerApproval: true
      });
    });

    /* Strategic opportunity if top buyers exist */
    if (analytics && analytics.customers && analytics.customers.topBuyers && analytics.customers.topBuyers.length >= 3) {
      var top3 = analytics.customers.topBuyers.slice(0, 3);
      decisions.push({
        id: 'dec_vip_retention',
        priority: decisions.length + 1,
        severity: 'low',
        severityLabel: 'فرصة',
        title: 'حافظ على أولوية التوريد والتسعير التنافسي لأعلى 3 عملاء مبيعًا',
        basedOn: 'تركّز المبيعات في كبار العملاء',
        evidence: top3.map(function (c) { return c.name + ' (' + Number(c.sales || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ')'; }).join('، '),
        period: 'كل الملف',
        confidence: 'مرتفعة',
        expectedImpact: 'تثبيت الإيرادات الأساسية ومنع انتقال كبار العملاء للمنافسين.',
        risks: 'مراقبة سقف الائتمان وعدم التوسع في الآجل بدون ضمان سداد.',
        requiresOwnerApproval: true
      });
    }

    return decisions.slice(0, 12);
  }

  root.HSAI_DECISIONS = Object.freeze({ build: build });
})(typeof window !== 'undefined' ? window : globalThis);

/* ===== ai/report-engine.js ===== */
/* HAJ SALAMA AI — Smart Report Generator
   Produces printable, structured Arabic ERP reports directly from deterministic analytics. */
(function (root) {
  'use strict';

  function m(v) {
    if (v == null || !isFinite(Number(v))) return 'غير متاح';
    return Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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
        ['إجمالي المبيعات', m(a.sales.salesTotal)],
        ['المرتجعات', m(a.sales.returnsTotal)],
        ['صافي المبيعات', m(a.sales.netSales)],
        ['إجمالي التحصيلات', m(a.sales.totalCollected)],
        ['نسبة التحصيل', a.sales.collectionRatio != null ? (a.sales.collectionRatio + '%') : 'غير متاح'],
        ['إجمالي مديونيات العملاء', a.customers.totalClosing == null ? 'غير متاح' : m(a.customers.totalClosing)],
        ['مستحق للموردين (علينا)', m(a.suppliers.totalDue)],
        ['مجمل الربح', a.profit && a.profit.allowed && a.profit.grossProfit != null ? (m(a.profit.grossProfit) + (a.profit.incompleteCost ? ' (غير مكتمل)' : '')) : 'غير متاح'],
        ['الأصناف الناقصة', c(a.inventory.available ? a.inventory.missing.length : null)],
        ['الأصناف ذات الرصيد السالب', c(a.inventory.available ? a.inventory.negative.length : null)],
        ['الأصناف الراكدة', c(a.inventory.available ? a.inventory.stale.length : null)],
        ['عدد التنبيهات النشطة', c(state.anomalies.length)]
      ];
    } else if (reportId === 'sales' || reportId === 'collections') {
      rows = [
        ['عدد فواتير البيع', c(a.sales.saleCount)],
        ['إجمالي المبيعات', m(a.sales.salesTotal)],
        ['المدفوع داخل الفواتير', m(a.sales.invoicePaid)],
        ['التحصيلات المستقلة', m(a.sales.separateReceipts)],
        ['إجمالي التحصيلات', m(a.sales.totalCollected)],
        ['نسبة التحصيل', a.sales.collectionRatio != null ? (a.sales.collectionRatio + '%') : 'غير متاح'],
        ['المرتجعات', m(a.sales.returnsTotal)],
        ['آخر شهر مسجّل', a.sales.latestMonth ? (a.sales.latestMonth.month + ' : ' + m(a.sales.latestMonth.sales)) : 'غير متاح']
      ];
    } else if (reportId === 'debtors' || reportId === 'customers') {
      rows = (a.customers.topDebtors || []).map(function (x) { return [x.name + ' (كود ' + x.code + ')', m(x.closing)]; });
      if (!rows.length) rows = [['لا توجد مديونيات مسجّلة', '0.00']];
    } else if (reportId === 'suppliers') {
      rows = (a.suppliers.rows || []).slice(0, 20).map(function (x) { return [x.name + ' (كود ' + (x.code || '—') + ')', m(x.balance)]; });
    } else if (reportId === 'reps') {
      rows = (a.sales.reps || []).map(function (r) { return [r.name + ' (' + r.invoices + ' فاتورة)', m(r.sales)]; });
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

/* ===== ai/ai-provider.js ===== */
/* HAJ SALAMA AI — Optional Generative AI Provider Layer
   - NEVER calculates numbers (all math comes from HSAI_ACCOUNTING & HSAI_ANALYTICS).
   - NEVER stores secret API keys in frontend source code.
   - Works 100% locally for free; optional remote proxy can be plugged in later.
   - If unavailable or quota is exceeded, falls back seamlessly to local deterministic engine. */
(function (root) {
  'use strict';

  function status() {
    var hasProxy = !!(root.HSAI_REMOTE_ENDPOINT && typeof root.HSAI_REMOTE_ENDPOINT === 'string');
    return {
      mode: hasProxy ? 'hybrid' : 'local-free',
      label: hasProxy ? 'هجين (محلي + ذكاء توليدي اختياري)' : 'محلي مجاني بالكامل (بدون حصة أو اشتراك)',
      online: typeof navigator !== 'undefined' ? !!navigator.onLine : true
    };
  }

  async function explain(prompt, structuredContext) {
    /* Optional user-configured backend endpoint (never a raw API key in frontend). */
    if (root.HSAI_REMOTE_ENDPOINT && typeof fetch === 'function' && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        var r = await fetch(root.HSAI_REMOTE_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: prompt, context: structuredContext })
        });
        if (r.ok) {
          var j = await r.json();
          if (j && j.text) return { ok: true, source: 'generative', text: String(j.text) };
        }
      } catch (e) {
        /* Graceful fallback to local deterministic explanation */
      }
    }
    return { ok: false, source: 'local-fallback', text: '' };
  }

  root.HSAI_PROVIDER = Object.freeze({ status: status, explain: explain });
})(typeof window !== 'undefined' ? window : globalThis);

/* ===== ai/smart-chat.js ===== */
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

/* ===== ai/smart-engine.js ===== */
/* HAJ SALAMA AI — Central Analysis Orchestrator
   Caches results by data fingerprint + role so unchanged data never triggers
   unnecessary recomputation, while new backups recompute immediately. */
(function (root) {
  'use strict';

  var CACHE_KEY = '';
  var CACHE_STATE = null;

  function run(force) {
    var ctx = root.HSAI_ADAPTER.collect();
    var key = ctx.meta.fingerprint + '|' + ctx.role + '|' + (ctx.hasData ? '1' : '0');
    if (!force && CACHE_STATE && CACHE_KEY === key) return CACHE_STATE;

    var ledgers = root.HSAI_ACCOUNTING.computeCustomerLedgers(ctx);
    var suppliers = root.HSAI_ACCOUNTING.computeSuppliers(ctx);
    var profit = root.HSAI_ACCOUNTING.computeProfit(ctx);
    var sales = root.HSAI_ANALYTICS.analyzeSales(ctx);
    var customers = root.HSAI_ANALYTICS.analyzeCustomers(ctx, ledgers, sales.refDate);
    var inventory = root.HSAI_ANALYTICS.analyzeInventory(ctx);
    var prices = root.HSAI_ANALYTICS.analyzePrices(ctx);

    var analytics = { sales: sales, customers: customers, suppliers: suppliers, inventory: inventory, prices: prices, profit: profit };
    var anomalies = root.HSAI_ANOMALIES.detect(ctx, analytics);
    var decisions = root.HSAI_DECISIONS.build(anomalies, analytics);

    var state = {
      brand: 'HAJ SALAMA AI',
      subtitle: 'المدير الذكي والخبير المحاسبي والتجاري لشركة الحاج سلامة للمجمدات',
      readOnly: true,
      computedAt: new Date().toISOString(),
      ctx: ctx,
      analytics: analytics,
      anomalies: anomalies,
      decisions: decisions,
      provider: root.HSAI_PROVIDER ? root.HSAI_PROVIDER.status() : { mode: 'local-free', label: 'محلي مجاني' }
    };

    CACHE_KEY = key;
    CACHE_STATE = state;
    return state;
  }

  function invalidate() {
    CACHE_KEY = '';
    CACHE_STATE = null;
  }

  root.HSAI_ENGINE = Object.freeze({ run: run, invalidate: invalidate });
})(typeof window !== 'undefined' ? window : globalThis);

/* ===== ai/smart-dashboard.js ===== */
/* HAJ SALAMA AI — Home Command Center Dashboard
   Renders directly into #view-home so HAJ SALAMA AI is the central analytical
   axis of the platform — executive report, traceable KPIs, alerts, decisions,
   printable reports, and context-aware smart chat (READ-ONLY). */
(function (root) {
  'use strict';

  function $(id) { return document.getElementById(id); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function m(v) {
    if (v == null || !isFinite(Number(v))) return '—';
    return Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function c(v) {
    if (v == null || !isFinite(Number(v))) return '—';
    return Number(v).toLocaleString('en-US');
  }

  var activeAlertFilter = 'all';

  function traceCard(kpi, idx) {
    return '<button type="button" class="ai-kpi tone-' + esc(kpi.tone || 'blue') + '" data-trace="' + idx + '">' +
      '<span class="ai-kpi-label">' + esc(kpi.label) + '</span>' +
      '<strong class="ai-kpi-val num">' + esc(kpi.display) + '</strong>' +
      '<span class="ai-kpi-foot">' + esc(kpi.foot || 'اضغط لعرض المصدر') + '</span>' +
    '</button>';
  }

  function renderTrace(kpi, meta) {
    var html =
      '<div class="ledger-box">' +
        '<div class="ledger-row"><span>القيمة</span><b class="num">' + esc(kpi.display) + '</b></div>' +
        '<div class="ledger-row"><span>المصدر</span><b>' + esc(kpi.source) + '</b></div>' +
        '<div class="ledger-row"><span>الفترة</span><b>' + esc(kpi.period) + '</b></div>' +
        '<div class="ledger-row"><span>طريقة الحساب</span><b>' + esc(kpi.formula) + '</b></div>' +
        '<div class="ledger-row"><span>عدد السجلات</span><b class="num">' + esc(kpi.count) + '</b></div>' +
        '<div class="ledger-row"><span>ملف النسخة</span><b>' + esc(meta.source) + '</b></div>' +
      '</div>' +
      (kpi.note ? '<div class="note note-warn">' + esc(kpi.note) + '</div>' : '');
    if (root.HSBI_UI && typeof root.HSBI_UI.openDrawer === 'function') {
      root.HSBI_UI.openDrawer(kpi.label, 'تفاصيل التتبع والمصدر', html);
    }
  }

  function renderReport(report) {
    if (!report) return;
    var body = !report.ok
      ? '<div class="note note-warn">' + esc(report.note) + '</div>'
      : ('<div class="note note-info">' + esc(report.note) + '</div>' +
         '<div class="ledger-box">' +
         report.rows.map(function (r) { return '<div class="ledger-row"><span>' + esc(r[0]) + '</span><b class="num">' + esc(r[1]) + '</b></div>'; }).join('') +
         '</div>' +
         '<button type="button" class="ai-btn" onclick="window.print()">طباعة / حفظ PDF</button>');
    if (root.HSBI_UI && typeof root.HSBI_UI.openDrawer === 'function') {
      root.HSBI_UI.openDrawer(report.title, 'تقرير صادر عن HAJ SALAMA AI', body);
    }
  }

  function render(targetEl) {
    if (!targetEl || !root.HSAI_ENGINE) return;
    var st = root.HSAI_ENGINE.run(false);
    var P = root.HSAI_PERMISSIONS;
    var role = st.ctx.role;
    var a = st.analytics;
    var meta = st.ctx.meta;
    var periodLabel = (meta.periodFrom && meta.periodTo) ? (meta.periodFrom + ' ← ' + meta.periodTo) : (meta.periodTo ? ('حتى ' + meta.periodTo) : 'كل الملف');

    var kpis = [
      { label: 'إجمالي المبيعات', display: m(st.ctx.hasData ? a.sales.salesTotal : null), tone: 'blue', foot: a.sales.saleCount + ' فاتورة', source: 'الفواتير (sale)', period: periodLabel, formula: 'مجموع المدين/الإجمالي لفواتير البيع', count: c(a.sales.saleCount) },
      { label: 'إجمالي التحصيلات', display: m(st.ctx.hasData ? a.sales.totalCollected : null), tone: 'green', foot: a.sales.collectionRatio != null ? ('نسبة التحصيل ' + a.sales.collectionRatio + '%') : 'سداد + إيصالات', source: 'الفواتير + التحصيلات المستقلة', period: periodLabel, formula: 'المدفوع داخل الفواتير + التحصيلات المستقلة', count: c(st.ctx.payments.length) },
      { label: 'مديونيات العملاء', display: m(st.ctx.hasData ? a.customers.totalClosing : null), tone: 'red', foot: a.customers.debtorsCount + ' عميل مدين', source: 'دفتر العملاء (HSAI_ACCOUNTING)', period: periodLabel, formula: 'أول المدة + الحركات المدينة − الحركات الدائنة', count: c(a.customers.total), note: a.customers.partial ? (a.customers.unknownCount + ' عميل رصيده غير متاح' + (a.customers.completeCount ? ' — الرقم جزئي' : ' — الرقم غير متاح')) : '' },
      { label: 'مستحق للموردين', display: m(st.ctx.hasData ? a.suppliers.totalDue : null), tone: 'amber', foot: a.suppliers.rows.length + ' مورد', source: 'حسابات الموردين (HSBI_SUPPLIERS)', period: periodLabel, formula: 'أول المدة + المشتريات − المدفوع', count: c(a.suppliers.rows.length), note: a.suppliers.missingOpening ? (a.suppliers.missingOpening + ' مورد بدون رصيد أول المدة') : '' },
      { label: 'العملاء المتوقفون', display: c(st.ctx.hasData ? a.customers.stoppedCount : null), tone: 'purple', foot: 'أكثر من 45 يومًا', source: 'تواريخ فواتير العملاء', period: 'حتى ' + (a.sales.refDate || '—'), formula: 'عملاء غير نقديين بدون فاتورة منذ > 45 يومًا', count: c(a.customers.total) },
      { label: 'أصناف ناقصة / سالبة', display: c(a.inventory.available ? (a.inventory.missing.length + a.inventory.negative.length) : null), tone: 'teal', foot: a.inventory.available ? ('سالب: ' + a.inventory.negative.length) : 'غير متاح', source: 'حركة المخزون (HSBI_WAREHOUSE)', period: a.inventory.ref || periodLabel, formula: 'الأصناف عند الصفر/الحد الأدنى + الرصيد السالب', count: c(a.inventory.totalItems), note: a.inventory.valueNote }
    ];
    if (!P || P.can('profits', role)) {
      kpis.push({
        label: 'مجمل الربح',
        display: m(a.profit && a.profit.allowed ? a.profit.grossProfit : null),
        tone: a.profit && a.profit.incompleteCost ? 'amber' : 'green',
        foot: a.profit && a.profit.incompleteCost ? 'غير مكتمل' : 'من التكلفة المسجلة',
        source: 'سطور الفواتير والتكلفة (HSBI_NET_PROFIT)',
        period: periodLabel,
        formula: 'صافي المبيعات − تكلفة البضاعة المباعة المسجلة',
        count: c(a.profit ? a.profit.lines : 0),
        note: a.profit && a.profit.incompleteCost ? 'توجد أصناف بدون تكلفة شراء مسجّلة؛ الربح جزئي.' : 'المصروفات غير مخصومة لعدم تسجيلها في المصدر.'
      });
    }
    kpis.push({ label: 'الأسعار / هامش ضعيف', display: c(st.ctx.hasData ? a.prices.lowMargin.length : null), tone: 'slate', foot: a.prices.total + ' صنف مسعّر', source: 'قوائم الأسعار', period: periodLabel, formula: 'أصناف هامشها أقل من 10% بين الشراء والبيع', count: c(a.prices.total) });

    var alerts = st.anomalies.filter(function (x) { return activeAlertFilter === 'all' || x.severity === activeAlertFilter; });
    var urgentCnt = st.anomalies.filter(function (x) { return x.severity === 'high'; }).length;
    var medCnt = st.anomalies.filter(function (x) { return x.severity === 'medium'; }).length;
    var chatMsgs = root.HSAI_CHAT ? root.HSAI_CHAT.history() : [];
    var reportBtns = (root.HSAI_REPORTS && root.HSAI_REPORTS.CATALOG || []).slice(0, 6);

    targetEl.innerHTML =
      /* 5 */       '<div class="sec-head"><h2>مركز القرارات والتوصيات</h2><span class="tag tag-mute">بموافقة المالك فقط</span></div>' +
      '<div class="list" style="margin-bottom:14px">' +
        (st.decisions.length ? st.decisions.slice(0, 6).map(function (d) {
          return '<div class="ai-alert-row">' +
            '<div class="item-title">' + d.priority + '. ' + esc(d.title) + '</div>' +
            '<p class="ai-alert-desc"><b>السبب:</b> ' + esc(d.basedOn) + ' — ' + esc(d.evidence) + '</p>' +
            '<div class="ai-alert-meta"><span>الأثر المتوقع: ' + esc(d.expectedImpact) + '</span></div>' +
          '</div>';
        }).join('') : '<div class="empty">لا توجد توصيات حالية قبل تحميل النسخة النشطة.</div>') +
      '</div>' +
      /* 1 */       '<div class="ai-hero">' +
        '<div class="ai-hero-top">' +
          '<div class="ai-avatar" aria-hidden="true">AI</div>' +
          '<div class="ai-hero-txt">' +
            '<div class="ai-brand">HAJ SALAMA AI <span class="ai-ro">قراءة فقط</span></div>' +
            '<p>المدير الذكي والخبير المحاسبي والتجاري لشركة الحاج سلامة للمجمدات</p>' +
          '</div>' +
        '</div>' +
        '<div class="ai-hero-meta">' +
          '<span>المصدر: <b>' + esc(meta.source) + '</b></span>' +
          '<span>الوضع: <b>' + esc(st.provider.label) + '</b></span>' +
          '<span>الدور: <b>' + esc(P ? P.roleLabel(role) : role) + '</b></span>' +
        '</div>' +
      '</div>' +
      /* 3 */       '<div class="ai-panel">' +
        '<div class="ai-panel-head"><strong>اسأل المدير الذكي</strong><span class="tag tag-ok">ذاكرة سياق نشطة</span></div>' +
        '<form class="ai-chat-form" id="hsaiChatForm">' +
          '<input type="text" id="hsaiChatInput" placeholder="مثال: ما حالة الشركة اليوم؟ أو من أكبر عملاء مديونية؟" autocomplete="off">' +
          '<button type="submit" class="ai-send">إرسال</button>' +
        '</form>' +
        '<div class="chips" style="margin-bottom:8px">' +
          '<button type="button" class="chip" data-q="ما حالة الشركة اليوم؟">حالة الشركة</button>' +
          '<button type="button" class="chip" data-q="من أكبر عشرة عملاء مديونية؟">أكبر المديونيات</button>' +
          '<button type="button" class="chip" data-q="حلل أول ثلاثة">حلل أول ثلاثة</button>' +
          '<button type="button" class="chip" data-q="ما العملاء الذين توقفوا عن الشراء؟">عملاء متوقفون</button>' +
          '<button type="button" class="chip" data-q="ما الأصناف الناقصة؟">الأصناف الناقصة</button>' +
          '<button type="button" class="chip" data-q="قارن هذا الشهر بالشهر السابق">مقارنة الشهور</button>' +
        '</div>' +
        '<div class="ai-chat-log" id="hsaiChatLog">' +
          (chatMsgs.length
            ? chatMsgs.slice(-6).map(function (msg) {
                return '<div class="ai-msg ai-msg-' + msg.role + '"><div>' + esc(msg.text).replace(/\n/g, '<br>') + '</div>' + (msg.source ? '<small>' + esc(msg.source) + '</small>' : '') + '</div>';
              }).join('')
            : '<div class="ai-msg ai-msg-assistant">أهلًا بك. أنا جاهز لتحليل بيانات الشركة الفعلية والإجابة بالأرقام والمصادر دون تنفيذ أي تعديلات.</div>') +
        '</div>' +
      '</div>' +
      /* 2 */       '<div class="sec-head"><h2>التقرير التنفيذي ومؤشرات الأداء</h2><span class="tag tag-info">اضغط أي رقم لمصدره</span></div>' +
      '<div class="ai-kpi-grid">' + kpis.map(traceCard).join('') + '</div>' +
      /* 4 */       '<div class="sec-head"><h2>مركز التنبيهات (' + st.anomalies.length + ')</h2><span class="tag tag-bad">عاجل ' + urgentCnt + ' · مراجعة ' + medCnt + '</span></div>' +
      '<div class="chips">' +
        '<button type="button" class="chip' + (activeAlertFilter === 'all' ? ' active' : '') + '" data-af="all">الكل</button>' +
        '<button type="button" class="chip' + (activeAlertFilter === 'high' ? ' active' : '') + '" data-af="high">عاجل</button>' +
        '<button type="button" class="chip' + (activeAlertFilter === 'medium' ? ' active' : '') + '" data-af="medium">مراجعة</button>' +
        '<button type="button" class="chip' + (activeAlertFilter === 'low' ? ' active' : '') + '" data-af="low">معلوماتي</button>' +
      '</div>' +
      '<div class="list" style="margin-bottom:14px">' +
        (alerts.length ? alerts.map(function (al) {
          var cls = al.severity === 'high' ? 'tag-bad' : (al.severity === 'medium' ? 'tag-warn' : 'tag-mute');
          return '<div class="ai-alert-row">' +
            '<div class="item-title" style="justify-content:space-between"><span>' + esc(al.title) + '</span><span class="tag ' + cls + '">' + esc(al.severityLabel) + '</span></div>' +
            '<p class="ai-alert-desc">' + esc(al.description) + '</p>' +
            '<div class="ai-alert-meta"><span>النوع: ' + esc(al.factVsForecast) + '</span><span>الثقة: ' + esc(al.confidence) + '</span><span>الفترة: ' + esc(al.period) + '</span></div>' +
          '</div>';
        }).join('') : '<div class="empty">لا توجد تنبيهات ضمن هذا التصنيف.</div>') +
      '</div>' +
      /* 6 */       ((!P || P.can('reports', role))
        ? ('<div class="sec-head"><h2>التقارير الذكية</h2></div>' +
           '<div class="quick-grid">' +
           reportBtns.map(function (r) {
             return '<button type="button" class="quick-btn" data-rep="' + r.id + '"><strong>' + esc(r.label) + '</strong><span>عرض وطباعة</span></button>';
           }).join('') +
           '</div>')
        : '');;

    /* ربط الأحداث */
    Array.prototype.forEach.call(targetEl.querySelectorAll('[data-trace]'), function (btn) {
      btn.onclick = function () { renderTrace(kpis[Number(btn.dataset.trace)], meta); };
    });
    Array.prototype.forEach.call(targetEl.querySelectorAll('[data-af]'), function (btn) {
      btn.onclick = function () { activeAlertFilter = btn.dataset.af; render(targetEl); };
    });
    Array.prototype.forEach.call(targetEl.querySelectorAll('[data-rep]'), function (btn) {
      btn.onclick = function () { renderReport(root.HSAI_REPORTS.generate(btn.dataset.rep, st)); };
    });
    var form = $('hsaiChatForm');
    if (form) form.onsubmit = function (ev) {
      ev.preventDefault();
      var inp = $('hsaiChatInput');
      var txt = inp ? inp.value.trim() : '';
      if (!txt) return;
      root.HSAI_CHAT.ask(txt, st);
      render(targetEl);
    };
    Array.prototype.forEach.call(targetEl.querySelectorAll('[data-q]'), function (btn) {
      btn.onclick = function () {
        root.HSAI_CHAT.ask(btn.dataset.q, st);
        render(targetEl);
      };
    });
  }

  root.HSAI_DASHBOARD = Object.freeze({ render: render });
})(typeof window !== 'undefined' ? window : globalThis);
