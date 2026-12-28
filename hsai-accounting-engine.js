/* HAJ SALAMA AI — Deterministic Accounting Engine
   All financial math runs deterministically in JS — NEVER delegated to an LLM.
   Strictly preserves platform accounting rules:
   - Customer balance = Opening + Debits - Credits (overpayment yields credit balance)
   - Never confuses single-invoice remaining with total customer balance
   - Zero and negative balances are preserved, never hidden or dropped
   - Full running account statement per customer & supplier (opening, date, type, ref, debit, credit, balanceBefore, balanceAfter)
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

  /* v265: «عميل نقدي» مش عميل — القاعدة من محرك الحسابات نفسه (HSBI_ACCOUNTS.isCash)،
     ولو مش متاح: الاسم «عميل نقدي». قبل كده كان بيتحسب عميل بكود "1" وبس،
     فكان بيظهر في عدّ العملاء وفي أكبر المدينين. */
  function isCashCustomer(c) {
    if (root.HSBI_ACCOUNTS && typeof root.HSBI_ACCOUNTS.isCash === 'function') {
      try { return root.HSBI_ACCOUNTS.isCash(c); } catch (e) { }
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
    var totalClosing = 0, totalPositive = 0, totalOpening = 0, debtorsCount = 0, creditCount = 0, zeroCount = 0, unknownCount = 0, completeCount = 0;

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
      /* الفواتير المستقبلية بتدخل الرصيد زي شاشة العملاء بالظبط (مفيش cutoff خفي). */
      if (complete && closing != null) {
        var futDelta = 0;
        (ctx.futureInvoices || []).forEach(function (fv) {
          if (!fv || normCode(fv.customer_code) !== code) return;
          var fdr = num(fv.debtor) || 0, fcr = num(fv.creditor) || 0;
          futDelta += (String(fv.kind) === 'saleback' ? -(num(fv.total) || 0) : fdr) - fcr;
        });
        if (futDelta) closing = round2(closing + futDelta);
      }
      if (m.incomplete) complete = false;

      if (!isCash) {
        if (complete && closing != null) {
          completeCount++;
          totalOpening += opening || 0;
          totalClosing += closing;
          if (closing > 0.01) totalPositive += closing;
          if (closing > 0.01) debtorsCount++;
          else if (closing < -0.01) creditCount++;
          else zeroCount++;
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
      totalClosing: completeCount ? round2(totalPositive) : null,
      totalPositive: completeCount ? round2(totalPositive) : null,
      totalNet: completeCount ? round2(totalClosing) : null,
      completeCount: completeCount,
      partial: unknownCount > 0,
      debtorsCount: debtorsCount,
      creditCount: creditCount,
      zeroCount: zeroCount,
      unknownCount: unknownCount
    };
  }

  /* Full running account statement for a customer:
     opening + all actual movements chronologically (overpayments reduce prior debt & yield credit balance) */
  /* v266: فهرسة السياق مرة واحدة لكل نسخة بيانات — بدل ما كل كشف عميل يمسح
     كل الفواتير والدفعات (900 عميل × 10 آلاف فاتورة = تجميد أول رسم).
     الفهرس بيحافظ على ترتيب الصفوف الأصلي جوه كل كود، فالناتج **مطابق بالحرف**
     لكشف الحساب القديم (نفس الصفوف، نفس الترتيب، نفس الأرصدة). */
  var __ctxIndex = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function ctxIndex(ctx) {
    if (!ctx) return null;
    if (__ctxIndex && __ctxIndex.has(ctx)) return __ctxIndex.get(ctx);
    var ix = {
      custByCode: Object.create(null),
      openByCode: Object.create(null),
      invByCode: Object.create(null),
      payByCode: Object.create(null),
      buyByCode: Object.create(null)
    };
    (ctx.customers || []).forEach(function (c) { var k = normCode(c && c.code); if (k && !ix.custByCode[k]) ix.custByCode[k] = c; });
    (ctx.openings || []).forEach(function (o) { if (!o) return; var k = normCode(o.customer_code != null ? o.customer_code : o.code); if (!k) return; (ix.openByCode[k] || (ix.openByCode[k] = [])).push(o); });
    (ctx.invoices || []).forEach(function (v) { if (!v) return; var k = normCode(v.customer_code); if (!k) return; (ix.invByCode[k] || (ix.invByCode[k] = [])).push(v); });
    (ctx.payments || []).forEach(function (p) { if (!p) return; var k = normCode(p.customer_code); if (!k) return; (ix.payByCode[k] || (ix.payByCode[k] = [])).push(p); });
    (ctx.buyInvoices || []).forEach(function (b) { if (!b) return; var k = normCode(b.supplier_code); if (!k) return; (ix.buyByCode[k] || (ix.buyByCode[k] = [])).push(b); });
    if (__ctxIndex) __ctxIndex.set(ctx, ix);
    return ix;
  }

  function buildCustomerStatement(ctx, customerCode) {
    var code = normCode(customerCode);
    if (!ctx || !code) return { found: false, code: code, rows: [], opening: 0, closing: 0, totalDebit: 0, totalCredit: 0 };

    var __ix = ctxIndex(ctx) || {};
    var customer = (__ix.custByCode && __ix.custByCode[code]) || null;
    var opening = 0;
    var openingFound = false;
    var duplicateOpening = false;
    ((__ix.openByCode && __ix.openByCode[code]) || []).forEach(function (o) {
      if (!o) return;
      if (normCode(o.customer_code != null ? o.customer_code : o.code) !== code) return;
      if (openingFound) { duplicateOpening = true; return; }
      if (o.amount != null && isFinite(Number(o.amount))) {
        opening = round2(o.amount);
        openingFound = true;
      }
    });

    var entries = [];
    var seq = 0;
    ((__ix.invByCode && __ix.invByCode[code]) || []).forEach(function (v) {
      if (!v || isOpeningRow(v)) return;
      if (v.kind !== 'sale' && v.kind !== 'saleback') return;
      var ref = String(v.invoice_no || v.no || v.ref || v.id || '');
      var debit = v.debtor != null && isFinite(Number(v.debtor))
        ? round2(v.debtor)
        : (v.kind === 'sale' ? round2(v.total) : 0);
      var credit = v.creditor != null && isFinite(Number(v.creditor))
        ? round2(v.creditor)
        : (v.kind === 'saleback' ? round2(v.total) : 0);
      var isCashSettle = String(v.statement || '').trim() === 'سداد نقدي';
      var rowType = isCashSettle ? 'سداد نقدي / دفعة' : (v.kind === 'sale' ? 'فاتورة بيع' : 'مرتجع بيع');
      entries.push({
        date: String(v.date || ''),
        seq: seq++,
        type: rowType,
        ref: ref,
        debit: isCashSettle ? 0 : debit,
        credit: credit
      });
    });

    ((__ix.payByCode && __ix.payByCode[code]) || []).forEach(function (p) {
      if (!p) return;
      var amt = round2(p.amount);
      entries.push({
        date: String(p.date || ''),
        seq: seq++,
        type: 'سند قبض / تحصيل',
        ref: String(p.voucher_no || p.no || p.ref || p.id || ''),
        debit: 0,
        credit: amt
      });
    });

    entries.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      return a.seq - b.seq;
    });

    var running = opening;
    var totalDebit = 0;
    var totalCredit = 0;
    var rows = entries.map(function (e) {
      var before = round2(running);
      running = round2(running + e.debit - e.credit);
      totalDebit = round2(totalDebit + e.debit);
      totalCredit = round2(totalCredit + e.credit);
      return {
        date: e.date,
        type: e.type,
        ref: e.ref,
        debit: e.debit,
        credit: e.credit,
        balanceBefore: before,
        balanceAfter: running
      };
    });

    var balanceType = running > 0.01 ? 'debit' : (running < -0.01 ? 'credit' : 'zero');
    return {
      found: !!customer || rows.length > 0 || openingFound,
      code: code,
      name: customer ? String(customer.name || ('عميل ' + code)) : ('عميل ' + code),
      opening: opening,
      openingFound: openingFound,
      duplicateOpening: duplicateOpening,
      totalDebit: totalDebit,
      totalCredit: totalCredit,
      closing: running,
      balanceType: balanceType,
      rows: rows
    };
  }

  /* Full running account statement for a supplier:
     opening + purchases (debit/due) - payments/returns (credit/paid) */
  function buildSupplierStatement(ctx, supplierKey) {
    var key = normCode(supplierKey);
    if (!ctx || !key) return { found: false, key: key, rows: [], opening: 0, closing: 0, totalDebit: 0, totalCredit: 0 };

    var suppliers = Array.isArray(ctx.suppliersTable) ? ctx.suppliersTable : [];
    var supplier = suppliers.find(function (s) {
      return normCode(s && (s.code != null ? s.code : s.id)) === key ||
        String((s && s.name) || '').trim() === String(supplierKey || '').trim();
    }) || null;

    var opening = (supplier && supplier.opening != null && isFinite(Number(supplier.opening)))
      ? round2(supplier.opening)
      : 0;
    var missingOpening = !(supplier && supplier.opening != null && isFinite(Number(supplier.opening)));

    var entries = [];
    var seq = 0;
    var buyInvoices = Array.isArray(ctx.buyInvoices) ? ctx.buyInvoices : [];
    buyInvoices.forEach(function (b) {
      if (!b || isOpeningRow(b)) return;
      if (/رصيد\s*سابق/.test(String(b.statement || ''))) return;
      var bCode = normCode(b.supplier_code != null ? b.supplier_code : b.supplier_id);
      var bName = String(b.supplier_name || b.supplier || '').trim();
      var match = (bCode && bCode === key) || (supplier && bName && bName === String(supplier.name || '').trim()) || (bName && bName === String(supplierKey || '').trim());
      if (!match) return;
      /* قاعدة فاتورة الشراء (زي كشف حساباتي بالحرف):
         creditor = قيمة الفاتورة · debtor = المدفوع على الفاتورة.
         (فاتورة البيع العكس: creditor = المدفوع.)
         قبل كده كنا بناخد المدفوع من creditor فكل فاتورة كانت بتطلع «مدفوعة بالكامل». */
      var stmtTxt = String(b.statement || '').trim();
      var cashType = String(b.type || b.type_label || '').trim().toLowerCase();
      var isCash = /^سداد\s*نقدي$/.test(stmtTxt) || /^(?:payment|cash_payment|سداد نقدي)$/.test(cashType);
      var returnTypes = [b.kind, b.type_label, b.type, stmtTxt].map(function (x) { return String(x || '').trim().toLowerCase(); });
      var isReturn = returnTypes.some(function (returnType) {
        return /^(?:buyback|purchaseback|return|back)$/.test(returnType) ||
          /^(?:فاتورة\s+)?(?:مرتجع|رد)\s+شراء(?:\s+رقم\s+\d+)?$/.test(returnType);
      });
      var value = round2(b.creditor != null ? b.creditor : b.total);
      var paid = round2(b.debtor != null ? b.debtor : b.paid);
      if (isCash) {
        entries.push({ date: String(b.date || ''), seq: seq++, type: 'سداد نقدي', ref: String(b.number || b.invoice_no || b.no || b.ref || b.id || ''), debit: 0, credit: paid });
        return;
      }
      entries.push({
        date: String(b.date || ''),
        seq: seq++,
        type: isReturn ? 'مرتجع شراء' : 'فاتورة شراء',
        ref: String(b.number || b.invoice_no || b.no || b.ref || b.id || ''),
        debit: isReturn ? 0 : value,
        credit: isReturn ? (value > 0 ? value : paid) : paid
      });
    });

    entries.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      return a.seq - b.seq;
    });

    var running = opening;
    var totalDebit = 0;
    var totalCredit = 0;
    var rows = entries.map(function (e) {
      var before = round2(running);
      running = round2(running + e.debit - e.credit);
      totalDebit = round2(totalDebit + e.debit);
      totalCredit = round2(totalCredit + e.credit);
      return {
        date: e.date,
        type: e.type,
        ref: e.ref,
        debit: e.debit,
        credit: e.credit,
        balanceBefore: before,
        balanceAfter: running
      };
    });

    return {
      found: !!supplier || rows.length > 0,
      key: key,
      name: supplier ? String(supplier.name || key) : String(supplierKey || key),
      opening: opening,
      missingOpening: missingOpening,
      totalDebit: totalDebit,
      totalCredit: totalCredit,
      closing: running,
      balanceType: running > 0.01 ? 'due' : (running < -0.01 ? 'advance' : 'zero'),
      rows: rows
    };
  }

  function computeSuppliers(ctx) {
    if (root.HSBI_SUPPLIERS && typeof root.HSBI_SUPPLIERS.list === 'function' && ctx.hasData) {
      try {
        var list = root.HSBI_SUPPLIERS.list() || [];
        /* المجاميع من مصدر واحد (HSBI_SUPPLIERS.totals) — نفس اللي الكارت بيعرضه. */
        var T = (root.HSBI_SUPPLIERS && typeof root.HSBI_SUPPLIERS.totals === 'function') ? root.HSBI_SUPPLIERS.totals() : null;
        var buys = 0, paid = 0, missingOpening = 0;
        list.forEach(function (s) {
          buys += num(s.purchases);
          paid += num(s.paid);
          if (s.noOpening) missingOpening++;
        });
        return {
          rows: list, totalPurchases: round2(buys), totalPaid: round2(paid),
          totalDue: T ? T.due : 0, totalNet: T ? T.net : 0, totalForUs: T ? T.forUs : 0,
          totalAdvance: T ? T.forUs : 0, unknown: T ? T.unknown : 0, missingOpening: missingOpening
        };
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
            netSales: round2(r.sales),
            costOfGoods: (r.gross == null || r.incomplete) ? null : (r.cost == null ? null : round2(r.cost)),
            grossProfit: null, /* مفيش ربح في المنصة */
            noCostQty: round2(r.noCostQty || 0),
            coveredQty: round2(r.coveredQty || 0),
            incompleteCost: r.gross == null || !!r.incomplete || r.tier === 'low',
            costTier: r.tier || 'unknown',
            costCoverage: (r.cov && r.cov.pct != null) ? r.cov.pct : null,
            costUnavailable: (r.cov && r.cov.unavailable != null) ? r.cov.unavailable : null,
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
    buildCustomerStatement: buildCustomerStatement,
    buildSupplierStatement: buildSupplierStatement,
    computeSuppliers: computeSuppliers,
    computeProfit: computeProfit
  });
})(typeof window !== 'undefined' ? window : globalThis);
