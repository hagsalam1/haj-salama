/* HAJ SALAMA AI — Deterministic Reconciliation & Data Integrity Engine
   Strictly Read-Only: NEVER modifies source numbers or hides discrepancies.
   Checks:
   1. Source table coverage (discovered vs extracted — e.g. 4/82 is NOT 100%).
   2. Duplicate keys (customers, items, invoices, opening balances).
   3. Unlinked records (invoices/payments referencing missing customer codes).
   4. Invalid / future dates.
   5. Header-vs-line totals mismatch on invoices with line items.
   6. Zero & negative customer balance preservation + rounding drift audit.
   7. Supplier missing opening balance flags. */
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

  function round2(v) {
    return Math.round(num(v) * 100) / 100;
  }

  function normCode(v) {
    if (root.HSAI_ACCOUNTING && typeof root.HSAI_ACCOUNTING.normCode === 'function') {
      return root.HSAI_ACCOUNTING.normCode(v);
    }
    var s = String(v == null ? '' : v).trim();
    s = s.replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); });
    s = s.replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); });
    if (/^-?\d+\.0+$/.test(s)) s = s.replace(/\.0+$/, '');
    return s;
  }

  function isValidIsoDate(d) {
    if (!d || typeof d !== 'string') return false;
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d.trim());
    if (!m) return false;
    var y = Number(m[1]), mo = Number(m[2]), da = Number(m[3]);
    if (mo < 1 || mo > 12 || da < 1 || da > 31) return false;
    var dt = new Date(Date.UTC(y, mo - 1, da));
    return dt.getUTCFullYear() === y && (dt.getUTCMonth() + 1) === mo && dt.getUTCDate() === da;
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function inspectTableCoverage(ctx) {
    var raw = (ctx && ctx.raw) || {};
    var meta = raw.meta || (ctx && ctx.meta) || {};
    var ext = (ctx && ctx.ext) || raw.ext || {};

    var discovered = [];
    if (Array.isArray(meta.source_tables) && meta.source_tables.length) {
      discovered = meta.source_tables;
    } else if (Array.isArray(ext.catalog) && ext.catalog.length) {
      discovered = ext.catalog;
    } else if (ext.tables && typeof ext.tables === 'object') {
      discovered = Object.keys(ext.tables).map(function (name) {
        var val = ext.tables[name];
        return { name: name, extracted: Array.isArray(val), count: Array.isArray(val) ? val.length : null };
      });
    }

    var discoveredCount = discovered.length;
    var extractedCount = 0;
    var unextractedCount = 0;
    var details = [];

    if (discoveredCount > 0) {
      discovered.forEach(function (t) {
        if (typeof t === 'string') {
          details.push({ name: t, status: 'unknown', count: null });
          unextractedCount++;
        } else if (t && typeof t === 'object') {
          var tName = String(t.name || t.table || t.id || 'unnamed');
          var isExtracted = t.extracted === true || (t.status === 'extracted') || (typeof t.extractedRows === 'number' && t.extractedRows > 0);
          var tCount = t.count != null ? Number(t.count) : (t.rows != null ? Number(t.rows) : (t.extractedRows != null ? Number(t.extractedRows) : null));
          if (isExtracted) {
            extractedCount++;
            details.push({ name: tName, status: 'extracted', count: tCount });
          } else {
            unextractedCount++;
            details.push({ name: tName, status: t.status || 'not_extracted', count: tCount });
          }
        }
      });
    }

    var coveragePct = discoveredCount > 0 ? round2((extractedCount / discoveredCount) * 100) : null;
    return {
      discoveredCount: discoveredCount,
      extractedCount: extractedCount,
      unextractedCount: unextractedCount,
      coveragePct: coveragePct,
      complete: discoveredCount > 0 ? (extractedCount === discoveredCount) : null,
      details: details
    };
  }

  function findDuplicateKeys(arr, keyFn) {
    var counts = new Map();
    var duplicates = [];
    (arr || []).forEach(function (row) {
      if (!row) return;
      var k = keyFn(row);
      if (!k) return;
      counts.set(k, (counts.get(k) || 0) + 1);
    });
    counts.forEach(function (cnt, k) {
      if (cnt > 1) duplicates.push({ key: k, count: cnt });
    });
    return duplicates;
  }

  function reconcile(ctx, analytics) {
    if (!ctx || !ctx.hasData) {
      return {
        status: 'NO_DATA',
        statusLabel: 'لا توجد بيانات محمّلة',
        checkedAt: new Date().toISOString(),
        source: '',
        counts: {},
        tableCoverage: { discoveredCount: 0, extractedCount: 0, unextractedCount: 0, coveragePct: null, complete: null, details: [] },
        issues: [],
        issueCounts: { critical: 0, warning: 0, info: 0 }
      };
    }

    var customers = Array.isArray(ctx.customers) ? ctx.customers : [];
    var invoices = Array.isArray(ctx.invoices) ? ctx.invoices : [];
    var payments = Array.isArray(ctx.payments) ? ctx.payments : [];
    var openings = Array.isArray(ctx.openings) ? ctx.openings : [];
    var items = Array.isArray(ctx.items) ? ctx.items : [];
    var suppliers = Array.isArray(ctx.suppliersTable) ? ctx.suppliersTable : [];

    var refDate = (analytics && analytics.sales && analytics.sales.refDate) ||
      (ctx.meta && ctx.meta.periodTo) ||
      new Date().toISOString().slice(0, 10);

    var issues = [];
    function addIssue(severity, code, title, detail, count, action) {
      issues.push({
        severity: severity,
        code: code,
        title: title,
        detail: detail,
        count: count != null ? count : 1,
        action: action || 'مراجعة يدوية في المصدر'
      });
    }

    /* 1. Source table coverage */
    var tableCoverage = inspectTableCoverage(ctx);
    if (tableCoverage.discoveredCount > 0 && tableCoverage.extractedCount < tableCoverage.discoveredCount) {
      addIssue(
        tableCoverage.coveragePct < 50 ? 'warning' : 'info',
        'TABLE_COVERAGE_INCOMPLETE',
        'استخراج جداول جزئي من النسخة الاحتياطية',
        'تم استخراج ' + tableCoverage.extractedCount + ' جدول من أصل ' + tableCoverage.discoveredCount + ' جدول مكتشف (' + tableCoverage.coveragePct + '%). الجداول غير المستخرجة لا تُعامل كفارغة.',
        tableCoverage.unextractedCount,
        'فحص الجداول غير المستخرجة من مركز فحص النسخ الاحتياطية'
      );
    }

    /* 2. Duplicate keys */
    var dupCustomers = findDuplicateKeys(customers, function (c) { return normCode(c.code); });
    if (dupCustomers.length) {
      addIssue('critical', 'DUP_CUSTOMERS', 'أكواد عملاء مكررة', 'وُجدت ' + dupCustomers.length + ' أكواد عملاء مكررة، أبرزها: ' + dupCustomers.slice(0, 5).map(function (d) { return d.key + ' (×' + d.count + ')'; }).join('، '), dupCustomers.length, 'توحيد أكواد العملاء في المصدر قبل الاعتماد');
    }

    var dupOpenings = findDuplicateKeys(openings, function (o) { return normCode(o.customer_code != null ? o.customer_code : o.code); });
    if (dupOpenings.length) {
      addIssue('critical', 'DUP_OPENINGS', 'أرصدة افتتاحية مكررة', 'وُجدت ' + dupOpenings.length + ' أرصدة افتتاحية مكررة لعملاء: ' + dupOpenings.slice(0, 5).map(function (d) { return d.key; }).join('، '), dupOpenings.length, 'إزالة التكرار والتحقق من كشف الحساب');
    }

    var dupItems = findDuplicateKeys(items, function (it) { return normCode(it.code != null ? it.code : it.item_code); });
    if (dupItems.length) {
      addIssue('warning', 'DUP_ITEMS', 'أكواد أصناف مكررة', 'وُجدت ' + dupItems.length + ' أكواد أصناف مكررة.', dupItems.length, 'مراجعة دليل الأصناف');
    }

    var dupInvoices = findDuplicateKeys(invoices, function (v) {
      var numVal = v.invoice_no != null ? v.invoice_no : (v.no != null ? v.no : (v.ref != null ? v.ref : v.id));
      if (!numVal) return '';
      return String(v.kind || 'inv') + ':' + normCode(numVal);
    });
    if (dupInvoices.length) {
      addIssue('critical', 'DUP_INVOICES', 'فواتير مكررة', 'وُجدت ' + dupInvoices.length + ' أرقام فواتير مكررة: ' + dupInvoices.slice(0, 5).map(function (d) { return d.key; }).join('، '), dupInvoices.length, 'التحقق من عدم تكرار الترحيل');
    }

    /* 3. Unlinked customer references */
    var customerCodes = new Set();
    customers.forEach(function (c) {
      var k = normCode(c && c.code);
      if (k) customerCodes.add(k);
    });

    var unlinkedInvoices = 0;
    var unlinkedPayments = 0;
    if (customerCodes.size > 0) {
      invoices.forEach(function (v) {
        if (!v) return;
        var k = normCode(v.customer_code);
        if (k && !customerCodes.has(k)) unlinkedInvoices++;
      });
      payments.forEach(function (p) {
        if (!p) return;
        var k = normCode(p.customer_code);
        if (k && !customerCodes.has(k)) unlinkedPayments++;
      });
    }
    if (unlinkedInvoices > 0) {
      addIssue('warning', 'UNLINKED_INVOICES', 'فواتير غير مرتبطة بعميل في الدليل', 'عدد ' + unlinkedInvoices + ' فاتورة تشير إلى كود عميل غير موجود في قائمة العملاء.', unlinkedInvoices, 'استكمال سجل العميل أو مطابقة الكود');
    }
    if (unlinkedPayments > 0) {
      addIssue('warning', 'UNLINKED_PAYMENTS', 'تحصيلات غير مرتبطة بعميل في الدليل', 'عدد ' + unlinkedPayments + ' سند تحصيل يشير إلى كود عميل غير موجود في قائمة العملاء.', unlinkedPayments, 'مطابقة كود العميل في سندات القبض');
    }

    /* 4. Invalid or future dates */
    var invalidDates = 0;
    var futureDates = 0;
    function checkDate(d) {
      if (!d) return;
      var s = String(d).trim().slice(0, 10);
      if (!isValidIsoDate(s)) { invalidDates++; return; }
      if (refDate && isValidIsoDate(String(refDate).slice(0, 10)) && s > String(refDate).slice(0, 10)) {
        futureDates++;
      }
    }
    invoices.forEach(function (v) { if (v && v.date) checkDate(v.date); });
    payments.forEach(function (p) { if (p && p.date) checkDate(p.date); });
    if (invalidDates > 0) {
      addIssue('warning', 'INVALID_DATES', 'تواريخ غير صالحة', 'تم رصد ' + invalidDates + ' سجل بتاريخ غير صالح التنسيق.', invalidDates, 'تصحيح التاريخ في ملف المصدر');
    }
    if (futureDates > 0) {
      addIssue('warning', 'FUTURE_DATES', 'تواريخ مستقبلية بعد تاريخ المرجع', 'تم رصد ' + futureDates + ' سجل بتاريخ أحدث من ' + String(refDate).slice(0, 10) + '.', futureDates, 'مراجعة تاريخ النسخة والساعات المسجلة');
    }

    /* 5. Header-vs-line totals check */
    var lineMismatchCount = 0;
    var maxLineDiff = 0;
    var lineMismatchSamples = [];
    invoices.forEach(function (v) {
      if (!v || !Array.isArray(v.lines) || !v.lines.length) return;
      var headerTotal = round2(v.total);
      var sumLines = 0;
      var hasLineAmount = false;
      v.lines.forEach(function (ln) {
        if (!ln) return;
        if (ln.total != null && isFinite(Number(ln.total))) {
          sumLines += Number(ln.total);
          hasLineAmount = true;
        } else if (ln.qty != null && ln.price != null && isFinite(Number(ln.qty)) && isFinite(Number(ln.price))) {
          sumLines += Number(ln.qty) * Number(ln.price) - num(ln.discount);
          hasLineAmount = true;
        }
      });
      if (!hasLineAmount) return;
      var adjTotal = round2(sumLines - num(v.discount));
      var rawDiff = Math.abs(round2(headerTotal - round2(sumLines)));
      var adjDiff = Math.abs(round2(headerTotal - adjTotal));
      var bestDiff = Math.min(rawDiff, adjDiff);
      if (bestDiff > 0.05) {
        lineMismatchCount++;
        if (bestDiff > maxLineDiff) maxLineDiff = bestDiff;
        if (lineMismatchSamples.length < 5) {
          lineMismatchSamples.push((v.invoice_no || v.no || v.id || 'بدون رقم') + ' (فرق ' + bestDiff.toFixed(2) + ')');
        }
      }
    });
    if (lineMismatchCount > 0) {
      addIssue('critical', 'HEADER_LINES_MISMATCH', 'عدم تطابق إجمالي الفاتورة مع مجموع البنود', 'عدد ' + lineMismatchCount + ' فاتورة يختلف فيها الإجمالي عن مجموع السطور (أكبر فرق: ' + maxLineDiff.toFixed(2) + '). أمثلة: ' + lineMismatchSamples.join('، '), lineMismatchCount, 'فحص الضريبة أو الخصم أو السطور الناقصة');
    }

    /* 6. Zero / Negative balance preservation & rounding audit */
    var custRows = (analytics && analytics.customers && Array.isArray(analytics.customers.rows)) ? analytics.customers.rows : [];
    var zeroBalanceCount = 0;
    var negativeBalanceCount = 0;
    var roundingDriftCount = 0;
    custRows.forEach(function (r) {
      if (!r || r.isCash) return;
      if (r.closing != null) {
        if (Math.abs(r.closing) <= 0.01) zeroBalanceCount++;
        if (r.closing < -0.01) negativeBalanceCount++;
        if (r.opening != null) {
          var calc = round2(r.opening + num(r.debit) - num(r.credit));
          if (Math.abs(round2(calc - r.closing)) > 0.02) roundingDriftCount++;
        }
      }
    });
    if (roundingDriftCount > 0) {
      addIssue('warning', 'ROUNDING_DRIFT', 'فروق تقريب أو احتساب في أرصدة عملاء', 'عدد ' + roundingDriftCount + ' عميل يوجد لديه فرق > 0.02 بين الرصيد المحسوب (افتتاحي + اللي عليه − اللي ليه عندنا) والرصيد المعروض.', roundingDriftCount, 'مراجعة كشف الحساب التفصيلي للعميل');
    }

    /* 7. Suppliers missing opening balance */
    var missingSupOpening = (analytics && analytics.suppliers && analytics.suppliers.missingOpening) || 0;
    if (missingSupOpening > 0) {
      addIssue('info', 'SUPPLIER_MISSING_OPENING', 'موردون بدون رصيد افتتاحي مسجّل', 'عدد ' + missingSupOpening + ' مورد بدون رصيد أول المدة.', missingSupOpening, 'التحقق من أرصدة أول المدة للموردين');
    }

    var issueCounts = { critical: 0, warning: 0, info: 0 };
    issues.forEach(function (it) {
      if (it.severity === 'critical') issueCounts.critical++;
      else if (it.severity === 'warning') issueCounts.warning++;
      else issueCounts.info++;
    });

    var status = issueCounts.critical > 0 ? 'DISCREPANCY' : (issueCounts.warning > 0 ? 'WARNING' : 'MATCH');
    var statusLabel = status === 'DISCREPANCY' ? 'توجد فروق حرجة تتطلب مراجعة' : (status === 'WARNING' ? 'توجد تحذيرات للمطابقة' : 'البيانات متطابقة رقميًا');

    return {
      status: status,
      statusLabel: statusLabel,
      checkedAt: new Date().toISOString(),
      source: (ctx.meta && ctx.meta.source) || 'غير محدد',
      refDate: String(refDate || '').slice(0, 10),
      counts: {
        customers: customers.length,
        invoices: invoices.length,
        payments: payments.length,
        openings: openings.length,
        items: items.length,
        suppliers: suppliers.length,
        zeroBalanceCustomers: zeroBalanceCount,
        negativeBalanceCustomers: negativeBalanceCount,
        dupCustomers: dupCustomers.length,
        dupOpenings: dupOpenings.length,
        dupItems: dupItems.length,
        dupInvoices: dupInvoices.length,
        unlinkedInvoices: unlinkedInvoices,
        unlinkedPayments: unlinkedPayments,
        invalidDates: invalidDates,
        futureDates: futureDates,
        lineMismatches: lineMismatchCount,
        roundingDrifts: roundingDriftCount
      },
      tableCoverage: tableCoverage,
      issues: issues,
      issueCounts: issueCounts
    };
  }

  function renderSummaryHtml(result) {
    if (!result || result.status === 'NO_DATA') {
      return '<div class="hsai-recon-empty">لا توجد نسخة بيانات نشطة لإجراء المطابقة.</div>';
    }
    var badgeCls = result.status === 'DISCREPANCY' ? 'danger' : (result.status === 'WARNING' ? 'warn' : 'ok');
    var covText = result.tableCoverage && result.tableCoverage.discoveredCount > 0
      ? (result.tableCoverage.extractedCount + ' / ' + result.tableCoverage.discoveredCount + ' جدول (' + result.tableCoverage.coveragePct + '%)')
      : 'غير مرفق كتالوج جداول';
    var itemsHtml = (result.issues || []).map(function (it) {
      return '<li><strong>[' + esc(it.severity) + '] ' + esc(it.title) + ':</strong> ' + esc(it.detail) + ' <span class="muted">— الإجراء: ' + esc(it.action) + '</span></li>';
    }).join('');
    return '<div class="hsai-recon-card" dir="rtl">' +
      '<div class="hsai-recon-head"><span class="badge ' + badgeCls + '">' + esc(result.statusLabel) + '</span>' +
      '<span>المصدر: ' + esc(result.source) + ' · تغطية الجداول: ' + esc(covText) + '</span></div>' +
      (itemsHtml ? ('<ul class="hsai-recon-list">' + itemsHtml + '</ul>') : '<p class="ok-msg">لم تُرصد فروق رقمية أو تكرارات في الفحص الحالي.</p>') +
      '</div>';
  }

  root.HSAI_RECONCILIATION = Object.freeze({
    reconcile: reconcile,
    inspectTableCoverage: inspectTableCoverage,
    renderSummaryHtml: renderSummaryHtml
  });
})(typeof window !== 'undefined' ? window : globalThis);
