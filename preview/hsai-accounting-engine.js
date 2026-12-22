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
      if (!m) { m = { sales: 0, returns: 0, invPaid: 0, receipts: 0, count: 0, lastDate: '', firstDate: '', debit: 0, credit: 0, incomplete: false }; moveByCode.set(k, m); }
      var d = (v.debtor != null && isFinite(Number(v.debtor))) ? Number(v.debtor) : null;
      var cr = (v.creditor != null && isFinite(Number(v.creditor))) ? Number(v.creditor) : null;
      if (d == null || cr == null) m.incomplete = true;
      m.debit += d || 0;
      m.credit += cr || 0;
      if (v.kind === 'sale') { m.sales += num(v.total); m.invPaid += cr || 0; m.count++; }
      else { m.returns += num(v.total); }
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
      if (!m) { m = { sales: 0, returns: 0, invPaid: 0, receipts: 0, count: 0, lastDate: '', firstDate: '', debit: 0, credit: 0, incomplete: false }; moveByCode.set(k, m); }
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
      var m = moveByCode.get(code) || { sales: 0, returns: 0, invPaid: 0, receipts: 0, count: 0, lastDate: '', firstDate: '', debit: 0, credit: 0, incomplete: false };
      var isCash = isCashCustomer(c);
      var opening = null, closing = null, complete = false;

      if (codeCounts.get(code) === 1 && A && typeof A.account === 'function' && ctx.raw) {
        try {
          var acc = A.account(ctx.raw, code);
          /* غياب رصيد أول المدة = صفر (قاعدة المنصة)، والرصيد غير متاح بس لو closing نفسه null. */
          opening = (acc && acc.opening && acc.opening.available) ? round2(acc.opening.amount) : 0;
          if (acc && acc.closing != null) { closing = round2(acc.closing); complete = true; }
        } catch (e) {}
      }
      if (!complete && codeCounts.get(code) === 1 && openByCode.has(code) && !dupOpen.has(code) && openByCode.get(code) != null) {
        /* عرض فقط — الرصيد الجاري لا يُحسب هنا، مصدره HSBI_ACCOUNTS فقط */
        opening = round2(openByCode.get(code));
      }
      if (m.incomplete) complete = false;

      if (!isCash) {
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
