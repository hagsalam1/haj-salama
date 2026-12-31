/* hs-tools.js — طبقة الأدوات المحاسبية والتحليلية (قراءة وتحليل وتقارير فقط)
   كل أداة دالة مستقلة بترجع JSON منظّم:
     { ok, tool, value, source, asOf, period, formula, note }
   - value: الرقم أو الصفوف المطلوبة
   - source: من أنهي مستندات/صفوف (أرقام فواتير أو عدّاد صفوف) — لتتبع كل رقم
   - asOf: آخر يوم في النسخة (أو التاريخ المحسوب عنده)
   - period: الفترة المطبقة {from,to} أو null لو كل الفترة
   - formula: المعادلة المحاسبية المستخدمة
   مفيش أي كتابة هنا: ممنوع حذف/تعديل/تغيير أرصدة أو أسعار. القراءة فقط.
   كل الحسابات المالية تتم برمجيًا على بيانات المنصة الحقيقية، ولا تُترك لنموذج AI. */
(function (root) {
  'use strict';

  function D() { try { return (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || null; } catch (e) { return null; } }
  function P() { return root.HSAI_PERMISSIONS || null; }
  function role() { return P() && typeof P().currentRole === 'function' ? P().currentRole() : 'local'; }
  function can(cap) { return P() && typeof P().can === 'function' ? P().can(cap) : true; }
  function num(v) { if (v === null || v === undefined || v === '') return null; var n = Number(v); return isFinite(n) ? n : null; }
  function r2(v) { return v == null ? null : Math.round(v * 100) / 100; }
  function r4(v) { return v == null ? null : Math.round(v * 10000) / 10000; }
  function iso(d) { var s = String(d || '').replace(/\//g, '-'); var m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); return m ? m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2) : ''; }
  function code(v) {
    if (root.HSBI_ACCOUNTS && typeof root.HSBI_ACCOUNTS.normCode === 'function') return root.HSBI_ACCOUNTS.normCode(v);
    var s = String(v == null ? '' : v).trim();
    s = s.replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); });
    s = s.replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); });
    if (/^-?\d+\.0+$/.test(s)) s = s.replace(/\.0+$/, '');
    return s;
  }
  function normAr(v) {
    return String(v == null ? '' : v)
      .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
      .replace(/\u0640/g, '')
      .replace(/[\u0623\u0625\u0622]/g, '\u0627')
      .replace(/\u0649/g, '\u064A')
      .replace(/\u0626/g, '\u064A')
      .replace(/\u0624/g, '\u0648')
      .replace(/\u0629/g, '\u0647')
      .trim().toLowerCase();
  }
  function isCashCustomer(c) {
    if (root.HSBI_ACCOUNTS && typeof root.HSBI_ACCOUNTS.isCash === 'function') return root.HSBI_ACCOUNTS.isCash(c);
    return normAr(c && c.name).replace(/\s+/g, ' ') === normAr('عميل نقدي');
  }
  function meta() { var d = D() || {}; return d.meta || {}; }
  function asOf() { var m = meta(); return iso(m.day || m.period_to || m.last_invoice_date) || ''; }
  function invoices() { var d = D() || {}; return d.allInvoices || d.invoices || []; }
  function customers() { var d = D() || {}; return d.customers || []; }
  function suppliersRaw() {
    var d = D() || {};
    if (root.HSBI_SUPPLIERS && typeof root.HSBI_SUPPLIERS.list === 'function') {
      try { var l = root.HSBI_SUPPLIERS.list(); if (Array.isArray(l) && l.length) return l; } catch (e) {}
    }
    if (Array.isArray(d.suppliers) && d.suppliers.length) return d.suppliers;
    if (d.ext && Array.isArray(d.ext.suppliers)) return d.ext.suppliers;
    return [];
  }
  function items() { var d = D() || {}; return d.items || []; }
  function extPrices() {
    var d = D() || {};
    return (d.ext && Array.isArray(d.ext.item_prices)) ? d.ext.item_prices : [];
  }
  function inPeriod(date, p) {
    var x = iso(date);
    if (!p || (!p.from && !p.to)) return true;
    if (!x) return false;
    if (p.from && x < p.from) return false;
    if (p.to && x > p.to) return false;
    return true;
  }
  function pack(p) {
    if (!p) return null;
    if (typeof p === 'string') { var dt = iso(p); return dt ? { from: dt, to: dt } : null; }
    var f = iso(p.from) || '', t = iso(p.to) || '';
    return (f || t) ? { from: f, to: t } : null;
  }
  function reply(tool, value, source, period, note, extra) {
    var out = { ok: true, tool: tool, value: value, source: source || '', asOf: asOf(), period: period || null, note: note || '' };
    if (extra) for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) out[k] = extra[k];
    return out;
  }
  function fail(tool, reason, extra) {
    var out = { ok: false, tool: tool, value: null, reason: reason || 'غير متاح', asOf: asOf(), period: null };
    if (extra) for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) out[k] = extra[k];
    return out;
  }
  function need() {
    var d = D();
    if (!d || !d.meta || d.meta.ok !== true) return fail('data', 'مفيش نسخة بيانات محمّلة — ارفع ملف النسخة الأول.');
    return null;
  }
  function deny(tool, msg) {
    return fail(tool, msg || 'غير مصرح لك بالاطلاع على هذه البيانات وفق صلاحيات دورك الحالي.', { denied: true, role: role() });
  }
  function allowedCustomerCodesForRep() {
    /* v266: قرار المالك — مفيش تقييد قراءة بالدور. المندوب بيشوف كل حاجة،
       والتعديل المسموح له هو قائمة أسعار البيع بس. الكود القديم اتشال
       (كان بيتبني فهرس أكواد لكل مندوب ومش بيتنفّذ أصلًا بعد الـreturn). */
    return null;
  }
  function scopedCustomersList() {
    var list = customers();
    var allowed = allowedCustomerCodesForRep();
    if (!allowed) return list;
    return list.filter(function (c) { return allowed.has(code(c && c.code)); });
  }
  function customerCurrentBalance(c) {
    if (!c) return null;
    var k = code(c.code);
    if (root.HSBI_ACCOUNTS && typeof root.HSBI_ACCOUNTS.account === 'function' && D()) {
      try {
        var acc = root.HSBI_ACCOUNTS.account(D(), k);
        if (acc && acc.closing != null && isFinite(Number(acc.closing))) {
          /* قرار المستخدم: مفيش cutoff خفي — الفواتير بتاريخ بعد آخر يوم في النسخة داخلة في الرصيد. */
          var fut = (D().futureInvoices || []).filter(function (v) { return code(v.customer_code) === k; });
          var delta = fut.reduce(function (a, v) { var dr = num(v.debtor) || 0, cr = num(v.creditor) || 0; return a + (String(v.kind) === 'saleback' ? -(num(v.total) || 0) : dr) - cr; }, 0);
          return r2(Number(acc.closing) + Math.round(delta * 100) / 100);
        }
      } catch (e) {}
    }
    /* v266: الرقم المعتمد أولًا (نفس اللي القايمة بتعرضه)، وبعده الحقل المحسوب. */
    try { if (root.HSX && root.HSX._custBal) { var __b = root.HSX._custBal(c); if (__b != null && isFinite(Number(__b))) return r2(Number(__b)); } } catch (eB) { }
    /* v491: `balance` (الصح) قبل `balance_current` — ده كان مصدر أرقام المساعد الغلط */
    if (c.balance != null && isFinite(Number(c.balance))) return r2(Number(c.balance));
    if (c.balance_current != null && isFinite(Number(c.balance_current))) return r2(Number(c.balance_current));
    return null;
  }
  function customerOpeningBalance(c) {
    if (!c) return null;
    var k = code(c.code);
    if (root.HSBI_ACCOUNTS && typeof root.HSBI_ACCOUNTS.openingOf === 'function' && D()) {
      try {
        var op = root.HSBI_ACCOUNTS.openingOf(D(), k);
        if (op && op.available) return r2(Number(op.amount));
      } catch (e) {}
    }
    if (c.balance_opening != null && isFinite(Number(c.balance_opening))) return r2(Number(c.balance_opening));
    return null;
  }

  function findCustomer(q) {
    var raw = String(q == null ? '' : q).trim();
    if (!raw) return null;
    var qCode = code(raw);
    var qNorm = normAr(raw);
    var list = scopedCustomersList();
    var exactCode = list.filter(function (c) { return code(c.code) === qCode; });
    if (exactCode.length === 1) return exactCode[0];
    if (exactCode.length > 1) return { ambiguous: exactCode.slice(0, 10).map(function (c) { return { code: code(c.code), name: String(c.name || ''), balance: customerCurrentBalance(c) }; }) };
    var exactName = list.filter(function (c) { return normAr(c.name) === qNorm; });
    if (exactName.length === 1) return exactName[0];
    if (exactName.length > 1) return { ambiguous: exactName.slice(0, 10).map(function (c) { return { code: code(c.code), name: String(c.name || ''), balance: customerCurrentBalance(c) }; }) };
    var part = list.filter(function (c) { return normAr(c.name).indexOf(qNorm) !== -1; });
    if (!part.length && /^ل[؀-ۿ]/.test(raw) && raw.length > 2) {
      var qNoLam = normAr(raw.slice(1));
      part = list.filter(function (c) { return normAr(c.name).indexOf(qNoLam) !== -1; });
    }
    if (part.length === 1) return part[0];
    if (part.length > 1) return { ambiguous: part.slice(0, 10).map(function (c) { return { code: code(c.code), name: String(c.name || ''), balance: customerCurrentBalance(c) }; }) };
    /* مفيش مطابقة نصية: مطابقة ضبابية عربية (fuzzball). أي شك = سؤال، مش اختيار. */
    var fz = root.HSXNAME && root.HSXNAME.resolve ? root.HSXNAME.resolve(raw, list) : null;
    if (fz && fz.status === 'ok') return fz.row;
    if (fz && fz.status === 'ask' && fz.candidates && fz.candidates.length) {
      return { ambiguous: fz.candidates.slice(0, 10).map(function (c) { return { code: code(c.row.code), name: String(c.row.name || ''), balance: customerCurrentBalance(c.row) }; }) };
    }
    return null;
  }
  function findSupplier(q) {
    var raw = String(q == null ? '' : q).trim();
    if (!raw) return null;
    var qCode = code(raw);
    var qNorm = normAr(raw);
    var list = suppliersRaw();
    var exactCode = list.filter(function (x) { return code(x.code) === qCode; });
    if (exactCode.length === 1) return exactCode[0];
    var exactName = list.filter(function (x) { return normAr(x.name) === qNorm; });
    if (exactName.length === 1) return exactName[0];
    if (exactName.length > 1) return { ambiguous: exactName.slice(0, 10).map(function (x) { return { code: code(x.code), name: String(x.name || ''), balance: num(x.balance) }; }) };
    var part = list.filter(function (x) { return normAr(x.name).indexOf(qNorm) !== -1; });
    if (!part.length && /^ل[؀-ۿ]/.test(raw) && raw.length > 2) {
      var qNoLamS = normAr(raw.slice(1));
      part = list.filter(function (x) { return normAr(x.name).indexOf(qNoLamS) !== -1; });
    }
    if (part.length === 1) return part[0];
    if (part.length > 1) return { ambiguous: part.slice(0, 10).map(function (x) { return { code: code(x.code), name: String(x.name || ''), balance: num(x.balance) }; }) };
    var fzs = root.HSXNAME && root.HSXNAME.resolve ? root.HSXNAME.resolve(raw, list) : null;
    if (fzs && fzs.status === 'ok') return fzs.row;
    if (fzs && fzs.status === 'ask' && fzs.candidates && fzs.candidates.length) {
      return { ambiguous: fzs.candidates.slice(0, 10).map(function (c) { return { code: code(c.row.code), name: String(c.row.name || ''), balance: num(c.row.balance) }; }) };
    }
    return null;
  }

  /* ---------- جميع العملاء مع التصنيف المحاسبي الكامل ---------- */
  function getCustomers(opts) {
    var bad = need(); if (bad) return bad;
    opts = opts || {};
    var filter = String(opts.filter || 'all').toLowerCase(); // all | positive | negative | zero
    var search = normAr(opts.search || '');
    var sort = String(opts.sort || 'balance_desc').toLowerCase();
    var limit = Math.max(1, Math.min(500, Number(opts.limit) || 100));
    var raw = scopedCustomersList();
    var seen = new Set();
    var all = [];
    var positiveCount = 0, negativeCount = 0, zeroCount = 0, unknownCount = 0;
    var totalPositive = 0, totalNegative = 0, totalNet = 0, totalOpening = 0;

    raw.forEach(function (c) {
      if (!c) return;
      var k = code(c.code);
      if (!k || seen.has(k)) return;
      seen.add(k);
      var cash = isCashCustomer(c);
      var bal = customerCurrentBalance(c);
      var op = customerOpeningBalance(c);
      var status = bal == null ? 'unknown' : (bal > 0.01 ? 'debit' : (bal < -0.01 ? 'credit' : 'zero'));
      /* كل عميل لازم يدخل خانة واحدة بالظبط: مدين + دائن + صفري = الإجمالي.
         قبل كده العميل النقدي كان مستبعد من الخانات فالمجموع كان 551 مش 552. */
      if (!cash && op != null) totalOpening += op;
      if (bal == null) unknownCount++;
      else {
        if (!cash) totalNet += bal;
        if (bal > 0.01) { positiveCount++; if (!cash) totalPositive += bal; }
        else if (bal < -0.01) { negativeCount++; if (!cash) totalNegative += bal; }
        else zeroCount++;
      }
      var row = {
        code: k,
        name: String(c.name || ('عميل ' + k)),
        opening: op,
        balance: bal,
        status: status,
        statusLabel: status === 'debit' ? 'عليه للشركة' : (status === 'credit' ? 'له لدى الشركة' : (status === 'zero' ? 'صفري' : 'غير متاح')),
        isCash: cash,
        delegate: String(c.delegate || c.rep_name || c.rep || '').trim()
      };
      all.push(row);
    });

    var filtered = all.filter(function (x) {
      if (opts.includeCash !== true && x.isCash) return false;
      if (filter === 'positive' && !(x.balance != null && x.balance > 0.01)) return false;
      if (filter === 'negative' && !(x.balance != null && x.balance < -0.01)) return false;
      if (filter === 'zero' && !(x.balance != null && Math.abs(x.balance) <= 0.01)) return false;
      if (search && normAr(x.name).indexOf(search) === -1 && x.code.indexOf(search) === -1) return false;
      return true;
    });

    filtered.sort(function (a, b) {
      if (sort === 'balance_asc') return (a.balance || 0) - (b.balance || 0);
      if (sort === 'name') return String(a.name).localeCompare(String(b.name), 'ar');
      if (sort === 'code') return String(a.code).localeCompare(String(b.code), 'en', { numeric: true });
      return (b.balance || 0) - (a.balance || 0);
    });

    return reply('getCustomers', {
      /* القرار: كل العملاء بيتحسبوا (552) — حساب التسوية عميل موجود، حتى لو ملوش حركات.
         لو محتاج تمييز النقدي، استخدم cashCount. */
      totalCustomers: all.length,
      cashCount: all.filter(function (x) { return x.isCash; }).length,
      filteredCount: filtered.length,
      summary: {
        totalOpening: r2(totalOpening),
        totalPositive: r2(totalPositive),
        totalNegative: r2(totalNegative),
        totalNet: r2(totalNet),
        positiveCount: positiveCount,
        negativeCount: negativeCount,
        zeroCount: zeroCount,
        unknownCount: unknownCount,
        /* إجمالي العملاء + تحقق إن الخانات بتجمع عليه بالظبط */
        totalCustomers: all.length,
        cashCount: all.filter(function (x) { return x.isCash; }).length,
        bucketsSum: positiveCount + negativeCount + zeroCount + unknownCount,
        bucketsOk: (positiveCount + negativeCount + zeroCount + unknownCount) === all.length
      },
      rows: filtered.slice(0, limit)
    }, 'جدول العملاء + محرك HSBI_ACCOUNTS (' + all.length + ' سجل فريد)', null,
    'العملاء المتشابهة أسماؤهم مفصولون بأكوادهم الأصلية ولا يتم دمجهم. عميل نقدي مستبعد من المجاميع ما لم يُطلب.',
    { formula: 'رصيد العميل = رصيد أول المدة + اللي عليه − اللي ليه عندنا · إجمالي العملاء = عليه + ليه عندنا + صفري' });
  }

  /* ---------- جميع الموردين ---------- */
  function getSuppliers(opts) {
    var bad = need(); if (bad) return bad;
    opts = opts || {};
    var filter = String(opts.filter || 'all').toLowerCase(); // all | due | advance | zero
    var search = normAr(opts.search || '');
    var sort = String(opts.sort || 'balance_desc').toLowerCase();
    var limit = Math.max(1, Math.min(500, Number(opts.limit) || 100));
    var list = suppliersRaw();
    var totalDue = 0, totalAdvance = 0, totalNet = 0, totalPurchases = 0, totalPaid = 0, dueCount = 0, advanceCount = 0, zeroCount = 0, noOpeningCount = 0;

    var all = list.map(function (s) {
      var bal = num(s.balance);
      var op = num(s.opening != null ? s.opening : s.openingUsed);
      var pur = num(s.purchases) || 0;
      var pd = num(s.paid) || 0;
      totalPurchases += pur;
      totalPaid += pd;
      if (s.noOpening) noOpeningCount++;
      if (bal != null) {
        totalNet += bal;
        if (bal > 0.01) { totalDue += bal; dueCount++; }
        else if (bal < -0.01) { totalAdvance += Math.abs(bal); advanceCount++; }
        else zeroCount++;
      }
      var st = bal == null ? 'unknown' : (bal > 0.01 ? 'due' : (bal < -0.01 ? 'advance' : 'zero'));
      return {
        code: code(s.code),
        name: String(s.name || ('مورد ' + s.code)),
        opening: op,
        purchases: r2(pur),
        paid: r2(pd),
        balance: r2(bal),
        noOpening: !!s.noOpening,
        status: st,
        statusLabel: st === 'due' ? 'علينا للمورد' : (st === 'advance' ? 'دفعة مقدمة لنا' : (st === 'zero' ? 'مسدد' : 'غير متاح'))
      };
    });

    var filtered = all.filter(function (x) {
      if (filter === 'due' && !(x.balance != null && x.balance > 0.01)) return false;
      if (filter === 'advance' && !(x.balance != null && x.balance < -0.01)) return false;
      if (filter === 'zero' && !(x.balance != null && Math.abs(x.balance) <= 0.01)) return false;
      if (search && normAr(x.name).indexOf(search) === -1 && x.code.indexOf(search) === -1) return false;
      return true;
    });

    filtered.sort(function (a, b) {
      if (sort === 'balance_asc') return (a.balance || 0) - (b.balance || 0);
      if (sort === 'name') return String(a.name).localeCompare(String(b.name), 'ar');
      return (b.balance || 0) - (a.balance || 0);
    });

    return reply('getSuppliers', {
      totalSuppliers: all.length,
      filteredCount: filtered.length,
      summary: {
        totalDue: r2(totalDue),
        totalAdvance: r2(totalAdvance),
        totalNet: r2(totalNet),
        totalPurchases: r2(totalPurchases),
        totalPaid: r2(totalPaid),
        dueCount: dueCount,
        advanceCount: advanceCount,
        zeroCount: zeroCount,
        noOpeningCount: noOpeningCount
      },
      rows: filtered.slice(0, limit)
    }, 'جدول الموردين + فواتير الشراء والسداد (' + all.length + ' مورد)', null,
    'موجب = مستحق للمورد (علينا)، سالب = دفعة مقدمة (لنا).',
    { formula: 'رصيد المورد = رصيد أول المدة + المشتريات − المدفوعات − المرتجعات' });
  }

  /* ---------- كشف حساب عميل (مع ترحيل رصيد الفترة بدقة) ---------- */
  function getCustomerStatement(q, opts) {
    var bad = need(); if (bad) return bad;
    opts = opts || {};
    var p = pack(opts.period);
    var c = findCustomer(q);
    if (!c) return fail('getCustomerStatement', 'مفيش عميل بالاسم أو الكود ده: ' + q);
    if (c.ambiguous) return fail('getCustomerStatement', 'فيه أكتر من عميل مطابق — حدد الكود الصحيح:', { candidates: c.ambiguous });
    if (!root.HSBI_ACCOUNTS || typeof root.HSBI_ACCOUNTS.statement !== 'function') {
      return fail('getCustomerStatement', 'محرك الحسابات HSBI_ACCOUNTS مش محمّل.');
    }
    var st = root.HSBI_ACCOUNTS.statement(D(), code(c.code), p ? p.from : '', p ? p.to : '');
    if (!st || !st.valid) return fail('getCustomerStatement', (st && st.reason) || 'تعذر بناء كشف الحساب');
    var lines = (st.lines || []).map(function (r) {
      return {
        date: r.date || '',
        number: r.number == null ? '' : String(r.number),
        type: r.type || '',
        debit: r2(num(r.debit)),
        credit: r2(num(r.credit)),
        balance: r2(num(r.balance)),
        notes: String(r.note || (r.invoice && r.invoice.notes) || '').trim()
      };
    });
    var moveLines = lines.filter(function (r) { return r.type !== 'opening' && r.type !== 'derived'; });
    var periodDebit = r2(moveLines.reduce(function (t, r) { return t + (r.debit || 0); }, 0));
    var periodCredit = r2(moveLines.reduce(function (t, r) { return t + (r.credit || 0); }, 0));
    var nums = moveLines.map(function (r) { return r.number; }).filter(Boolean);
    return reply('getCustomerStatement', {
      customer: { code: code(c.code), name: String(c.name || '') },
      opening: r2(num(st.openingBalance)),
      openingUnknown: !!st.openingUnknown,
      periodDebit: periodDebit,
      periodCredit: periodCredit,
      closing: st.closing != null ? r2(num(st.closing)) : customerCurrentBalance(c),
      accountClosing: customerCurrentBalance(c),
      rows: lines,
      count: moveLines.length,
      complete: !!st.complete
    }, 'كشف حساب من HSBI_ACCOUNTS.statement · ' + moveLines.length + ' حركة' + (nums.length ? ' · فواتير ' + nums.slice(0, 5).join('، ') + (nums.length > 5 ? '…' : '') : ''), p,
    p ? 'تم ترحيل الرصيد الافتتاحي للفترة من الحركات السابقة لتاريخ البداية.' : 'كشف كامل لكل الفترة المسجلة في النسخة.',
    { formula: 'الرصيد الختامي = رصيد أول الفترة + إجمالي اللي عليه − إجمالي اللي ليه عندنا' });
  }

  /* ---------- رصيد عميل ---------- */
  function getCustomerBalance(q) {
    var bad = need(); if (bad) return bad;
    var c = findCustomer(q);
    if (!c) return fail('getCustomerBalance', 'مفيش عميل بالاسم أو الكود ده: ' + q);
    if (c.ambiguous) return fail('getCustomerBalance', 'فيه أكتر من عميل مطابق — حدد الكود الصحيح:', { candidates: c.ambiguous });
    var bal = customerCurrentBalance(c);
    var op = customerOpeningBalance(c);
    return reply('getCustomerBalance', {
      customer: { code: code(c.code), name: String(c.name || '') },
      balance: bal,
      opening: op,
      status: bal == null ? 'غير متاح' : (bal > 0.01 ? 'عليه للشركة' : (bal < -0.01 ? 'له لدى الشركة' : 'صفري'))
    }, 'بطاقة العميل + حركاته في HSBI_ACCOUNTS', null, 'موجب = عليه للشركة، سالب = له لدى الشركة.',
    { formula: 'الرصيد الجاري = رصيد أول المدة + اللي عليه − اللي ليه عندنا' });
  }

  /* ---------- كشف/رصيد مورد (مع ترحيل رصيد الفترة وترتيب زمني) ---------- */
  function getSupplierStatement(q, opts) {
    var bad = need(); if (bad) return bad;
    opts = opts || {};
    var p = pack(opts.period);
    var s = findSupplier(q);
    if (!s) return fail('getSupplierStatement', 'مفيش مورد بالاسم أو الكود ده: ' + q);
    if (s.ambiguous) return fail('getSupplierStatement', 'فيه أكتر من مورد مطابق — حدد الكود الصحيح:', { candidates: s.ambiguous });
    var opening = s.openingKnown !== false && num(s.opening) != null ? r2(num(s.opening)) : 0;
    var sCode = code(s.code);
    /* v595 (جولة 33): كشف المورد لازم يشوف فواتير ملف المشتريات كمان —
       `invoices()` ممكن تبقى ناقصة صفوف الشراء (19 فاتورة للمورد 31). */
    var __srcInv = invoices().slice();
    /* v597: دمج «بالعدّ المتعدد» — المكرر الحقيقي بيتشال مرة، والتوأم الحقيقي بيفضل. */
    try {
      /* v604 (جولة 42): بصمة التكرار لازم تطبّع التاريخ — الملف ممكن يكون فيه
         «05/12/2026» وinvoices() فيها «2026-12-05»، فالبصمة كانت تختلف والمستند
         يتحسب مرتين (المساعد قال 132,802.66 = 2 × 66,401.33 و94 = 2 × 47). */
      var __fpDate = function (d0) {
        var d = String(d0 || '').trim();
        var m1 = d.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
        if (m1) return m1[1] + '-' + ('0' + m1[2]).slice(-2) + '-' + ('0' + m1[3]).slice(-2);
        var m2 = d.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
        if (m2) return m2[3] + '-' + ('0' + m2[2]).slice(-2) + '-' + ('0' + m2[1]).slice(-2);
        return d.slice(0, 10);
      };
      var __fp = function (v) {
        var amt = Math.max(Number(v.creditor) || 0, Number(v.debtor) || 0);
        /* من غير النوع: نفس المستند ممكن ييجي من المصدرين بنوع مختلف/فاضي */
        return [String(v.number == null ? '' : v.number).trim(), __fpDate(v.date),
          Math.round(amt * 100) / 100].join('|');
      };
      var __bud = {};
      __srcInv.forEach(function (v) { var k0 = __fp(v); __bud[k0] = (__bud[k0] || 0) + 1; });
      var __ext0 = (D() && D().ext) || {};
      (Array.isArray(__ext0.buy_invoices) ? __ext0.buy_invoices : []).forEach(function (b) {
        if (!b) return;
        var bk = __fp(b);
        if (__bud[bk] > 0) { __bud[bk] -= 1; return; }
        __srcInv.push(b);
      });
    } catch (eBi) { }
    var __sNameNorm = String(String(s && s.name || '')).replace(/\s+/g, ' ').trim();
    var allMoves = __srcInv.filter(function (v) {
      if (!v) return false;
      /* v596: صف من غير كود مورد بيتطابق بالاسم */
      if (code(v.supplier_code) !== sCode) {
        var __nm0 = String(v.supplier_name || '').replace(/\s+/g, ' ').trim();
        if (!(code(v.supplier_code) === '' && __sNameNorm && __nm0 === __sNameNorm)) return false;
      }
      var st = String(v.statement || '').trim();
      if (/رصيد\s*سابق/.test(st)) return false;
      var kd = String(v.kind || '');
      if (kd === 'purchase' || kd === 'purchaseback' || kd === 'buy' || kd === 'buyback' || kd === 'payment' || st === 'سداد نقدي') return true;
      /* v595: صف من ملف المشتريات من غير kind — بيتعرف من بيانه */
      return /فاتورة\s*(?:شراء|مرتجع\s*شراء)|سداد|دفعة/.test(st);
    }).map(function (v) {
      var kd = String(v.kind || '');
      var isRet = kd === 'purchaseback' || kd === 'buyback';
      var cr = num(v.creditor) || 0, dr = num(v.debtor) || 0;
      if (isRet && cr > 0 && dr === 0) { var t = cr; cr = dr; dr = t; }
      /* v589 (جولة 27): مرتجع الشراء في الملف kind='purchase' + بيان «فاتورة مرتجع شراء»
         (أو type_raw='buyback') — كان بيتسمّى «فاتورة شراء» في الكشف. التسمية بس اتصلحت،
         والحساب زي ما هو (المبلغ في المدين زي السداد). */
      var __ty = String(v.type_raw || '').toLowerCase();
      var __stx = String(v.statement || '').trim();
      var __lbl = (isRet || __ty === 'buyback' || __ty === 'purchaseback' || /مرتجع\s*شراء/.test(__stx))
        ? 'مرتجع شراء'
        : ((__ty === 'payment' || __stx === 'سداد نقدي' || /^سداد/.test(__stx)) ? 'سداد' : 'فاتورة شراء');
      return { date: iso(v.date), number: String(v.number || ''), type: __lbl, credit: r2(cr), debit: r2(dr) };
    }).sort(function (a, b) {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return String(a.number).localeCompare(String(b.number), 'en', { numeric: true });
    });

    /* v598: نفس قاعدة الرصيد — حركة 2026 بس، واللي قبل كده بيتحوّل لرصيد افتتاحي.
       قبل كده كشف المورد 44 كان بيطلع 55,551.33 (بما فيه حركة 2025). */
    var __preNet = 0;
    allMoves = allMoves.filter(function (m) {
      if (m.date && m.date < '2026-01-01') { __preNet += (Number(m.credit) || 0) - (Number(m.debit) || 0); return false; }
      return true;
    });
    /* قاعدة الرصيد: صف «رصيد سابق» بس — حركة ما قبل 2026 بتتستبعد ومش بتتحوّل افتتاحي. */
    var periodOpening = opening;
    var periodRows = [];
    allMoves.forEach(function (m) {
      if (p && p.from && m.date && m.date < p.from) {
        periodOpening = r2(periodOpening + m.credit - m.debit);
        return;
      }
      if (p && !inPeriod(m.date, p)) return;
      periodRows.push(m);
    });
    var run = periodOpening;
    var totalCredit = 0, totalDebit = 0;
    var rows = periodRows.map(function (m) {
      run = r2(run + m.credit - m.debit);
      totalCredit = r2(totalCredit + m.credit);
      totalDebit = r2(totalDebit + m.debit);
      return Object.assign({}, m, { balance: run });
    });
    return reply('getSupplierStatement', {
      supplier: { code: sCode, name: String(s.name || '') },
      opening: periodOpening,
      baseOpening: opening,
      periodPurchases: totalCredit,
      periodPaid: totalDebit,
      closing: run,
      balance: num(s.balance),
      noOpening: !!s.noOpening,
      rows: rows,
      count: rows.length
    }, 'رؤوس الشراء/السداد المرتبة زمنيًا من النسخة الحالية', p,
    p ? 'تم ترحيل الرصيد الافتتاحي للفترة من الحركات السابقة.' : 'موجب = مستحق للمورد، سالب = دفعة مقدمة.',
    { formula: 'رصيد المورد = رصيد أول الفترة + المشتريات − المدفوعات' });
  }

  /* ---------- تقارير المبيعات والمشتريات ---------- */
  function getSalesReport(opts) {
    var bad = need(); if (bad) return bad;
    opts = opts || {};
    var p = pack(opts.period);
    var total = 0, paid = 0, count = 0, rets = 0, retCount = 0, cashSettle = 0;
    invoices().forEach(function (v) {
      if (!v || !inPeriod(v.date, p)) return;
      /* v265: المندوب بيشوف كل حاجة — مفيش فلترة على عملاء المندوب في أي تقرير
         (قرار المالك). التقييد الوحيد الباقي: تعديل قائمة أسعار البيع بس. */
      var isCashSettle = String(v.statement || '').trim() === 'سداد نقدي';
      if (v.kind === 'sale') {
        if (isCashSettle) { cashSettle += num(v.creditor) || 0; return; }
        total += num(v.total) || 0; paid += num(v.creditor) || 0; count++;
      } else if (v.kind === 'saleback') {
        rets += num(v.debtor) || num(v.total) || 0; retCount++;
      }
    });
    var totalCollected = r2(paid + cashSettle);
    /* v398 — مصدر واحد: الشاشة هي المرجع. لو المحرك فيه إجماليات محسوبة (نفس اللي
       الشاشة بتعرضه) بناخد منها المبيعات والمدفوع، والباقي = مبيعات − مدفوع.
       قبل كده الأداة كانت بتجمع صفوف لوحدها، فالباقي كان بيختلف عن الشاشة (1,930.33). */
    var __salesOut = r2(total), __paidOut = totalCollected, __fromScreen = false;
    try {
      var __cc = root.HSX_COMPUTE && root.HSX_COMPUTE.last && root.HSX_COMPUTE.last();
      var __tt = __cc && __cc.totals;
      if (__tt && __tt.sales != null && isFinite(Number(__tt.sales))) {
        __salesOut = r2(Number(__tt.sales));
        if (__tt.paidInvoices != null && isFinite(Number(__tt.paidInvoices))) __paidOut = r2(Number(__tt.paidInvoices));
        __fromScreen = true;
      }
    } catch (eScr) { }
    return reply('getSalesReport', {
      sales: __salesOut, returns: r2(rets), netSales: r2(__salesOut - rets),
      invoicePaid: r2(paid), cashSettlements: r2(cashSettle), collected: totalCollected,
      invoices: count, returnInvoices: retCount, remaining: r2(__salesOut - __paidOut),
      source: __fromScreen ? 'screen' : 'rows'
    }, count + ' فاتورة بيع' + (retCount ? ' + ' + retCount + ' مرتجع' : ''), p,
    'صفوف «سداد نقدي» محتسبة في التحصيل فقط ولا تضخم عدد الفواتير أو إجمالي المبيعات.',
    { formula: 'صافي المبيعات = المبيعات − المرتجعات' });
  }

  function getPurchaseReport(opts) {
    var bad = need(); if (bad) return bad;
    opts = opts || {};
    var p = pack(opts.period);
    var total = 0, paid = 0, count = 0, rets = 0, retCount = 0;
    invoices().forEach(function (v) {
      if (!v || !inPeriod(v.date, p)) return;
      var kd = String(v.kind || '');
      if (String(v.statement || '').trim() === 'رصيد سابق') return;
      if (kd === 'purchase' || kd === 'buy') { total += num(v.creditor) || 0; paid += num(v.debtor) || 0; count++; }
      else if (kd === 'purchaseback' || kd === 'buyback') { rets += num(v.debtor) || num(v.creditor) || 0; retCount++; }
    });
    return reply('getPurchaseReport', {
      purchases: r2(total), paid: r2(paid), invoices: count,
      returns: r2(rets), returnInvoices: retCount, remaining: r2(total - rets - paid)
    }, count + ' فاتورة شراء' + (retCount ? ' + ' + retCount + ' مرتجع' : ''), p,
    'فاتورة الشراء: ليه عندنا = القيمة، عليه = المدفوع.',
    { formula: 'المتبقي = المشتريات − المرتجعات − المدفوع' });
  }

  /* ---------- قوائم الأسعار (شراء / بيع / موحّدة / مقارنة) ---------- */
  function normalizedPrices(d) {
    var ip = (d && d.ext && Array.isArray(d.ext.item_prices)) ? d.ext.item_prices : [];
    var rows = [];
    if (ip.length && root.HSBI_PRICES && typeof root.HSBI_PRICES.fromExt === 'function') {
      rows = root.HSBI_PRICES.fromExt(ip);
    } else if (ip.length) {
      rows = ip.map(function (x) {
        var packSz = num(x.pack);
        var bp = num(x.buy_piece), bc = num(x.buy_carton);
        var sp = num(x.sell_piece), sc = num(x.sell_carton);
        var buy = bp != null ? bp : (bc != null && packSz > 0 ? r4(bc / packSz) : (bc != null ? bc : num(x.price_buy || x.cost)));
        var sale = sp != null ? sp : (sc != null && packSz > 0 ? r4(sc / packSz) : (sc != null ? sc : num(x.price_sale || x.price)));
        return { code: code(x.code), name: String(x.name || x.code || ''), unit: String(x.unit1 || x.unit || '—'), unit2: String(x.unit2 || ''), pack: packSz, buy: buy, sale: sale, carton_buy: bc, carton_sell: sc, unitMismatch: false };
      });
    } else {
      rows = ((d && d.items) || []).map(function (x) {
        return { code: code(x.code), name: String(x.name || x.code || ''), unit: String(x.unit || '—'), unit2: '', pack: num(x.pack), buy: num(x.cost), sale: num(x.price), carton_buy: null, carton_sell: null, unitMismatch: false };
      });
    }
    return rows.map(function (x) {
      var buy = x.buy, sale = x.sale;
      var diff = (!x.unitMismatch && buy != null && sale != null) ? r2(sale - buy) : null;
      var marginOnSale = (!x.unitMismatch && diff != null && sale > 0) ? r2((diff / sale) * 100) : null;
      var markupOnCost = (!x.unitMismatch && diff != null && buy > 0) ? r2((diff / buy) * 100) : null;
      return {
        code: code(x.code), name: String(x.name || ''), unit: String(x.unit || '—'), unit2: String(x.unit2 || ''),
        pack: x.pack, buy: buy, sale: sale, buyCarton: x.carton_buy, sellCarton: x.carton_sell,
        diff: diff, marginOnSale: marginOnSale, markupOnCost: markupOnCost,
        unitMismatch: !!x.unitMismatch, underCost: diff != null && diff < 0
      };
    });
  }

  function filterPrices(list, q) {
    var s = normAr(q || '');
    if (!s) return list;
    return list.filter(function (it) { return normAr(it.name).indexOf(s) !== -1 || code(it.code) === code(q); });
  }

  function getPurchasePrices(q, opts) {
    var bad = need(); if (bad) return bad;
    opts = opts || {};
    var limit = Math.max(1, Math.min(500, Number(opts.limit) || 100));
    var list = filterPrices(normalizedPrices(D()), q).filter(function (x) { return opts.onlyWithPrice ? (x.buy != null || x.buyCarton != null) : true; });
    return reply('getPurchasePrices', {
      totalItems: list.length,
      items: list.slice(0, limit).map(function (x) {
        return { code: x.code, name: x.name, unit: x.unit, unit2: x.unit2, pack: x.pack, buyPiece: x.buy, buyCarton: x.buyCarton };
      })
    }, 'بطاقة الأصناف (item_prices) — ' + list.length + ' صنف', null,
    'سعر الشراء محسوب للقطعة/الكيلو والكرتونة بشكل منفصل مع تحويل الوحدة عند توفر العبوة (pack).');
  }

  function getSalePrices(q, opts) {
    var bad = need(); if (bad) return bad;
    opts = opts || {};
    var limit = Math.max(1, Math.min(500, Number(opts.limit) || 100));
    var includeCost = true;   /* v265: قرار المالك — المندوب ياخد كل الأرقام بما فيها التكلفة */
    var list = filterPrices(normalizedPrices(D()), q);
    return reply('getSalePrices', {
      totalItems: list.length,
      items: list.slice(0, limit).map(function (x) {
        var row = { code: x.code, name: x.name, unit: x.unit, unit2: x.unit2, pack: x.pack, sellPiece: x.sale, sellCarton: x.sellCarton };
        if (includeCost) {
          /* سعر الشراء بس — مفيش هامش ولا ربح في المنصة. */
          row.buyPiece = x.buy;
          row.unitMismatch = x.unitMismatch;
        }
        return row;
      })
    }, 'بطاقة الأصناف (item_prices) — ' + list.length + ' صنف', null,
    includeCost ? 'سعر البيع وسعر الشراء لكل صنف — من غير أي حساب ربح.' : 'قائمة أسعار البيع فقط (التكلفة مخفية عن دور المندوب).');
  }

  function getLossOrLowMarginItems(maxMarginPct) {
    var bad = need(); if (bad) return bad;
    var thr = (maxMarginPct == null || !isFinite(Number(maxMarginPct))) ? 10 : Number(maxMarginPct);
    var list = normalizedPrices(D());
    var losses = list.filter(function (x) { return x.underCost; });
    var low = list.filter(function (x) { return !x.unitMismatch && x.marginOnSale != null && x.marginOnSale < thr; })
      .sort(function (a, b) { return a.marginOnSale - b.marginOnSale; });
    var missingCost = list.filter(function (x) { return x.buy == null || x.buy <= 0; });
    return reply('getLossOrLowMarginItems', {
      thresholdPct: thr,
      lossCount: losses.length,
      lowMarginCount: low.length,
      missingCostCount: missingCost.length,
      items: low.slice(0, 50).map(function (x) {
        return { code: x.code, name: x.name, buyPiece: x.buy, sellPiece: x.sale, diff: x.diff, marginOnSalePct: x.marginOnSale, underCost: x.underCost };
      })
    }, 'تحليل بطاقة الأصناف (item_prices) بعد توحيد الوحدات', null,
    'الأصناف المباعة أقل من التكلفة أو بهامش بيع أقل من ' + thr + '%.',
    { formula: 'هامش البيع = (سعر البيع − سعر الشراء) ÷ سعر البيع × 100' });
  }

  function getProductPrices(q) {
    var res = getSalePrices(q, { limit: 100 });
    if (res.ok) res.tool = 'getProductPrices';
    return res;
  }

  /* ---------- مقارنة الأسعار بين نسختين (الحالية والسابقة) ---------- */
  function comparePrices(prevData, q) {
    var bad = need(); if (bad) return bad;
    var prev = prevData || root.HSBI_PREV_DATA || (D() && D().prev) || null;
    if (!prev) {
      return fail('comparePrices', 'لا توجد نسخة سابقة محفوظة للمقارنة بها. ارفع نسخة أقدم أو احفظ النسخة الأساسية الدائمة لتفعيل مقارنة الأسعار.');
    }
    var curMap = new Map();
    normalizedPrices(D()).forEach(function (x) { curMap.set(x.code, x); });
    var prevMap = new Map();
    normalizedPrices(prev).forEach(function (x) { prevMap.set(x.code, x); });
    var qNorm = normAr(q || '');
    var changed = [], added = [], removed = [];
    curMap.forEach(function (cur, k) {
      if (qNorm && normAr(cur.name).indexOf(qNorm) === -1 && k !== code(q)) return;
      var old = prevMap.get(k);
      if (!old) { added.push({ code: k, name: cur.name, sale: cur.sale, buy: cur.buy }); return; }
      var saleChanged = old.sale !== cur.sale && (old.sale != null || cur.sale != null);
      var buyChanged = old.buy !== cur.buy && (old.buy != null || cur.buy != null);
      if (saleChanged || buyChanged) {
        changed.push({
          code: k, name: cur.name, unit: cur.unit,
          oldSale: old.sale, newSale: cur.sale, saleDiff: (old.sale != null && cur.sale != null) ? r2(cur.sale - old.sale) : null,
          oldBuy: old.buy, newBuy: cur.buy,
          buyDiff: (old.buy != null && cur.buy != null) ? r2(cur.buy - old.buy) : null
        });
      }
    });
    prevMap.forEach(function (old, k) {
      if (curMap.has(k)) return;
      if (qNorm && normAr(old.name).indexOf(qNorm) === -1 && k !== code(q)) return;
      removed.push({ code: k, name: old.name, oldSale: old.sale });
    });
    return reply('comparePrices', {
      changedCount: changed.length,
      addedCount: added.length,
      removedCount: removed.length,
      changed: changed.slice(0, 100),
      added: added.slice(0, 50),
      removed: removed.slice(0, 50)
    }, 'مقارنة النسخة الحالية مع النسخة السابقة', null,
    'الغياب من نسخة غير مكتملة لا يعني حذف الصنف من المصدر الأصلي.');
  }

  /* ---------- المديونيات والمتأخرين والمناديب ---------- */
  function getTopDebtors(n) {
    var bad = need(); if (bad) return bad;
    n = Math.max(1, Math.min(200, Number(n) || 10));
    var list = scopedCustomersList().filter(function (c) { return !isCashCustomer(c); })
      .map(function (c) { return { code: code(c.code), name: String(c.name || ''), balance: customerCurrentBalance(c) }; })
      .filter(function (x) { return x.balance != null && x.balance > 0.01; })
      .sort(function (a, b) { return b.balance - a.balance; });
    var total = list.reduce(function (a, x) { return a + x.balance; }, 0);
    return reply('getTopDebtors', { top: list.slice(0, n), totalOwed: r2(total), debtors: list.length }, list.length + ' عميل عليهم رصيد', null, 'الترتيب تنازليًا حسب الرصيد المستحق للشركة.');
  }

  function getLateCustomers(days) {
    var bad = need(); if (bad) return bad;
    days = Math.max(1, Number(days) || 60);
    var ref = asOf();
    var out = [];
    scopedCustomersList().forEach(function (c) {
      if (isCashCustomer(c)) return;
      var b = customerCurrentBalance(c);
      if (b == null || b <= 0.01) return;
      var lp = iso(c.last_payment);
      var d = (lp && ref) ? Math.round((new Date(ref) - new Date(lp)) / 86400000) : null;
      if (d == null || d < days) return;
      out.push({ code: code(c.code), name: String(c.name || ''), balance: b, lastPayment: lp, days: d });
    });
    out.sort(function (a, b) { return b.balance - a.balance; });
    return reply('getLateCustomers', { days: days, customers: out, count: out.length, total: r2(out.reduce(function (a, x) { return a + x.balance; }, 0)) }, out.length + ' عميل متأخر', null, 'الأيام محسوبة من آخر دفعة مسجلة حتى تاريخ النسخة ' + ref + '.');
  }

  function getRepresentativePerformance(opts) {
    var bad = need(); if (bad) return bad;
    opts = opts || {};
    var p = pack(opts.period);
    var by = {};
    invoices().forEach(function (v) {
      if (!v || v.kind !== 'sale' || String(v.statement || '').trim() === 'سداد نقدي' || !inPeriod(v.date, p)) return;
      var name = String(v.rep_name || v.rep || 'بدون مندوب').trim() || 'بدون مندوب';
      var o = by[name] || (by[name] = { name: name, sales: 0, paid: 0, invoices: 0 });
      o.sales += num(v.total) || 0; o.paid += num(v.creditor) || 0; o.invoices++;
    });
    var rows = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.sales - a.sales; });
    var total = rows.reduce(function (a, x) { return a + x.sales; }, 0);
    return reply('getRepresentativePerformance', { reps: rows.map(function (x) { return { name: x.name, sales: r2(x.sales), paid: r2(x.paid), invoices: x.invoices }; }), totalSales: r2(total), repsCount: rows.length }, rows.length + ' مندوب', p, 'المبيعات من فواتير البيع فقط (مستبعدًا سداد نقدي).');
  }

  /* ---------- التقارير الموحدة ومقارنة فترتين ---------- */
  function getReports(type, opts) {
    var bad = need(); if (bad) return bad;
    opts = opts || {};
    var t = String(type || 'summary').toLowerCase();
    if (t === 'customers') return getCustomers(opts);
    if (t === 'suppliers') return getSuppliers(opts);
    if (t === 'sales') return getSalesReport(opts);
    if (t === 'purchases') return getPurchaseReport(opts);
    if (t === 'prices') return getSalePrices(opts.search || '', opts);
    if (t === 'compareperiods' && opts.periodA && opts.periodB) {
      var a = getSalesReport({ period: opts.periodA });
      var b = getSalesReport({ period: opts.periodB });
      if (!a.ok || !b.ok) return fail('getReports', 'تعذر حساب إحدى الفترتين للمقارنة.');
      var diffSales = r2(a.value.sales - b.value.sales);
      var pct = b.value.sales ? r2((diffSales / b.value.sales) * 100) : null;
      return reply('getReports', {
        periodA: a.period, periodB: b.period,
        salesA: a.value.sales, salesB: b.value.sales, diffSales: diffSales, pctChange: pct,
        collectedA: a.value.collected, collectedB: b.value.collected,
        diffCollected: r2(a.value.collected - b.value.collected)
      }, 'مقارنة تقريرين من نفس النسخة', null, 'المقارنة بين الفترتين على نفس محرك الحسابات.');
    }
    var cust = getCustomers({ limit: 5 });
    var sup = getSuppliers({ limit: 5 });
    var sal = getSalesReport({ period: opts.period });
    return reply('getReports', {
      customers: cust.ok ? cust.value.summary : null,
      suppliers: (sup && sup.ok) ? sup.value.summary : null,
      sales: sal.ok ? sal.value : null
    }, 'ملخص تنفيذي موحّد من البيانات النشطة', pack(opts.period), 'إجمالي الأرصدة معروض منفصلًا (عليه/ليه عندنا/صفري) — والخانات التلاتة بتجمع على إجمالي العملاء بالظبط.',
    { formula: 'إجمالي العملاء = عليه + ليه عندنا + صفري · الصافي = عليه + ليه عندنا' });
  }

  /* ---------- اكتشاف التغييرات بين نسختين ---------- */
  function getDataChanges(prevData) {
    var bad = need(); if (bad) return bad;
    var prev = prevData || root.HSBI_PREV_DATA || (D() && D().prev) || null;
    if (!prev) return fail('getDataChanges', 'لا توجد نسخة سابقة للمقارنة. احفظ النسخة الأساسية أو ارفع نسختين لاكتشاف الفروقات.');
    var curCusts = new Map(), oldCusts = new Map();
    customers().forEach(function (c) { curCusts.set(code(c.code), String(c.name || '')); });
    (prev.customers || []).forEach(function (c) { oldCusts.set(code(c.code), String(c.name || '')); });
    var newCustomers = [], renamedCustomers = [];
    curCusts.forEach(function (name, k) {
      if (!oldCusts.has(k)) newCustomers.push({ code: k, name: name });
      else if (oldCusts.get(k) !== name) renamedCustomers.push({ code: k, oldName: oldCusts.get(k), newName: name });
    });
    var pc = comparePrices(prev, '');
    return reply('getDataChanges', {
      newCustomersCount: newCustomers.length,
      renamedCustomersCount: renamedCustomers.length,
      newCustomers: newCustomers.slice(0, 50),
      renamedCustomers: renamedCustomers.slice(0, 50),
      priceChangesCount: pc.ok ? pc.value.changedCount : 0,
      priceChangesSample: pc.ok ? pc.value.changed.slice(0, 20) : [],
      invoiceDelta: invoices().length - ((prev.allInvoices || prev.invoices || []).length)
    }, 'مقارنة النسخة الحالية مع النسخة السابقة', null, 'لا يُعتبر غياب أي سجل من ملف غير مكتمل دليلًا على حذفه.');
  }

  /* ---------- المخزون والتدقيق ---------- */
  function getStockMovement(q, opts) {
    var bad = need(); if (bad) return bad;
    opts = opts || {};
    var d = D() || {};
    var bal = d.inventory && d.inventory.balances;
    if (!bal || bal.available !== true) return fail('getStockMovement', 'أرصدة/حركة المخزون مش متاحة في النسخة دي');
    var rows = (bal.rows || []).filter(function (r) { return !q || normAr(r.name).indexOf(normAr(q)) !== -1 || code(r.code) === code(q); });
    return reply('getStockMovement', { rows: rows.slice(0, 100), count: rows.length }, 'حركة المخزون من النسخة', pack(opts.period), '');
  }
  function getInventoryValuation() {
    var bad = need(); if (bad) return bad;
    var d = D() || {};
    var v = d.inventory && d.inventory.value;
    if (v == null) return fail('getInventoryValuation', 'تقييم المخزون مش متاح في النسخة (وحدات غير متسقة أو تكلفة ناقصة)');
    return reply('getInventoryValuation', { value: num(v) }, 'مخزون النسخة', null, '');
  }
  function getAuditHistory() {
    var bad = need(); if (bad) return bad;
    var m = meta();
    return reply('getAuditHistory', {
      file: m.filename || m.source || '',
      day: asOf(),
      fingerprint: m.fingerprint || '',
      invoices: invoices().length,
      customers: customers().length,
      items: items().length,
      warnings: m.warnings || [],
      tables: m.tables_status || null,
      lines_unmatched: m.lines_unmatched == null ? null : m.lines_unmatched
    }, 'بيانات النسخة النشطة', null, '');
  }

  /* ---------- تصدير PDF و Excel حقيقي ---------- */
  function normalizeExportTable(payload) {
    if (!payload) return { title: 'تقرير الحاج سلامة', headers: [], rows: [], source: '', asOf: asOf() };
    var d = payload.data || payload;
    var v = d.value || d;
    var headers = [], rows = [];
    if (Array.isArray(v.rows) && v.rows.length) {
      var sample = v.rows[0];
      if (sample.balance !== undefined && sample.credit !== undefined) {
        headers = ['التاريخ', 'رقم الفاتورة', 'النوع', 'عليه', 'ليه عندنا', 'الرصيد'];
        rows = v.rows.map(function (r) { return [r.date || '', r.number || '', r.type || '', r.debit, r.credit, r.balance]; });
      } else if (sample.statusLabel !== undefined && sample.purchases !== undefined) {
        headers = ['الكود', 'اسم المورد', 'الافتتاحي', 'المشتريات', 'المدفوع', 'الرصيد', 'الحالة'];
        rows = v.rows.map(function (r) { return [r.code, r.name, r.opening, r.purchases, r.paid, r.balance, r.statusLabel]; });
      } else if (sample.statusLabel !== undefined) {
        headers = ['الكود', 'اسم العميل', 'الافتتاحي', 'الرصيد الحالي', 'الحالة'];
        rows = v.rows.map(function (r) { return [r.code, r.name, r.opening, r.balance, r.statusLabel]; });
      } else {
        /* v521: عناوين إنجليزي ممنوعة على الورق — خريطة تسميات عربية. */
        var LBLX = { name: 'الصنف', item: 'الصنف', qty: 'الكمية', value: 'القيمة', lastPrice: 'آخر سعر', invoices: 'عدد الفواتير', date: 'التاريخ', number: 'رقم المستند', total: 'الإجمالي', paid: 'المدفوع', rest: 'المتبقي', balance: 'الرصيد', code: 'الكود', rep: 'المندوب' };
        var __ks = Object.keys(sample);
        headers = __ks.map(function (k) { return LBLX[k] || k; });
        rows = v.rows.map(function (r) { return __ks.map(function (h) { return r[h]; }); });
      }
    } else if (Array.isArray(v.items) && v.items.length) {
      var s0 = v.items[0];
      headers = Object.keys(s0);
      rows = v.items.map(function (r) { return headers.map(function (h) { return r[h]; }); });
    } else if (Array.isArray(v.top) && v.top.length) {
      headers = ['الكود', 'اسم العميل', 'الرصيد المستحق'];
      rows = v.top.map(function (r) { return [r.code, r.name, r.balance]; });
    } else if (Array.isArray(v.customers) && v.customers.length) {
      headers = ['الكود', 'اسم العميل', 'الرصيد', 'آخر دفعة', 'الأيام'];
      rows = v.customers.map(function (r) { return [r.code, r.name, r.balance, r.lastPayment, r.days]; });
    } else if (Array.isArray(v.changed) && v.changed.length) {
      headers = ['الكود', 'الصنف', 'البيع القديم', 'البيع الجديد', 'الفرق'];
      rows = v.changed.map(function (r) { return [r.code, r.name, r.oldSale, r.newSale, r.saleDiff]; });
    } else if (v && typeof v === 'object') {
      headers = ['البند', 'القيمة'];
      Object.keys(v).forEach(function (k) {
        if (v[k] !== null && typeof v[k] !== 'object') rows.push([k, v[k]]);
      });
    }
    var title = 'تقرير الحاج سلامة للمجمدات';
    if (v.customer && v.customer.name) title = 'كشف حساب عميل — ' + v.customer.name + ' (' + v.customer.code + ')';
    else if (v.supplier && v.supplier.name) title = 'كشف حساب مورد — ' + v.supplier.name + ' (' + v.supplier.code + ')';
    else if (payload.tool === 'getSalePrices') title = 'قائمة أسعار البيع';
    else if (payload.tool === 'getPurchasePrices') title = 'قائمة أسعار الشراء';
    else if (payload.tool === 'getCustomers') title = 'قائمة العملاء والأرصدة';
    else if (payload.tool === 'getSuppliers') title = 'قائمة الموردين والأرصدة';
    return { title: title, headers: headers, rows: rows, source: d.source || '', asOf: d.asOf || asOf(), note: d.note || '' };
  }

  function generateExcel(payload) {
    var tbl = normalizeExportTable(payload);
    if (!tbl.rows.length) return Promise.resolve(fail('generateExcel', 'لا توجد بيانات لتصديرها إلى Excel.'));
    if (!root.ExcelJS || typeof root.ExcelJS.Workbook !== 'function') {
      return Promise.resolve(fail('generateExcel', 'مكتبة ExcelJS غير محمّلة حاليًا — تأكد من وجود vendor/exceljs.min.js.', { preview: tbl }));
    }
    var wb = new root.ExcelJS.Workbook();
    wb.creator = 'Haj Salama AI';
    var ws = wb.addWorksheet('التقرير', { views: [{ rightToLeft: true }] });
    ws.addRow([tbl.title]).font = { bold: true, size: 14 };
    ws.addRow(['المصدر: ' + tbl.source + ' | تاريخ النسخة: ' + tbl.asOf]);
    ws.addRow([]);
    var hdr = ws.addRow(tbl.headers);
    hdr.font = { bold: true };
    tbl.rows.forEach(function (r) { ws.addRow(r); });
    return wb.xlsx.writeBuffer().then(function (buf) {
      if (typeof Blob !== 'undefined' && typeof document !== 'undefined' && root.URL) {
        var blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        var a = document.createElement('a');
        a.href = root.URL.createObjectURL(blob);
        a.download = (tbl.title.replace(/[^\u0600-\u06FFa-zA-Z0-9\-_ ]+/g, '_') + '.xlsx');
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { root.URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      }
      var __b64 = '';
      try {
        var __u = new Uint8Array(buf), __s = '';
        for (var __i = 0; __i < __u.length; __i += 8192) __s += String.fromCharCode.apply(null, __u.subarray(__i, __i + 8192));
        __b64 = root.btoa(__s);
      } catch (eB) { __b64 = ''; }
      return reply('generateExcel', { exported: true, rows: tbl.rows.length, title: tbl.title }, tbl.source, null, 'تم إنشاء وتنزيل ملف Excel (RTL) بخلايا رقمية.', { xlsxBase64: __b64, filename: tbl.title.replace(/[^\u0600-\u06FFa-zA-Z0-9\-_ ]+/g, '_') + '.xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    }).catch(function (e) {
      return fail('generateExcel', 'فشل إنشاء ملف Excel: ' + (e && e.message || e));
    });
  }

  /* v521: مرفق الصورة جوه سجل المحادثة (معاينة + تحميل PNG). */
  function attachToChat(dataUrl, filename) {
    if (!dataUrl || typeof document === 'undefined') return;
    var log = document.querySelector('#hsaiHomeLog') || document.querySelector('.hsai-log') || document.querySelector('#hsaiLog');
    if (!log) return;
    var box = document.createElement('div');
    box.className = 'hsai-turn';
    box.setAttribute('data-hsai-attach', '1');
    box.innerHTML = '<div class="hsai-msg hsai-good">الصورة جاهزة — مرفقة تحت.</div>' +
      '<div class="hsai-attach"><div style="margin-top:6px"><img src="' + dataUrl + '" alt="' + String(filename || '') + '" style="max-width:100%;border:1px solid #e2e8f0;border-radius:8px"></div>' +
      '<div class="hsai-msg" style="margin-top:4px"><a download="' + String(filename || 'صورة.png') + '" href="' + dataUrl + '">📎 تحميل الصورة (PNG)</a></div></div>';
    log.appendChild(box);
    try { log.scrollTop = log.scrollHeight; } catch (e) { }
  }

  function generatePDF(payload) {
    var tbl = normalizeExportTable(payload);
    if (!tbl.rows.length) return Promise.resolve(fail('generatePDF', 'لا توجد بيانات لتصديرها إلى PDF.'));
    if (typeof document === 'undefined' || !root.jspdf || !root.html2canvas) {
      return Promise.resolve(fail('generatePDF', 'مكتبات PDF (jsPDF / html2canvas) غير محمّلة حاليًا — تأكد من وجود vendor/jspdf.umd.min.js و vendor/html2canvas.min.js.', { preview: tbl }));
    }
    var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); };
    var wrap = document.createElement('div');
    wrap.dir = 'rtl';
    wrap.style.cssText = 'position:fixed;left:-9999px;top:0;width:790px;padding:24px;background:#fff;color:#0f172a;font-family:Cairo,Arial,sans-serif;';
    wrap.innerHTML = '<h2 style="margin:0 0 6px;font-size:18px;">' + esc(tbl.title) + '</h2>' +
      '<div style="font-size:11px;color:#475569;margin-bottom:14px;">المصدر: ' + esc(tbl.source) + ' · تاريخ البيانات: ' + esc(tbl.asOf) + '</div>' +
      '<table style="width:100%;border-collapse:collapse;font-size:11px;"><thead><tr>' +
      tbl.headers.map(function (h) { return '<th style="border:1px solid #cbd5e1;padding:6px;background:#e2e8f0;text-align:right;">' + esc(h) + '</th>'; }).join('') +
      '</tr></thead><tbody>' +
      tbl.rows.slice(0, 200).map(function (r) {
        return '<tr>' + r.map(function (c) { return '<td style="border:1px solid #cbd5e1;padding:5px;text-align:right;">' + esc(c == null ? '—' : c) + '</td>'; }).join('') + '</tr>';
      }).join('') +
      '</tbody></table>' +
      (tbl.note ? '<div style="margin-top:12px;font-size:10px;color:#64748b;">' + esc(tbl.note) + '</div>' : '');
    document.body.appendChild(wrap);
    return root.html2canvas(wrap, { scale: 2, useCORS: true }).then(function (canvas) {
      var imgData = canvas.toDataURL('image/png');
      var pdf = new root.jspdf.jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
      var w = pdf.internal.pageSize.getWidth() - 10;
      var h = (canvas.height * w) / canvas.width;
      pdf.addImage(imgData, 'PNG', 5, 5, w, Math.min(h, pdf.internal.pageSize.getHeight() - 10));
      var __fn = tbl.title.replace(/[^\u0600-\u06FFa-zA-Z0-9\-_ ]+/g, '_') + '.pdf';
      pdf.save(__fn);
      wrap.remove();
      /* v521 (طلب المستخدم 30/12): الصورة تتحط مرفق جوه الشات نفسه — مش لينك بس.
         بنحقنها في سجل المحادثة مباشرة عشان تظهر مهما كانت طبقة الرسم. */
      try { attachToChat(imgData, __fn.replace(/\.pdf$/i, '.png')); } catch (eAtt) { }
      return reply('generatePDF', { exported: true, rows: tbl.rows.length, title: tbl.title }, tbl.source, null, 'تم تصدير ملف PDF باللغة العربية (RTL).', { dataUrl: imgData, pdfData: (function(){ try { return pdf.output('datauristring'); } catch(e) { return ''; } })(), filename: __fn, mime: 'application/pdf' });
    }).catch(function (e) {
      wrap.remove();
      return fail('generatePDF', 'فشل إنشاء ملف PDF: ' + (e && e.message || e));
    });
  }


  /* بحث فواتير محكوم بالدور — لا يعتمد على إخفاء الشاشة أو على المساعد. */
  function searchInvoices(opts) {
    var bad = need(); if (bad) return bad;
    opts = opts || {};
    var q = String(opts.q || '').trim();
    var kind = String(opts.kind || 'any');
    if (!q) return fail('searchInvoices', 'اكتب رقم الفاتورة أو اسم العميل.');
    if (['sale', 'buy', 'any'].indexOf(kind) < 0) return fail('searchInvoices', 'نوع البحث غير صحيح.');
    /* v265: قرار المالك — «عادي المندوب يشوف كل حاجة». البحث مش بيفلتر بالدور،
       وبيعتمد على البيانات المحمّلة نفسها. سقف 50 صف ومنع التكرار زي ما هم. */

    var d = D() || {};
    var pool = invoices().concat(Array.isArray(d.futureInvoices) ? d.futureInvoices : []);

    var seen = new Set(), rows = [];
    pool.forEach(function (v) {
      if (!v) return;
      var k = String(v.kind || 'sale');
      if (kind === 'sale' && k !== 'sale' && k !== 'saleback') return;
      if (kind === 'buy' && k !== 'purchase' && k !== 'purchaseback' && k !== 'buy' && k !== 'buyback') return;

      var number = String(v.number || v.invoice_no || '');
      var customer = String(v.customer_name || v.debtor_name || '');
      if (number.indexOf(q) < 0 && normAr(customer).indexOf(normAr(q)) < 0) return;
      var identity = [k, number, code(v.customer_code), iso(v.date), num(v.total)].join('|');
      if (seen.has(identity)) return;
      seen.add(identity);
      rows.push([number, String(v.date || '').slice(0, 10), customer, num(v.debtor) == null ? null : r2(num(v.debtor)), k]);
    });
    rows = rows.slice(0, 50);
    return reply('searchInvoices', { rows: rows, count: rows.length }, 'فواتير النسخة المحلية بعد تطبيق صلاحيات الدور', null,
      'نتائج البحث مقيدة بنوع المستند المطلوب.');
  }

  root.HSTOOLS = {
    getCustomers: getCustomers,
    getSuppliers: getSuppliers,
    getCustomerStatement: getCustomerStatement,
    getCustomerBalance: getCustomerBalance,
    getSupplierStatement: getSupplierStatement,
    getPurchasePrices: getPurchasePrices,
    getSalePrices: getSalePrices,
    getProductPrices: getProductPrices,
    getLossOrLowMarginItems: getLossOrLowMarginItems,
    comparePrices: comparePrices,
    getReports: getReports,
    getDataChanges: getDataChanges,
    generatePDF: generatePDF,
    generateExcel: generateExcel,
    getSalesReport: getSalesReport,
    getPurchaseReport: getPurchaseReport,
    getTopDebtors: getTopDebtors,
    getLateCustomers: getLateCustomers,
    searchInvoices: searchInvoices,
    getRepresentativePerformance: getRepresentativePerformance,
    getStockMovement: getStockMovement,
    getInventoryValuation: getInventoryValuation,
    getAuditHistory: getAuditHistory,
    _findCustomer: findCustomer,
    _findSupplier: findSupplier,
    _normalizeExportTable: normalizeExportTable
  };

  /* v351 (عطل 28/12): أول سؤال بعد reload كان بيرجع جدول فاضي «0 عميل» كأنه
     نتيجة. لو البيانات لسه بتجهز، الأدوات بترد «بيجهز» بدل صفر — ممنوع الصفر
     الكاذب. (بس لو فيه بيانات فعلًا وفاضلة صفر عميل، النتيجة بتفضل زي ما هي.) */
  (function () {
    var ready = function () {
      try {
        var d = D();
        if (!d) return false;
        if (root.HSBI_HAS_DATA === false) return false;
        var n = ((d.customers || []).length) + ((d.invoices || d.allInvoices || d.sourceInvoices || []).length);
        return n > 0;
      } catch (e) { return false; }
    };
    Object.keys(root.HSTOOLS).forEach(function (k) {
      if (k.charAt(0) === '_') return;
      var fn = root.HSTOOLS[k];
      if (typeof fn !== 'function') return;
      root.HSTOOLS[k] = function () {
        if (!ready()) {
          return { ok: false, code: 'NOT_READY', error: 'البيانات لسه بتجهز على الجهاز — استنى ثانية وجرّب تاني.' };
        }
        return fn.apply(this, arguments);
      };
    });
  })();
})(typeof window === 'undefined' ? globalThis : window);
