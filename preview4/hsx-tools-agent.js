/* hsx-tools-agent.js — «إيدين» الوكيل: طبقة أدوات مستقلة عن أي موديل.
   كل أداة دالة واحدة بمدخلات ومخرجات واضحة + schema جاهز للتحميل لأي موديل.
   قراءة/عرض على الشاشة فقط — أي كتابة بتتطلب تأكيد المستخدم في اللحظة. */
(function (root) {
  'use strict';
  function D() { return (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || null; }
  function H() { return root.HSX || {}; }
  function T() { return root.HSTOOLS || null; }

  function money(n) { return n == null || isNaN(n) ? null : Math.round(Number(n) * 100) / 100; }

  /* عميل/مورد: بنستخدم findCustomer/findSupplier الموجودة — مفيش مطابقة أسماء خاصة بينا.
     النتيجة دايمًا حالتين: واحد محدد، أو «محتاج توضيح» بثلاث مرشحين. */
  function resolveParty(kind, q) {
    var t = T();
    if (!t) return { status: 'error', error: 'أدوات المنصة مش متاحة' };
    var fn = kind === 'supplier' ? (t.findSupplier || t._findSupplier) : (t.findCustomer || t._findCustomer);
    if (typeof fn !== 'function') return { status: 'error', error: 'دالة البحث عن الطرف مش متاحة' };
    var r = null;
    try { r = fn(q); } catch (e) { return { status: 'error', error: String(e && e.message || e) }; }
    if (!r) return { status: 'not_found', query: String(q == null ? '' : q) };
    if (r.ambiguous) {
      return {
        status: 'need_clarify',
        query: String(q == null ? '' : q),
        candidates: r.ambiguous.slice(0, 3).map(function (c) {
          return { code: String(c.code), name: String(c.name || ''), balance: money(c.balance) };
        })
      };
    }
    return {
      status: 'ok',
      party: {
        kind: kind === 'supplier' ? 'supplier' : 'customer',
        code: String(r.code == null ? '' : r.code),
        name: String(r.name || ''),
        balance: money(r.balance != null ? r.balance : (r.closing != null ? r.closing : null))
      }
    };
  }

  /* ---------- الأدوات ---------- */
  function listCustomers(args) {
    args = args || {};
    var d = D(); if (!d) return { status: 'error', error: 'مفيش بيانات محمّلة' };
    var min = args.minDebt != null ? Number(args.minDebt) : null;
    var max = args.maxDebt != null ? Number(args.maxDebt) : null;
    var like = String(args.nameLike || '').trim();
    var acc = root.HSBI_ACCOUNTS;
    var rows = (d.customers || []).map(function (c) {
      var bal = null;
      try { bal = acc ? acc.account(d, c.code).closing : null; } catch (e) { bal = null; }
      return { code: String(c.code == null ? '' : c.code), name: String(c.name || '').trim(), balance: money(bal) };
    }).filter(function (r) {
      if (r.balance == null) return false;
      if (min != null && r.balance <= min) return false;
      if (max != null && r.balance >= max) return false;
      if (like && r.name.indexOf(like) < 0) return false;
      return true;
    }).sort(function (a, b) { return b.balance - a.balance; });
    return { status: 'ok', count: rows.length, total: money(rows.reduce(function (s, r) { return s + r.balance; }, 0)), rows: rows.slice(0, Number(args.limit) || 50) };
  }

  function openScreen(args) {
    args = args || {};
    var map = { home: 'home', customers: 'customers', suppliers: 'suppliers', prices: 'prices', reports: 'followup' };
    var key = map[String(args.screen || '')];
    if (!key) return { status: 'error', error: 'شاشة غير معروفة: ' + String(args.screen) };
    var b = document.querySelector('[data-focus-key="' + key + '"]');
    if (!b) return { status: 'error', error: 'زر الشاشة مش موجود' };
    b.click();
    return { status: 'ok', screen: String(args.screen) };
  }

  function printStatement(args) {
    args = args || {};
    var who = resolveParty('customer', args.customer);
    if (who.status !== 'ok') return who;
    var h = H();
    if (h.openParty) h.openParty('customer', who.party.code);
    return { status: 'ok', opened: 'statement', party: who.party, note: 'كشف الحساب مفتوح على الشاشة — الطباعة من زر «كشف حساب».' };
  }

  function printInvoice(args) {
    args = args || {};
    var num = String(args.invoiceId == null ? '' : args.invoiceId).trim();
    if (!num) return { status: 'error', error: 'رقم الفاتورة مطلوب' };
    var h = H();
    if (!h.openInvoice) return { status: 'error', error: 'فتح الفاتورة مش متاح' };
    h.openInvoice(num, args.kind || 'sale');
    return { status: 'ok', invoice: num };
  }

  function repSales(args) {
    args = args || {};
    var d = D(); if (!d) return { status: 'error', error: 'مفيش بيانات' };
    var rep = String(args.rep == null ? '' : args.rep).trim();
    var out = { invoices: 0, sales: 0, returns: 0, collected: 0 };
    (d.invoices || []).concat(d.futureInvoices || []).forEach(function (v) {
      /* مبيعات البيع بس: فواتير الشراء بتحمل نفس أسماء الحقول (debtor/total)
         فلو دخلت هنا بتضخّم الرقم أضعاف. */
      var kind = String(v.kind || 'sale');
      if (kind !== 'sale' && kind !== 'saleback') return;
      var code = String(v.delegate_code == null ? '' : v.delegate_code).trim();
      if (rep && code !== rep) return;
      if (kind === 'saleback') { out.returns += Number(v.total) || 0; return; }
      if (/سداد/.test(String(v.statement || ''))) { out.collected += Number(v.creditor) || 0; return; }
      out.invoices++; out.sales += Number(v.debtor) || 0; out.collected += Number(v.creditor) || 0;
    });
    /* v545 (لايف 30/12): الأرقام كانت بتتحوّل نص منسّق قبل الطرح، فـ«متبقي» بيطلع
       من نصين مش من رقمين. الحساب الأول، والتنسيق في الآخر. */
    var __salesN = Number(out.sales) || 0, __retN = Number(out.returns) || 0, __colN = Number(out.collected) || 0;
    out.sales = money(__salesN); out.returns = money(__retN); out.collected = money(__colN);
    out.remaining = money(Math.round((__salesN - __colN) * 100) / 100);
    out.remainingNum = Math.round((__salesN - __colN) * 100) / 100;
    return { status: 'ok', rep: rep || 'كل المندوبين', result: out };
  }

  function auditData() {
    var d = D(); if (!d) return { status: 'error', error: 'مفيش بيانات' };
    var issues = [];
    var inv = d.invoices || [];
    var isCash = function (v) { return /سداد/.test(String(v.statement || '')); };
    var realInv = inv.filter(function (v) { return !isCash(v) && String(v.kind || 'sale') !== 'saleback'; });
    var noDelegate = realInv.filter(function (v) { return !String(v.delegate_code || '').trim(); });
    if (noDelegate.length) issues.push({ code: 'no_delegate', message: 'فواتير بيع من غير مندوب', count: noDelegate.length, samples: noDelegate.slice(0, 5).map(function (v) { return String(v.number); }) });
    var noLines = realInv.filter(function (v) { return !(v.lines && v.lines.length); });
    if (noLines.length) issues.push({ code: 'no_lines', message: 'فواتير من غير سطور أصناف', count: noLines.length, samples: noLines.slice(0, 5).map(function (v) { return String(v.number); }) });
    var badDate = realInv.filter(function (v) { return !/^\d{4}-\d{2}-\d{2}/.test(String(v.date || '')); });
    if (badDate.length) issues.push({ code: 'bad_date', message: 'فواتير بتاريخ غير صالح', count: badDate.length, samples: badDate.slice(0, 5).map(function (v) { return String(v.number); }) });
    /* فواتير بتاريخ بعد آخر يوم في النسخة: بتظهر هنا بالاسم والرقم — مبنشيلهاش
       ومبنعدّلش تاريخها، القرار للمستخدم. */
    try {
      var day = String((d.meta && (d.meta.day || d.meta.period_to)) || '').slice(0, 10);
      var future = inv.filter(function (v) { return day && /^\d{4}-\d{2}-\d{2}/.test(String(v.date || '')) && String(v.date).slice(0, 10) > day; });
      if (future.length) {
        issues.push({
          code: 'future_invoice',
          message: 'فاتورة/فواتير بتاريخ مستقبلي بعد آخر يوم في النسخة (' + day + ') — غالبًا تاريخ غلط في حساباتي',
          count: future.length,
          amount: money(future.reduce(function (s2, v) { return s2 + (Number(v.debtor) || 0); }, 0)),
          rows: future.slice(0, 10).map(function (v) {
            return { number: String(v.number), date: String(v.date).slice(0, 10), customer_code: String(v.customer_code == null ? '' : v.customer_code), debtor: money(Number(v.debtor) || 0) };
          })
        });
      }
    } catch (e) {}
    /* أرقام فواتير غير طبيعية (خارج النطاق المعتاد) — تحذير بيانات بس، مبنشيلهاش ومبنعدّلش تاريخها. */
    try {
      var weird = inv.filter(function (v) {
        var numv = Number(String(v.number == null ? '' : v.number).replace(/[^0-9]/g, ''));
        return isFinite(numv) && numv > 100000;
      });
      if (weird.length) {
        issues.push({
          code: 'odd_invoice_number',
          message: 'فواتير بأرقام غير طبيعية (أكبر من 100,000) — غالبًا خطأ إدخال في حساباتي، مش هنغيّرها',
          count: weird.length,
          amount: money(weird.reduce(function (s3, v) { return s3 + (Number(v.total) || 0); }, 0)),
          paid: money(weird.reduce(function (s4, v) { return s4 + (Number(v.creditor) || 0); }, 0)),
          rows: weird.slice(0, 10).map(function (v) { return { number: String(v.number), date: String(v.date).slice(0, 10), total: money(Number(v.total) || 0), paid: money(Number(v.creditor) || 0) }; })
        });
      }
    } catch (e) {}
    return { status: 'ok', issues: issues, checked: { invoices: inv.length, customers: (d.customers || []).length } };
  }

  var TOOLS = { listCustomers: listCustomers, openScreen: openScreen, printStatement: printStatement, printInvoice: printInvoice, repSales: repSales, auditData: auditData };

  /* schemas جاهزة للتحميل لأي موديل (function calling) */
  var SCHEMAS = [
    { name: 'listCustomers', description: 'يرجّع عملاء عليهم أرصدة حسب شرط. مثال: مين عليه أكتر من 50000.', parameters: { type: 'object', properties: { minDebt: { type: 'number', description: 'أقل رصيد عليه' }, maxDebt: { type: 'number' }, nameLike: { type: 'string' }, limit: { type: 'number' } } } },
    { name: 'openScreen', description: 'يفتح شاشة في المنصة.', parameters: { type: 'object', properties: { screen: { type: 'string', enum: ['home', 'customers', 'suppliers', 'prices', 'reports'] } }, required: ['screen'] } },
    { name: 'printStatement', description: 'يفتح كشف حساب عميل. لو الاسم مش محدد بيرجّع 3 مرشحين للسؤال.', parameters: { type: 'object', properties: { customer: { type: 'string', description: 'اسم أو كود العميل' } }, required: ['customer'] } },
    { name: 'printInvoice', description: 'يفتح فاتورة بالرقم.', parameters: { type: 'object', properties: { invoiceId: { type: 'string' }, kind: { type: 'string', enum: ['sale', 'purchase', 'saleback'] } }, required: ['invoiceId'] } },
    { name: 'repSales', description: 'مبيعات مندوب (أو كل المندوبين): فواتير · مبيعات · مرتجعات · محصّل · متبقي.', parameters: { type: 'object', properties: { rep: { type: 'string', description: 'كود المندوب — فاضي = الكل' } } } },
    { name: 'auditData', description: 'يفحص البيانات ويرجّع الأخطاء بالكود والرقم (مندوب ناقص · سطور ناقصة · تواريخ غلط).', parameters: { type: 'object', properties: {} } }
  ];

  root.HSX_TOOLS = {
    call: function (name, args) {
      var fn = TOOLS[name];
      if (!fn) return { status: 'error', error: 'أداة غير معروفة: ' + name };
      try { return fn(args || {}); } catch (e) { return { status: 'error', error: String(e && e.message || e) }; }
    },
    list: function () { return Object.keys(TOOLS); },
    schemas: SCHEMAS,
    _resolveParty: resolveParty
  };
})(typeof window !== 'undefined' ? window : this);
