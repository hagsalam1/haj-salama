/* ==========================================================================
   منصة الحاج سلامة للمجمدات — محرك الواجهة النظيفة
   - كل قسم جواه كل حاجته:
     * المبيعات = أرقام المبيعات + العملاء + البحث + كشف العميل + الفواتير
     * المشتريات = أرقام المشتريات + الموردون + البحث + كشف المورد
     * الأسعار = قائمة الأسعار بتبديل واضح بين (أسعار الشراء / أسعار البيع) + بحث
   - لا يغيّر أي معادلة محاسبية — قراءة فقط من دوال المنصة الحالية.
   - بدون مكتبات وبدون رسوم بيانية وبدون أرقام وهمية.
   ========================================================================== */
(function () {
  'use strict';

  var ICONS = {
    home: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 10v10h14V10"/></svg>',
    sales: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    purchases: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>',
    prices: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41 13.42 20.58a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>',
    inventory: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21 16-9 5-9-5V8l9-5 9 5v8z"/><path d="M3.27 6.96 12 12.01l8.73-5.05"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>',
    profit: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>',
    control: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
    followup: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><rect x="7" y="11" width="3" height="6"/><rect x="12" y="7" width="3" height="10"/><rect x="17" y="13" width="3" height="4"/></svg>',
    more: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>',
    search: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>'
  };

  var VIEWS = [
    { id: 'home',      label: 'الرئيسية',          short: 'الرئيسية', sub: 'الملخص السريع · الفترة الافتراضية: كل الملف' },
    { id: 'sales',     label: 'المبيعات والعملاء', short: 'المبيعات', sub: 'المبيعات · البحث في العملاء · كشوف الحساب · الفواتير' },
    { id: 'purchases', label: 'المشتريات والموردون', short: 'المشتريات', sub: 'المشتريات · البحث في الموردين · كشوف الحساب' },
    { id: 'prices',    label: 'قائمة الأسعار',     short: 'الأسعار',  sub: 'أسعار البيع وأسعار الشراء للأصناف' },
    { id: 'inventory', label: 'المخازن والأصناف',  short: 'المخازن',  sub: 'الرصيد من جدول الحركة · الناقص / السالب / الراكد' },
    { id: 'control',   label: 'الرقابة والنسخ',    short: 'الرقابة',  sub: 'التنبيهات · النسخة الأساسية واليومية' },
    { id: 'followup',  label: 'متابعة التحصيل',    short: 'المتابعة', sub: 'متأخرين في الدفع · وقفوا الشراء · ما اشتغلوش خالص · أعلى المديونيات · تحليل المناديب' }
  ];

  var state = {
    view: 'home',
    salesMode: 'customers', // customers | invoices
    salesQ: '',
    salesFilter: 'all',
    supQ: '',
    supFilter: 'all',
    priceMode: 'sale', // sale | buy
    priceQ: '',
    invFilter: 'all',
    invQ: '',
    askText: '',
    askReply: ''
  };

  function $(id) { return document.getElementById(id); }
  /* v491 (sonarjs): نفس نسخة الهروب الموحّدة — مفيش نسخة تانية في الملف. */
  /* v491: `root` مش موجود في نطاق الموديول ده — استخدامه كان بيرمي
     «root is not defined» ويمنع رسم شاشات كاملة (التقارير). بنستخدم window مباشرة. */
  function esc(v) { var __g = (typeof window !== 'undefined') ? window : {}; return (__g.__hsxEsc || (__g.__hsxEsc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }))(v); }
  function money(v) {
    if (v == null || !isFinite(Number(v))) return 'غير متاح';
    if (window.HSBI_FMT_MONEY) { try { return window.HSBI_FMT_MONEY(v); } catch (e) {} }
    var __whole = !window.__hsxPrintMoney && Math.round(Number(v) * 100) % 100 === 0;
    return Number(v).toLocaleString('en-US', { minimumFractionDigits: __whole ? 0 : 2, maximumFractionDigits: 2 });
  }
  function count(v) {
    if (v == null || !isFinite(Number(v))) return 'غير متاح';
    return Number(v).toLocaleString('en-US');
  }
  function num(v, kind) { return '<span class="num">' + esc(kind === 'count' ? count(v) : money(v)) + '</span>'; }
  function getRole() {
    try { return window.HSBI_SESSION_ROLE ? window.HSBI_SESSION_ROLE() : 'local'; } catch (e) { return 'local'; }
  }
  function getData() {
    try { return window.HSBI_GET_DATA ? window.HSBI_GET_DATA() : (window.HSBI_LAST_RAW || null); } catch (e) { return null; }
  }


  /* بحث مؤجّل: مفيش إعادة رسم مع كل حرف */
  var __qTimers = {};
  function debounced(key, fn, ms) {
    return function () { clearTimeout(__qTimers[key]); __qTimers[key] = setTimeout(fn, ms || 250); };
  }
  /* كاش لقطة واحدة لكل نسخة بيانات: البحث كان بيعيد حساب كل الشاشات مع كل حرف. */
  var __snapCache = { key: null, val: null };
  var __profitCache = null;
  /* إبطال الكاش بعد أي تصحيح على البيانات (طبقة الحساب) — عشان الإجماليات تتحدث. */
  window.HSX_SNAP_RESET = function () {
    try { __snapCache.key = null; __snapCache.val = null; __profitCache = null; } catch (e) {}
    try { var D0 = getData(); if (D0) D0.__snapKey = null; } catch (e) {}
  };
  function snapKey(D) {
    if (!D) return 'none';
    if (D.__snapKey) return D.__snapKey;
    try {
      var n = (D.allInvoices || D.invoices || []).length, c = (D.customers || []).length,
          p = (D.allPayments || D.payments || []).length, it = (D.items || []).length;
      D.__snapKey = [n, c, p, it, (D.meta && (D.meta.period_to || '')), (D.meta && (D.meta.day || ''))].join('|');
    } catch (e) { D.__snapKey = 'x'; }
    return D.__snapKey;
  }
  /* بناء الفهرس بره دورة رندر app.js كمان: الشاشات في hsx7 بترسم لوحدها،
     فمن غير كده snap() ممكن مايتنفذش خالص والفهرس يفضل فاضي. */
  function buildSearchIndex() { try { snap(); return true; } catch (e) { return false; } }
  window.HSX_BUILD_INDEX = buildSearchIndex;
  function snap() {
    var D0 = getData();
    var key = snapKey(D0);
    if (__snapCache.key === key && __snapCache.val) return __snapCache.val;
    var out = snapBuild();
    /* فهرس البحث بيتني مرة واحدة لكل نسخة بيانات (مش جوه كل رندر). */
    try {
      var Q = window.HSXQ;
      if (Q && Q.set) {
        Q.set('customers', out.customers, { id: function (c) { return c.code; }, fields: ['name', 'code', 'notes', 'mobile', 'phone'], stamp: key });
        Q.set('invoices', out.invoices, { id: function (v) { return v.number; }, fields: ['customer_name', 'customer_code', 'number', 'statement'], stamp: key });
        Q.set('suppliers', out.suppliers, { id: function (x) { return x.code; }, fields: ['name', 'code'], stamp: key });
        Q.set('prices', out.prices, { id: function (p) { return p.code; }, fields: ['name', 'code'], stamp: key });
        Q.set('items', (out.wh ? [].concat(out.wh.neg || [], out.wh.missing || [], out.wh.rest || []) : []), { id: function (r) { return r.code; }, fields: ['name', 'code'], stamp: key });
      }
    } catch (e) {}
    __snapCache.key = key; __snapCache.val = out;
    return out;
  }
  /* v462 (مطلب صاحب المنصة): الملخص في الـmanifest لازم يشيل **نفس أرقام الهيرو
     بالحرف**. الدالة دي بترجّع التلاتة اللي الهيرو بيعرضهم من نفس `snap()` اللي
     الشاشة بترسم بيه — فمستحيل الملخص يبقى بمقياس تاني. */
  /* v463: آخر أرقام ظهرت **على الشاشة** فعلاً. الملخص بيتكتب منها، فمستحيل
     يبقى فيه مقياسين: اللي بتشوفه هو اللي بيتحفظ. */
  function noteHeroShown(src, sales, receipts, cust) {
    try {
      if (sales == null) return;
      window.__hsHeroShown = { src: String(src || ''), salesTotal: Number(sales), receiptsTotal: (receipts == null ? null : Number(receipts)), custClosing: (cust == null ? null : Number(cust)), at: Date.now() };
    } catch (e) { }
  }
  function heroTotals() {
    try {
      var h = window.__hsHeroShown;
      /* الأفضل: أرقام الهيرو الكامل (بيانات محمّلة). لو مفيش، بنقع على snap(). */
      if (h && h.src === 'full' && h.salesTotal != null) {
        return { salesTotal: h.salesTotal, receiptsTotal: h.receiptsTotal, custClosing: h.custClosing };
      }
      var s = snap();
      return {
        salesTotal: s.salesTotal,
        receiptsTotal: s.receiptsTotal,
        custClosing: (s.custTotals ? s.custTotals.closing : null)
      };
    } catch (e) { return null; }
  }
  try { window.HSX_SNAP_TOTALS = heroTotals; } catch (eHT) { }
  try {
    window.HSX_HERO_DIAG = function () {
      var out = { shown: window.__hsHeroShown || null, snapTotals: null, totals: null, custTotals: null };
      try { out.snapTotals = heroTotals(); } catch (e0) { }
      try { out.totals = (window.HSX && window.HSX._totals) ? window.HSX._totals() : null; } catch (e1) { }
      try { out.custTotals = (window.HSX && window.HSX._custTotals) ? window.HSX._custTotals() : null; } catch (e2) { }
      if (out.totals) { out.totals = { sales: out.totals.sales, payments: out.totals.payments, paidInvoices: out.totals.paidInvoices, returns: out.totals.returns }; }
      if (out.custTotals) { out.custTotals = { closing: out.custTotals.closing, net: out.custTotals.net, count: out.custTotals.count }; }
      return out;
    };
  } catch (eDg) { }
  function invalidateSnap() { __snapCache.key = null; __snapCache.val = null; __profitCache = null; }
  try { window.addEventListener('hsbi-refresh', invalidateSnap); window.addEventListener('hsbi-local-data', invalidateSnap); } catch (e) {}
  /* v455 (السبب اللي خلى الهيرو يفضل «بيجهز…»): الملخص بيوصل بعد أول رسم، وكان
     بيتحط في الكاش من غير ما الرئيسية تترسم تاني. الإشارة دي بترسمها بالأرقام. */
  try {
    window.addEventListener('hsx-first-totals', function () {
      try {
        invalidateSnap();
        if (window.__HSX_LOCKED) return;
        if (state.view !== 'home') return;
        var el0 = $('view-home');
        if (!el0) return;
        var t = (window.HSX && window.HSX._firstTotals) ? window.HSX._firstTotals() : null;
        if (!t) return;
        render();
      } catch (eFT1) { }
    });
  } catch (eFT2) { }
  /* قراءة نفس الأرقام المحسوبة من المنصة كما هي — صفر تغيير في الحسابات */
  /* v331 (تنظيف): snapBuild كانت دالة واحدة بطول 155 سطر وتفرّعات 122.
     اتقسمت لبنّائين صغيرين، كل واحد ليه مدخل ومخرج واضح — نفس السلوك بالحرف. */
  function buildCustomers(has, D) {
    var customers = [];
    if (has && window.HSBI_CUSTOMERS && typeof window.HSBI_CUSTOMERS.list === 'function') {
      try {
        customers = window.HSBI_CUSTOMERS.list() || [];
        if (window.HSX && window.HSX._custBal) customers = customers.map(function (c) { var b = window.HSX._custBal(c); return Object.assign({}, c, { balance: b }); });
      } catch (e) { customers = []; }
      return customers;
    }
    if (has && Array.isArray(D.customers)) {
      return D.customers.map(function (c) {
        /* v491: `balance` (ملف المديونات) هو الصح — بيخصم السدادات المستقلة.
           حقل الرصيد المحسوب القديم بيسيبها بره الحساب (فرق 5,439,933.02 على كل العملاء). */
        return { code: String(c.code || ''), name: c.name || '', balance: (c.balance != null ? Number(c.balance) : null), balance_opening: c.balance_opening != null ? Number(c.balance_opening) : null, sales: null, count: null, last: '' };
      });
    }
    return customers;
  }
  function buildSuppliers(has) {
    var suppliers = [];
    if (has && window.HSBI_SUPPLIERS && typeof window.HSBI_SUPPLIERS.list === 'function') {
      try { suppliers = window.HSBI_SUPPLIERS.list() || []; } catch (e) { suppliers = []; }
    }
    return suppliers;
  }
  /* المخزون: buckets() من المحرك، وبعدها ملف الجرد هو المرجع لقيمة المخزون (قرار المالك). */
  function buildWarehouse(has) {
    var wh = null;
    if (has && window.HSBI_WAREHOUSE && typeof window.HSBI_WAREHOUSE.buckets === 'function') {
      try { wh = window.HSBI_WAREHOUSE.buckets(); } catch (e) { wh = null; }
    }
    try {
      var sf = (window.HSX && window.HSX._stockFileTotals) ? window.HSX._stockFileTotals() : null;
      if (sf && sf.ok) {
        if (!wh || !wh.ok) wh = { ok: true, missing: [], neg: [], stale: [], rest: [], ref: '', from: 'stock-file' };
        wh.file = sf;
        wh.countValue = sf.positiveValue;
        wh.countValueKnown = sf.valueKnown;
        wh.source = 'stock-count';
        wh.bakOnly = (wh.rest || []).filter(function (r) { return !sf.codes[String((r && r.code) || '').trim()]; });
        wh.bakOnlyCount = wh.bakOnly.length;
      }
    } catch (eSF) { }
    return wh;
  }
  function buildPrices(has, D) {
    if (!has) return [];
    var ext = D.ext || (window.HSBI_LAST_RAW && window.HSBI_LAST_RAW.ext) || {};
    var ip = Array.isArray(ext.item_prices) ? ext.item_prices : [];
    if (ip.length) {
      /* أسماء الأعمدة الحقيقية للمستخرج (buy_piece/sell_piece) في core.js — مصدر واحد
         للتحويل، ومفيش نسخة تانية هنا تفترق عنها. */
      var fromExt = (window.HSBI_PRICES && window.HSBI_PRICES.fromExt) ? window.HSBI_PRICES.fromExt(ip) : [];
      if (fromExt && fromExt.length) return fromExt;
      return ip.map(function (x) {
        return {
          code: String(x.code || ''), name: x.name || String(x.code || ''),
          unit: x.unit1 || x.unit || 'غير متاح (الوحدة غير مسجلة)', unit2: x.unit2 || '',
          /* v491: نص فاضي ≠ صفر — Number('') = 0 كان بيخلي سعر مش مسجّل يظهر 0.00 */
          buy: __numOrNull(x.buy_piece != null && String(x.buy_piece).trim() !== '' ? x.buy_piece : x.buy_carton),
          sale: __numOrNull(x.sell_piece != null && String(x.sell_piece).trim() !== '' ? x.sell_piece : x.sell_carton),
          qty: __numOrNull(x.opening)
        };
      });
    }
    if (Array.isArray(D.items)) {
      return D.items.map(function (x) {
        return {
          code: String(x.code || ''),
          name: x.name || String(x.code || ''),
          unit: x.unit || 'غير متاح (الوحدة غير مسجلة)',
          unit2: '',
          buy: x.cost != null ? Number(x.cost) : null,
          sale: x.price != null ? Number(x.price) : null,
          qty: x.qty != null ? Number(x.qty) : null
        };
      });
    }
    return [];
  }
  function buildSalesTotals(invoices) {
    var st = 0, rt = 0;
    (invoices || []).forEach(function (v) {
      if (!v) return;
      /* تعريف المستخدم: المبيعات = Σ(total − discount) لفواتير البيع الحقيقية بس —
         «سداد نقدي» و«رصيد سابق» مستبعدين. */
      if (v.kind === 'sale') {
        if (v.is_opening_row || String(v.statement || '').trim() === 'سداد نقدي') return;
        st += (Number(v.total) || 0) - (Number(v.discount) || 0);
      } else if (v.kind === 'saleback') rt += Math.abs((Number(v.total) || 0) - (Number(v.discount) || 0));
    });
    return { salesTotal: st, returnsTotal: rt };
  }
  function buildReceipts(D) {
    if (!(D && Array.isArray(D.allPayments || D.payments))) return null;
    /* التحصيل = Σ الدائن في كل صفوف البيع **بما فيها «سداد نقدي»** — الصفوف دي
       شايلة فلوس فعلًا، واستبعادها كان بينقص الإجمالي عن مجموع جدول المدفوعات بنفس الفرق. */
    var cashReceipts = 0;
    (D.invoices || []).forEach(function (v) {
      if (v && v.kind === 'sale' && String(v.statement || '').trim() === 'سداد نقدي') cashReceipts += Number(v.creditor) || 0;
    });
    /* جمع آمن: دفعة مبلغها مجهول بتتعدّ وتتعرض «جزئي»، مش صفر. */
    var rows = D.allPayments || D.payments || [];
    var rc = (window.HSBI_SUM_SAFE)
      ? window.HSBI_SUM_SAFE(rows, function (p) { return p && p.amount; })
      : { total: rows.reduce(function (a, p) { return a + (Number(p && p.amount) || 0); }, 0), unknown: 0 };
    return { total: rc.total, unknown: rc.unknown, cashReceipts: Math.round(cashReceipts * 100) / 100 };
  }
  /* v189: الرئيسية تقرا نفس أرقام المحرك — مفيش حساب موازي جوه app.js. */
  function mergeEngineTotals(out) {
    try {
      var LT = (window.HSX && window.HSX._totals) ? window.HSX._totals() : null;
      if (LT) {
        /* v198: الجسر للمحرك مشروط بوجود الرقم نفسه، مش بعدّاد — عشان الشاشة ما تعرضش
           رقم حساب موازي لو العدّاد لسه صفر لحظة الرسم. */
        if (LT.sales != null) out.salesTotal = LT.sales;
        try {
          var rows = window.HSX && window.HSX._srcGet && window.HSX._srcGet().rows.sales;
          if (Array.isArray(rows) && rows.length && rows.every(function (r) { return r && r.total != null && isFinite(Number(r.total)); })) {
            out.salesTotal = Math.round(rows.reduce(function (a, r) { return a + Number(r.total); }, 0) * 100) / 100;
          }
        } catch (eSalesFile) { }
        if (LT.payments != null) out.receiptsTotal = LT.payments;
        if (LT.returns != null) out.returnsTotal = LT.returns;
      }
      if (window.HSX && window.HSX._custTotals) {
        var CT = window.HSX._custTotals();
        if (CT) out.custTotals = Object.assign({}, out.custTotals || {}, CT);
      }
    } catch (eTot) { }
    return out;
  }
  function snapBuild() {
    var D = getData();
    var has = !!(D && D.meta);
    var A = window.HSBI_ACCOUNTS || null;
    var custTotals = null;
    if (has && A && typeof A.totals === 'function') { try { custTotals = A.totals(D); } catch (e) { } }

    var customers = buildCustomers(has, D);
    var suppliers = buildSuppliers(has);
    var wh = buildWarehouse(has);
    var prices = buildPrices(has, D);

    var smart = null;
    if (has && window.HSBI_SMART_HUB && typeof window.HSBI_SMART_HUB.analyze === 'function') {
      try { smart = window.HSBI_SMART_HUB.analyze(D); } catch (e) { }
    }
    var policy = null;
    if (window.HSBI_POLICY && typeof window.HSBI_POLICY.loadState === 'function') {
      try { policy = window.HSBI_POLICY.loadState(); } catch (e) { }
    }

    var invoices = has ? (D.allInvoices || D.invoices || []).concat(D.futureInvoices || []) : [];
    var salesTotals = (has && invoices.length) ? buildSalesTotals(invoices) : { salesTotal: null, returnsTotal: null };
    var receipts = has ? buildReceipts(D) : null;
    if (receipts) {
      state.receiptsUnknown = receipts.unknown;
      state.cashReceipts = receipts.cashReceipts;
    }

    var __out = {
      has: has, D: D, meta: (D && D.meta) || {}, custTotals: custTotals, customers: customers,
      suppliers: suppliers, invoices: invoices, salesTotal: salesTotals.salesTotal,
      returnsTotal: salesTotals.returnsTotal, receiptsTotal: receipts ? receipts.total : null,
      wh: wh, profit: null, smart: smart, policy: policy, prices: prices
    };
    mergeEngineTotals(__out);
    Object.defineProperty(__out, 'profit', {
      configurable: true,
      get: function () {
        if (__profitCache === null) {
          try { __profitCache = (window.HSBI_NET_PROFIT && window.HSBI_NET_PROFIT.calc) ? window.HSBI_NET_PROFIT.calc() : null; } catch (e) { __profitCache = null; }
        }
        return __profitCache;
      }
    });
    return __out;
  }

  /* ---------- التنقل ---------- */
  function renderNav() {
    var side = $('sideNav');
    if (side) {
      side.innerHTML = VIEWS.map(function (v) {
        return '<button type="button" class="snav-btn' + (state.view === v.id ? ' active' : '') + '" data-go="' + v.id + '">' + ICONS[v.id] + '<span>' + esc(v.label) + '</span></button>';
      }).join('');
    }
    var bot = $('bottomNav');
    if (bot) {
      var primary = ['home', 'inventory', 'sales', 'purchases'];
      var isMore = primary.indexOf(state.view) < 0;
      bot.innerHTML = primary.map(function (id) {
        var v = VIEWS.filter(function (x) { return x.id === id; })[0];
        return '<button type="button" class="bnav-btn' + (state.view === id ? ' active' : '') + '" data-go="' + id + '">' + ICONS[id] + '<span>' + esc(v.short) + '</span></button>';
      }).join('') + '<button type="button" class="bnav-btn' + (isMore ? ' active' : '') + '" id="btnMore">' + ICONS.more + '<span>المزيد</span></button>';
      var bm = $('btnMore');
      if (bm) bm.onclick = openMore;
    }
    Array.prototype.forEach.call(document.querySelectorAll('[data-go]'), function (b) {
      b.onclick = function () { closeMore(); go(b.dataset.go); };
    });
  }

  function openMore() {
    var g = $('moreGrid');
    if (g) {
      g.innerHTML = ['inventory', 'profit', 'control'].map(function (id) {
        var v = VIEWS.filter(function (x) { return x.id === id; })[0];
        return '<button type="button" class="more-btn" data-go="' + id + '">' + ICONS[id] + '<span>' + esc(v.label) + '</span></button>';
      }).join('');
      Array.prototype.forEach.call(g.querySelectorAll('[data-go]'), function (b) {
        b.onclick = function () { closeMore(); go(b.dataset.go); };
      });
    }
    $('moreBackdrop').hidden = false;
    $('moreSheet').hidden = false;
  }
  function closeMore() {
    $('moreBackdrop').hidden = true;
    $('moreSheet').hidden = true;
  }

  var __goRenderGeneration = 0;
  /* v340 (سرعة التنقل): الشاشة اللي اتفتحت مرة ومحصلش أي تغيير في البيانات
     بتترجع زي ما هي — مفيش «بيحمّل…» ومفيش إعادة حساب. أي تغيير في البيانات
     بيزوّد __renderEpoch فبيلغي الكاش كله. */
  var __renderEpoch = 0;
  var __viewCache = Object.create(null);
  function invalidateViews() { __renderEpoch++; __viewCache = Object.create(null); }
  function go(id) {
    var v = VIEWS.filter(function (x) { return x.id === id; })[0];
    if (!v) return;
    var generation = ++__goRenderGeneration;
    state.view = id;
    $('pageTitle').textContent = v.label;
    $('pageSub').textContent = v.sub;
    Array.prototype.forEach.call(document.querySelectorAll('.view'), function (sec) {
      sec.classList.toggle('active', sec.dataset.view === id);
    });
    /* كاش: نفس الشاشة بنفس نسخة البيانات → تبديل فوري بدون إعادة رسم. */
    var __hit = __viewCache[id];
    /* v384: المفتاح = رقم نسخة البيانات + الفترة + البحث. أي تغيير فيهم يبني الشاشة
       من جديد؛ غير كده الرجوع فوري بالـDOM الموجود. */
    var __uiKey = '';
    try { __uiKey = (window.__hsxUiKey ? window.__hsxUiKey() : ''); } catch (eUk) { __uiKey = ''; }
    if (__hit && __hit.epoch === __renderEpoch && String(__hit.uiKey || '') === __uiKey) {
      renderNav();
      try { window.scrollTo({ top: 0, behavior: 'auto' }); } catch (eSc) { }
      return;
    }
    var target = document.querySelector('.view.active');
    if (target) target.innerHTML = '<div role="status" aria-live="polite" style="margin:12px 0;padding:24px 14px;text-align:center;border-radius:12px;background:var(--hsx-card,#111a2b);color:inherit;font-weight:700">بيحمّل…</div>';
    var finish = function () {
      if (generation !== __goRenderGeneration) return;
      renderNav();
      render();
      /* v391: مفيش scrollTo هنا — forceView/scrollTopNow بيتولاه بعد الرسم،
         وكل نداء زيادة بيفرض Layout على صفحة طويلة (كان 66 مللي في القياس). */
    };
    if (window.requestAnimationFrame) requestAnimationFrame(function () { requestAnimationFrame(finish); });
    else setTimeout(finish, 32);
  }

  function openDrawer(title, sub, html) {
    $('drawerTitle').textContent = title;
    $('drawerSub').textContent = sub || '';
    $('drawerBody').innerHTML = html;
    $('drawerBackdrop').hidden = false;
    $('drawer').hidden = false;
  }
  function closeDrawer() {
    $('drawerBackdrop').hidden = true;
    $('drawer').hidden = true;
  }


  /* توحيد الكتابة العربية قبل أي بحث: ة→ه · أإآ→ا · ى→ي · ئ→ي · ؤ→و ·
     شيل التشكيل والتطويل · trim · toLowerCase. لازم يتطبق على الطرفين
     (المستخدم والبيانات) وإلا «علي» مش هيلاقي «على». */
  function normSearch(v) {
    var s = String(v == null ? '' : v);
    s = s.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '').replace(/\u0640/g, '');
    s = s.replace(/[\u0623\u0625\u0622]/g, '\u0627').replace(/\u0649/g, '\u064A').replace(/\u0626/g, '\u064A').replace(/\u0624/g, '\u0648').replace(/\u0629/g, '\u0647');
    return s.trim().toLowerCase();
  }

  /* مطابقة تحمل الأخطاء الإملائية: تطبيع كامل (شكل/همزات/تاء مربوطة/ى) + مطابقة
     جزئية، ولو مفيش: أقرب كلمة بمسافة تعديل واحدة (حرف زيادة/ناقص/متبدل) للكلمات
     اللي طولها ٣ حروف أو أكتر. العربي بيتكتب بأشكال مختلفة فالاعتماد على الحرف
     الواحد كان بيرفض نتائج صحيحة. */
  function editDistance1(a, b) {
    if (a === b) return true;
    var la = a.length, lb = b.length;
    if (Math.abs(la - lb) > 1) return false;
    var i = 0, j = 0, diff = 0;
    while (i < la && j < lb) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++diff > 1) return false;
      if (la > lb) i++;
      else if (la < lb) j++;
      else { i++; j++; }
    }
    return true;
  }
  /* بحث مفهرس (MiniSearch) لو متاح، وإلا matchQ القديم. الفلترة بس — مفيش أي أثر على الأرقام. */
  function qHit(setName, q, id, values) {
    if (!q) return true;
    var Q = window.HSXQ;
    if (Q && Q.ids) {
      try {
        var ids = Q.ids(setName, q);
        if (ids) return ids.has(String(id));
      } catch (e) {}
    }
    return matchQ(q, values);
  }
  function matchQ(q, values) {
    var needle = normSearch(q);
    if (!needle) return true;
    var vals = (Array.isArray(values) ? values : [values]).map(normSearch).filter(Boolean);
    for (var i = 0; i < vals.length; i++) {
      if (vals[i].indexOf(needle) >= 0) return true;
    }
    if (needle.length < 3) return false;
    for (var k = 0; k < vals.length; k++) {
      var tokens = vals[k].split(/[^\p{L}\p{N}]+/u).filter(function (t) { return t.length >= 2; });
      for (var t2 = 0; t2 < tokens.length; t2++) {
        if (editDistance1(tokens[t2], needle)) return true;
      }
    }
    return false;
  }

  /* v642 (بلاغ المالك 31/12): الكشف كان بيتجاهل فلتر الفترة — اللافتة تتغير والحركات
     تفضل كلها. الفلترة بقت فعلية على الحركات المعروضة بس؛ صف «رصيد أول المدة»
     بيفضل ظاهر، والرصيد النهائي بيفضل رصيد النسخة (مش بيتأثر بالفلتر). */
  /* v643 (بلاغ المالك 31/12): «مشتريات» لوحدها مكنتش بتقفل على الرصيد عند 5 موردين،
     لأنها بدون مرتجعات وبدون رصيد أول المدة. السطر بقى يعرض الأربعة مع بعض،
     وبيتحقق إن: أول المدة + مشتريات − مرتجعات − مدفوع (+ استبعاد) = الرصيد. */
  function supplierReconLine(x) {
    if (!x) return '';
    if (x.noOpening) return ' · الحساب مش مقفول (أول المدة غير متاح)';
    var recon = (Number(x.openingUsed) || 0) + (Number(x.purchases) || 0) - (Number(x.returns) || 0) - (Number(x.paid) || 0) + (Number(x.exclAdjust) || 0);
    var diff = Math.round((recon - (Number(x.balance) || 0)) * 100) / 100;
    if (Math.abs(diff) > 0.01) return ' · <b style="color:#b45309">فرق في الحساب ' + money(diff) + '</b>';
    return ' · <span style="color:#0f7a4f">الحساب مقفول</span>';
  }
  /* v643: «صافي المديونيات» مش إجمالي — عليهم ولهم والنتيجة. */
  function debtsParts(ct) {
    if (!ct || !(ct.known > 0)) return null;
    var on = Math.round((Number(ct.positive) || 0) * 100) / 100;
    var net = Math.round((Number(ct.net) || 0) * 100) / 100;
    return { on: on, forThem: Math.round((on - net) * 100) / 100, net: net };
  }
  /* v643: قيمة المخزون — موجب وسالب وصافي. */
  function inventoryValueParts(f) {
    if (!f || f.positiveValue == null) return null;
    var pos = Math.round((Number(f.positiveValue) || 0) * 100) / 100;
    var neg = Math.round((Number(f.negativeValue) || 0) * 100) / 100;
    return { pos: pos, neg: neg, net: Math.round((pos + neg) * 100) / 100, negItems: Number(f.negativeItems) || 0 };
  }
  function filterStatementByPeriod(rows, from, to) {
    var list = rows || [];
    if (!from || !to) return { rows: list.slice(), shown: list.length, total: list.length, filtered: false };
    var out = list.filter(function (r) {
      if (!r) return false;
      if (r.opening) return true;               /* رصيد أول المدة يفضل */
      var d = String(r.date || '').slice(0, 10);
      if (!d) return false;                      /* بدون تاريخ: مش جوه الفترة */
      return d >= from && d <= to;
    });
    return { rows: out, shown: out.length, total: list.length, filtered: true };
  }
  function openCustomer(code) {
    var s = snap();
    var c = s.customers.filter(function (x) { return String(x.code) === String(code); })[0] || { code: code, name: 'عميل ' + code };
    /* v266 (عطل 491): الرصيد المعروض = نفس الرقم المعتمد اللي القايمة بتعرضه.
       قبل كده الصفحة كانت بتاخد الحقل المحسوب من الحركات، فكان بيطلع رقم تالت. */
    if (c) {
      var __shown = null;
      try { if (window.HSX && window.HSX._custBal) __shown = window.HSX._custBal(c); } catch (eB) { __shown = null; }
      if (__shown != null && isFinite(Number(__shown))) c.balance = Number(__shown);
      /* v658: مفيش رجوع لـbalance_current في العرض */
    }
    var rows = [];
    if (window.HSBI_CUSTOMERS && typeof window.HSBI_CUSTOMERS.statement === 'function') {
      try { rows = window.HSBI_CUSTOMERS.statement(code) || []; } catch (e) {}
    }
    /* الملاحظات: اللي جاي في ملف البيانات + اللي المستخدم كتبه على الجهاز. */
    var noteRows = [];
    if (c.notes) noteRows.push({ text: c.notes, by: 'ملف البيانات', at: '' });
    try { if (window.HSX_NOTES) noteRows = noteRows.concat(window.HSX_NOTES.forCustomer(code)); } catch (e) {}
    var notesHtml = '<div class="card" style="margin-bottom:10px"><div class="item-title" style="justify-content:space-between">' +
        '<span>الملاحظات (' + noteRows.length + ')</span>' +
        '<button type="button" class="chip" id="hsxAddNote">+ ملاحظة</button></div>' +
      '<div id="hsxNoteForm" hidden style="margin:8px 0"><textarea id="hsxNoteText" rows="3" style="width:100%;border-radius:10px;padding:8px" placeholder="اكتب الملاحظة…"></textarea>' +
      '<div style="display:flex;gap:8px;margin-top:6px"><button type="button" class="chip" id="hsxNoteSave">حفظ</button>' +
      '<button type="button" class="chip" id="hsxNoteCancel">إلغاء</button></div></div>' +
      (noteRows.length ? noteRows.map(function (r) {
        return '<div class="item-sub" style="white-space:normal;margin-top:6px">' + esc(r.text) +
          (r.at || r.by ? '<br><small style="opacity:.7">' + esc((r.by || '') + (r.at ? ' · ' + r.at : '')) + '</small>' : '') + '</div>';
      }).join('') : '<div class="item-sub">مفيش ملاحظات على العميل ده.</div>') +
      '</div>';
    /* كشف واحد موحّد: فواتير + مرتجعات + تحصيل، مرتب من الأحدث للأقدم،
       وكل سطر فاتورة بيفتح جوه الكشف. */
    rows = rows.slice().sort(function (a, b) { var x = __dateKey(b.date), y = __dateKey(a.date); return x > y ? 1 : (x < y ? -1 : 0); });
    var __per = invPeriod();
    var __stmtF = filterStatementByPeriod(rows, __per && __per.from, __per && __per.to);
    var __stmtRowsAll = rows;
    rows = __stmtF.rows;
    var __parityC = (function () {
      var cb = rows.cardBalance, sb = rows.statementBalance, un = rows.unexplained;
      if (cb == null || sb == null) return '';
      if (Math.abs(Number(cb) - Number(sb)) < 0.005) return '';
      return '<div class="note note-warn" style="white-space:normal">رصيد البطاقة: <b>' + money(cb) + '</b> · رصيد الكشف: <b>' + money(sb) + '</b>' +
        (un != null ? ' · <b>فرق غير مفسّر: ' + money(un) + '</b>' : '') + '</div>';
    })();
    var __stmtNote = __stmtF.filtered
      ? '<div class="item-sub" style="margin:0 0 8px">الحركات المعروضة: <b>' + __stmtF.shown + '</b> من <b>' + __stmtF.total + '</b> — الفترة ' + esc(String(__per.from)) + ' إلى ' + esc(String(__per.to)) + ' · الرصيد النهائي رصيد النسخة زي ما هو.</div>'
      : '';
    var html = notesHtml + __parityC + __stmtNote +
      '<div class="strip strip-2">' +
        '<div class="strip-item"><span>المبيعات</span><b>' + num(c.sales) + '</b></div>' +
        '<div class="strip-item"><span>الرصيد الجاري</span><b class="' + (c.balance > 0 ? 'c-bad' : 'c-ok') + '">' + money(c.balance) + '</b></div>' +
      '</div>' +
      (rows.length ? '<div class="list">' + rows.map(function (r) {
        var lbl = r.label || (r.opening ? 'رصيد أول المدة' : ('فاتورة ' + esc(r.number)));
        var tag = r.opening ? '<span class="tag tag-mute">أول المدة</span>'
          : (r.type === 'saleback' ? '<span class="tag tag-ret">مرتجع</span>'
          : (r.type === 'receipt' ? '<span class="tag tag-ok">تحصيل</span>'
          : '<span class="tag tag-info">بيع</span>'));
        var clickable = !r.opening && r.number != null && (r.type === 'sale' || r.type === 'saleback');
        return '<' + (clickable ? 'button type="button" class="item-row" data-inv="' + esc(r.number) + '" data-inv-kind="' + esc(r.type || 'sale') + '"' : 'div class="item-row"') + '>' +
          '<div class="item-main"><div class="item-title">' + esc(lbl) + ' ' + tag + '</div>' +
          '<div class="item-sub">' + esc(r.date || 'غير متاح (التاريخ غير مسجل)') + ' · عليه ' + money(r.debit) + ' · دفع ' + money(r.credit) + '</div>' +
          (function () {
            /* الملاحظة بتتعرض بس لو نص حقيقي. «بعد <رصيد الصف>» = ليبل رصيد متولّد
               مش ملاحظة — بنرفضه بالظبط، وبنسيب الملاحظات الحقيقية زي «بعد 20000». */
            var nt = String(r.note || '').trim();
            if (!nt) return '';
            return '<div class="item-sub" style="white-space:normal;opacity:.85">ملاحظة: ' + esc(nt) + '</div>';
          })() + '</div>' +
          '<div class="item-val">' + money(r.balance) + '<small>رصيد</small></div>' +
        '</' + (clickable ? 'button' : 'div') + '>';
      }).join('') + '</div>' : '<div class="empty">لا توجد حركات مسجّلة لهذا العميل.</div>');
    openDrawer(c.name, 'كود العميل: ' + c.code, html);
    (function () {
      var dr = document.getElementById('drawerBody') || document.querySelector('.drawer-body');
      if (!dr) return;
      Array.prototype.forEach.call(dr.querySelectorAll('[data-inv]'), function (b) {
        b.onclick = function () {
          try { if (window.HSX && typeof window.HSX.openInvoice === 'function') { window.HSX.openInvoice(b.dataset.inv, b.dataset.invKind || 'sale'); } } catch (e) {}
        };
      });
    })();
    var nb = $('hsxAddNote'), nf = $('hsxNoteForm'), nt = $('hsxNoteText');
    if (nb && nf && nt) {
      nb.onclick = function () { nf.hidden = false; nt.focus(); };
      var nc = $('hsxNoteCancel');
      if (nc) nc.onclick = function () { nf.hidden = true; nt.value = ''; };
      var ns = $('hsxNoteSave');
      if (ns) ns.onclick = function () {
        var txt = String(nt.value || '').trim();
        if (!txt) { nt.focus(); return; }
        try { window.HSX_NOTES.add(code, c.name, txt); } catch (e) {}
        openCustomer(code);
      };
    }
  }

  function openSupplier(code, name) {
    var rows = [];
    if (window.HSBI_SUPPLIERS && typeof window.HSBI_SUPPLIERS.statement === 'function') {
      try { rows = window.HSBI_SUPPLIERS.statement(code, name) || []; } catch (e) {}
    }
    var buys = 0, paid = 0, miss = false, last = null;
    rows.forEach(function (r) {
      if (r.missingOpening) { miss = true; return; }
      buys += Number(r.credit) || 0;
      paid += Number(r.debit) || 0;
      if (r.balance != null && isFinite(r.balance)) last = r.balance;
    });
    /* نفس شكل كشف العميل بالحرف: الأحدث فوق، والرصيد في الشريط الأول. */
    rows = rows.slice().sort(function (a, b) { var x = __dateKey(b.date), y = __dateKey(a.date); return x > y ? 1 : (x < y ? -1 : 0); });
    var __parity = (function () {
      var cb = rows.cardBalance, sb = rows.statementBalance, un = rows.unexplained;
      if (cb == null || sb == null) return '';
      if (Math.abs(Number(cb) - Number(sb)) < 0.005) return '';
      return '<div class="note note-warn" style="white-space:normal">رصيد البطاقة: <b>' + money(cb) + '</b> · رصيد الكشف: <b>' + money(sb) + '</b>' +
        (un != null ? ' · <b>فرق غير مفسّر: ' + money(un) + '</b>' : '') + '</div>';
    })();
    var html = __parity +
      '<div class="strip">' +
        '<div class="strip-item"><span>مشتريات</span><b>' + num(buys) + '</b></div>' +
        '<div class="strip-item"><span>مدفوع</span><b class="c-ok">' + num(paid) + '</b></div>' +
        '<div class="strip-item"><span>الرصيد</span><b class="c-bad">' + num(miss ? null : last) + '</b></div>' +
      '</div>' +
      (rows.length ? '<div class="list">' + rows.map(function (r) {
        var lbl = r.opening ? 'رصيد أول المدة' : (r.missingOpening ? 'بدون رصيد أول المدة' : ('فاتورة ' + esc(r.number)));
        var clickable = !r.opening && !r.missingOpening && r.number != null;
        var __k = (r.type === 'purchaseback' || r.kind === 'purchaseback') ? 'purchaseback' : 'purchase';
        return '<' + (clickable ? 'button type="button" class="item-row" data-inv="' + esc(r.number) + '" data-inv-kind="' + __k + '"' : 'div class="item-row"') + '>' +
          '<div class="item-main"><div class="item-title">' + esc(lbl) + '</div>' +
          '<div class="item-sub">' + esc(r.date || 'غير متاح (التاريخ غير مسجل)') + ' · مشتريات ' + money(r.credit) + ' · مدفوع ' + money(r.debit) + '</div></div>' +
          '<div class="item-val">' + num(miss ? null : r.balance) + '<small>رصيد</small></div>' +
        '</' + (clickable ? 'button' : 'div') + '>';
      }).join('') + '</div>' : '<div class="empty">لا توجد حركات مسجّلة لهذا المورد.</div>');
    openDrawer(name || ('مورد ' + code), 'كود المورد: ' + (code || 'غير متاح (الكود غير مسجل)'), html);
    /* فتح فاتورة الشراء من كشف المورد */
    var dr = document.getElementById('drawerBody') || document.querySelector('.drawer-body');
    if (dr) Array.prototype.forEach.call(dr.querySelectorAll('[data-inv]'), function (b) {
      b.onclick = function () {
        try { if (window.HSX && typeof window.HSX.openInvoice === 'function') { window.HSX.openInvoice(b.dataset.inv, 'purchase'); return; } } catch (e) {}
      };
    });
  }

  /* ---------- المساعد: الموديل فوق الإجابة المحلية ----------
     v785 (قرار المالك: مفتاح واحد لكل الحسابات المعتمدة): لو فيه مفتاح محفوظ في
     مستند المنصة، بنبعت **نص السؤال بس** (بعد ماسك الأسماء) للمزوّد — مفيش أي بيانات
     شركة ولا أسماء عملاء في الطلب. ولو المفتاح مش موجود أو الطلب فشل، الإجابة
     المحلية بتفضل زي ما هي: الموديل تحسين مش اعتماد. */
  function assistantCfg() {
    try {
      var P = window.HSX_PROVIDER;
      if (!P || !P.settings) return null;
      var st = P.settings();
      if (!st || !st.hasKey) return null;
      return st;
    } catch (e) { return null; }
  }
  function assistantRemote(q, s) {
    var cfg = assistantCfg();
    if (!cfg) { try { console.log('[HSX-AI] مفيش مفتاح محفوظ — إجابة محلية'); } catch (e0) { } return; }
    var local = answerAssistant(q, s);
    var qMasked = String(q || '');
    try { if (window.__hsxMaskNames) qMasked = String(window.__hsxMaskNames(qMasked)); } catch (e1) { }
    var prompt = 'أجب بإيجاز بالعربي المصري على السؤال التالي فقط. ممنوع تطلب أو تخترع أي أرقام شركة.\nالسؤال: ' + qMasked;
    var key = '';
    try { key = String((window.HSX_PROVIDER.remote && window.HSX_PROVIDER.remote().key) || ''); } catch (e2) { key = ''; }
    try {
      window.HSX_PROVIDER.send({ prompt: prompt, provider: cfg.provider, endpoint: cfg.endpoint, model: cfg.model, key: key })
        .then(function (r) {
          if (r && r.ok && r.text) {
            state.askReply = String(r.text).trim() + (local ? ('\n\n— من بياناتك: ' + local) : '');
            try { console.log('[HSX-AI] ok', r.provider, r.model); } catch (e4) { }
            try { renderHome(snap()); } catch (e5) { }
          } else {
            try { console.log('[HSX-AI] fallback:', (r && r.error) || 'no text'); } catch (e6) { }
          }
        })
        .catch(function (err) { try { console.log('[HSX-AI] fail:', String((err && err.message) || err)); } catch (e7) { } });
    } catch (e8) { try { console.log('[HSX-AI] throw:', String((e8 && e8.message) || e8)); } catch (e9) { } }
  }
  /* ---------- رسم الشاشات ---------- */
  /* مساعد شخصي سريع يقرأ من بيانات النسخة فقط — بدون أي أرقام مخترعة */
  function answerAssistant(q, s) {
    var txt = String(q || '').trim();
    if (!txt) return '';
    if (!s.has) return 'بانتظار تحميل النسخة النشطة. ارفع ملف الباك أب من قسم «الرقابة والنسخ» عشان أجاوبك بالأرقام الفعلية.';
    var role = getRole();
    if (/مديون|عميل|عملاء|أكثر.*عميل|متأخر/.test(txt)) {
      var top = s.customers.filter(function (c) { return c.balance != null && c.balance > 0.01; }).sort(function (a, b) { return b.balance - a.balance; }).slice(0, 3);
      if (!top.length) return 'مفيش عملاء عليهم أرصدة مستحقة حاليًا في النسخة المحمّلة.';
      return 'أكبر 3 عملاء مديونين: ' + top.map(function (c) { return c.name + ' (' + money(c.balance) + ')'; }).join('، ') + '.';
    }
    if (/مورد|علينا|مشتري/.test(txt)) {
      var st = (window.HSBI_SUPPLIERS && window.HSBI_SUPPLIERS.totals) ? window.HSBI_SUPPLIERS.totals() : null;
      var sups = s.suppliers.filter(function (x) { return x.balance > 0.01; }).sort(function (a, b) { return b.balance - a.balance; });
      if (!st || !sups.length) return 'مفيش أرصدة مستحقة علينا للموردين حاليًا.';
      return 'صافي المستحق للموردين: ' + money(st.net) + ' (' + st.count + ' مورد) · منهم ' + money(st.forUs) + ' لصالحنا عند موردين. الأكبر علينا: ' + sups[0].name + ' (' + money(sups[0].balance) + ').';
    }
    if (/ناقص|مخزن|مخزون|خلص|سالب|راكد/.test(txt)) {
      if (!s.wh || !s.wh.ok) return 'بيانات حركة المخزون غير متاحة في النسخة الحالية.';
      return 'الناقص: ' + (s.wh.missing || []).length + ' صنف · رصيد سالب: ' + (s.wh.neg || []).length + ' صنف · الراكد: ' + (s.wh.stale || []).length + ' صنف. افتح «المخازن» للتفاصيل.';
    }
    if (/ربح|مكسب|صافي|تكلف|مصروف/.test(txt)) {
      if (role === 'rep') return 'بيانات التكاليف متاحة للمالك والمدير فقط.';
      var exA = (window.HSBI_EXPENSES && window.HSBI_EXPENSES.periodTotal) ? window.HSBI_EXPENSES.periodTotal() : null;
      return 'مفيش حساب ربح في المنصة — كل رقم لوحده: المبيعات ' + money(s.salesTotal) + ' · تكلفة البضاعة ' + money(s.profit ? s.profit.cost : null) + ' · المصروفات ' + money(exA && exA.rows ? exA.total : null) + '.';
    }
    /* ===== أسئلة الأصناف: من نفس دالة التحليل (مصدر واحد) ===== */
    if (/أكثر.*(مبيع|بييع)|اكتر.*(مبيع|بييع)|مبيعات الأصناف|أعلى مبيع/.test(txt)) {
      var ia = null; try { ia = window.HSBI_ITEMS.analyze({ staleDays: Number(state.staleDays) || 180 }); } catch (e) { ia = null; }
      if (!ia) return 'تحليل الأصناف محتاج سطور فواتير في النسخة.';
      var q3 = ia.topQty.slice(0, 3).map(function (o) { return o.name + ' (' + num(o.qty) + ' ' + o.unit + ')'; }).join(' · ');
      var v3 = ia.topValue.slice(0, 3).map(function (o) { return o.name + ' (' + money(o.value) + ')'; }).join(' · ');
      return 'أكثر مبيعًا بالكمية: ' + q3 + '. وبالقيمة: ' + v3 + '. (الكمية بوحدتها — مفيش جمع بين وحدات مختلفة).';
    }
    if (/أكثر.*ربح|أعلى ربح|أربح صنف|خاسر|خسارة/.test(txt)) {
      return 'الربح مش بيتحسب في المنصة. أقدر أقولك الأكثر مبيعًا بالكمية أو بالقيمة — اسأل «أكتر صنف اتباع».';
    }
    if (/راكد|بايظ|واقف/.test(txt)) {
      var ir = null; try { ir = window.HSBI_ITEMS.analyze({ staleDays: Number(state.staleDays) || 180 }); } catch (e) { ir = null; }
      if (!ir) return 'تحليل الأصناف محتاج سطور فواتير في النسخة.';
      return 'الراكد (' + ir.staleDays + ' يوم): ' + ir.stagnantCount + ' صنف. أعلى واحد: ' + (ir.stagnant[0] ? (ir.stagnant[0].name + ' (' + num(ir.stagnant[0].qty) + ' ' + ir.stagnant[0].unit + ')') : '—') + '.';
    }
    if (/سعر|أسعار|شراء|بيع/.test(txt)) {
      return 'عندك ' + s.prices.length + ' صنف في «قائمة الأسعار». افتح تبويب «الأسعار» وبدّل بين أسعار البيع وأسعار الشراء مع بحث فوري.';
    }
    if (/تنبيه|عاجل|مراجع|مشكلة/.test(txt)) {
      var c = s.smart && s.smart.alerts ? s.smart.alerts.counts : { urgent: 0, review: 0, info: 0 };
      return 'التنبيهات الحالية — عاجل: ' + c.urgent + ' · مراجعة: ' + c.review + ' · معلوماتي: ' + c.info + '.';
    }
    return 'إجمالي المبيعات بعد الخصم: ' + money(s.salesTotal) + ' · صافي بعد المرتجعات: ' + money(s.salesTotal != null && s.returnsTotal != null ? (s.salesTotal - s.returnsTotal) : null) + ' · التحصيل: ' + money(s.receiptsTotal) + ' · المرتجعات: ' + money(s.returnsTotal) + '. اسألني عن: العملاء المديونين، الموردين، المخزون الناقص، الأسعار، أو الربح.';
  }

  function renderHome(s) {
    var el = $('view-home');
    /* v353 (عطل 28/12): أثناء التنزيل الطويل كانت الرئيسية بتقول «غير متاح».
       طول ما فيه تنزيل/تجهيز شغال، بنعرض «بيجهز… + نسبة» بدلها. */
    try {
      /* v372: من غير بيانات مفيش أرقام أصلاً — بنعرض «بيجهز + نسبة» دايمًا
         (قبل كده كانت بتقول «غير متاح» لحد ما التنزيل يبدأ). */
      var __busy = true;
      if (!s.has && el) {
        var __ct2 = null;
        try { __ct2 = (window.HSX_SHELL && window.HSX_SHELL._cache && window.HSX_SHELL._cache.totals) || null; } catch (eCT2) { }
        /* v454: من غير كاش محلي، أرقام أول شاشة تيجي من ملخص الـmanifest (قراءة واحدة
           صغيرة من السحابة) — بدل «بيجهز…» لحد ما الأجزاء تنزل. */
        if (!__ct2) { try { __ct2 = (window.HSX && window.HSX._firstTotals) ? window.HSX._firstTotals() : null; } catch (eFT) { } }
        firstPaintBusy(el, __ct2);
        /* v462: ده المسار الحقيقي لأول رقم على الفتح البارد — بيتسجل عشان القياس
           يبقى على نفس العلامة في كل المسارات. */
        try {
          if (window.HSX && window.HSX._mark) window.HSX._mark(__ct2 ? 'numbers-early:busy' : 'early:busy-no-totals');
        } catch (eMK2) { }
        return;
      }
    } catch (eBusy) { }
    if (window.HSAI_DASHBOARD && typeof window.HSAI_DASHBOARD.render === 'function' && el) {
      /* v458 (طلب صاحب المنصة: فتح تاني أقل من ثانية): لوحة المدير الذكي بتحسب
         تحليلات ثقيلة (≈2.9 ث على بيانات حقيقية) والرقم كان بيستنى اللوحة كلها.
         الأرقام موجودة في الكاش/الملخص من أول لحظة، فبنرسمها فورًا، واللوحة
         تكمل فوقها في وقت الخمول. الرقم اللي بيظهر هو نفس رقم المحرك. */
      try {
        try { if (window.HSX && window.HSX._mark) window.HSX._mark(window.__hsDashDone ? 'early:dash-done' : 'early:dash-open'); } catch (eMK0) { }
        if (!window.__hsDashDone) {
          /* v461: المصدر الأول = ملخص الـmanifest (موجود في localStorage عند ~244 مللي)
             لأن _totals() مابتكونش جاهزة وقت الرسم. لو الملخص مش موجود، نقع على
             المحرك المحسوب. الأرقام نفسها في الحالتين. */
          var __s = null, __r = null, __c = null, __src = '';
          try {
            var __ft = (window.HSX && window.HSX._firstTotals) ? window.HSX._firstTotals() : null;
            if (__ft && __ft.salesTotal != null) {
              __s = __ft.salesTotal; __r = __ft.receiptsTotal;
              __c = (__ft.custTotals ? __ft.custTotals.closing : null);
              __src = 'manifest';
            }
          } catch (eFT2) { }
          if (__s == null) {
            try {
              var __tq = (window.HSX && window.HSX._totals) ? window.HSX._totals() : null;
              if (__tq && __tq.sales != null) {
                var __cq = (window.HSX && window.HSX._custTotals) ? window.HSX._custTotals() : null;
                __s = __tq.sales; __r = __tq.payments; __c = (__cq ? __cq.closing : null);
                __src = 'engine';
              }
            } catch (eTQ2) { }
          }
          if (__s != null) {
            firstPaintBusy(el, { salesTotal: __s, receiptsTotal: __r, custTotals: { closing: __c } });
            window.__hsEarlyHero = true;
            try { if (window.HSX && window.HSX._mark) window.HSX._mark('numbers-early:' + __src); } catch (eMK) { }
          } else {
            try { if (window.HSX && window.HSX._mark) window.HSX._mark('early:dash-no-totals'); } catch (eMK3) { }
          }
        }
      } catch (eEarly) { }
      /* لوحة الرئيسية بتحسب تحليلات ثقيلة (≈4 ثواني على ملف كامل). بنرسم هيكل
         فوري وبعدها نحسب في مهمة منفصلة — المستخدم يشوف الشاشة بدل ما يستنى
         صفحة بيضا. أول رندر بس؛ بعد كده النتيجة متحسوبة وبتترسم على طول. */
      /* الكاش: نفس البيانات = نفس اللوحة. بنعيد استخدام الـHTML بدل ما نعيد حساب
         التحليلات في كل تنقّل (كان 4 ثواني كل مرة). */
      /* v266: اللوحة تقيلة (34% من زمن أول رسم) — مش بنحسبها غير لما الشاشة
         نفسها تكون ظاهرة. أي شاشة تانية بتفتح على طول، واللوحة بتتحسب أول ما
         المستخدم يدخل «المدير الذكي». */
      var __dashVisible = !!(el && el.classList && el.classList.contains('active'));
      if (!__dashVisible) { window.__hsDashPending = true; return; }
      window.__hsDashPending = false;
      if (window.__hsDashDone && window.__hsDashData === (s.D || null)) {
        if (window.__hsDashHtml && el.innerHTML !== window.__hsDashHtml) el.innerHTML = window.__hsDashHtml;
        return;
      }
      /* v458: لو الأرقام ظهرت خلاص، مانمسحهاش بسطر «جاري التجهيز» — الأرقام
         تفضل على الشاشة واللوحة ترسم فوقها لما تخلص. */
      if (!window.__hsEarlyHero) el.innerHTML = '<div class="ai-hero"><div class="ai-hero-top"><div class="ai-avatar" aria-hidden="true">AI</div>' +
        '<div class="ai-hero-txt"><div class="ai-brand">HAJ SALAMA AI</div>' +
        '<p>جاري تجهيز لوحة المدير الذكي…</p></div></div></div>';
      /* الهيكل بيترسم فورًا، وحساب اللوحة بعد أول رسم فعلي (double rAF) —
         عشان فتح الرئيسية يبان في أقل من ثانية والكروت تتعبّى بعده. */
      var runDash = function () {
        try {
          /* v189: اللوحة بترسم بعد ما المحرك يخلص — مفيش رقم من طبقة قديمة. */
          try { if (window.HSX && window.HSX._totals && !window.HSX._totals() && window.HSX._force) window.HSX._force(); } catch (eF) {}
          window.HSAI_DASHBOARD.render(el);
          window.__hsDashDone = true;
          window.__hsDashData = (s.D || null);
          window.__hsDashHtml = el.innerHTML;
        }
        catch (e) { el.innerHTML = '<div class="note note-warn">تعذر عرض لوحة المدير الذكي: ' + esc(String(e && e.message || e)) + '</div>'; }
      };
      /* v331: لوحة المدير الذكي تقيلة (~334 مللي) — بتتحسب في وقت الخمول بعد أول
         رسم، والهيكل بيفضل ظاهر. requestIdleCallback مع مهلة احتياطية عشان ما تتأخرش. */
      if (window.requestIdleCallback) {
        try { window.requestIdleCallback(function () { runDash(); }, { timeout: 1200 }); return; }
        catch (eIdle) { }
      }
      if (window.requestAnimationFrame) requestAnimationFrame(function () { requestAnimationFrame(runDash); });
      else setTimeout(runDash, 30);
      return;
    }

    /* صافي الموردين = مجموع كل الأرصدة (الموجب والسالب). الموجب لوحده مش «علينا»،
       لأن فيه موردين ليهم عندنا — الفرق بيتعرض في سطر صغير تحته. */
    /* المجاميع من HSBI_SUPPLIERS.totals — مصدر واحد للكارت والشاشة والمحرك. */
    /* v368: كارت الرئيسية لازم يعرض نفس رقم شاشة الموردين (بعد الاستبعاد).
       كان بياخد HSBI_SUPPLIERS.totals() = مجموع جدول الموردين الخام (قبل الاستبعاد)،
       فالكارت يقول 1,044,847.03 والشاشة تقول 886,578.93. */
    var supT = null;
    try {
      if (window.HSX && typeof window.HSX._supTotals === 'function') {
        var __st = window.HSX._supTotals();
        if (__st && __st.after != null) supT = { net: __st.after, forUs: __st.forUs || 0, unknown: 0, _src: 'screen' };
      }
    } catch (eSt) { supT = null; }
    if (!supT && s.suppliers.length && window.HSBI_SUPPLIERS && window.HSBI_SUPPLIERS.totals) supT = window.HSBI_SUPPLIERS.totals();
    var supDue = supT ? supT.net : null;
    var supForUs = supT ? supT.forUs : null;
    var supUnknown = supT ? supT.unknown : 0;
    var missCnt = s.wh && s.wh.ok ? (s.wh.missing || []).length : null;
    var negCnt = s.wh && s.wh.ok ? (s.wh.neg || []).length : null;
    var alertCnt = s.smart && s.smart.alerts ? (s.smart.alerts.counts.urgent + s.smart.alerts.counts.review) : null;

    try { noteHeroShown('full', s.salesTotal, s.receiptsTotal, (s.custTotals ? s.custTotals.closing : null)); } catch (eN2) { }
    el.innerHTML =
      '<div class="hero-stat">' +
        '<div class="hero-label">إجمالي المبيعات بعد الخصم' + srcB('sales') + '</div>' +
        '<div class="hero-value">' + num(s.salesTotal) + '</div>' +
        '<div class="hero-row">' +
          '<div class="hero-sub"><span>تحصيل داخل الفواتير' + srcB('pay') + '</span><b>' + num(s.receiptsTotal) + '</b>' + ((state.receiptsUnknown || 0) ? '<i style="font-style:normal;font-size:11px;color:#b45309">جزئي · ' + state.receiptsUnknown + ' دفعة مبلغها غير متاح</i>' : '') + '</div>' +
          '<div class="hero-sub"><span>صافي المديونيات' + srcB('debts') + '</span><b>' + ((s.custTotals && s.custTotals.known > 0) ? (money(s.custTotals.net) + (s.custTotals.unknown > 0 ? ' · جزئي' : '')) : 'غير متاح') + '</b>' + (function () {
              var dp = debtsParts(s.custTotals);
              if (!dp) return '';
              return '<i style="font-style:normal;font-size:11px;opacity:.8">عليهم ' + money(dp.on) + ' · لهم ' + money(dp.forThem) + ' · الصافي ' + money(dp.net) + '</i>';
            })() + (s.custTotals ? ('<i style="font-style:normal;font-size:11px;opacity:.75">' + s.custTotals.count + ' عميل عليهم رصيد (' + s.custTotals.debtors + ' مدين · ' + s.custTotals.negCount + ' دائن)' + ((s.custTotals.unknown || 0) ? (' · ' + s.custTotals.unknown + ' غير متاح') : '') + '</i>') : '') + '</div>' +
          '<div class="hero-sub"><span>صافي بعد المرتجعات</span><b>' + num(s.salesTotal != null && s.returnsTotal != null ? (s.salesTotal - s.returnsTotal) : null) + '</b></div>' +
          '<div class="hero-sub"><span>صافي مرتجعات البيع</span><b>' + num(s.returnsTotal) + '</b></div>' +
        '</div>' +
      '</div>' +
      '<div class="assistant-card">' +
        '<div class="assistant-head"><strong>المساعد الشخصي</strong><span class="tag tag-info">بيانات حية فقط</span></div>' +
        '<form class="assistant-form" id="assistantForm">' +
          '<input type="text" id="assistantInput" value="' + esc(state.askText) + '" placeholder="اسأل: مين أكتر عميل مديون؟ أو إيه الناقص؟" autocomplete="off">' +
          '<button type="submit" class="assistant-send">اسأل</button>' +
        '</form>' +
        '<div class="chips" style="margin-bottom:0">' +
          '<button type="button" class="chip" data-ask="مين أكتر عميل مديون؟">العملاء المديونين</button>' +
          '<button type="button" class="chip" data-ask="علينا كام للموردين؟">الموردين</button>' +
        '</div>' +
        (state.askReply ? '<div class="assistant-reply">' + esc(state.askReply) + '</div>' : '') +
      '</div>' +
      '<div class="quick-grid">' +
        '<button type="button" class="quick-btn" data-go="sales"><strong>المبيعات والعملاء</strong><span>' + (s.has ? (s.customers.length + ' عميل') : 'بحث وكشوف حساب') + '</span></button>' +
        '<button type="button" class="quick-btn" data-go="purchases"><strong>المشتريات والموردون</strong><span>' + (s.has ? (s.suppliers.length + ' مورد') : 'بحث وكشوف حساب') + '</span></button>' +
        '<button type="button" class="quick-btn" data-go="prices"><strong>قائمة الأسعار</strong><span>شراء / بيع وبحث فوري</span></button>' +
        '<button type="button" class="quick-btn" data-go="inventory"><strong>المخازن</strong><span>' + (missCnt != null ? ('ناقص: ' + missCnt + ' · سالب: ' + negCnt) : 'الأصناف والحركة') + '</span></button>' +
      '</div>' +
      '<div class="ledger-box">' +
        (function () {
          var w = s.wh, value = w && w.ok && w.source === 'stock-count' && w.countValueKnown ? w.countValue : null;
          if (value == null) return '';
          var __sfx = w.file || null;
          var __sfLine = __sfx ? ('الموجب ' + money(__sfx.positiveValue) + ' · سالب ' + (__sfx.negativeItems || 0) + ' صنف بقيمة ' + money(__sfx.negativeValue) + ' (بره القيمة) · ' + (__sfx.count || 0) + ' صنف في الجرد') : 'المصدر: ملف الجرد المرفوع فقط';
          return '<div class="ledger-row"><span>قيمة المخزون (بدون السالب) حسب ملف جرد حساباتي</span><b class="c-info">' + money(value) + '</b></div>' +
            '<div class="item-sub" style="white-space:normal;padding:0 2px 6px">' + __sfLine + '</div>' +
            ((w.bakOnlyCount || 0) ? ('<div class="item-sub" style="white-space:normal;padding:0 2px 6px;color:#b45309">' + w.bakOnlyCount + ' صنف في الباك ومش في ورقة المخزون — مش محسوب في القيمة</div>' +
              /* v491 (طلب المستخدم 30/12): الأصناف دي بالاسم والكود والكمية — عرض بس،
                 ممنوع تتقدّر أو تتصفّر، والإجمالي بيفضل من ورقة المخزون زي ما هو. */
              '<div class="item-sub" style="white-space:normal;padding:0 2px 8px;line-height:1.9">' +
                (w.bakOnly || []).slice(0, 12).map(function (r) {
                  var __v = (r && r.value != null && isFinite(Number(r.value))) ? (' · قيمة ' + money(Number(r.value))) : ' · قيمة غير معروفة';
                  return esc(String((r && r.code) == null ? '' : r.code)) + ' · ' + esc(String((r && (r.name || r.item)) || '')) + ' · كمية ' + num(r && r.qty) + __v;
                }).join('<br>') +
                ((w.bakOnlyCount > 12) ? ('<br>و' + (w.bakOnlyCount - 12) + ' غيرهم') : '') +
              '</div>') : '');
        })() +
        '<div class="ledger-row"><span>مستحق للموردين (الصافي)</span><b class="c-bad">' + num(supDue) + '</b></div>' +
        (supForUs ? '<div class="item-sub" style="white-space:normal;padding:0 2px 6px">منهم ' + money(supForUs) + ' لصالحنا عند موردين</div>' : '') +
        (supUnknown ? '<div class="item-sub" style="white-space:normal;padding:0 2px 6px;color:#b45309">جزئي · ' + supUnknown + ' مورد رصيده غير متاح</div>' : '') +
        ((s.custTotals && s.custTotals.net != null && supDue != null) ? '<div class="ledger-row"><span>الصافي العام (مديونية العملاء − مستحق الموردين)</span><b class="c-ok">' + money(Math.round((Number(s.custTotals.net) - Number(supDue)) * 100) / 100) + '</b></div>' +
          '<div class="item-sub" style="white-space:normal;padding:0 2px 6px">' + money(s.custTotals.net) + ' − ' + money(supDue) + ' = ' + money(Math.round((Number(s.custTotals.net) - Number(supDue)) * 100) / 100) + '</div>' : '') +
        '<div class="ledger-row"><span>تنبيهات تحتاج مراجعة</span><b class="c-warn">' + num(alertCnt, 'count') + '</b></div>' +
        '<div class="ledger-row"><span>حالة النسخة</span><b>' + (s.has ? esc(s.meta.source || 'نشطة') : 'غير محمّلة') + '</b></div>' +
      '</div>';
    var af = $('assistantForm');
    if (af) af.onsubmit = function (ev) {
      ev.preventDefault();
      var inp = $('assistantInput');
      state.askText = inp ? inp.value : '';
      state.askReply = answerAssistant(state.askText, snap());
      renderHome(snap());
      assistantRemote(state.askText, snap());
    };
    Array.prototype.forEach.call(el.querySelectorAll('[data-ask]'), function (b) {
      b.onclick = function () {
        state.askText = b.dataset.ask;
        state.askReply = answerAssistant(state.askText, snap());
        renderHome(snap());
        assistantRemote(state.askText, snap());
      };
    });
    Array.prototype.forEach.call(el.querySelectorAll('[data-go]'), function (b) { b.onclick = function () { go(b.dataset.go); }; });
  }

  /* 2. المبيعات: فيها أرقام المبيعات + العملاء + بحث منهم + الفواتير */
  function renderSales(s) {
    var el = $('view-sales');
    var q = normSearch(state.salesQ);
    var flt = state.salesFilter;
    var custRows = s.customers.filter(function (c) {
      if (q && !qHit('customers', q, c.code, [c.name, c.code, c.notes || '', c.mobile || '', c.phone || ''])) return false;
      if (flt === 'due') return c.balance != null && c.balance > 0.01;
      if (flt === 'paid') return c.balance != null && Math.abs(c.balance) <= 0.01;
      if (flt === 'credit') return c.balance != null && c.balance < -0.01;
      return true;
    });
    /* أداء المناديب: كل عميل عليه مندوب (customers.delegate). بنجمع لكل مندوب
       مبيعاته وتحصيله وعدد عملائه ورصيدهم — من نفس بيانات الشاشة، مش حساب جديد. */
    state.repKey = String((s.D && (s.D.__snapKey || (s.D.meta && s.D.meta.source))) || '') + '|' + s.invoices.length;
    var repRows = (function () {
      if (state.repCache && state.repCacheKey === state.repKey) return state.repCache;
      var by = {};
      var invByCust = {};
      s.invoices.forEach(function (v) {
        if (!v || v.kind !== 'sale') return;
        var k = String(v.customer_code == null ? '' : v.customer_code);
        var o = invByCust[k] || (invByCust[k] = { sales: 0, paid: 0, count: 0, last: '' });
        o.sales += Number(v.total) || 0;
        o.paid += Number(v.creditor) || 0;
        o.count++;
        if (v.date && v.date > o.last) o.last = v.date;
      });
      (s.D && s.D.customers || []).forEach(function (c) {
        var repRaw = String(c.delegate || '').trim();
        var rep = (window.HSBI_REPS && window.HSBI_REPS.name)
          ? window.HSBI_REPS.name(repRaw, s.D && s.D.employees)
          : (!repRaw ? 'بدون مندوب' : (/^\d+$/.test(repRaw) ? ('مندوب ' + repRaw) : repRaw));
        var o = by[rep] || (by[rep] = { name: rep, sales: 0, paid: 0, invoices: 0, customers: 0, balance: 0, unknown: 0, last: '' });
        var iv = invByCust[String(c.code == null ? '' : c.code)] || null;
        if (iv) { o.sales += iv.sales; o.paid += iv.paid; o.invoices += iv.count; if (iv.last > o.last) o.last = iv.last; }
        o.customers++;
        var b = null;
        try { if (window.HSX && window.HSX._custBal) b = window.HSX._custBal(c); } catch (eB) { b = null; }
        if (b == null) b = (c.balance != null ? Number(c.balance) : null);
        if (isFinite(b)) o.balance += b; else o.unknown++;
      });
      var arr = Object.keys(by).map(function (k) {
        var o = by[k];
        o.sales = Math.round(o.sales * 100) / 100;
        o.paid = Math.round(o.paid * 100) / 100;
        o.balance = Math.round(o.balance * 100) / 100;
        o.avg = o.invoices ? Math.round((o.sales / o.invoices) * 100) / 100 : null;
        return o;
      }).sort(function (a, b) { return b.sales - a.sales; });
      state.repCache = arr;
      state.repCacheKey = state.repKey;
      return arr;
    })();

    var saleInv = s.invoices.filter(function (v) { return v && (v.kind === 'sale' || v.kind === 'saleback'); });
    /* عدّاد «فاتورة بيع» = نفس تعريف اللوحة الذكية بالحرف: بدون صفوف «سداد نقدي»،
       بدون صفوف أول المدة، وبدون اللي بعد تاريخ النسخة. الصفوف دي بتفضل ظاهرة
       في القايمة (الفلوس متضيعش) لكنها مش فواتير. */
    var cutoff = String((s.meta && s.meta.period_to) || '').trim();
    function isCashSettleRow(v) { return !!v && v.kind === 'sale' && String(v.statement || '').trim() === 'سداد نقدي'; }
    var isOpenRow = function (v) {
      if (!v) return false;
      if (window.HSAI_ACCOUNTING && typeof window.HSAI_ACCOUNTING.isOpeningRow === 'function') {
        try { if (window.HSAI_ACCOUNTING.isOpeningRow(v)) return true; } catch (e) {}
      }
      return !!v.is_opening_row;
    };
    /* v190: عدد فواتير البيع من المحرك — نفس رقم شاشة المبيعات. */
    var realInvCount = (function () {
      try { var t = (window.HSX && window.HSX._totals) ? window.HSX._totals() : null; if (t && t.salesN) return Number(t.salesN); } catch (e0) {}
      return saleInv.filter(function (v) {
        if (v.kind !== 'sale') return false;
        if (isCashSettleRow(v)) return false;
        if (isOpenRow(v)) return false;
        if (cutoff && String(v.date || '') > cutoff) return false;
        return true;
      }).length;
    })();
    var invRows = saleInv.filter(function (v) {
      if (!v) return false;
      if (q && !qHit('invoices', q, v.number, [v.customer_name, v.customer_code, v.number, v.statement])) return false;
      if (flt === 'return') return v.kind === 'saleback';
      return true;
    });

    el.innerHTML =
      (function () {
        var exP = (window.HSBI_EXPENSES && window.HSBI_EXPENSES.periodTotal) ? window.HSBI_EXPENSES.periodTotal() : null;
        var exp = exP ? exP.total : ((s.D && s.D.expensesTotal) || 0);
        var hasExp = exP ? (exP.rows > 0) : !!(s.D && s.D.expenses && s.D.expenses.length);
        var net = s.salesTotal != null && s.returnsTotal != null ? (s.salesTotal - s.returnsTotal) : null;
        var afterExp = net != null && hasExp ? net - exp : null;
        return '<div class="strip">' +
          '<div class="strip-item"><span>إجمالي المبيعات بعد الخصم' + srcB('sales') + '</span><b class="c-info">' + num(s.salesTotal) + '</b></div>' +

          '<div class="strip-item"><span>صافي مرتجعات البيع' + srcB('sales') + '</span><b class="c-ret">' + num(s.returnsTotal) + '</b></div>' +
          '<div class="strip-item"><span>المصروفات</span><b>' + num(hasExp ? exp : null) + '</b></div>' +
          '<div class="strip-item"><span>تحصيل داخل الفواتير' + srcB('pay') + '</span><b class="c-ok">' + num(s.receiptsTotal) + '</b></div>' +
          '</div>' +
          '<div class="card" style="margin-bottom:10px"><div class="item-title" style="justify-content:space-between">' +
            '<span>بعد المرتجعات والمصروفات</span><b>' + num(hasExp ? afterExp : null) + '</b></div>' +
            '<div class="item-sub" style="white-space:normal">إجمالي المبيعات − المرتجعات − المصروفات = ' + money(s.salesTotal) + ' − ' + money(s.returnsTotal) + ' − ' + money(hasExp ? exp : null) + '</div>' +
            '<div class="item-title" style="justify-content:space-between;margin-top:8px"><span>صافي بعد المرتجعات</span><b>' + num(net) + '</b></div>' +

            '<div class="item-sub" style="white-space:normal">إجمالي المبيعات − المرتجعات = ' + money(s.salesTotal) + ' − ' + money(s.returnsTotal) + '</div>' +
          '</div>';
      })() +
      '<div class="segmented">' +
        '<button type="button" class="seg-btn' + (state.salesMode === 'customers' ? ' active' : '') + '" data-sm="customers">العملاء (' + s.customers.length + ')</button>' +
        '<button type="button" class="seg-btn' + (state.salesMode === 'invoices' ? ' active' : '') + '" data-sm="invoices">فاتورة بيع (' + realInvCount + ')</button>' +
        '<button type="button" class="seg-btn' + (state.salesMode === 'reps' ? ' active' : '') + '" data-sm="reps">المناديب (' + repRows.length + ')</button>' +
      '</div>' +
      '<div class="search">' + ICONS.search + '<input type="search" id="salesQ" value="' + esc(state.salesQ) + '" placeholder="' + (state.salesMode === 'customers' ? 'ابحث باسم العميل أو الكود...' : 'ابحث برقم الفاتورة أو اسم العميل...') + '"></div>' +
      '<div class="chips">' +
        (state.salesMode === 'customers'
          ? '<button type="button" class="chip' + (flt === 'all' ? ' active' : '') + '" data-sf="all">الكل</button>' +
            '<button type="button" class="chip' + (flt === 'due' ? ' active' : '') + '" data-sf="due">متأخر / عليه رصيد</button>' +
            '<button type="button" class="chip' + (flt === 'paid' ? ' active' : '') + '" data-sf="paid">مدفوع</button>' +
            '<button type="button" class="chip' + (flt === 'credit' ? ' active' : '') + '" data-sf="credit">رصيد ليه</button>'
          : '<button type="button" class="chip' + (flt === 'all' ? ' active' : '') + '" data-sf="all">الكل</button>' +
            '<button type="button" class="chip' + (flt === 'return' ? ' active' : '') + '" data-sf="return">مرتجعات فقط</button>') +
      '</div>' +
      /* v193: العملاء اللي مش في ملف المديونات — قسم ظاهر، ومش داخلين في الإجمالي. */
      (state.salesMode === 'customers' ? (function () {
        try {
          var nf = (window.HSX && window.HSX._custNotInFile) ? window.HSX._custNotInFile() : null;
          if (!nf || !nf.rows.length) return '';
          return '<div class="card" style="margin:8px 0;padding:10px">' +
            '<div class="item-title" style="justify-content:space-between"><span>مش في ملف المديونات (' + nf.rows.length + ' عميل · ' + money(nf.sum) + ')</span></div>' +
            '<div class="item-sub" style="white-space:normal;margin:4px 0 8px">أرصدتهم من الباك، ومعروضين هنا للمعلومة — <b>مش داخلين في الإجمالي</b>.</div>' +
            /* v385: القسم ده كان بيرسم كل العملاء اللي مش في ملف المديونات — 550 صف
               في بيانات الاختبار، وكانوا أغلب الـ300 مللي بتاعة شاشة المبيعات.
               أول 50 صف بس + سطر بيقول العدد الكامل (الأرقام فوق لكل العملاء). */
            nf.rows.slice(0, 50).map(function (x) {
              return '<div class="item-row" style="display:flex;justify-content:space-between;gap:8px"><span>' + esc(x.name) + ' <small style="opacity:.7">كود ' + esc(x.code) + '</small></span><b>' + money(x.bal) + '</b></div>';
            }).join('') +
            (nf.rows.length > 50 ? '<div class="hint" style="margin-top:6px">بيتعرض 50 من ' + nf.rows.length + ' عميل — العدد والإجمالي فوق لكل العملاء.</div>' : '') +
          '</div>';
        } catch (e) { return ''; }
      })() : '') +
      (state.salesMode === 'customers'
        ? (custRows.length ? '<div class="list">' + custRows.slice(0, 50).map(function (c) {
            var tag = c.balance == null ? '<span class="tag tag-mute">غير مكتمل</span>'
              : (c.balance > 0.01 ? '<span class="tag tag-warn">متأخر</span>'
              : (c.balance < -0.01 ? '<span class="tag tag-info">ليه</span>' : '<span class="tag tag-ok">مدفوع</span>'));
            return '<button type="button" class="item-row" data-cust="' + esc(c.code) + '">' +
              '<div class="item-main"><div class="item-title">' + esc(c.name) + ' ' + tag + '</div>' +
              '<div class="item-sub">كود ' + esc(c.code) + (c.count != null ? (' · ' + c.count + ' فاتورة') : '') + (c.last ? (' · آخر حركة ' + esc(c.last)) : '') + '</div></div>' +
              '<div class="item-val ' + (c.balance > 0.01 ? 'c-bad' : (c.balance < -0.01 ? 'c-info' : 'c-ok')) + '">' + money(c.balance) + '<small>الرصيد</small></div>' +
            '</button>';
          }).join('') + '</div>' : '<div class="empty">' + (s.has ? 'لا يوجد عملاء مطابقون.' : 'لا توجد بيانات عملاء محمّلة بعد.') + '</div>')
        : state.salesMode === 'reps' ? (repRows.length ? '<div class="list">' + repRows.map(function (r) {
            return '<div class="item-row"><div class="item-main"><div class="item-title">' + esc(r.name) + '</div>' +
              '<div class="item-sub">' + r.customers + ' عميل · ' + r.invoices + ' فاتورة' + (r.avg != null ? (' · متوسط ' + money(r.avg)) : '') + (r.unknown ? (' · ' + r.unknown + ' رصيد غير متاح') : '') + (r.last ? (' · آخر حركة ' + esc(r.last)) : '') + '</div></div>' +
              '<div class="item-val">' + money(r.sales) + '<small>مبيعات · تحصيل ' + money(r.paid) + ' · رصيد ' + money(r.balance) + '</small></div></div>';
          }).join('') + '</div>' : '<div class="empty">مفيش مندوبين مسجّلين في النسخة.</div>')
        : (invRows.length ? '<div class="list">' + invRows.slice(0, 50).map(function (v) {
            var isRet = v.kind === 'saleback';
            var isCash = isCashSettleRow(v);
            /* صف «سداد نقدي» فلوس محصّلة مش فاتورة: بادج مختلف عن «بيع» وعن «ملاحظة». */
            return '<button type="button" class="item-row' + (isCash ? ' row-cash' : '') + '" data-inv="' + esc(v.number || '') + '" data-inv-kind="' + esc(v.kind || 'sale') + '">' +
              '<div class="item-main"><div class="item-title">' + (isCash ? 'سداد نقدي' : ('فاتورة ' + esc(v.number || ''))) + ' ' + (isCash ? '<span class="tag tag-cash">سداد</span>' : (isRet ? '<span class="tag tag-ret">مرتجع</span>' : '<span class="tag tag-info">بيع</span>')) + ((function () { var st = String(v.statement || '').trim(); return (!isCash && st && !/^فاتورة (بيع|شراء) رقم/.test(st)) ? ' <span class="tag tag-warn" title="' + esc(st) + '">ملاحظة</span>' : ''; })()) + '</div>' +
              '<div class="item-sub">' + esc(v.customer_name || v.customer_code || '') + ' · ' + esc(v.date || 'غير متاح (التاريخ غير مسجل)') + '</div></div>' +
              '<div class="item-val">' + (isCash ? money(v.creditor) : num(v.debtor != null ? v.debtor : v.total)) + '<small>' + (isCash ? 'سداد نقدي' : ('مدفوع ' + money(v.creditor))) + '</small></div>' +
            '</button>';
          }).join('') + '</div>' : '<div class="empty">' + (s.has ? 'لا توجد فواتير مطابقة.' : 'لا توجد فواتير محمّلة بعد.') + '</div>'));

    var qEl = $('salesQ');
    if (qEl) qEl.oninput = debounced('sales', function () { state.salesQ = qEl.value; renderSales(snap()); var n = $('salesQ'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250);
    Array.prototype.forEach.call(el.querySelectorAll('[data-sm]'), function (b) { b.onclick = function () { state.salesMode = b.dataset.sm; state.salesFilter = 'all'; renderSales(snap()); }; });
    Array.prototype.forEach.call(el.querySelectorAll('[data-sf]'), function (b) { b.onclick = function () { state.salesFilter = b.dataset.sf; renderSales(snap()); }; });
    Array.prototype.forEach.call(el.querySelectorAll('[data-cust]'), function (b) { b.onclick = function () { openCustomer(b.dataset.cust); }; });
    /* فتح الفاتورة نفسها: hsx بيعرض الرأس والسطور في درج، ولو مش متاح نرجع لكشف العميل. */
    Array.prototype.forEach.call(el.querySelectorAll('[data-inv]'), function (b) {
      b.onclick = function () {
        try {
          if (window.HSX && typeof window.HSX.openInvoice === 'function') { window.HSX.openInvoice(b.dataset.inv, b.dataset.invKind); return; }
        } catch (e) {}
        openCustomer(String(b.dataset.inv || ''));
      };
    });
  }

  /* 3. المشتريات: فيها أرقام المشتريات + الموردون + البحث + كشف المورد */
  function renderPurchases(s) {
    var el = $('view-purchases');
    var q = state.supQ.trim();
    var flt = state.supFilter;
    var totBuy = 0, totPaid = 0, totNet = 0, totForUs = 0;
    s.suppliers.forEach(function (x) {
      totBuy += Number(x.purchases) || 0;
      totPaid += Number(x.paid) || 0;
      totNet += Number(x.balance) || 0;
      if (Number(x.balance) < 0) totForUs += -Number(x.balance);
    });
    /* v191: إجمالي المشتريات من المحرك — نفس رقم شاشة المشتريات. */
    try { var __t = (window.HSX && window.HSX._totals) ? window.HSX._totals() : null; if (__t && __t.purchases) totBuy = Number(__t.purchases); } catch (e0) {}
    totNet = Math.round(totNet * 100) / 100;
    totForUs = Math.round(totForUs * 100) / 100;
    var rows = s.suppliers.filter(function (x) {
      if (q && !qHit('suppliers', q, x.code, [x.name, x.code])) return false;
      if (flt === 'due') return x.balance > 0.01;
      if (flt === 'paid') return Math.abs(x.balance) <= 0.01;
      return true;
    });
    el.innerHTML =
      '<div class="strip">' +
        '<div class="strip-item"><span>المشتريات' + srcB('purch') + '</span><b class="c-info">' + num(s.suppliers.length ? totBuy : null) + '</b></div>' +
        '<div class="strip-item"><span>المدفوع' + srcB('purch') + '</span><b class="c-ok">' + num(s.suppliers.length ? totPaid : null) + '</b></div>' +
        '<div class="strip-item"><span>علينا (الصافي)' + srcB('purch') + '</span><b class="c-bad">' + num(s.suppliers.length ? totNet : null) + '</b></div>' +
      '</div>' +
      (totForUs ? '<div class="item-sub" style="white-space:normal;margin:-4px 2px 8px">منهم ' + money(totForUs) + ' لصالحنا عند موردين</div>' : '') +
      /* v197: سطور الشراء اليتيمة في قسم منفصل — مش داخلة في أي حساب. */
      (function () {
        try {
          var ps = (window.HSX && window.HSX._purchSplit) ? window.HSX._purchSplit() : null;
          if (!ps || (!ps.linkedN && !ps.orphN)) return '';
          return '<div class="item-sub" style="white-space:normal;margin:0 2px 8px">' +
            '<b>سطور مش مربوطة بفاتورة: ' + ps.orphN + ' سطر · ' + money(ps.orphTotal) + '</b> (' + ps.orphNums + ' رقم مستند) — مش داخلة في أي حساب.' +
            '<br>السطور المربوطة بفواتير: ' + ps.linkedN + ' سطر · ' + money(ps.linkedTotal) + '</div>';
        } catch (e) { return ''; }
      })() +
      '<div class="search">' + ICONS.search + '<input type="search" id="supQ" value="' + esc(state.supQ) + '" placeholder="ابحث باسم المورد أو الكود..."></div>' +
      '<div class="chips">' +
        '<button type="button" class="chip' + (flt === 'all' ? ' active' : '') + '" data-pf="all">الكل (' + s.suppliers.length + ')</button>' +
        '<button type="button" class="chip' + (flt === 'due' ? ' active' : '') + '" data-pf="due">علينا</button>' +
        '<button type="button" class="chip' + (flt === 'paid' ? ' active' : '') + '" data-pf="paid">مدفوع</button>' +
      '</div>' +
      (rows.length ? '<div class="list">' + rows.slice(0, 50).map(function (x) {
        var tag = x.noOpening ? '<span class="tag tag-mute">بدون أول المدة</span>'
          : (x.balance > 0.01 ? '<span class="tag tag-bad">علينا</span>'
          : (x.balance < -0.01 ? '<span class="tag tag-info">دفعة مقدمة</span>' : '<span class="tag tag-ok">مدفوع</span>'));
        return '<button type="button" class="item-row" data-sup-code="' + esc(x.code) + '" data-sup-name="' + esc(x.name) + '">' +
          '<div class="item-main"><div class="item-title">' + esc(x.name) + ' ' + tag + '</div>' +
          '<div class="item-sub">كود ' + esc(x.code || '—') + ' · مشتريات 2026 بدون مرتجعات ' + money(supFlow(x.code, 'purchases', x.purchases)) +
            ' · مرتجعات ' + money(x.returns || 0) + ' · أول المدة ' + (x.noOpening ? 'غير متاح' : money(x.openingUsed)) +
            ' · مدفوع ' + money(supFlow(x.code, 'paid', x.paid)) +
            supplierReconLine(x) + '</div></div>' +
          '<div class="item-val ' + (x.balance > 0.01 ? 'c-bad' : 'c-ok') + '">' + num(x.balance) + '<small>الرصيد</small></div>' +
        '</button>';
      }).join('') + '</div>' : '<div class="empty">' + (s.has ? 'لا يوجد موردون مطابقون.' : 'لا توجد بيانات موردين محمّلة بعد.') + '</div>');

    var qEl = $('supQ');
    if (qEl) qEl.oninput = debounced('sup', function () { state.supQ = qEl.value; renderPurchases(snap()); var n = $('supQ'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250);
    Array.prototype.forEach.call(el.querySelectorAll('[data-pf]'), function (b) { b.onclick = function () { state.supFilter = b.dataset.pf; renderPurchases(snap()); }; });
    Array.prototype.forEach.call(el.querySelectorAll('[data-sup-code]'), function (b) { b.onclick = function () { openSupplier(b.dataset.supCode, b.dataset.supName); }; });
  }

  /* 4. قائمة الأسعار: تبديل واضح بين (أسعار البيع) و(أسعار الشراء) */
  function renderPrices(s) {
    var el = $('view-prices');
    var mode = state.priceMode;
    var q = state.priceQ.trim();
    var rows = s.prices.filter(function (p) {
      if (q && !qHit('prices', q, p.code, [p.name, p.code])) return false;
      return true;
    });
    var info = (window.HSBI_PRICES && window.HSBI_PRICES.info) ? window.HSBI_PRICES.info : function (p) { return { sale: p.sale, buy: p.buy }; };
    var withBoth = rows.filter(function (p) { var i = info(p); return i.sale != null && i.buy != null; }).length;
    var noSale = rows.filter(function (p) { return info(p).saleMissing; }).length;
    var noBuy = rows.filter(function (p) { return info(p).buyMissing; }).length;
    var zeroSale = rows.filter(function (p) { return info(p).saleZero; }).length;
    var zeroBuy = rows.filter(function (p) { return info(p).buyZero; }).length;
    var under = rows.filter(function (p) { return info(p).underCost; });
    if (mode === 'under') rows = under;
    el.innerHTML =
      '<div class="segmented">' +
        '<button type="button" class="seg-btn' + (mode === 'sale' ? ' active' : '') + '" data-pm="sale">قائمة أسعار البيع</button>' +
        '<button type="button" class="seg-btn' + (mode === 'buy' ? ' active' : '') + '" data-pm="buy">قائمة أسعار الشراء</button>' +
        '<button type="button" class="seg-btn' + (mode === 'under' ? ' active' : '') + '" data-pm="under">تحت التكلفة (' + under.length + ')</button>' +
      '</div>' +
      '<div class="item-sub" style="white-space:normal;margin:0 0 8px">' + num(rows.length, 'count') + ' صنف · عندهم سعر بيع وشراء: ' + num(withBoth, 'count') +
        ' · <b style="color:#c0392b">تحت التكلفة: ' + num(under.length, 'count') + '</b> · سعر بيع صفر: ' + num(zeroSale, 'count') + ' · سعر شراء صفر: ' + num(zeroBuy, 'count') +
        ' · بدون سعر بيع: ' + num(noSale, 'count') + ' · بدون سعر شراء: ' + num(noBuy, 'count') + '</div>' +
      '<div class="chips" style="margin-bottom:8px"><button type="button" class="chip" id="priceCsv">تصدير CSV</button></div>' +
      '<div class="search">' + ICONS.search + '<input type="search" id="priceQ" value="' + esc(state.priceQ) + '" placeholder="ابحث باسم الصنف أو الكود..."></div>' +
      (rows.length ? '<div class="list">' + rows.slice(0, 200).map(function (p) {
        var i = info(p);
        var val = mode === 'buy' ? i.buy : i.sale;
        var saleTxt = i.saleMissing ? 'غير متاح' : money(i.sale);
        var buyTxt = i.buyMissing ? 'غير متاح' : money(i.buy);
        var flags = [];
        if (i.saleZero) flags.push('سعر بيع صفر — محتاج مراجعة');
        if (i.buyZero) flags.push('سعر شراء صفر — محتاج مراجعة');
        if (i.underCost) flags.push('سعر البيع أقل من الشراء');
        return '<div class="item-row"' + (i.underCost ? ' style="border-inline-start:3px solid #dc2626"' : '') + '>' +
          '<div class="item-main"><div class="item-title">' + esc(p.name) + (i.underCost ? ' <span class="tag tag-bad">تحت التكلفة</span>' : '') + '</div>' +
          '<div class="item-sub">كود ' + esc(p.code) + ' · ' + esc(p.unit) + ' · بيع ' + saleTxt + ' · شراء ' + buyTxt +
          (i.diff == null ? '' : (' · الفرق ' + money(i.diff))) + '</div>' +
          (flags.length ? ('<div class="item-sub" style="white-space:normal;color:#b45309">' + flags.join(' · ') + '</div>') : '') + '</div>' +
          '<div class="item-val ' + (i.underCost ? 'c-bad' : (mode === 'sale' ? 'c-info' : 'c-warn')) + '">' + num(val) + '<small>' + (mode === 'buy' ? 'سعر الشراء' : 'سعر البيع') + '</small></div>' +
        '</div>';
      }).join('') + '</div>' : '<div class="empty">' + (s.has ? 'لا توجد أصناف مطابقة للبحث.' : 'بانتظار تحميل النسخة النشطة لعرض أسعار الشراء والبيع.') + '</div>');

    var qEl = $('priceQ');
    if (qEl) qEl.oninput = debounced('price', function () { state.priceQ = qEl.value; renderPrices(snap()); var n = $('priceQ'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250);
    Array.prototype.forEach.call(el.querySelectorAll('[data-pm]'), function (b) { b.onclick = function () { state.priceMode = b.dataset.pm; renderPrices(snap()); }; });
    var csv = $('priceCsv');
    if (csv) csv.onclick = function () {
      var head = ['الكود', 'الصنف', 'الوحدة', 'سعر البيع', 'سعر الشراء', 'الفرق', 'تحت التكلفة'];
      var lines = [head.join(',')];
      rows.forEach(function (p) {
        var i = info(p);
        var cell = function (v) { var t = v == null ? '' : String(v); return '"' + t.replace(/"/g, '""') + '"'; };
        lines.push([cell(p.code), cell(p.name), cell(p.unit), cell(i.sale), cell(i.buy), cell(i.diff), cell(i.underCost ? 'نعم' : '')].join(','));
      });
      var blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = (mode === 'sale' ? 'اسعار-البيع' : 'اسعار-الشراء') + '-' + new Date().toISOString().slice(0, 10) + '.csv';
      document.body.appendChild(a); a.click();
      setTimeout(function () { try { URL.revokeObjectURL(a.href); a.remove(); } catch (e) {} }, 1500);
    };
  }

  /* مشتريات/مدفوع المورد من الباك (ext.suppliers) لو مش موجودة على البطاقة. */
  var __supFlowMap = null;
  function supFlow(code, field, fallback) {
    if (fallback != null) return fallback;
    try {
      if (!__supFlowMap) {
        __supFlowMap = {};
        var d = (window.HSBI_GET_DATA && window.HSBI_GET_DATA()) || {};
        ((d.ext || {}).suppliers || []).forEach(function (z) { __supFlowMap[String(z.code).trim()] = z; });
      }
      var z = __supFlowMap[String(code == null ? '' : code).trim()];
      return z ? z[field] : null;
    } catch (e) { return null; }
  }
  /* 5. المخازن */
  /* ===== تحليل الأصناف: أكثر مبيعًا/ربحًا · الخاسر · الراكد · الناقص ===== */

  /* مخزون: 4 حالات (ناقص · راكد · صفر · سالب) + مبيعات كل صنف بالوحدة + شريط فترة.
     المصدر: نفس buckets() بتاع المحرك (wh) لرصيد المخزن، وسطور فواتير البيع في الباك
     للمبيعات. مفيش رقم مخترع: أي صنف مالوش سطر بيع بيقول «مفيش مبيعات في الفترة». */
  var __invSalesCache = { ref: null, from: '', to: '', map: null, today: null };
  var __invListBuilder = null;
  function invPeriod() {
    try { if (window.HSX && window.HSX._period) return window.HSX._period(); } catch (e) { }
    try { return JSON.parse(localStorage.getItem('hsx-period-v1') || 'null') || { from: '', to: '', preset: 'all' }; } catch (e) { return { from: '', to: '', preset: 'all' }; }
  }
  function invRefDay() {
    try { if (window.HSX && window.HSX._day) return String(window.HSX._day() || ''); } catch (e) { }
    return new Date().toISOString().slice(0, 10);
  }
  /* مبيعات الأصناف من سطور فواتير البيع في الباك: كود الصنف → وحدة → كمية.
     محسوبة مرة واحدة لكل نسخة بيانات + فترة، ومحفوظة. */
  function invSalesMap(d, from, to) {
    var c = __invSalesCache;
    if (c.ref === d && c.from === from && c.to === to && c.map) return c;
    var map = Object.create(null), today = Object.create(null);
    var ref = invRefDay();
    var lines = (d && d.ext && d.ext.invoice_lines && d.ext.invoice_lines.sale) || [];
    lines.forEach(function (r) {
      if (!r) return;
      var code = String(r.item_code == null ? '' : r.item_code).trim();
      if (!code) return;
      var q = Number(r.qty);
      if (!isFinite(q) || q === 0) return;
      var unit = String(r.unit || '').trim() || 'وحدة';
      var dt = String(r.date || '').slice(0, 10);
      var bucket = map[code] || (map[code] = { units: Object.create(null), total: 0 });
      if ((!from || dt >= from) && (!to || dt <= to)) { bucket.units[unit] = (bucket.units[unit] || 0) + q; bucket.total += q; }
      if (dt && dt === ref) { var t = today[code] || (today[code] = Object.create(null)); t[unit] = (t[unit] || 0) + q; }
    });
    __invSalesCache = { ref: d, from: from, to: to, map: map, today: today };
    return __invSalesCache;
  }
  /* v435 (طلب صاحب المنصة): حركة الفترة لكل صنف **من الفواتير** — بيع وشراء ومرتجع —
     لأن ملف الجرد مفيهوش تواريخ. الرصيد يفضل من ملف الجرد. */
  var __invMoveCache = { ref: null, from: '', to: '', map: null };
  function invMoveMap(d, from, to) {
    var c = __invMoveCache;
    if (c.ref === d && c.from === from && c.to === to && c.map) return c.map;
    var map = Object.create(null);
    function add(code, unit, qty, which) {
      code = String(code == null ? '' : code).trim();
      if (!code) return;
      var q = Number(qty);
      if (!isFinite(q) || q === 0) return;
      unit = String(unit || '').trim() || 'وحدة';
      var e = map[code] || (map[code] = { in: Object.create(null), out: Object.create(null) });
      e[which][unit] = (e[which][unit] || 0) + Math.abs(q);
    }
    var invs = (d && (d.invoices || d.allInvoices)) || [];
    invs.forEach(function (v) {
      if (!v || !Array.isArray(v.lines) || !v.lines.length) return;
      var kd = String(v.kind || 'sale');
      var which = (kd === 'purchase' || kd === 'buy') ? 'in' : ((kd === 'sale' || kd === 'saleback' || kd === 'return') ? 'out' : '');
      if (!which) return;
      var dt = String(v.date || '').slice(0, 10);
      if (from && dt && dt < from) return;
      if (to && dt && dt > to) return;
      v.lines.forEach(function (l) { if (l) add(l.item_code, l.unit, l.qty, which); });
    });
    __invMoveCache = { ref: d, from: from, to: to, map: map };
    return map;
  }
  function unitsText(units, max) {
    var ks = Object.keys(units || {});
    if (!ks.length) return '';
    ks.sort(function (a, b) { return units[b] - units[a]; });
    var out = ks.slice(0, max || 3).map(function (u) { return count(units[u]) + ' ' + u; });
    if (ks.length > (max || 3)) out.push('+' + (ks.length - (max || 3)));
    return out.join(' · ');
  }
  var INV_STATES = [
    { id: 'low', label: 'ناقص', cls: 'c-warn', tag: '<span class="tag tag-warn">ناقص</span>' },
    { id: 'stale', label: 'راكد', cls: 'c-ret', tag: '<span class="tag tag-mute">راكد</span>' },
    { id: 'zero', label: 'صفر', cls: 'c-mute', tag: '<span class="tag tag-mute">صفر</span>' },
    { id: 'neg', label: 'سالب', cls: 'c-bad', tag: '<span class="tag tag-bad">سالب</span>' }
  ];
  function renderInventory(s) {
    var el = $('view-inventory');
    var wh = s.wh && s.wh.ok ? s.wh : { missing: [], neg: [], stale: [], rest: [] };
    var flt = state.invFilter || 'all';
    var q = normSearch(state.invQ);

    /* صف واحد لكل صنف، والحالة واحدة (أولوية: سالب ← صفر ← ناقص ← راكد). */
    var byCode = Object.create(null);
    ['neg', 'missing', 'stale', 'rest'].forEach(function (k) {
      (wh[k] || []).forEach(function (r) { if (!r || r.code == null) return; var c = String(r.code); if (!byCode[c]) byCode[c] = r; });
    });
    var staleSet = Object.create(null);
    (wh.stale || []).forEach(function (r) { if (r && r.code != null) staleSet[String(r.code)] = 1; });
    var rows = Object.keys(byCode).map(function (k) {
      var r = byCode[k];
      var qty = Number(r.qty);
      var lim = r.limit != null ? Number(r.limit) : null;
      var st = 'ok';
      if (isFinite(qty) && qty < 0) st = 'neg';
      else if (isFinite(qty) && qty === 0) st = 'zero';
      else if (lim != null && isFinite(lim) && isFinite(qty) && qty < lim) st = 'low';
      else if (staleSet[String(r.code)]) st = 'stale';
      return { r: r, code: String(r.code), name: r.name || String(r.code), unit: r.unit || '—', qty: qty, value: r.value == null ? null : Number(r.value), state: st, idle: r.idle };
    });
    var period = invPeriod();
    var from = period.from || '', to = period.to || '';
    var sales = invSalesMap(s.D || null, from, to);
    var move = invMoveMap(s.D || null, from, to);

    /* عدّاد وقيمة كل حالة — القيمة من ملف الجرد، والسالب بره قيمة المخزون. */
    var stats = { low: { n: 0, v: 0, unknown: 0 }, stale: { n: 0, v: 0, unknown: 0 }, zero: { n: 0, v: 0, unknown: 0 }, neg: { n: 0, v: 0, unknown: 0 } };
    rows.forEach(function (x) {
      if (!stats[x.state]) return;
      stats[x.state].n++;
      if (x.value == null || !isFinite(x.value)) stats[x.state].unknown++;
      else stats[x.state].v += x.value;
    });

    var list = rows.filter(function (x) {
      if (flt !== 'all' && x.state !== flt) return false;
      return !q || qHit('items', q, x.code, [x.name, x.code]);
    }).sort(function (a, b) { return (a.qty || 0) - (b.qty || 0); });

    /* v331: باني القائمة — الكتابة في البحث بتحدّث الحاوية بس. */
    function invListHtml(qq) {
      var q2 = normSearch(qq);
      var l2 = rows.filter(function (x) {
        if (flt !== 'all' && x.state !== flt) return false;
        return !q2 || qHit('items', q2, x.code, [x.name, x.code]);
      }).sort(function (a, b) { return (a.qty || 0) - (b.qty || 0); });
      if (!l2.length) return '<div class="empty">' + (s.has ? 'لا توجد أصناف مطابقة.' : 'بانتظار تحميل النسخة النشطة لعرض المخازن.') + '</div>';
      return '<div class="list">' + l2.slice(0, 60).map(function (x) {
        var stDef = INV_STATES.filter(function (d) { return d.id === x.state; })[0];
        var tag = stDef ? stDef.tag : '<span class="tag tag-ok">متاح</span>';
        var sm = sales.map[x.code] || null;
        var tdy = sales.today[x.code] || null;
        var mv = move[x.code] || null;
        var inTxt = mv ? (unitsText(mv.in) || '') : '';
        var outTxt = mv ? (unitsText(mv.out) || '') : '';
        var soldTxt = (inTxt || outTxt)
          ? ('حركة الفترة (من الفواتير): داخل ' + (inTxt || '0') + ' · خارج ' + (outTxt || '0'))
          : 'مفيش حركة في الفترة';
        var todayTxt = tdy ? (' · النهاردة: ' + unitsText(tdy)) : '';
        return '<div class="item-row">' +
          '<div class="item-main"><div class="item-title">' + esc(x.name) + ' ' + tag + '</div>' +
          '<div class="item-sub">كود ' + esc(x.code) + ' · ' + esc(x.r.store || 'المخزن الرئيسي') + ' · ' + esc(soldTxt) + esc(todayTxt) +
          (x.value != null ? (' · قيمة ' + money(x.value)) : '') + '</div></div>' +
          '<div class="item-val ' + (x.qty < 0 ? 'c-bad' : '') + '"><span class="num">' + esc(String(x.qty)) + '</span><small>' + esc(x.unit) + '</small></div>' +
        '</div>';
      }).join('') + '</div>';
    }
    __invListBuilder = invListHtml;

    var stockReasonHtml = (!s.wh || !s.wh.ok) ? ('<div class="note note-warn" style="white-space:normal;margin:8px 0">' + esc((s.wh && s.wh.reason) || 'ملف جرد المخزون غير مرفوع؛ الكمية والقيمة غير متاحة.') + '</div>') : '';
    var countValue = s.wh && s.wh.ok && s.wh.source === 'stock-count' && s.wh.countValueKnown ? s.wh.countValue : null;

    el.innerHTML = stockReasonHtml +
      '<div class="strip">' +
        (function () {
          /* v643 (بلاغ المالك 31/12): كان بيستبعد الأصناف السالبة من غير ما يقول.
             دلوقتي موجب وسالب وصافي كلهم ظاهرين — الصافي هو اللي كان بيتحسب. */
          var iv = inventoryValueParts((s.wh && s.wh.file) ? s.wh.file : null);
          if (countValue == null || !iv) {
            return '<div class="strip-item"><span>قيمة المخزون حسب ملف جرد حساباتي</span><b>' + (countValue != null ? money(countValue) : 'غير متاح') + '</b></div>';
          }
          return '<div class="strip-item"><span>الموجب</span><b class="c-ok">' + money(iv.pos) + '</b></div>' +
            '<div class="strip-item"><span>السالب (' + iv.negItems + ' صنف)</span><b class="c-bad">' + money(iv.neg) + '</b></div>' +
            '<div class="strip-item"><span>الصافي</span><b>' + money(iv.net) + '</b></div>';
        })() +
      '</div>' +
      (countValue != null ? ('<div class="item-sub" style="white-space:normal;margin:0 0 8px">المصدر الوحيد لقيمة المخزون هو ملف الجرد المرفوع من حساباتي.' +
        (s.wh && s.wh.file ? (' · موجب ' + money(s.wh.file.positiveValue) + ' · سالب ' + (s.wh.file.negativeItems || 0) + ' صنف بقيمة ' + money(s.wh.file.negativeValue) + ' (بره القيمة)') : '') +
        ((s.wh && s.wh.bakOnlyCount) ? (' · ' + s.wh.bakOnlyCount + ' صنف في الباك مش في الجرد (بره القيمة)') : '') + '</div>') : '') +
      /* الحالات الأربعة: عدد + قيمة، كل واحدة بفلترها. */
      '<div class="strip">' +
        INV_STATES.map(function (st) {
          var v = stats[st.id];
          var val = (!v.n) ? '0.00' : ((v.v ? money(v.v) : '0.00') + (v.unknown ? ' · جزئي' : ''));
          return '<div class="strip-item"><span>' + st.label + '</span><b class="' + st.cls + '">' + count(v.n) + '</b>' +
            '<div class="item-sub" style="white-space:normal">' + val + '</div></div>';
        }).join('') +
      '</div>' +
      '<div class="item-sub" style="white-space:normal;margin:0 0 8px">القيمة من ملف الجرد لكل صنف · الصنف السالب بيتعدّد وبيتعرض لكن قيمته بره قيمة المخزون (خطأ تسجيل).</div>' +
      (window.HSX && window.HSX._periodBar ? window.HSX._periodBar('حركة الفترة (من الفواتير) = سطور فواتير البيع والشراء والمرتجعات جوه الفترة المختارة · الرصيد من ملف الجرد حتى ' + (invRefDay() || 'آخر تحديث') + ' — مش من الفواتير.') : '') +
      '<div class="search">' + ICONS.search + '<input type="search" id="invQ" value="' + esc(state.invQ) + '" placeholder="ابحث باسم الصنف أو الكود..."></div>' +
      '<div class="chips">' +
        '<button type="button" class="chip' + (flt === 'all' ? ' active' : '') + '" data-if="all">الكل (' + count(rows.length) + ')</button>' +
        INV_STATES.map(function (st) {
          return '<button type="button" class="chip' + (flt === st.id ? ' active' : '') + '" data-if="' + st.id + '">' + st.label + ' (' + count(stats[st.id].n) + ')</button>';
        }).join('') +
      '</div>' +
      '<div id="invList">' + invListHtml(state.invQ) + '</div>' + (list.length > 60 ? '<div class="hint" style="text-align:center">بيتعرض 60 من ' + count(list.length) + ' صنف — استخدم البحث أو الفلتر.</div>' : '');


    var qEl = $('invQ');
    if (qEl) qEl.oninput = debounced('inv', function () {
      state.invQ = qEl.value;
      /* v331: تحديث القائمة بس — مربع البحث ما بيتدمّرش والكيبورد ما بيقفلش. */
      var host = document.getElementById('invList');
      if (host && __invListBuilder) host.innerHTML = __invListBuilder(state.invQ);
      else renderInventory(snap());
    }, 250);
    Array.prototype.forEach.call(el.querySelectorAll('[data-if]'), function (b) { b.onclick = function () { state.invFilter = b.dataset.if; renderInventory(snap()); }; });
    try { if (window.HSX && window.HSX._wirePeriod) window.HSX._wirePeriod(el, function () { renderInventory(snap()); }); } catch (eP) { }
    var mlBtn = $('hsxMissingLines');
    if (mlBtn) mlBtn.onclick = function () {
      var cv2 = s.D && s.D.meta && s.D.meta.line_coverage;
      var list2 = (cv2 && cv2.missing_list) || [];
      var html = list2.length
        ? '<div class="list">' + list2.map(function (x) {
            return '<div class="item-row"><div class="item-main"><div class="item-title">فاتورة ' + esc(x.number) + '</div>' +
              '<div class="item-sub">' + esc(x.date || 'غير متاح (التاريخ غير مسجل)') + ' · ' + esc(x.kind === 'purchase' ? 'شراء' : (x.kind === 'saleback' ? 'مرتجع' : 'بيع')) + '</div></div>' +
              '<div class="item-val">' + money(x.total) + '</div></div>';
          }).join('') + '</div>'
        : '<div class="empty">مفيش فواتير ناقصة في هذه النسخة.</div>';
      openDrawer('فواتير سطورها غير متاحة (' + (cv2 ? cv2.missing : list2.length) + ')', 'المجموع من إجمالي رأس الفاتورة — معروض ' + list2.length + ' من ' + (cv2 ? cv2.missing : list2.length), html);
    };
  }

  /* 6. الأرباح والخزينة */
  function renderProfit(s) {
    var el = $('view-profit');
    if (getRole() === 'rep') {
      el.innerHTML = '<div class="note note-warn">هذا القسم للمالك والمدير فقط.</div>';
      return;
    }
    var p = s.profit;
    var exP2 = (window.HSBI_EXPENSES && window.HSBI_EXPENSES.periodTotal) ? window.HSBI_EXPENSES.periodTotal() : null;
    var netSales = s.salesTotal != null && s.returnsTotal != null ? (s.salesTotal - s.returnsTotal) : null;
    el.innerHTML =
      '<div class="ledger-box">' +
        '<div class="ledger-row"><span>إجمالي المبيعات بعد الخصم</span><b class="c-info">' + num(s.salesTotal) + '</b></div>' +
        '<div class="ledger-row"><span>صافي بعد المرتجعات</span><b class="c-info">' + num(netSales) + '</b></div>' +
        '<div class="ledger-row"><span>مبيعات السطور بعد المرتجعات (أساس تكلفة الأصناف)</span><b class="c-info">' + num(p ? p.net : null) + '</b></div>' +

        '<div class="ledger-row"><span>تكلفة المبيعات (كتالوج الأصناف — بوحدة كل سطر)</span><b class="c-warn">' + num(p ? p.cost : null) + '</b></div>' +
        '<div class="item-sub" style="white-space:normal;color:#b45309"><b>تقديري</b> — التكلفة بأسعار كتالوج الأصناف موحّدة على وحدة السطر' +
        (p && p.cov ? (' · سطور بالكرتونة: ' + (p.cov.cartonLines || 0) + ' · بالقطعة/الكيلو: ' + (p.cov.pieceLines || 0) + ' · وحدة غير معروفة (مستبعدة): ' + (p.cov.unknownUnit || 0)) : '') + '</div>' +
        ((p && p.cov && p.cov.pct != null) ? '<div class="item-sub" style="white-space:normal;color:' + (p.tier === 'ok' ? '#475569' : '#b45309') + '">تغطية التكلفة ' + p.cov.pct + '% · ' + (p.cov.unavailable || 0) + ' سطر غير متاح' + (p.cov.suspicious ? (' · مشكوك فيها: ' + p.cov.suspicious) : '') + '</div>' : '') +
        '<div class="item-sub" style="white-space:normal">التكلفة بتكلفة كتالوج الأصناف الحالية — مش تكلفة وقت الفاتورة.</div>' +
        /* v438 (قرار صاحب المنصة 28/12): التكلفة بتتعرض للسطور المعروفة،
           والناقص بيتقال بالعدد والقيمة والاسم — ممنوع أي مجهول يتحوّل لصفر. */
        (p && p.noCost ? ('<div class="item-sub" style="white-space:normal;color:#b45309;font-weight:700">ناقص ' + num(p.noCost, 'count') + ' سطر · ' + money(p.noCostValue) + ' — وحدتها مش موجودة في كارت الصنف</div>') : '') +
        (p && p.missingUnits && p.missingUnits.length ? (function () {
          /* v439 (قرار صاحب المنصة): الناقص مفصول بالسبب — صنف مش في الكتالوج
             مش زي وحدة مش في كارت الصنف — ومرتب بالأكبر مبلغًا. */
          function tbl(rows, title) {
            if (!rows.length) return '';
            var sum = rows.reduce(function (a, u) { return a + (Number(u.value) || 0); }, 0);
            var cnt = rows.reduce(function (a, u) { return a + (Number(u.count) || 0); }, 0);
            return '<div style="margin-top:8px;font-weight:700;color:#b45309">' + title + ' — ' + num(cnt, 'count') + ' سطر · ' + money(sum) + '</div>' +
              '<div class="hsx-tbl-wrap" style="margin-top:4px"><table class="hsx-tbl"><thead><tr><th>الوحدة</th><th>عدد السطور</th><th>المبلغ</th></tr></thead><tbody>' +
              rows.map(function (u) {
                return '<tr><td>' + esc(u.unit) + '</td><td class="n">' + num(u.count, 'count') + '</td><td class="n">' + money(u.value) + '</td></tr>';
              }).join('') + '</tbody></table></div>';
          }
          var __mu = Array.isArray(p.missingUnits) ? p.missingUnits : [];
          var byNoCost = __mu.filter(function (u) { return u.why === 'noCost'; });
          var byUnit = __mu.filter(function (u) { return u.why !== 'noCost'; });
          return '<details style="margin:4px 0 8px"><summary style="cursor:pointer;font-size:12.5px;color:#b45309;font-weight:700">تفاصيل الناقص (' + num(p.noCost, 'count') + ' سطر · ' + money(p.noCostValue) + ')</summary>' +
            tbl(byNoCost, 'صنف مش في الكتالوج') + tbl(byUnit, 'وحدة مش في كارت الصنف') + '</details>';
        })() : '') +
        (function () {
          /* كل رقم هنا مقروء من تقرير القراءة نفسه — مفيش رقم مثبّت في الكود. */
          var rep = (s.meta && s.meta.report) || null;
          if (!rep) return '';
          var byName = Number(rep.lines_cost_by_name || 0);
          var unread = Number(rep.lines_unreadable || 0);
          var rot = Number(rep.lines_rotation_fixed || 0);
          var parts = [];
          if (byName) parts.push('سطور اتطابقت بالاسم: ' + byName);
          if (rot) parts.push('سطور اتصحّح دورانها: ' + rot);
          if (unread) parts.push('سطور غير مقروءة: ' + unread);
          if (!parts.length) return '';
          return '<div class="item-sub" style="white-space:normal;color:#b45309">' + parts.join(' · ') + '</div>';
        })() +
        '<div class="ledger-row"><span>تحصيل داخل الفواتير</span><b>' + num(s.receiptsTotal) + '</b></div>' + (function () { var cs = s.custTotals && s.custTotals.cash; return '<div class="ledger-row"><span>سداد نقدي (من كشف العملاء)</span><b>' + num(cs == null ? null : cs) + '</b></div>'; })() +
        '<div class="ledger-row"><span>المرتجعات</span><b class="c-ret">' + num(s.returnsTotal) + '</b></div>' +
        '<div class="ledger-row"><span>المصروفات (على الفترة — معلومة، مش بتتخصم)</span><b>' + num(exP2 && exP2.rows ? exP2.total : null) + '</b></div>' +
      '</div>';
  }

  /* 7. الرقابة والنسخ */
  function renderControl(s) {
    var el = $('view-control');
    var pol = s.policy || {};
    var alerts = (s.smart && s.smart.alerts && s.smart.alerts.all) || [];
    /* فواتير/دفعات بتاريخ بعد تاريخ النسخة: بتظهر بعددها وقيمتها وأرقامها، ومش
       داخلة في أي إجمالي (الفلاتر بتقف عند تاريخ النسخة). */
    var futureBox = (function () {
      var D = s.D || {};
      var fi = Array.isArray(D.futureInvoices) ? D.futureInvoices : [];
      var fp = Array.isArray(D.futurePayments) ? D.futurePayments : [];
      var val = function (arr) { return Math.round(arr.reduce(function (a, v) { return a + (Number(v && v.total) || 0); }, 0) * 100) / 100; };
      var pval = function (arr) { return Math.round(arr.reduce(function (a, v) { return a + (Number(v && v.amount) || 0); }, 0) * 100) / 100; };
      if (!fi.length && !fp.length) return '';
      var lines = [];
      if (fi.length) lines.push('فواتير بتاريخ بعد تاريخ النسخة: <b>' + fi.length + '</b> · <b>' + money(val(fi)) + '</b>' + (fi.length <= 6 ? (' — ' + fi.map(function (v) { return '#' + esc(v.number) + ' ' + esc(v.date); }).join(' · ')) : ''));
      if (fp.length) lines.push('دفعات بتاريخ بعد تاريخ النسخة: <b>' + fp.length + '</b> · <b>' + money(pval(fp)) + '</b>');
      lines.push('القاعدة: كل الإجماليات محسوبة <b>لحد تاريخ النسخة</b> (' + esc((s.meta && (s.meta.day || s.meta.period_to)) || '—') + ') — والمستقبلي مستبعد ومعدود هنا، مش داخل صامت.');
      return '<div class="note note-warn" style="white-space:normal">' + lines.join('<br>') + '</div>';
    })();
    el.innerHTML = futureBox +
      '<div class="ledger-box">' +
        '<div class="ledger-row"><span>النسخة الأساسية الدائمة</span><b>' + (pol.main ? esc(pol.main.fileName) : 'غير مثبتة') + '</b></div>' +
        '<div class="ledger-row"><span>النسخة اليومية النشطة</span><b>' + (pol.daily ? esc(pol.daily.fileName) : (s.meta.source || 'غير محمّلة')) + '</b></div>' +
        (function () {
          /* بناخد الأرقام من meta لو موجودة، وإلا بنشتق المربوط من الفواتير نفسها
             وبنقول «التقرير مش اتحسب» — من غير أي تخمين لنوع النسخة. */
          var rp = (s.meta && s.meta.report) || (s.D && s.D.report) || null;
          var attached = s.meta.lines_attached != null ? s.meta.lines_attached : (rp ? rp.lines : null);
          if (attached == null) attached = (s.invoices || []).reduce(function (a, v) { return a + ((v && v.lines) ? v.lines.length : 0); }, 0);
          var un = s.meta.lines_unmatched != null ? s.meta.lines_unmatched : (rp ? rp.lines_unmatched : null);
          var unv = s.meta.lines_unmatched_value != null ? s.meta.lines_unmatched_value : (rp ? rp.lines_unmatched_value : null);
          /* المعادلة المقفولة: إجمالي سطور النسخة = مربوط + غير مطابق + مستبعد.
             بنحسبها دايمًا من السطور المرسومة عشان الخانات ماتسيبش سطر من غير خانة. */
          /* التقرير المخزّن أولًا (اتولد وقت قراءة الـ.bak وبيشوف السطور اللي ملهاش
             رأس). الحساب المباشر احتياطي بس — لأن السطور المرسومة كلها مربوطة بحكم
             التعريف، فكان بيعرض «غير مطابق 0» غلط. */
          var audit = null;
          if (un == null && window.HSBI_LINES_AUDIT && window.HSBI_LINES_AUDIT.count) {
            try { audit = window.HSBI_LINES_AUDIT.count(); } catch (e) { audit = null; }
            if (audit) { un = audit.unmatched; unv = audit.value; }
          }
          var byKindSrc = (rp && rp.lines_by_kind) ? rp.lines_by_kind : (audit ? audit.byKind : (s.meta.lines_by_kind || null));
          var examplesSrc = (rp && rp.lines_examples) ? rp.lines_examples : (audit ? audit.examples : null);
          var buySampleSrc = (rp && rp.lines_buy_sample) ? rp.lines_buy_sample : (audit ? audit.buySample : null);
          var src = String((s.meta && s.meta.source) || '');
          var isBak = /\.bak$/i.test(src);
          var out = '<div class="ledger-row"><span>سطور فواتير مربوطة برأسها</span><b>' + num(attached, 'count') + '</b></div>';
          if (un != null) {
            var fromReport = (s.meta.lines_unmatched != null) || !!(rp && rp.lines_unmatched != null);
            out += '<div class="ledger-row"><span>سطور مش لاقية رأسها</span><b class="' + (Number(un) > 0 ? 'c-warn' : 'c-ok') + '">' + num(un, 'count') + '</b></div>' +
              '<div class="ledger-row"><span>قيمة السطور غير المطابقة</span><b>' + money(unv) + '</b></div>' +
              '<div class="item-sub" style="white-space:normal;color:' + (fromReport ? '#0e7490' : '#b45309') + '">المصدر: ' + (fromReport ? 'تقرير النسخة (اتولد وقت قراءة .bak)' : 'محسوب الآن من السطور المرسومة — مش شايف السطور اللي ملهاش رأس') + '</div>';
            if (byKindSrc && Number(un) > 0) {
              var lbl0 = { sale: 'بيع', buy: 'شراء', saleback: 'مرتجع بيع', purchaseback: 'مرتجع شراء' };
              var parts0 = Object.keys(byKindSrc).map(function (k) {
                var o = byKindSrc[k] || {};
                return (o.unmatched ? (esc(lbl0[k] || k) + ': ' + num(o.unmatched, 'count') + ' سطر · ' + money(o.value || 0)) : '');
              }).filter(Boolean);
              if (parts0.length) out += '<div class="item-sub" style="white-space:normal;color:#b45309">التفصيل — ' + parts0.join(' · ') + ' · السبب: مفيش رأس للفاتورة (غالبًا فاتورة محذوفة من البرنامج).</div>';
            }
          } else {
            /* شبكة أمان: رقم بدل رسالة — المربوط − المعروف من التقرير مش متاح،
               فبنقول صريح إنه محسوب من عدد سطور الملف المقروءة. */
            out += '<div class="ledger-row"><span>سطور مش لاقية رأسها</span><b class="c-warn">غير محسوب</b></div>' +
              '<div class="item-sub" style="white-space:normal;color:#b45309">النسخة دي محفوظة قبل إضافة التقرير' + (src ? (' (المصدر: ' + esc(src) + ')') : '') + (isBak ? ' — ارفع الـ.bak مرة تانية مرة واحدة، وبعدها الرقم يظهر ويتخزن مع النسخة.' : ' — بيتحسب عند قراءة .bak.') + '</div>';
          }
          if (audit) {
            out += '<div class="ledger-row"><span>معادلة السطور</span><b>' + num(audit.total, 'count') + ' = ' + num(audit.attached, 'count') + ' + ' + num(audit.unmatched, 'count') + ' + ' + num(audit.skipped, 'count') + '</b></div>' +
              '<div class="item-sub" style="white-space:normal">سطور النسخة ' + num(audit.total, 'count') + ' = مربوط ' + num(audit.attached, 'count') + ' + غير مطابق ' + num(audit.unmatched, 'count') + ' + مستبعد ' + num(audit.skipped, 'count') + ' (من غير رقم فاتورة)</div>' +
              '<div class="item-sub" style="white-space:normal;color:#64748b">محسوب الآن من السطور المرسومة — مش بيشوف السطور اللي ملهاش رأس. الرقم المعتمد هو اللي بيتولد وقت قراءة .bak.</div>';
          }
          if (buySampleSrc) out += '<div class="item-sub" style="white-space:normal">عيّنة شراء مربوطة: فاتورة ' + esc(buySampleSrc.number) + ' · ' + money(buySampleSrc.total) + ' · ' + esc(buySampleSrc.date || '') + '</div>';
          if (examplesSrc && examplesSrc.length) {
            out += '<div class="item-sub" style="white-space:normal;color:#b45309">أمثلة: ' + examplesSrc.slice(0, 8).map(function (x) { return (x.number ? ('#' + esc(x.number)) : '—') + ' ' + esc(x.kind) + ' (' + esc(x.reason) + ')'; }).join(' · ') + '</div>';
          }
          return out;
        })() +
        (function () {
          /* بصمة الشكل وقايمة الجداول: من meta لو موجودة، وإلا من الداتا المرسومة. */
          /* جداول النسخة الحقيقية من tables_status (اسم الجدول + عدد صفوفه في الملف).
             مفاتيح كائن الداتا مش جداول — ممنوع تتعرض كأنها جداول. */
          var ts = (s.meta && s.meta.tables_status) || (s.D && s.D.tables_status) || null;
          var tf = null, list = null;
          if (Array.isArray(ts) && ts.length) {
            list = ts.map(function (r) { return { name: String(r.table || r.name || ''), rows: (r.read != null ? r.read : r.file), file: r.file, status: r.status }; });
            tf = {}; list.forEach(function (x) { tf[x.name] = x.rows; });
          } else if (s.meta.tables_found) { tf = s.meta.tables_found; }
          /* v342: الحماية قبل الحساب — Object.keys(undefined) كانت بترمي pageerror. */
          if (!tf) {
            return '<div class="ledger-row"><span>بصمة شكل النسخة</span><b>غير متاح</b></div>' +
              '<div class="item-sub" style="white-space:normal;color:#b45309">جداول النسخة مش متاحة — بتظهر لما النسخة تتحمّل من ملف .bak.</div>';
          }
          var fp = s.meta.schema_fingerprint || (function () {
            var str = Object.keys(tf).sort().map(function (k) { return k + ':' + tf[k]; }).join('|');
            /* نفس قاعدة السيرفر: أسماء الجداول وأعداد صفوفها مرتبة. */
            var h = 0x811c9dc5;
            for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = (h * 0x01000193) >>> 0; }
            return ('00000000' + h.toString(16)).slice(-8);
          })();
          var keys = Object.keys(tf).sort();
          var extra = keys.filter(function (k) { return /cash|shift|ward|transfer|خزنة|وردي/i.test(k); });
          var ST = { read: 'مقروء', empty: 'فاضي', partial: 'جزئي', truncated: 'مقتطع', error: 'خطأ', missing: 'ناقص' };
          if (list) list = list.filter(function (x) { return x && x.name && String(x.name).trim(); });
          var line = list
            ? list.map(function (x) {
              var st = (x.status && x.status !== 'read') ? (' · ' + (ST[x.status] || String(x.status))) : '';
              return esc(x.name) + ' (' + x.rows + st + ')';
            }).join(' · ')
            : keys.map(function (k) { return esc(k) + ' (' + tf[k] + ')'; }).join(' · ');
          var shownCount = list ? list.length : keys.length;
          return '<div class="ledger-row"><span>بصمة شكل النسخة</span><b>' + esc(fp) + '</b></div>' +
            '<div class="ledger-row"><span>جداول النسخة المقروءة</span><b>' + shownCount + '</b></div>' +
            '<div class="item-sub" style="white-space:normal">' + line + '</div>' +
            '<div class="item-sub" style="white-space:normal;color:' + (extra.length ? '#0e7490' : '#64748b') + '">' + (extra.length ? ('جداول خزنة/ورديات: ' + extra.map(function (k) { return esc(k) + ' (' + tf[k] + ')'; }).join(' · ')) : 'مفيش جداول خزنة/ورديات في النسخة دي') + '</div>';
        })() +
        (function () {
          var bk = s.meta.lines_by_kind || null;
          if (!bk) return '';
          var lbl = { sale: 'بيع', buy: 'شراء', saleback: 'مرتجع بيع', purchaseback: 'مرتجع شراء' };
          var parts = Object.keys(bk).map(function (k) {
            var o = bk[k] || {};
            return esc(lbl[k] || k) + ': ' + num(o.ok || 0, 'count') + ' مربوط' + ((o.unmatched || 0) ? (' · ' + num(o.unmatched, 'count') + ' غير مطابق (' + money(o.value || 0) + ')') : '');
          });
          return parts.length ? '<div class="item-sub" style="white-space:normal">السطور بالتفصيل — ' + parts.join(' · ') + '</div>' : '';
        })() +
        (function () {
          var tf = s.meta.tables_found || null;
          if (!tf) return '';
          var keys = Object.keys(tf);
          var extra = keys.filter(function (k) { return /cash|shift|ward|transfer|خزنة|وردي/i.test(k); });
          return '<div class="item-sub" style="white-space:normal">الجداول المقروءة: ' + keys.length + (extra.length ? (' · جداول خزنة/ورديات: ' + extra.map(function (k) { return esc(k) + ' (' + tf[k] + ')'; }).join(' · ')) : ' · مفيش جداول خزنة') + '</div>';
        })() +
      '</div>' +
      '<div class="upload-box" style="margin-bottom:14px">' +
        '<strong>رفع نسخة احتياطية (.bak / .zip)</strong>' +
        'تُفحص النسخة قبل استبدال اليومية فقط، بدون المساس بالنسخة الأساسية.' +
        '<input type="file" id="cleanBakInput" accept="*/*">' +
      '</div>' +
      '<div class="sec-head"><h2>التنبيهات الرقابية (' + alerts.length + ')</h2></div>' +
      (alerts.length ? '<div class="list">' + alerts.map(function (a) {
        var t = a.bucket && a.bucket.key === 'urgent' ? '<span class="tag tag-bad">عاجل</span>' : (a.bucket && a.bucket.key === 'review' ? '<span class="tag tag-warn">مراجعة</span>' : '<span class="tag tag-mute">معلوماتي</span>');
        return '<div class="item-row"><div class="item-main"><div class="item-title">' + esc(a.title) + ' ' + t + '</div><div class="item-sub" style="white-space:normal">' + esc(a.summary || '') + '</div></div></div>';
      }).join('') + '</div>' : '<div class="empty">' + (s.has ? 'لا توجد تنبيهات نشطة.' : 'بانتظار تحميل النسخة النشطة.') + '</div>');

    var inp = $('cleanBakInput');
    if (inp) inp.onchange = function () {
      if (inp.files && inp.files[0]) window.dispatchEvent(new CustomEvent('hsbi-ui-file-selected', { detail: { file: inp.files[0] } }));
    };
  }

  /* شريط النسخة: الاسم لوحده مش دليل — بنقراه من البيانات المحمّلة نفسها
     (يوم البيانات + عدد العملاء + عدد الفواتير)، ولو اسم الملف مش مطابق لليوم بنحذّر. */
  function verLine(s) {
    /* مصدر واحد للجلسة: الشريط يقرأ نفس الكائن اللي كل الشاشات بتقرأ منه. */
    var live = null;
    try { live = window.HSBI_GET_DATA ? window.HSBI_GET_DATA() : null; } catch (e) { live = null; }
    if (live && live.meta) s = { meta: live.meta, customers: live.customers, invoices: (live.allInvoices || live.invoices || []).concat(live.futureInvoices || []) };
    var src = String((s.meta && s.meta.source) || 'نسخة نشطة');
    var day = String((s.meta && (s.meta.day || s.meta.period_to)) || '').slice(0, 10);
    if (!day) { var m = src.match(/(\d{4}-\d{2}-\d{2})/); if (m) day = m[1]; }
    var cust = (s.customers || []).length;
    /* عدّاد الفواتير = فواتير حقيقية بس: بدون صفوف «رصيد سابق» و«سداد نقدي»،
       ومرتجعات البيع مستندات لوحدها (مش فاتورة بيع). نفس تعريف شاشة التشخيص. */
    var inv = null;
    /* v238: رقم واحد للمستندات في المنصة كلها — نفس اللي شاشة التشخيص ورسالة النجاح بتقوله.
       العدّاد القديم كان بيسيب مرتجع البيع (36) والسداد النقدي (1,580) بره، فكان بيطلع 8,304. */
    try { if (window.HSX && window.HSX._realInvoices) inv = window.HSX._realInvoices().total; } catch (e0) { inv = null; }
    if (inv == null || isNaN(inv)) {
      inv = (s.invoices || []).filter(function (v) {
        if (!v) return false;
        if (v.is_opening_row) return false;
        var st = String(v.statement || '') + ' ' + String(v.type_label || '');
        if (/رصيد سابق|رصيد افتتاحي/.test(st)) return false;
        return true;
      }).length;
    }
    var bits = [src];
    if (day) bits.push('يوم البيانات ' + day);
    bits.push(cust.toLocaleString('en-US') + ' عميل');
    bits.push(inv.toLocaleString('en-US') + ' مستند');
    var line = bits.join(' · ');
    var inName = (src.match(/(\d{4}-\d{2}-\d{2})/) || [])[1];
    if (inName && day && inName !== day) line = '⚠️ اسم الملف (' + inName + ') مش مطابق ليوم البيانات (' + day + ') — ' + line;
    return line;
  }
  /* v341: أول حساب في الصفحة كان بيوقف الشاشة كلها لحد ما يخلص. بنرسم فورًا
     من آخر نسخة محفوظة (أرقام معروفة آخر مرة)، ولو مفيش نسخة بنكتب «بيجهز…»،
     والحساب الكامل بيتنفذ بعد أول رسم. التصميم زي ما هو — نفس الكروت. */
  /* v455 (R4): علامة «من الباك» — الرقم من النسخة مش من ملف حساباتي. */
  function srcB(kind) {
    try { return (window.HSX && window.HSX._srcBadge) ? window.HSX._srcBadge(kind) : ''; } catch (e) { return ''; }
  }
  /* v468: بوابة البيانات الناقصة — مفيش أي رقم مجمّع بيتعرض لو مصدر أساسي
     معلن عنه وما وصلش. بدلها رسالة واحدة + زرار إصلاح. */
  var SRC_NAMES = { bak: 'النسخة (الباك)', sales: 'ملف المبيعات', pay: 'ملف الدفعات', debts: 'ملف المديونات', stock: 'ملف المخزون' };
  /* v795 (طلب 1/1): سبب لكل مصدر — سطر قصير بالعربي، عشان المالك يعرف يعمل إيه. */
  function missingReasons(list) {
    try {
      var rep = (window.HSX && window.HSX._missingReport) ? (window.HSX._missingReport() || []) : [];
      if (!rep.length) return '';
      var want = {};
      (list || []).forEach(function (k) { want[k] = 1; });
      var rows = rep.filter(function (x) { return want[x.id] || true; }).map(function (x) {
        return '<div style="font-size:12.5px;line-height:1.8">• <b>' + esc(x.name) + '</b>: ' + esc(x.reason) + '</div>';
      });
      return rows.length ? ('<div style="margin-top:6px">' + rows.join('') + '</div>') : '';
    } catch (e) { return ''; }
  }
  function missingBanner(list, withButton) {
    var names = (list || []).map(function (k) { return SRC_NAMES[k] || k; }).join(' · ');
    return '<div class="note note-warn" id="hsxMissingBanner" style="white-space:normal;margin:10px 0">' +
      '<b>البيانات ناقصة — الأرقام متوقفة.</b><br>' +
      'مصادر معلن عنها وما وصلتش على الجهاز: <b>' + esc(names) + '</b>.<br>' +
      missingReasons(list) +
      'الأرقام المجمّعة مش هتتعرض لحد ما النسخة تكتمل.' +
      (withButton ? '<div style="margin-top:8px"><button type="button" class="chip" id="hsxRepairBtn">إعادة تنزيل النسخة</button></div>' +
        '<div id="hsxRepairMsg" role="status" aria-live="polite" style="margin-top:8px;font-size:12.5px;white-space:normal" hidden></div>' : '') +
      '</div>';
  }
  function renderHomeIncomplete(el, list) {
    if (!el) return;
    el.innerHTML = missingBanner(list, true);
    wireRepair();
  }
  try { window.__hsxHomeIncomplete = renderHomeIncomplete; } catch (eX) { }
  /* v472: الإصلاح بقى بينتظر التنزيل فعلاً (وعد من _snapRepair) — قبل كده كان
     فيه reload بعد 1500 مللي بيقطع التنزيل ويسيب الجهاز فاضي للأبد.
     ولو فشل، المستخدم بيشوف السبب والزرار يرجع شغال. */
  /* v491 (بلاغ المراجع): مستمع التقدّم بيتسجّل مرة واحدة هنا بره onclick — قبل كده
     كان بيتضاف جوه الضغطة فيتراكم. الوجهة بتتغيّر عن طريق __repairProgSink. */
  var __repairProgSink = null;
  try {
    window.addEventListener('hsx-boot-progress', function (e) {
      try { if (__repairProgSink) __repairProgSink(e); } catch (x) { }
    });
  } catch (eRPS) { }
  function wireRepair() {
    try {
      var b = document.getElementById('hsxRepairBtn');
      if (!b) return;
      b.onclick = function () {
        if (b.getAttribute('data-busy') === '1') return;
        var ok = true;
        try { ok = window.confirm('هنمسح النسخة المحلية الناقصة وننزّل نسخة جديدة من السحابة. نكمل؟'); } catch (e) { ok = true; }
        if (!ok) return;
        var msg = document.getElementById('hsxRepairMsg');
        var say = function (t, bad) {
          try { if (!msg) return; msg.textContent = t; msg.hidden = false; msg.style.color = bad ? '#f87171' : ''; } catch (eM) { }
        };
        b.setAttribute('data-busy', '1'); b.disabled = true; b.textContent = 'بينزّل…';
        say('بينزّل النسخة من السحابة… استنى لحد ما تخلص (مش هتعيد التحميل قبل كده).', false);
        var done = false, timer = null;
        var onProg = function (e) {
          try {
            if (done) return;
            var d = e && e.detail;
            if (d && d.pct != null) say('بينزّل النسخة… ' + Math.round(d.pct) + '%' + (d.label ? ' — ' + d.label : ''), false);
          } catch (eP) { }
        };
        var cleanup = function () {
          done = true;
          try { if (timer) clearTimeout(timer); } catch (eT) { }
          try { __repairProgSink = null; } catch (eR2) { }
        };
        var reason = function (eX) {
          var t = String((eX && (eX.code || eX.message)) || eX || '');
          if (/permission|unauthenticated|\bauth\b|دخول|تسجيل/i.test(t)) return 'الجلسة انتهت أو مش مسموح — سجّل خروج ودخول تاني وجرّب.';
          if (/quota|resource-exhausted|429/i.test(t)) return 'كوتة Firebase خلصت — استنى لحد ما تتجدد.';
          if (/network|offline|fetch|timeout|unavailable|فشل الاتصال/i.test(t)) return 'الشبكة مش مستقرة — جرّب على نت تاني.';
          return t ? ('السبب: ' + t) : 'السبب مش معروف.';
        };
        var fail = function (eX) {
          if (done) return;
          cleanup();
          say('التنزيل فشل — ' + reason(eX) + ' اضغط «إعادة تنزيل النسخة» تاني.', true);
          b.removeAttribute('data-busy'); b.disabled = false; b.textContent = 'إعادة تنزيل النسخة';
        };
        __repairProgSink = onProg;
        /* مهلة قصوى: لو عدّت، رسالة فشل — مش تعليق. */
        /* v491: المهلة بتطمّن بس — التنزيل مابيتلغيش والزرار مابيرجعش شغال لحد ما
           العملية تخلص فعلاً. قبل كده الزرار كان يرجع والتنزيل لسه ماشي، فالضغطة
           التانية كانت تفتح تنزيل تاني بالتوازي. */
        timer = setTimeout(function () {
          if (done) return;
          say('التنزيل لسه شغال وبياخد وقت أطول من المتوقع (دقيقتين) — استنى شوية كمان. لو واقف خالص، حدّث الصفحة.', true);
        }, 120000);
        var p = null;
        try { p = (window.HSX && window.HSX._snapRepair) ? window.HSX._snapRepair() : null; } catch (e2) { p = null; }
        if (!p || typeof p.then !== 'function') {
          cleanup();
          say('مش قادر أبدأ التنزيل — اضغط تحديث الصفحة وجرّب.', true);
          b.removeAttribute('data-busy'); b.disabled = false; b.textContent = 'إعادة تنزيل النسخة';
          return;
        }
        var poll = setInterval(function () {
          if (done) { clearInterval(poll); return; }
          try {
            var missNow = (window.HSX && window.HSX._missingSrc) ? window.HSX._missingSrc() : null;
            var tot = (window.HSX && window.HSX._totals) ? window.HSX._totals() : null;
            if (missNow && missNow.length === 0 && tot) {
              clearInterval(poll); cleanup();
              say('خلص التنزيل — بنعيد تحميل الصفحة.', false);
              setTimeout(function () { try { location.reload(); } catch (e4) { } }, 800);
            }
          } catch (eP) { }
        }, 800);
        var _cleanup0 = cleanup;
        cleanup = function () { try { clearInterval(poll); } catch (eC) { } _cleanup0(); };
        p.then(function () {
          if (done) return;
          cleanup();
          say('خلص التنزيل — بنعيد تحميل الصفحة.', false);
          setTimeout(function () { try { location.reload(); } catch (e3) { } }, 800);
        }, fail);
      };
    } catch (e) { }
  }
  /* v491: بعد أول رسم كامل بنحفظ أرقام الكارت (5 أرقام) للفتحة الجاية. */
  function __saveHero(t) {
    try { if (window.HSX && window.HSX._heroSave) window.HSX._heroSave(t || {}); } catch (e) { }
  }
  function firstPaintBusy(el, totals) {
    if (!el) return;
    try { if (totals) noteHeroShown('busy', totals.salesTotal, totals.receiptsTotal, (totals.custTotals ? totals.custTotals.closing : null)); } catch (eN1) { }
    try { if (totals) __saveHero({ sales: totals.salesTotal, collections: totals.receiptsTotal, net: (totals.custTotals ? totals.custTotals.closing : null) }); } catch (eH1) { }
    var mny = function (v) { return (v == null || !isFinite(Number(v))) ? 'بيجهز…' : Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
    var t = totals || null;
    var custT = (t && t.custTotals) ? mny(t.custTotals.closing) : 'بيجهز…';
    el.innerHTML = '<div class="hero-stat">' +
      '<div class="hero-label">إجمالي المبيعات بعد الخصم' + srcB('sales') + '</div>' +
      '<div class="hero-value">' + (t ? mny(t.salesTotal) : 'بيجهز…') + '</div>' +
      '<div class="hero-row">' +
        '<div class="hero-sub"><span>إجمالي التحصيلات' + srcB('pay') + '</span><b>' + (t ? mny(t.receiptsTotal) : 'بيجهز…') + '</b></div>' +
        '<div class="hero-sub"><span>صافي المديونيات' + srcB('debts') + '</span><b>' + custT + '</b></div>' +
      '</div>' +
    '</div>' +
    '<div class="note" style="text-align:center" id="hsxBootLine">' +
      (t ? 'دي أرقام آخر نسخة محفوظة على الجهاز — بيتم تحديثها دلوقتي…' : 'بيجهز… أول حساب على الجهاز ده بياخد لحظة.') +
    '</div>' +
    /* v628 (طلب المالك 31/12: «الفتحة تبان فورًا»): الكروت كانت بتظهر بعد الحساب
       الكامل (computeOnce + المديونيات) — الشاشة كانت تفضل نصها فاضي. دلوقتي
       الكروت بترسم بهيكلها هنا فورًا بنفس التصميم ونفس الأماكن ونفس الأسماء،
       والأرقام (عدد العملاء/الموردين) بتتحقن بعدين مع الرسم الكامل. مفيش أي رقم
       مخترع: اللي مش معروف بيكتب نص وصفي مش صفر. */
    '<div class="quick-grid">' +
      '<button type="button" class="quick-btn" data-go="sales"><strong>المبيعات والعملاء</strong><span>بحث وكشوف حساب</span></button>' +
      '<button type="button" class="quick-btn" data-go="purchases"><strong>المشتريات والموردون</strong><span>بحث وكشوف حساب</span></button>' +
      '<button type="button" class="quick-btn" data-go="prices"><strong>قائمة الأسعار</strong><span>شراء / بيع وبحث فوري</span></button>' +
      '<button type="button" class="quick-btn" data-go="inventory"><strong>المخازن</strong><span>الأصناف والحركة</span></button>' +
    '</div>';
  }
  /* v342: نسبة التقدم جاية من مراحل الإقلاع الحقيقية (فك النسخة → تركيب البيانات
     → الحساب) — مش تقدير. بتتكتب في سطر واحد تحت الكارت. */
  try {
    window.addEventListener('hsx-boot-progress', function (e) {
      var line = document.getElementById('hsxBootLine');
      if (!line) return;
      var d = (e && e.detail) || {};
      var pct = Number(d.pct);
      var label = String(d.label || '');
      if (!isFinite(pct) || pct >= 100) { line.textContent = 'خلص التجهيز — بنعرض الأرقام…'; return; }
      line.textContent = 'بيجهز… ' + Math.round(pct) + '%' + (label ? ' · ' + label : '');
    });
  } catch (eBP) { }

  function scheduleFirstFull() {
    if (window.__hsxFullQueued) return;
    window.__hsxFullQueued = true;
    var run = function () {
      window.__hsxFullQueued = false;
      window.__hsxFirstFullDone = true;
      try { render(); } catch (e) { console.error('first full render', e); }
    };
    if (window.requestIdleCallback) { try { window.requestIdleCallback(run, { timeout: 400 }); return; } catch (eI) { } }
    setTimeout(run, 16);
  }

  /* v383: تحديث شريط النسخة الجانبي — بينادى من الرسم وعند أي إشارة بيانات. */
  try {
    ['hsbi-local-data', 'hsbi-refresh', 'hsbi-core-ready'].forEach(function (ev) {
      window.addEventListener(ev, function () { try { updateSideMeta(null); } catch (e) { } });
    });
    /* v619 (بلاغ الحي 31/12): الأحداث مش مضمونة توصل (بتتنشر قبل ما المستمع
       يتعرّف، أو مش بتتنشر خالص). شبكة أمان: أول ما البيانات الحيّة تبقى موجودة
       بنعيد الرسم — استطلاع خفيف 10 مرات في أول 15 ثانية، وبعد كده عند التنقّل. */
    var __smTries = 0;
    var __smPoll = setInterval(function () {
      __smTries++;
      var live = null;
      try { live = (window.HSBI_GET_DATA ? window.HSBI_GET_DATA() : null); } catch (e) { live = null; }
      if (live && live.meta) {
        try { updateSideMeta(null); } catch (e2) { }
        clearInterval(__smPoll);
        return;
      }
      if (__smTries >= 10) clearInterval(__smPoll);
    }, 1500);
  } catch (eEv) { }
  function updateSideMeta(s) {
    var sm = $('sideMeta');
    if (!sm) return;
    /* v390: من غير snap() — snap() بتبني ملخص كامل على 10,559 فاتورة. بنقرا
       الحقول الرخيصة من البيانات نفسها (أطوال المصفوفات وmeta). */
    var __live0 = null;
    try { __live0 = (window.HSBI_GET_DATA ? window.HSBI_GET_DATA() : null); } catch (eL0) { __live0 = null; }
    if (__live0 && __live0.meta) {
      var __m = __live0.meta || {};
      var __file = String(__m.filename || __m.source || 'نسخة نشطة');
      var __day = String(__m.day || __m.period_to || '').slice(0, 10);
      var __cust = (__live0.customers || []).length;
      var __docs = (__live0.invoices || []).length + (__live0.payments || []).length;
      sm.innerHTML = '<span class="dot dot-ok"></span><span>' + esc(__file + (__day ? ' · يوم البيانات ' + __day : '') + (__cust ? ' · ' + __cust + ' عميل' : '') + (__docs ? ' · ' + __docs.toLocaleString('en-US') + ' مستند' : '')) + '</span>';
      return;
    }
    /* v618 (بلاغ الحي 31/12): الرقم كان بيترسم مرة واحدة على سناب ناقص (8,581)
       وبيفضل غلط بعد ما البيانات الكاملة توصل (8,592). ممنوع نرسم رقم من سناب
       ناقص — بنقول «بيتحمّل» لحد ما البيانات الحيّة توصل، وبنعيد الرسم على كل
       إشارة بيانات. */
    try {
      var __liveNow = (window.HSBI_GET_DATA ? window.HSBI_GET_DATA() : null);
      if (!__liveNow || !__liveNow.meta) {
        sm.innerHTML = '<span class="dot"></span><span>بيتحمّل البيانات…</span>';
        return;
      }
    } catch (eLiveNow) { }
    s = s || snap();
    var live = null;
    try { live = (window.HSBI_GET_DATA ? window.HSBI_GET_DATA() : null); } catch (eLv) { live = null; }
    var hasData = !!s.has || !!(live && live.meta);
    /* v394: بيانات محمّلة فعلًا في الذاكرة = مش «بانتظار النسخة» حتى لو snap() لسه فاضي. */
    if (!hasData && live) { try { hasData = !!((live.invoices || []).length || (live.customers || []).length); } catch (eH2) { } }
    var __dlBusy = false;
    try { __dlBusy = !!(window.__hsxSnapBusy || window.__hsxBootBusy); } catch (eDb) { }
    var verTxt = '';
    if (hasData) { try { verTxt = verLine(s) || ''; } catch (eVl) { verTxt = ''; } }
    /* v394: «بانتظار النسخة» كانت بتقعد 11–20 ثانية والتنزيل شغال — بقت تقول إنه بينزّل. */
    /* v399 — نص التنزيل الحقيقي (جزء X من Y + النسبة) بدل كلمة عامة. */
    var __dlTxt = '';
    try { __dlTxt = String(window.__hsxDlText || ''); } catch (eDl) { __dlTxt = ''; }
    var __sideLabel = hasData ? (verTxt || 'نسخة نشطة') : (__dlBusy ? (__dlTxt || 'بينزّل بيانات السحابة…') : 'بانتظار النسخة');
    sm.innerHTML = '<span class="dot ' + (hasData ? 'dot-ok' : 'dot-idle') + '"></span><span>' + esc(__sideLabel) + '</span>';
  }

  function render() {
    /* v199: قبل ما الجلسة تتأكد مفيش رسم ولا أرقام في الصفحة. */
    if (window.__HSX_LOCKED) {
      try { var __vs = document.querySelectorAll('[id^="view-"]'); for (var __i = 0; __i < __vs.length; __i++) __vs[__i].innerHTML = ''; } catch (eL) {}
      return;
    }
    /* v341: أول رسم في الجلسة — الهيكل فورًا، والحساب الكامل بعده. */
    if (!__snapCache.val && !window.__hsxFirstFullDone && state.view === 'home') {
      var __el0 = $('view-home');
      if (__el0) {
        var __ct = null;
        try { __ct = (window.HSX_SHELL && window.HSX_SHELL._cache && window.HSX_SHELL._cache.totals) || null; } catch (eCT) { }
        /* v455: نفس مصدر أول شاشة بتاع renderHome — ملخص الـmanifest لو الكاش فاضي. */
        if (!__ct) { try { __ct = (window.HSX && window.HSX._firstTotals) ? window.HSX._firstTotals() : null; } catch (eFT0) { } }
        firstPaintBusy(__el0, __ct);
        scheduleFirstFull();
        return;
      }
    }
    try { if (window.HSX && window.HSX._mark) window.HSX._mark('boot:render-start'); } catch (eM0) { }
    var s = snap();
    try { if (window.HSX && window.HSX._mark) window.HSX._mark('boot:snap-done'); } catch (eM1) { }
    var r = getRole();
    var rp = $('rolePill');
    if (rp) {
      var __roleLabels = { owner: 'مالك', manager: 'مدير', rep: 'مندوب', local: 'عرض محلي' };
      var __roleLabel = __roleLabels[r] || '';
      rp.textContent = __roleLabel;
      rp.hidden = !__roleLabel;
      rp.setAttribute('aria-hidden', __roleLabel ? 'false' : 'true');
    }
    var sm = $('sideMeta');
    /* v383: «بانتظار النسخة» كانت بتفضل ثابتة حتى بعد وصول البيانات، لأن الشرط
       كان على snap() بس. دلوقتي بنعتبر البيانات موجودة لو أي مصدر حيّ عنده meta. */
    updateSideMeta(s);

    /* v468: أي شاشة فيها بيانات ناقصة — رسالة واضحة فوق، ومفيش أرقام من جزء ناقص. */
    var __miss = [];
    try { __miss = (window.HSX && window.HSX._missingSrc) ? window.HSX._missingSrc() : []; } catch (eMiss) { __miss = []; }
    try { if (window.HSX && window.HSX._traceMark) window.HSX._traceMark('busy:next', Date.now()); } catch (eBN0) { }
    if (state.view === 'home') { if (__miss.length) renderHomeIncomplete($('view-home'), __miss); else renderHome(s); }
    else if (state.view === 'sales') renderSales(s);
    else if (state.view === 'purchases') renderPurchases(s);
    else if (state.view === 'prices') renderPrices(s);
    else if (state.view === 'inventory') renderInventory(s);
    else if (state.view === 'profit') renderProfit(s);
    else if (state.view === 'control') renderControl(s);
    else if (state.view === 'followup') { try { window.HSX_FOLLOWUP && window.HSX_FOLLOWUP.render(); } catch (e) { console.error('followup', e); } }
    try { if (window.HSX && window.HSX._traceMark) window.HSX._traceMark('busy:next2', Date.now()); } catch (eBN1) { }
    try { if (window.HSX && window.HSX._traceMark) window.HSX._traceMark('busy:next3', Date.now()); } catch (eBN2) { }
    if (__miss.length) {
      try {
        var __v = document.querySelector('.view.active') || $('view-' + state.view);
        if (__v && !document.getElementById('hsxMissingBanner')) {
          var __d = document.createElement('div');
          __d.innerHTML = missingBanner(__miss, true);
          __v.insertBefore(__d.firstChild, __v.firstChild);
          wireRepair();
        }
      } catch (eB) { }
    }
    try { if (window.HSX && window.HSX._traceMark) window.HSX._traceMark('busy:next4', Date.now()); } catch (eBN3) { }
    /* v751 (تقسيم كبير — طلب صاحب المنصة): الرجوع هنا فورًا، مفيش أي تسجيل «جاهزة»
       ومفيش أي شغل بعد الرسم. لو التاب رد يبقى التعليق كان في الـDOM، ولو علّق يبقى بعده. */
    try { if (window.HSX && window.HSX._traceMark) window.HSX._traceMark('render:cut', Date.now()); } catch (eRC) { }
    var __renderCut = true;
    if (__renderCut) return;
    /* v340: بعد أي رسم كامل، الشاشة دي بتسجّل كجاهزة لهذه النسخة من البيانات. */
    var __uiKey2 = '';
    try { __uiKey2 = (window.__hsxUiKey ? window.__hsxUiKey() : ''); } catch (eUk2) { __uiKey2 = ''; }
    __viewCache[state.view] = { epoch: __renderEpoch, uiKey: __uiKey2 };
  }

  /* v374: عامل البيانات (data-worker.js) — بيقرا الملخص المحفوظ في IndexedDB
     (crm-v2) ويبعته قبل أي انتظار للسحابة، فالشاشة بترسم من الجهاز فورًا.
     مفيش أي تغيير في شكل الشاشات: بنملأ نفس الكاش اللي أول رسم بيقرا منه. */
  /* v490 (ملاحظة المراجعة): الكاش كان بيرسم التحصيل من payments والمديونية من
     balances، والشاشة بترسمهم من paidInvoices و net — رقمين لنفس الحاجة.
     المصدر بقى واحد: نفس اللي الشاشة بتستخدمه، والقديم بس لو الجديد مش موجود. */
  /* v491: ترتيب تواريخ صريح — String() كان بيصح على ISO بس، وأي تاريخ بصيغة
     يوم/شهر/سنة كان بيترتب غلط. */
  function __dateKey(v) {
    var s = String(v || '').trim();
    if (!s) return '';
    var m = s.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/);
    if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
    var m2 = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
    if (m2) return m2[3] + '-' + ('0' + m2[2]).slice(-2) + '-' + ('0' + m2[1]).slice(-2);
    return s;
  }
  function __numOrNull(v) { if (v == null || String(v).trim() === '') return null; var n = Number(v); return isFinite(n) ? n : null; }
  function viewToTotals(v) {
    var t = (v && v.totals) || {};
    return {
      salesTotal: t.sales,
      receiptsTotal: (t.collections != null ? t.collections : (t.paidInvoices != null ? t.paidInvoices : t.payments)),
      custTotals: { closing: (t.net != null ? t.net : t.balances) },
      suppliersDue: t.suppliersDue
    };
  }
  /* بصمة البيانات الحالية (نفس اللي الملخص المحفوظ بيتحقق بيها). */
  function dataSigNow() {
    try {
      var m = JSON.parse(window.localStorage.getItem('hsx.snap.meta.v1') || 'null');
      var mm = (m && m.m) || null;
      return String((mm && (mm.sha256 || mm.uploadId)) || '');
    } catch (e) { return ''; }
  }
  /* v490: بذر الملخص الجاهز اللي جه من المانيفست (اتحسب على جهاز المدير وقت الرفع). */
  /* v491 (بلاغ المراجع): البذر بقى بيبعت expectSig مع الرسالة (الـworker بقى يقارن
     بيها)، وبيقيس النتيجة — لو الـworker رفض بيرجّع فشل وميطبعش السبب في الكونسول بس. */
  window.__hsxSeedState = { ok: null, why: '', reqId: null };
  window.__hsxSeedView = function (view) {
    try {
      var w = window.__hsxDataWorker;
      if (!w || !view) return false;
      var sig = String(view.dataSig || dataSigNow() || '');
      if (!sig) { window.__hsxSeedState = { ok: false, why: 'no-sig', reqId: null }; return false; }
      var reqId = 'sv' + Date.now().toString(36);
      window.__hsxSeedState = { ok: null, why: '', reqId: reqId };
      w.postMessage({ type: 'setview', view: view, expectSig: sig, reqId: reqId });
      try { if (window.HSX && window.HSX._traceMark) window.HSX._traceMark('lt:worker-post', Date.now()); } catch (eTMx) { }
      return true;
    } catch (e) { return false; }
  };
  function startDataWorker() {
    try {
      if (!window.Worker || !window.HSX_STORE) return null;
      /* v491: رقم النسخة في رابط الـworker — عشان importScripts يجيب نفس calc.js */
      var __v = '';
      try { __v = String((window.HSX && window.HSX._version) || ''); } catch (eV) { }
      var w = new Worker('./data-worker.js' + (__v ? ('?v=' + encodeURIComponent(__v)) : ''));
      try { if (window.HSX && window.HSX._traceMark) window.HSX._traceMark('lt:worker-new', Date.now()); } catch (eTMx) { }
      w.onmessage = function (ev) {
        var m = (ev && ev.data) || {};
        try { if (window.HSX && window.HSX._traceMark) window.HSX._traceMark('worker:msg', Date.now()); } catch (eWM) { }
        if (m.type === 'viewskip') {
          try { window.__hsxSeedState = { ok: false, why: String(m.why || 'invalid'), reqId: m.reqId || null }; } catch (eSk) { }
          try { console.warn('[HSX-SEED] الـworker رفض الملخص — ' + String(m.why || '')); } catch (eSw) { }
          return;
        }
        if (m.type === 'view' && m.view) {
          try { window.__hsxSeedState = { ok: true, why: '', reqId: (window.__hsxSeedState || {}).reqId || null }; } catch (eOk) { }
          window.__hsxCachedView = m.view;
          try {
            var c = (window.HSX_SHELL && window.HSX_SHELL._cache) || null;
            if (c && !c.totals) { c.totals = viewToTotals(m.view); c.dataDate = m.view.savedAt ? new Date(m.view.savedAt).toISOString().slice(0, 10) : ''; }
          } catch (eC) { }
          try { window.dispatchEvent(new CustomEvent('hsx-cached-view', { detail: m.view })); } catch (eD) { }
        }
      };
      w.onerror = function () { };
      w.postMessage({ type: 'boot', dataSig: dataSigNow() });
      return w;
    } catch (e) { return null; }
  }
  /* حفظ الملخص بعد أي حساب كامل — عشان الفتحة الجاية ترسم من الجهاز. */
  function saveViewToWorker(totals) {
    try {
      var w = window.__hsxDataWorker;
      if (!w || !window.HSX_CALC) return;
      var d = null;
      /* v471: D() محبوسة جوه hsx7، فـtypeof D هنا دايمًا 'undefined' —
         يعني الملخص ماكانش بيتحفظ من هنا خالص. بنقرا نفس المصدر اللي D بتقراه. */
      try { d = (typeof window.D === 'function') ? window.D() : ((typeof window.HSBI_GET_DATA === 'function') ? window.HSBI_GET_DATA() : null); } catch (eD0) { d = null; }
      var custs = (d && Array.isArray(d.customers)) ? d.customers : [];
      /* v374: ممنوع نحفظ ملخص من بيانات فاضية — ده بيمسح الملخص الحقيقي المحفوظ. */
      if (!custs.length) return;
      var __t = totals || {};
      var __ct = null;
      try { __ct = (window.HSX && window.HSX._custTotals) ? window.HSX._custTotals() : null; } catch (eCT) { }
      var __paid = (__t.paidInvoices != null) ? __t.paidInvoices : __t.payments;
      var __net = (__t.net != null) ? __t.net : (__ct && __ct.net != null ? __ct.net : __t.balances);
      w.postMessage({
        type: 'calc',
        data: {
          dataSig: dataSigNow(),
          customers: custs.map(function (c) { return { code: c.code, name: c.name, balance: c.balance }; }),
          totals: { sales: __t.sales, payments: __t.payments, paidInvoices: __paid, balances: __t.balances, net: __net, suppliersDue: __t.suppliersDue }
        }
      });
    } catch (e) { }
  }

  function init() {
    try { if (window.HSX && window.HSX._traceMark) window.HSX._traceMark('init:enter', Date.now()); } catch (eTMx) { }
    /* v199: مفيش بناء شاشات قبل تأكيد الجلسة — نستنى إشارة الفتح. */
    if (window.__HSX_LOCKED) {
      try { window.addEventListener('hsx-unlock', function () { try { init(); } catch (e) {} }, { once: true }); } catch (eL) {}
      return;
    }
    renderNav();
    try { if (window.HSX && window.HSX._traceMark) window.HSX._traceMark('lt:g-done', Date.now()); } catch (eTMx) { }
    render();
    try { if (window.HSX && window.HSX._traceMark) window.HSX._traceMark('lt:at-done', Date.now()); } catch (eTMx) { }
    /* v479: الشريط بيقول تاريخ البيانات الفعلي (مش تاريخ اليوم) — طلب المالك. */
    /* v484: يوم البيانات من HSX._dataDay() (الباك/الميتا) — وممنوع «آخر تحديث»
       أو تاريخ اليوم كبديل. لو مش معروف: «غير معروف» صريح. */
    var paintOfflineBar = function () {
      try {
        var b = $('offlineBar'); if (!b) return;
        var day = '';
        /* v540 (eslint no-undef): HSX ممكن يكون لسه مش متعرّف — بنقراه من window بس. */
        try { var __H = window.HSX; if (__H && __H._dataDay) day = String(__H._dataDay() || ''); } catch (e0) { }
        var sp = document.getElementById('offlineDay');
        if (sp) sp.textContent = day || 'تاريخ البيانات غير معروف';
        b.hidden = navigator.onLine;
      } catch (e) { }
    };
    var off = paintOfflineBar;
    try { window.__hsxPaintOffline = paintOfflineBar; } catch (ePO) { }
    try {
      ['offline', 'online', 'hsbi-local-data', 'hsbi-refresh', 'hsbi-core-ready'].forEach(function (ev) {
        window.addEventListener(ev, function () { setTimeout(paintOfflineBar, 60); });
      });
    } catch (eEV) { }
    try { if (window.HSX && window.HSX._traceMark) window.HSX._traceMark('lt:listeners', Date.now()); } catch (eTMx) { }
    off(); window.addEventListener('online', off); window.addEventListener('offline', off);
    var refreshAll = function () {
      try { if (window.HSX && window.HSX._traceMark) window.HSX._traceMark('refresh:enter', Date.now()); } catch (eTMx) { }
      invalidateViews();
      if (window.HSAI_ENGINE && typeof window.HSAI_ENGINE.invalidate === 'function') window.HSAI_ENGINE.invalidate();
      var active = document.querySelector('.view.active');
      if (active && window.HSX && typeof window.HSX._force === 'function' && typeof window.HSX._refreshCurrent === 'function') {
        var viewId = active.id, token = (window.__hsxRefreshToken || 0) + 1;
        window.__hsxRefreshToken = token;
        active.innerHTML = '<div role="status" aria-live="polite" style="margin:12px 0;padding:24px 14px;text-align:center;border-radius:12px;background:var(--hsx-card,#111a2b);color:inherit;font-weight:700">بيحدّث البيانات…</div>';
        var finishRefresh = function () {
          try { if (window.HSX && window.HSX._traceMark) window.HSX._traceMark('refresh:raf', Date.now()); } catch (eTMx) { }
          if (window.__hsxRefreshToken !== token || !document.getElementById(viewId) || !document.getElementById(viewId).classList.contains('active')) return;
          try { if (window.HSX && window.HSX._traceMark) window.HSX._traceMark('refresh:force-start', Date.now()); } catch (eTMx) { }
          try { window.HSX._force(); } catch (e) { console.error('refresh compute', e); }
          try { if (window.HSX && window.HSX._traceMark) window.HSX._traceMark('refresh:force-done', Date.now()); } catch (eTMx) { }
          try { if (window.HSX && window.HSX._traceMark) window.HSX._traceMark('refresh:cur-start', Date.now()); } catch (eTMx) { }
          if (window.__hsxRefreshToken === token && document.getElementById(viewId).classList.contains('active')) window.HSX._refreshCurrent();
          try { if (window.HSX && window.HSX._traceMark) window.HSX._traceMark('refresh:cur-done', Date.now()); } catch (eTMx) { }
        };
        /* v756: rAF بيتوقف في التاب المخفي — شبكة أمان setTimeout كمان. */
        if (window.requestAnimationFrame) requestAnimationFrame(function () { requestAnimationFrame(finishRefresh); });
        setTimeout(finishRefresh, 120);
        return;
      }
      if (window.HSX && typeof window.HSX._refreshCurrent === 'function' && window.__hsxActiveView) {
        window.HSX._refreshCurrent();
        return;
      }
      if (active) active.innerHTML = '<div role="status" aria-live="polite" style="margin:12px 0;padding:24px 14px;text-align:center;border-radius:12px;background:var(--hsx-card,#111a2b);color:inherit;font-weight:700">بيحمّل…</div>';
      var finish = function () { render(); };
      if (window.requestAnimationFrame) requestAnimationFrame(function () { requestAnimationFrame(finish); });
      setTimeout(finish, 120);
    };
    if ($('btnRefresh')) $('btnRefresh').onclick = refreshAll;
    if ($('btnPrint')) $('btnPrint').onclick = function () { window.print(); };
    if ($('moreBackdrop')) $('moreBackdrop').onclick = closeMore;
    if ($('drawerBackdrop')) $('drawerBackdrop').onclick = closeDrawer;
    if ($('drawerClose')) $('drawerClose').onclick = closeDrawer;
    if (window.HSBI_LIVE && typeof window.HSBI_LIVE.on === 'function') window.HSBI_LIVE.on(refreshAll);
    /* v340: أي إشارة إن البيانات اتغيّرت بتلغي كاش الشاشات كلها. */
    ['hsbi-refresh', 'hsbi-core-ready', 'hsbi-local-data', 'hsx-unlock'].forEach(function (ev) {
      /* v390: تحديث شريط النسخة كان بيتنفّذ جوه نفس الحدث وبينادي snap()/verLine
         (حساب كامل) — فكان بيضيف ~1,000 مللي على كل تحميل بيانات. بقى مؤجّل
         بعد ما الحدث يخلص، فالتركيب ما بيتعطلش. */
      try { window.addEventListener(ev, function () { invalidateViews(); setTimeout(function () { try { updateSideMeta(); } catch (eSm) { } }, 80); }); } catch (eEv) { }
    });
    window.HSBI_UI = { go: go, refresh: refreshAll, openCustomer: openCustomer, openSupplier: openSupplier, openDrawer: openDrawer, closeDrawer: closeDrawer };
    try { if (window.HSX && window.HSX._traceMark) window.HSX._traceMark('lt:done', Date.now()); } catch (eTMx) { }
  }

  try { window.__hsxDataWorker = startDataWorker(); } catch (eW0) { }
  try { if (window.HSX && window.HSX._traceMark) window.HSX._traceMark('lt:persist-call', Date.now()); } catch (eTMx) { }
  try { if (window.HSX_STORE && window.HSX_STORE.persist) window.HSX_STORE.persist(); } catch (eP) { }
  try { if (window.HSX && window.HSX._traceMark) window.HSX._traceMark('lt:persist-done', Date.now()); } catch (eTMx) { }
  try { window.addEventListener('hsbi-core-ready', function () { try { if (window.HSX && window.HSX._traceMark) window.HSX._traceMark('core-ready:enter', Date.now()); } catch (eTMx) { } try { saveViewToWorker(window.HSX_SHELL && window.HSX_SHELL._totals ? window.HSX_SHELL._totals() : null); } catch (eS) { } try { if (window.HSX && window.HSX._traceMark) window.HSX._traceMark('core-ready:exit', Date.now()); } catch (eTMx) { } }); } catch (eL2) { }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
