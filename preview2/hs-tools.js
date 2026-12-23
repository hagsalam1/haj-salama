/* hs-tools.js — طبقة الأدوات المحاسبية (قراءة وتحليل وتقارير فقط)
   كل أداة دالة مستقلة بترجع JSON منظّم:
     { ok, tool, value, source, asOf, period, note }
   - value: الرقم أو الصفوف المطلوبة
   - source: من أنهي مستندات/صفوف (أرقام فواتير أو عدّاد صفوف) — عشان كل رقم يتتبع
   - asOf: آخر يوم في النسخة (أو التاريخ اللي الرقم محسوب عنده)
   - period: الفترة المطبقة {from,to} أو null لو كل الفترة
   مفيش أي كتابة هنا: ممنوع حذف/تعديل/تغيير أرصدة. القراءة بس.
   كل الحساب على نفس محرك المنصة (HSBI_ACCOUNTS) — مش حساب موازي. */
(function (root) {
  'use strict';
  var NA = 'غير متاح';

  function D() { try { return (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || null; } catch (e) { return null; } }
  function num(v) { if (v === null || v === undefined || v === '') return null; var n = Number(v); return isFinite(n) ? n : null; }
  function r2(v) { return v == null ? null : Math.round(v * 100) / 100; }
  function iso(d) { var s = String(d || '').replace(/\//g, '-'); var m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); return m ? m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2) : ''; }
  function code(v) { return String(v == null ? '' : v).trim(); }
  function meta() { var d = D() || {}; return d.meta || {}; }
  function asOf() { var m = meta(); return iso(m.day || m.period_to) || ''; }
  function invoices() { var d = D() || {}; return d.allInvoices || d.invoices || []; }
  function customers() { var d = D() || {}; return d.customers || []; }
  function items() { var d = D() || {}; return d.items || []; }
  function inPeriod(date, p) {
    var x = iso(date);
    if (!p) return true;
    if (p.from && x && x < p.from) return false;
    if (p.to && x && x > p.to) return false;
    return true;
  }
  function pack(p) {
    if (!p) return null;
    if (typeof p === 'string') return { from: iso(p), to: iso(p) };
    return { from: iso(p.from) || '', to: iso(p.to) || '' };
  }
  function reply(tool, value, source, period, note, extra) {
    var out = { ok: true, tool: tool, value: value, source: source || '', asOf: asOf(), period: period || null, note: note || '' };
    if (extra) for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) out[k] = extra[k];
    return out;
  }
  function fail(tool, reason, extra) {
    var out = { ok: false, tool: tool, value: null, reason: reason || 'مش متاح', asOf: asOf(), period: null };
    if (extra) for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) out[k] = extra[k];
    return out;
  }
  function need() { var d = D(); if (!d || !d.meta || d.meta.ok !== true) return fail('data', 'مفيش نسخة متحمّلة — ارفع ملف النسخة الأول.'); return null; }

  function findCustomer(q) {
    var s = code(q).toLowerCase();
    if (!s) return null;
    var list = customers();
    var exact = list.filter(function (c) { return code(c.code) === code(q); });
    if (exact.length) return exact[0];
    var byName = list.filter(function (c) { return String(c.name || '').trim() === code(q); });
    if (byName.length === 1) return byName[0];
    var part = list.filter(function (c) { return String(c.name || '').toLowerCase().indexOf(s) !== -1; });
    if (part.length === 1) return part[0];
    if (!part.length) return null;
    return { ambiguous: part.slice(0, 10).map(function (c) { return { code: code(c.code), name: String(c.name || '') }; }) };
  }
  function findSupplier(q) {
    var d = D() || {}, list = d.suppliers || [];
    var s = code(q).toLowerCase();
    var exact = list.filter(function (x) { return code(x.code) === code(q); });
    if (exact.length) return exact[0];
    var part = list.filter(function (x) { return String(x.name || '').toLowerCase().indexOf(s) !== -1; });
    if (part.length === 1) return part[0];
    return part.length ? { ambiguous: part.slice(0, 10).map(function (x) { return { code: code(x.code), name: String(x.name || '') }; }) } : null;
  }

  /* ---------- كشف حساب عميل ---------- */
  function getCustomerStatement(q, opts) {
    var bad = need(); if (bad) return bad;
    opts = opts || {};
    var p = pack(opts.period);
    var c = findCustomer(q);
    if (!c) return fail('getCustomerStatement', 'مفيش عميل بالاسم أو الكود ده: ' + q);
    if (c.ambiguous) return fail('getCustomerStatement', 'فيه أكتر من عميل مطابق — حدد الكود', { candidates: c.ambiguous });
    var acc;
    try { acc = root.HSBI_ACCOUNTS.account(D(), code(c.code)); } catch (e) { return fail('getCustomerStatement', 'محرك الحسابات مش محمّل'); }
    var rows = (acc.rows || []).filter(function (r) { return inPeriod(r.date, p); });
    /* الدفعات المستقلة («سداد نقدي») مش في سطور الكشف — بنضيفها كحركة عشان
       مجموع الكشف يوصّل للرصيد بالحرف، مش يقل عنه. */
    var seen = {};
    rows.forEach(function (r) { seen[String(r.number) + '|' + iso(r.date)] = 1; });
    invoices().forEach(function (v) {
      if (!v || code(v.customer_code) !== code(c.code)) return;
      if (String(v.statement || '').trim() !== 'سداد نقدي') return;
      if (!inPeriod(v.date, p)) return;
      var k = String(v.number) + '|' + iso(v.date);
      if (seen[k]) return;
      seen[k] = 1;
      rows.push({ date: iso(v.date), type: 'payment', number: v.number, debit: 0, credit: num(v.creditor), note: 'دفعة' });
    });
    rows.sort(function (a, b) { return String(iso(a.date)).localeCompare(String(iso(b.date))); });
    var nums = rows.map(function (r) { return r.number; }).filter(function (x) { return x != null && x !== ''; });
    return reply('getCustomerStatement', {
      customer: { code: code(c.code), name: String(c.name || '') },
      opening: acc.opening && acc.opening.available ? num(acc.opening.amount) : null,
      closing: num(acc.closing),
      rows: rows.map(function (r) {
        return { date: iso(r.date), number: r.number == null ? '' : String(r.number), type: r.type || '', debit: r2(num(r.debit)), credit: r2(num(r.credit)), balance: r2(num(r.balance)), notes: r.notes || '' };
      }),
      count: rows.length
    }, 'كشف حساب من محرك HSBI_ACCOUNTS · ' + rows.length + ' حركة' + (nums.length ? ' · فواتير ' + nums.slice(0, 5).join('، ') + (nums.length > 5 ? '…' : '') : ''), p, 'الرصيد = افتتاحي + مدين − دائن (مش «متبقي الفاتورة»).');
  }

  /* ---------- رصيد عميل ---------- */
  function getCustomerBalance(q) {
    var bad = need(); if (bad) return bad;
    var c = findCustomer(q);
    if (!c) return fail('getCustomerBalance', 'مفيش عميل بالاسم أو الكود ده: ' + q);
    if (c.ambiguous) return fail('getCustomerBalance', 'فيه أكتر من عميل مطابق — حدد الكود', { candidates: c.ambiguous });
    var acc;
    try { acc = root.HSBI_ACCOUNTS.account(D(), code(c.code)); } catch (e) { return fail('getCustomerBalance', 'محرك الحسابات مش محمّل'); }
    return reply('getCustomerBalance', { customer: { code: code(c.code), name: String(c.name || '') }, balance: num(acc.closing), opening: acc.opening && acc.opening.available ? num(acc.opening.amount) : null },
      'بطاقة العميل + حركاته في HSBI_ACCOUNTS', null, 'موجب = عليه، سالب = ليه.');
  }

  /* ---------- كشف/رصيد مورد ---------- */
  function getSupplierStatement(q, opts) {
    var bad = need(); if (bad) return bad;
    opts = opts || {};
    var p = pack(opts.period);
    var s = findSupplier(q);
    if (!s) return fail('getSupplierStatement', 'مفيش مورد بالاسم أو الكود ده: ' + q);
    if (s.ambiguous) return fail('getSupplierStatement', 'فيه أكتر من مورد مطابق — حدد الكود', { candidates: s.ambiguous });
    var rows = [], run = null, opening = num(s.opening);
    run = opening == null ? 0 : opening;
    invoices().forEach(function (v) {
      if (!v || code(v.supplier_code) !== code(s.code)) return;
      var st = String(v.statement || '').trim();
      var kd = String(v.kind || '');
      if (!(kd === 'purchase' || kd === 'purchaseback' || kd === 'buy' || kd === 'payment' || st === 'رصيد سابق' || st === 'سداد نقدي')) return;
      if (!inPeriod(v.date, p)) return;
      var cr = num(v.creditor) || 0, dr = num(v.debtor) || 0;
      run = Math.round((run + cr - dr) * 100) / 100;
      rows.push({ date: iso(v.date), number: String(v.number || ''), type: kd || (st === 'سداد نقدي' ? 'payment' : 'opening'), credit: r2(cr), debit: r2(dr), balance: run });
    });
    return reply('getSupplierStatement', {
      supplier: { code: code(s.code), name: String(s.name || '') },
      opening: opening, balance: num(s.balance), rows: rows, count: rows.length
    }, 'رؤوس الشراء/السداد من نفس النسخة', p, 'رصيد المورد = افتتاحي + دائن − مدين.');
  }

  /* ---------- مبيعات / مشتريات ---------- */
  function getSalesReport(opts) {
    var bad = need(); if (bad) return bad;
    opts = opts || {};
    var p = pack(opts.period);
    var total = 0, paid = 0, count = 0, rets = 0, retCount = 0;
    invoices().forEach(function (v) {
      if (!v || !inPeriod(v.date, p)) return;
      if (v.kind === 'sale') { total += num(v.total) || 0; paid += num(v.creditor) || 0; count++; }
      else if (v.kind === 'saleback') { rets += num(v.debtor) || num(v.total) || 0; retCount++; }
    });
    return reply('getSalesReport', { sales: r2(total), collected: r2(paid), invoices: count, returns: r2(rets), returnInvoices: retCount, remaining: r2(total - paid) },
      count + ' فاتورة بيع' + (retCount ? ' + ' + retCount + ' مرتجع' : ''), p, 'المرتجع مستبعد من المبيعات ومحسوب لوحده.');
  }
  function getPurchaseReport(opts) {
    var bad = need(); if (bad) return bad;
    opts = opts || {};
    var p = pack(opts.period);
    var total = 0, paid = 0, count = 0, rets = 0, retCount = 0;
    invoices().forEach(function (v) {
      if (!v || !inPeriod(v.date, p)) return;
      var kd = String(v.kind || '');
      if (kd === 'purchase' || kd === 'buy') { total += num(v.creditor) || 0; paid += num(v.debtor) || 0; count++; }
      else if (kd === 'purchaseback') { rets += num(v.debtor) || 0; retCount++; }
    });
    return reply('getPurchaseReport', { purchases: r2(total), paid: r2(paid), invoices: count, returns: r2(rets), returnInvoices: retCount, remaining: r2(total - paid) },
      count + ' فاتورة شراء' + (retCount ? ' + ' + retCount + ' مرتجع' : ''), p, 'فاتورة الشراء: دائن = القيمة، مدين = المدفوع.');
  }

  /* ---------- المديونيات والمتأخرين ---------- */
  function getTopDebtors(n) {
    var bad = need(); if (bad) return bad;
    n = Math.max(1, Math.min(200, Number(n) || 10));
    var list = customers().map(function (c) { return { code: code(c.code), name: String(c.name || ''), balance: num(c.balance_current != null ? c.balance_current : c.balance) }; })
      .filter(function (x) { return x.balance != null && x.balance > 0; })
      .sort(function (a, b) { return b.balance - a.balance; });
    var total = list.reduce(function (a, x) { return a + x.balance; }, 0);
    return reply('getTopDebtors', { top: list.slice(0, n), totalOwed: r2(total), debtors: list.length }, list.length + ' عميل عليهم رصيد', null, 'الترتيب بالرصيد المستحق.');
  }
  function getLateCustomers(days) {
    var bad = need(); if (bad) return bad;
    days = Number(days) || 60;
    var ref = asOf();
    var out = [];
    customers().forEach(function (c) {
      var b = num(c.balance_current != null ? c.balance_current : c.balance);
      if (b == null || b <= 0.009) return;
      var lp = iso(c.last_payment);
      var d = lp ? Math.round((new Date(ref) - new Date(lp)) / 86400000) : null;
      if (d == null || d < days) return;
      out.push({ code: code(c.code), name: String(c.name || ''), balance: b, lastPayment: lp, days: d });
    });
    out.sort(function (a, b) { return b.balance - a.balance; });
    return reply('getLateCustomers', { days: days, customers: out, count: out.length, total: r2(out.reduce(function (a, x) { return a + x.balance; }, 0)) }, out.length + ' عميل', null, 'الأيام من آخر دفعة لحد تاريخ النسخة ' + ref + '.');
  }

  /* ---------- المناديب ---------- */
  function getRepresentativePerformance(opts) {
    var bad = need(); if (bad) return bad;
    opts = opts || {};
    var p = pack(opts.period);
    var by = {};
    invoices().forEach(function (v) {
      if (!v || v.kind !== 'sale' || !inPeriod(v.date, p)) return;
      var name = String(v.rep_name || v.rep || 'بدون مندوب').trim() || 'بدون مندوب';
      var o = by[name] || (by[name] = { name: name, sales: 0, paid: 0, invoices: 0 });
      o.sales += num(v.total) || 0; o.paid += num(v.creditor) || 0; o.invoices++;
    });
    var rows = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.sales - a.sales; });
    var total = rows.reduce(function (a, x) { return a + x.sales; }, 0);
    return reply('getRepresentativePerformance', { reps: rows.map(function (x) { return { name: x.name, sales: r2(x.sales), paid: r2(x.paid), invoices: x.invoices }; }), totalSales: r2(total), repsCount: rows.length }, rows.length + ' مندوب', p, 'المبيعات من فواتير البيع فقط.');
  }

  /* ---------- الأسعار والأصناف ---------- */
  function getProductPrices(q) {
    var bad = need(); if (bad) return bad;
    var d = D() || {};
    var list = (d.items || []).filter(function (it) {
      if (!q) return true;
      return String(it.name || '').toLowerCase().indexOf(code(q).toLowerCase()) !== -1 || code(it.code) === code(q);
    }).slice(0, 50).map(function (it) {
      return { code: code(it.code), name: String(it.name || ''), unit: String(it.unit || ''), category: String(it.category || '') };
    });
    var prices = root.HSBI_PRICES && root.HSBI_PRICES.fromExt ? root.HSBI_PRICES.fromExt((d.ext && d.ext.item_prices) || []) : [];
    var byCode = {};
    prices.forEach(function (p) { byCode[code(p.code)] = p; });
    list.forEach(function (x) { var p = byCode[x.code]; x.sell = p ? p.sale : null; x.buy = p ? p.buy : null; x.pack = p ? p.pack : null; x.sellCarton = p ? p.carton_sell : null; });
    return reply('getProductPrices', { items: list, count: list.length }, 'بطاقة الأصناف', null, 'السعر من بطاقة الصنف؛ متوسط الفواتير بيتحسب في شاشة الأسعار.');
  }
  function getStockMovement(q, opts) {
    var bad = need(); if (bad) return bad;
    opts = opts || {};
    var d = D() || {};
    var bal = d.inventory && d.inventory.balances;
    if (!bal || bal.available !== true) return fail('getStockMovement', 'أرصدة/حركة المخزون مش متاحة في النسخة دي', { reason: (bal && bal.reason) || '' });
    var rows = (bal.rows || []).filter(function (r) { return !q || String(r.name || '').toLowerCase().indexOf(code(q).toLowerCase()) !== -1 || code(r.code) === code(q); });
    return reply('getStockMovement', { rows: rows.slice(0, 100), count: rows.length }, 'حركة المخزون من النسخة', pack(opts.period), '');
  }
  function getInventoryValuation() {
    var bad = need(); if (bad) return bad;
    var d = D() || {};
    var v = d.inventory && d.inventory.value;
    if (v == null) return fail('getInventoryValuation', 'تقييم المخزون مش متاح في النسخة (وحدات غير متسقة أو تكلفة ناقصة)');
    return reply('getInventoryValuation', { value: num(v) }, 'مخزون النسخة', null, '');
  }

  /* ---------- تدقيق النسخة ---------- */
  function getAuditHistory() {
    var bad = need(); if (bad) return bad;
    var m = meta();
    return reply('getAuditHistory', {
      file: m.filename || m.source || '', day: asOf(), invoices: (invoices() || []).length,
      customers: customers().length, items: items().length,
      warnings: m.warnings || [], tables: m.tables_status || null,
      lines_unmatched: m.lines_unmatched == null ? null : m.lines_unmatched
    }, 'بيانات النسخة النشطة', null, '');
  }

  root.HSTOOLS = {
    getCustomerStatement: getCustomerStatement, getCustomerBalance: getCustomerBalance,
    getSupplierStatement: getSupplierStatement, getSalesReport: getSalesReport,
    getPurchaseReport: getPurchaseReport, getTopDebtors: getTopDebtors,
    getLateCustomers: getLateCustomers, getRepresentativePerformance: getRepresentativePerformance,
    getProductPrices: getProductPrices, getStockMovement: getStockMovement,
    getInventoryValuation: getInventoryValuation, getAuditHistory: getAuditHistory,
    _findCustomer: findCustomer, _findSupplier: findSupplier
  };
})(typeof window === 'undefined' ? globalThis : window);
