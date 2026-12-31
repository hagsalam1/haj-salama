/* hsx-shell.js — v331: شل الإقلاع.
   نطاق منفصل تمامًا عن المحرك (hsx7): بيعرّف window.HSX فورًا، بيرسم الهيكل
   (التنقل + كارت الرئيسية من الكاش المحفوظ) أو شاشة الدخول، وبيسيب الباقي للمحرك.
   القاعدة: مفيش رقم شركة في الصفحة قبل التحقق — إلا الأرقام المجمعة من الكاش
   على جهاز سجّل دخول قبل كده (قرار المالك v305/v306). */
(function (root) {
  /* v609: نفس كشف التأطير — الشل بيشتغل حتى لو الملف اتحمّل لوحده. */
  try {
    if (root.self !== root.top) {
      try { root.top.location = root.self.location; }
      catch (eF) { try { document.documentElement.innerHTML = ''; } catch (eF2) { } }
      try { if (root.stop) root.stop(); } catch (eF3) { }
    }
  } catch (eF4) { }

  'use strict';
  var VERSION = 'v372';
  var NA = 'غير متاح';
  var T0 = (root.performance && root.performance.now) ? root.performance.now() : Date.now();
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function money(v) { if (v == null || !isFinite(Number(v))) return NA; return Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function count(v) { if (v == null || !isFinite(Number(v))) return NA; return Number(v).toLocaleString('en-US'); }

  /* ---------- الحالة المبكرة: أرقام الكاش ---------- */
  var CACHE = { totals: null, custTotals: null, dataDate: '', stockRows: null };
  var DB = 'hsx-src-v1', STORE = 'rows', SUM_ID = '__summary';

  function readSummary(cb) {
    try {
      var idb = root.indexedDB;
      if (!idb) return cb(null);
      var rq = idb.open(DB, 1);
      rq.onupgradeneeded = function () { try { rq.transaction.abort(); } catch (e) { } };
      rq.onerror = function () { cb(null); };
      rq.onsuccess = function () {
        var db = rq.result, out = null;
        try {
          if (!db.objectStoreNames.contains(STORE)) { db.close(); return cb(null); }
          var tx = db.transaction(STORE, 'readonly'), st = tx.objectStore(STORE);
          try { var q = st.get(SUM_ID); q.onsuccess = function () { out = q.result || null; }; } catch (e) { }
          tx.oncomplete = function () { try { db.close(); } catch (e) { } cb(out); };
          tx.onerror = function () { try { db.close(); } catch (e) { } cb(out); };
        } catch (e) { try { db.close(); } catch (e2) { } cb(null); }
      };
    } catch (e) { cb(null); }
  }
  function readState() {
    /* v471: المفتاح اللي hsx7 بيكتب بيه فعلاً هو 'hsx-src-v1' (SRC_KEY).
       'hsx.src.state.v1' مكانش بيتكتب أصلاً، فمخزون الشل كان دايمًا null. */
    try { return JSON.parse(root.localStorage.getItem('hsx-src-v1') || null); } catch (e) { return null; }
  }
  function applySummary(rec) {
    if (!rec) return false;
    var got = false;
    if (rec.totals) { CACHE.totals = rec.totals; got = true; }
    if (rec.custTotals) { CACHE.custTotals = rec.custTotals; got = true; }
    if (rec.dataDate) CACHE.dataDate = String(rec.dataDate);
    var st = readState();
    if (st && st.stock && st.stock.rows != null) CACHE.stockRows = Number(st.stock.rows) || 0;
    return got;
  }

  /* ---------- window.HSX المبكر ---------- */
  /* السطح اللي core.js وapp.js بينادوه قبل ما المحرك يوصل — كله آمن وبيرجع
     الكاش بدل ما يرمي. المحرك بيستبدل الكائن ده بالكامل أول ما يوصل. */
  var API = {
    _version: VERSION,
    _shell: true,
    _shellAt: 0,
    _totals: function () { return CACHE.totals || null; },
    _custTotals: function () { return CACHE.custTotals || null; },
    _custTotalsRaw: function () { return CACHE.custTotals || null; },
    _custTotalsClear: function () { },
    _force: function () { return null; },
    _refreshCurrent: function () { },
    _reload: function () { return false; },
    _srcGet: function () { return { rows: {} }; },
    _exclDocs: { list: function () { return []; }, save: function () { return false; }, has: function () { return false; } },
    _exclImpact: function () { return null; },
    _cutoff: { get: function () { return ''; }, set: function () { }, skip: function () { return false; } },
    _errLog: function () { return []; },
    say: function (t) { try { toast(String(t == null ? '' : t)); } catch (e) { } }
  };
  root.HSX = API;
  try { root.__hsxShellAt = Math.round(T0); } catch (e) { }

  function toast(msg) {
    try {
      var host = document.getElementById('hsxToastHost');
      if (!host) {
        host = document.createElement('div');
        host.id = 'hsxToastHost';
        host.setAttribute('style', 'position:fixed;bottom:76px;left:50%;transform:translateX(-50%);z-index:99999;display:flex;flex-direction:column;gap:8px;align-items:center;pointer-events:none');
        document.body.appendChild(host);
      }
      var d = document.createElement('div');
      d.textContent = msg;
      d.setAttribute('style', 'background:#16324f;color:#fff;padding:9px 16px;border-radius:10px;font-size:13px;font-family:Cairo,Arial,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.3);max-width:80vw;text-align:center');
      host.appendChild(d);
      setTimeout(function () { try { if (d.parentNode) d.parentNode.removeChild(d); } catch (e) { } }, 2800);
    } catch (e) { }
  }

  /* ---------- الهيكل ---------- */
  var ICONS = {
    home: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 10v10h14V10"/></svg>',
    sales: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    purchases: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>',
    prices: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41 13.42 20.58a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>',
    inventory: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21 16-9 5-9-5V8l9-5 9 5v8z"/><path d="M3.27 6.96 12 12.01l8.73-5.05"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>',
    more: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>'
  };
  var VIEWS = [
    { id: 'home', label: 'الرئيسية', short: 'الرئيسية' },
    { id: 'sales', label: 'المبيعات والعملاء', short: 'المبيعات' },
    { id: 'purchases', label: 'المشتريات والموردون', short: 'المشتريات' },
    { id: 'prices', label: 'قائمة الأسعار', short: 'الأسعار' },
    { id: 'inventory', label: 'المخازن والأصناف', short: 'المخازن' },
    { id: 'control', label: 'الرقابة والنسخ', short: 'الرقابة' },
    { id: 'followup', label: 'متابعة التحصيل', short: 'المتابعة' }
  ];
  var PRIMARY = ['home', 'inventory', 'sales', 'purchases'];

  function paintNav() {
    var side = $('sideNav');
    if (side && !side.children.length) {
      side.innerHTML = VIEWS.map(function (v, i) {
        return '<button type="button" class="snav-btn' + (i === 0 ? ' active' : '') + '" data-shell-go="' + v.id + '">' + (ICONS[v.id] || '') + '<span>' + esc(v.label) + '</span></button>';
      }).join('');
    }
    var bot = $('bottomNav');
    if (bot && !bot.children.length) {
      bot.innerHTML = PRIMARY.map(function (id) {
        var v = VIEWS.filter(function (x) { return x.id === id; })[0];
        return '<button type="button" class="bnav-btn' + (id === 'home' ? ' active' : '') + '" data-shell-go="' + id + '">' + (ICONS[id] || '') + '<span>' + esc(v ? v.short : id) + '</span></button>';
      }).join('') + '<button type="button" class="bnav-btn" id="shellMoreBtn">' + ICONS.more + '<span>المزيد</span></button>';
    }
    Array.prototype.forEach.call(document.querySelectorAll('[data-shell-go]'), function (b) {
      b.onclick = function () { shellGo(b.getAttribute('data-shell-go')); };
    });
    var mb = $('shellMoreBtn');
    if (mb) mb.onclick = function () { try { var s = $('moreSheet'), bd = $('moreBackdrop'); if (s) s.hidden = false; if (bd) bd.hidden = false; } catch (e) { } };
  }

  /* تنقّل الشل: بيحوّل الشاشة ويوري إن المحرك لسه بيجي — مفيش شاشة فاضية. */
  var curView = 'home';
  function shellGo(id) {
    if (root.HSX && !root.HSX._shell) { try { if (root.HSBI_UI && root.HSBI_UI.go) return root.HSBI_UI.go(id); } catch (e) { } }
    curView = id;
    Array.prototype.forEach.call(document.querySelectorAll('[data-shell-go]'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-shell-go') === id);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.view'), function (v) {
      v.classList.toggle('active', v.id === 'view-' + id);
    });
    var t = VIEWS.filter(function (x) { return x.id === id; })[0];
    if (t) { var pt = $('pageTitle'); if (pt) pt.textContent = t.label; }
    var el = $('view-' + id);
    if (el && !el.innerHTML) {
      el.innerHTML = '<div role="status" aria-live="polite" style="margin:12px 0;padding:24px 14px;text-align:center;border-radius:12px;background:var(--hsx-card,#111a2b);font-weight:700">الشاشة بتجهّز…</div>';
    }
  }

  /* كارت الرئيسية من الكاش: نفس تصميم الشاشة (hero-stat + quick-grid)، والمحرك
     بيستبدله بأول رسم حقيقي. مفيش أي أسماء عملاء هنا — أرقام مجمعة بس. */
  function paintHome() {
    var el = $('view-home');
    if (!el || el.innerHTML) return;
    var t = CACHE.totals || {}, ct = CACHE.custTotals || {};
    var salesN = t.salesN ? (count(t.salesN) + ' فاتورة') : 'إجمالي المبيعات';
    el.innerHTML =
      '<div data-shell-home="1">' +
      '<div class="hero-stat">' +
        '<div class="hero-label">إجمالي المبيعات قبل المرتجعات</div>' +
        '<div class="hero-value"><span class="num">' + esc(money(t.sales)) + '</span></div>' +
        '<div class="hero-row">' +
          '<div class="hero-sub"><span>التحصيل</span><b>' + esc(money(t.paidInvoices)) + '</b></div>' +
          '<div class="hero-sub"><span>صافي المديونيات</span><b>' + esc(money(ct.net)) + '</b>' + (ct.count ? '<i style="font-style:normal;font-size:11px;opacity:.75">' + esc(count(ct.debtors) + ' عليه · ' + count(ct.count) + ' عميل') + '</i>' : '') + '</div>' +
          '<div class="hero-sub"><span>عدد الفواتير</span><b>' + esc(salesN) + '</b></div>' +
          '<div class="hero-sub"><span>المخزون</span><b>' + (CACHE.stockRows != null ? esc(count(CACHE.stockRows)) : NA) + '</b></div>' +
        '</div>' +
      '</div>' +
      '<div class="quick-grid">' +
        '<button type="button" class="quick-btn" data-shell-go="sales"><strong>المبيعات والعملاء</strong><span>بحث وكشوف حساب</span></button>' +
        '<button type="button" class="quick-btn" data-shell-go="purchases"><strong>المشتريات والموردون</strong><span>بحث وكشوف حساب</span></button>' +
        '<button type="button" class="quick-btn" data-shell-go="prices"><strong>قائمة الأسعار</strong><span>شراء / بيع وبحث فوري</span></button>' +
        '<button type="button" class="quick-btn" data-shell-go="inventory"><strong>المخازن</strong><span>الأصناف والحركة</span></button>' +
      '</div>' +
      '<div class="ledger-box" id="shellWaitLine" role="status" aria-live="polite">' +
        '<div class="ledger-row"><span>الأرقام من الكاش المحفوظ على الجهاز</span><b class="c-info">' + esc(CACHE.dataDate || '') + '</b></div>' +
      '</div>' +
      '</div>';
    Array.prototype.forEach.call(el.querySelectorAll('[data-shell-go]'), function (b) {
      b.onclick = function () { shellGo(b.getAttribute('data-shell-go')); };
    });
  }

  /* ---------- شاشة الدخول المبكرة ----------
     نفس تصميم بوابة المحرك بالحرف (نفس الأنماط والألوان). الزر بيسيب المحرك
     هو اللي ينفّذ الدخول — الشل مابيلمسش Firebase خالص. */
  function showGate() {
    if ($('hsxAuthGate')) return;
    /* v623: المحرك وصل؟ البوابة بتاعته هي المرجع — الشل مابيرسمش بوابة تانية
       (كان بيطلع زرارين «دخول» على الشاشة). */
    try { if (root.HSX && !root.HSX._shell) return; } catch (eEng) { }
    var d = document.createElement('div');
    d.id = 'hsxAuthGate';
    d.dir = 'rtl';
    d.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#0b1220;color:#e2e8f0;display:flex;align-items:center;justify-content:center;padding:18px;overflow:auto';
    /* v491: محتوى شاشة الدخول جوه <main> — مفيش عناصر بره landmark */
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-modal', 'true');
    d.setAttribute('aria-label', 'الدخول إلى المنصة');
    d.innerHTML = '<section aria-label="تسجيل الدخول" style="width:100%;max-width:420px;background:#111c2e;border:1px solid #24344d;border-radius:16px;padding:22px;box-shadow:0 18px 50px rgba(0,0,0,.45)">' +
      '<div style="text-align:center;margin-bottom:14px"><div style="width:46px;height:46px;line-height:46px;margin:0 auto 6px;border-radius:14px;background:#10b981;color:#04140d;font-weight:900;font-size:17px">ح س</div>' +
      '<h1 style="margin:6px 0 2px;font-size:19px">الحاج سلامة للمجمدات</h1>' +
      '<div style="color:#94a3b8;font-size:12.5px">ادخل بحسابك في المنصة</div></div>' +
      '<div id="shellAuthMsg" class="note" style="display:none;margin:0 0 10px;white-space:normal"></div>' +
      '<form id="shellAuthForm" method="post" autocomplete="on" novalidate>' +
      '<label for="shellAuthEmail" style="display:block;font-size:12px;color:#94a3b8;margin-bottom:4px">البريد الإلكتروني</label>' +
      '<input id="shellAuthEmail" aria-label="البريد الإلكتروني" type="email" inputmode="email" autocomplete="username" style="width:100%;padding:12px;border-radius:10px;border:1px solid #2b3b55;background:#0b1220;color:#e2e8f0;margin-bottom:10px;font-size:15px">' +
      '<label for="shellAuthPw" style="display:block;font-size:12px;color:#94a3b8;margin-bottom:4px">كلمة السر</label>' +
      '<input id="shellAuthPw" aria-label="كلمة السر" type="password" autocomplete="current-password" style="width:100%;padding:12px;border-radius:10px;border:1px solid #2b3b55;background:#0b1220;color:#e2e8f0;margin-bottom:10px;font-size:15px">' +
      '<button type="submit" id="shellAuthGo" style="width:100%;padding:13px;border-radius:10px;border:0;background:#10b981;color:#04140d;font-weight:800;font-size:15px">دخول</button>' +
      '</form>' +
      '<button type="button" id="shellAuthForgot" style="width:100%;margin-top:8px;padding:8px;border-radius:9px;border:0;background:transparent;color:#93c5fd;font-size:12.5px;text-decoration:underline">نسيت كلمة السر؟</button>' +
      '<div style="margin-top:10px;font-size:12px;color:#a8b6c9;text-align:center" role="status" aria-live="polite" id="shellAuthHint">جاري تجهيز خدمة الدخول…</div>' +
      '</section>';
    document.body.appendChild(d);
    /* v607 (طلب صاحب المنصة 31/12): المحرك (hsx7 900KB) مابيتحمّلش قبل شاشة
       الدخول — بيتحمّل أول ما المستخدم يلمس الفورم، وخدمة الدخول بتفضل هنا في
       الشل لحد ما توصل. */
    var __asked = false;
    var __ask = function () {
      if (__asked) return;
      __asked = true;
      try { if (root.__hsxNeedEngine) root.__hsxNeedEngine(); } catch (eA) { }
    };
    try {
      ['pointerdown', 'focusin', 'keydown', 'input'].forEach(function (ev) { d.addEventListener(ev, __ask, true); });
    } catch (eL) { }
    /* v607: المحرك بيرسم شاشة الدخول مكان شاشة الشل لما يوصل. بنحفظ اللي المستخدم
       كتبه هنا ونرجّعه في الشاشة الجديدة — ممنوع يكتب إيميله تاني. */
    var __lastE = '', __lastP = '';
    try {
      d.addEventListener('input', function (ev) {
        var t = ev && ev.target;
        if (!t || !t.id) return;
        if (t.id === 'shellAuthEmail') __lastE = String(t.value || '');
        else if (t.id === 'shellAuthPw') __lastP = String(t.value || '');
      }, true);
    } catch (eI) { }
    try {
      root.addEventListener('hsx-engine-ready', function () {
        var put = function () {
          try {
            var g = $('hsxAuthGate');
            if (!g) return;
            var e1 = g.querySelector('input[type=email]'), p1 = g.querySelector('input[type=password]');
            if (e1 && !e1.value && __lastE) { e1.value = __lastE; }
            if (p1 && !p1.value && __lastP) { p1.value = __lastP; }
          } catch (eP) { }
        };
        put(); setTimeout(put, 200); setTimeout(put, 600);
      });
    } catch (eR) { }
    var go = $('shellAuthGo');
    /* v467 (عيب الدخول): البوابة بتتبني قبل ما موديول الدخول يوصل (hsx7 بيتحمّل
       بعد أول رسم)، فكان الزر بيقول «لسه بتتحمّل» ويفضل كده لحد ما المستخدم يدوس
       تاني. بقى بيدور كل 300 مللي لحد ما الخدمة تجهز، ويقفل الزر لحد ساعتها. */
    if (go) {
      go.disabled = true;
      go.style.opacity = '.6';
      (function waitAuth(tries) {
        if (root.HSX_AUTH && root.HSX_AUTH.signIn) {
          go.disabled = false; go.style.opacity = '1';
          gateHint('جاهز — اكتب بريدك وكلمة السر');
          return;
        }
        /* v621 (بلاغ الحي 31/12): الرسالة كانت بتظهر عند 18 ثانية بدون أي لمس
           وتقول «اضغط تحديث الصفحة» كأن المنصة بايظة. قبل أي محاولة: نص محايد بس. */
        /* v622: أوفلاين — الزرار مايفضلش مقفول للأبد: بنفعّله وبنقول السبب. */
        try {
          if (__netOfflineFlag) {
            if (go) { go.disabled = false; go.style.opacity = '1'; }
            gateHint('مفيش اتصال بالإنترنت — جرّب لما الشبكة ترجع');
            return;
          }
        } catch (eNO) { }
        if (tries > 60) { gateHint('اكتب بريدك وكلمة السر للدخول'); return; }
        setTimeout(function () { waitAuth(tries + 1); }, 300);
      })(0);
    }
    /* v609: Enter في أي خانة = دخول — نفس اللي بيتوقعوه من أي شاشة دخول. */
    try {
      var __frm = $('shellAuthForm');
      if (__frm) __frm.addEventListener('submit', function (ev) {
        try { ev.preventDefault(); } catch (e0) { }
        try { if (go && go.onclick) go.onclick(ev); } catch (e1) { }
      });
    } catch (eFrm) { }
    var __fg = $('shellAuthForgot');
    if (__fg) __fg.onclick = function () {
      var msg = $('shellAuthMsg');
      var em = String(($('shellAuthEmail') || {}).value || '').trim();
      __ask();
      var run = function () {
        try {
          if (!(root.HSX_AUTH && root.HSX_AUTH.reset)) { if (msg) { msg.style.display = 'block'; msg.className = 'note note-info'; msg.textContent = 'بنحمّل خدمة الدخول… ثانية ونكمّل لوحدنا.'; } return false; }
          root.HSX_AUTH.reset(em).then(function (txt) {
            if (msg) { msg.style.display = 'block'; msg.className = 'note'; msg.textContent = txt; }
          }).catch(function (e) {
            if (msg) { msg.style.display = 'block'; msg.className = 'note note-warn'; msg.textContent = String((e && e.message) || 'مش قادر أبعت اللينك دلوقتي — جرّب تاني.'); }
          });
          return true;
        } catch (e) { return false; }
      };
      if (run()) return;
      var once = function () { try { root.removeEventListener('hsx-engine-ready', once); } catch (eO) { } setTimeout(function () { try { run(); } catch (e) { } }, 80); };
      try { root.addEventListener('hsx-engine-ready', once); } catch (eE) { }
    };
    if (go) go.onclick = function () {
      var msg = $('shellAuthMsg');
      var em = String(($('shellAuthEmail') || {}).value || '').trim();
      var pw = String(($('shellAuthPw') || {}).value || '');
      /* v622: أوفلاين = رسالة شبكة واضحة، مش «اكتب بريد إلكتروني صح». */
      try {
        if (__netOfflineFlag || (root.navigator && root.navigator.onLine === false)) {
          if (msg) { msg.style.display = 'block'; msg.className = 'note note-warn'; msg.textContent = 'مفيش اتصال بالإنترنت — جرّب لما الشبكة ترجع.'; }
          netBarShow();
          return;
        }
      } catch (eOff) { }
      /* المحرك وصل؟ بنبعتله نفس المدخلات بدل ما نطلب من المستخدم يكتب تاني. */
      if (root.HSX_AUTH && root.HSX_AUTH.signIn) {
        go.disabled = true; go.textContent = 'بيدخل…';
        root.HSX_AUTH.signIn(em, pw).then(function () {
          /* v467: البوابة كانت بتفضل على الشاشة بعد نجاح الدخول — بتتشال دلوقتي. */
          try { var g2 = $('hsxAuthGate'); if (g2 && g2.parentNode) g2.parentNode.removeChild(g2); } catch (eG) { }
        }).catch(function (e) {
          go.disabled = false; go.textContent = 'دخول';
          if (msg) { msg.style.display = 'block'; msg.className = 'note note-warn'; msg.textContent = String((e && e.message) || 'الدخول ما تمّش — راجع البريد وكلمة السر.'); }
        });
        return;
      }
      /* المحرك لسه ما وصلش: بنطلب تحميله فورًا، وأول ما يوصل بنبعت نفس المدخلات
         تلقائي — المستخدم مابيكتبش تاني ولا يدوس مرتين. */
      __ask();
      if (msg) { msg.style.display = 'block'; msg.className = 'note note-info'; msg.textContent = 'بنحمّل خدمة الدخول… ثانية ونكمّل لوحدنا.'; }
      /* v624 (عيب 31/12): كان بيستنى حدث «hsx-engine-ready» — ولو الحدث ده عدّى
         قبل الضغط، الرسالة تفضل للأبد والزرار مايعملش حاجة. بقى بيسأل كل 300 مللي
         وبيوقف بعد 18 ثانية برسالة حقيقية. */
      var __n = 0;
      (function __poll() {
        __n++;
        if (root.HSX_AUTH && root.HSX_AUTH.signIn) {
          try { if (go && go.onclick) go.onclick(); } catch (eC2) { }
          return;
        }
        if (__n > 60) {
          go.disabled = false; go.textContent = 'دخول';
          if (msg) { msg.style.display = 'block'; msg.className = 'note note-warn'; msg.textContent = 'خدمة الدخول ماجابتش — اضغط تحديث الصفحة وجرّب تاني.'; }
          return;
        }
        setTimeout(__poll, 300);
      })();
    };
  }
  function gateHint(txt) { var h = $('shellAuthHint'); if (h) h.textContent = txt; }

  /* ---------- إخفاء شاشة الإقلاع ---------- */
  function hideBoot() {
    var b = $('hsxBoot');
    if (!b) return;
    try {
      b.style.transition = 'opacity .2s';
      b.style.opacity = '0';
      setTimeout(function () { try { b.style.display = 'none'; } catch (e) { } }, 220);
    } catch (e) { try { b.style.display = 'none'; } catch (e2) { } }
  }

  function marked() {
    try { return root.localStorage.getItem('hsx.device.seen') === '1'; } catch (e) { return false; }
  }

  function boot() {
    if (root.__hsxShellBooted) return;
    root.__hsxShellBooted = true;
    try { API._shellAt = Math.round(((root.performance && performance.now) ? performance.now() : Date.now()) - T0); } catch (e) { }
    try {
      paintNav();
      if (!marked()) { showGate(); hideBoot(); root.__hsxShellOk = true; return; }
      /* جهاز سجّل دخول قبل كده: الأرقام المجمعة من الكاش + الهيكل فورًا. */
      readSummary(function (rec) {
        applySummary(rec);
        paintHome();
        hideBoot();
        root.__hsxShellOk = true;
        if (root.__hsxBootNums == null) { try { root.__hsxBootNums = Math.round(((root.performance && performance.now) ? performance.now() : Date.now())); } catch (e) { } }
      });
      /* الكاش بطيء أو مش موجود؟ ممنوع شاشة فاضية — بنرسم فورًا وبعدين نحدّث. */
      setTimeout(function () { if (!root.__hsxShellOk) { paintHome(); hideBoot(); root.__hsxShellOk = true; } }, 400);
    } catch (e) {
      /* أي خطأ في الشل = رجوع كامل لمسار الباندل الواحد (index.html بيعمل ده). */
      try { root.__hsxShellOk = false; } catch (e2) { }
    }
  }

  /* المحرك وصل: نشيل بقايا الشل. */
  function onEngine() {
    try { root.__hsxEngineReady = true; } catch (eRE) { }
    try {
      var w = $('shellWaitLine');
      if (w && w.parentNode) w.parentNode.removeChild(w);
      gateHint('');
    } catch (e) { }
  }
  try { root.addEventListener('hsx-engine-ready', onEngine); } catch (e) { }

  /* ---------- v622 (قياس أوفلاين 31/12): مفيش كان أي رسالة عربية بتقول إنك
     أوفلاين، ومفيش تعافي تلقائي. الشريط ده في الشل، فبيظهر على شاشة الدخول
     كمان، وبيتشال لوحده أول ما الشبكة ترجع. ---------- */
  var __netOfflineFlag = false;
  function netBarShow() {
    try {
      var b = $('hsxNetBar');
      if (!b) {
        b = document.createElement('div');
        b.id = 'hsxNetBar';
        b.dir = 'rtl';
        b.setAttribute('role', 'status');
        b.setAttribute('aria-live', 'polite');
        /* v640: الشريط بقى جزء من التدفق (sticky) مش fixed — فمابيغطيش الهيدر ولا الأيقونات. */
        b.style.cssText = 'position:sticky;top:0;inset-inline:0;z-index:100001;background:#7c2d12;color:#fff7ed;font-family:Cairo,Arial,sans-serif;font-size:12.5px;font-weight:700;padding:8px 12px;display:flex;align-items:center;justify-content:center;gap:8px;white-space:nowrap;overflow:hidden;box-shadow:0 4px 14px rgba(0,0,0,.35)';
        /* v624 (طلب المراجع 31/12): المؤشر لأي حد — مسجّل أو زائر. والنص بيقول
           الحقيقة: فيه بيانات محفوظة → بنعرضها؛ مفيش → الشبكة بس هي الناقصة. */
        var __hasLocal = false;
        try {
          var __d0 = root.HSBI_GET_DATA ? root.HSBI_GET_DATA() : null;
          if (__d0 && __d0.meta) __hasLocal = true;
        } catch (eHL0) { }
        if (!__hasLocal) {
          try {
            var __sm = JSON.parse(root.localStorage.getItem('hsx-src-v1') || 'null');
            if (__sm && (__sm.totals || __sm.dataDate)) __hasLocal = true;
          } catch (eHL1) { }
        }
        /* v639 (طلب المراجع 31/12): زرار «حاول تاني» جوّه الشريط — محاولة شبكة
           حقيقية + تحديث البيانات، والشريط يختفي لما تنجح. */
        var __msg = document.createElement('span');
        __msg.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0';
        __msg.textContent = __hasLocal
          ? 'مفيش اتصال — آخر بيانات محفوظة'
          : 'مفيش اتصال — جرّب لما الشبكة ترجع';
        var __btn = document.createElement('button');
        __btn.type = 'button';
        __btn.id = 'hsxNetRetry';
        __btn.textContent = 'حاول تاني';
        __btn.style.cssText = 'flex:0 0 auto;padding:4px 12px;border-radius:8px;border:1px solid #fff7ed;background:#fff7ed;color:#7c2d12;font-family:inherit;font-size:12.5px;font-weight:800;cursor:pointer;white-space:nowrap';
        __btn.onclick = function () {
          if (__btn.disabled) return;
          __btn.disabled = true; __btn.textContent = 'بنحاول…';
          var done = false;
          var finish = function (ok) {
            if (done) return; done = true;
            __btn.disabled = false;
            if (ok) {
              __btn.textContent = 'حاول تاني';
              __netOfflineFlag = false;
              netBarHide();
              try { if (root.HSX_AUTH && root.HSX_AUTH.retry) root.HSX_AUTH.retry(); } catch (eRT) { }
              try { root.dispatchEvent(new Event('hsbi-refresh')); } catch (eRF) { }
              try { if (root.HSX && root.HSX._force) root.HSX._force(); } catch (eRO) { }
              return;
            }
            __btn.textContent = 'لسه مفيش اتصال';
            setTimeout(function () { try { __btn.textContent = 'حاول تاني'; } catch (eB2) { } }, 2200);
          };
          try {
            var url = String(root.location.origin || '') + '/manifest.webmanifest?ping=' + Date.now();
            var ctl = root.AbortController ? new root.AbortController() : null;
            var to = setTimeout(function () { try { ctl && ctl.abort(); } catch (eA) { } }, 8000);
            root.fetch(url, { cache: 'no-store', signal: ctl ? ctl.signal : undefined })
              /* الشبكة بتفضل «شغالة» عند الـSW (بيرد من الكاش) — فبنسأل المتصفح كمان.
                 لو المتصفح نفسه بيقول أوفلاين، المحاولة تعتبر فاشلة والشريط يفضل. */
              .then(function (r) { clearTimeout(to); var on = true; try { on = !(root.navigator && root.navigator.onLine === false); } catch (eOn) { } finish(!!(r && r.ok) && on); })
              .catch(function () { clearTimeout(to); finish(false); });
          } catch (eF) { finish(false); }
        };
        b.appendChild(__msg);
        b.appendChild(__btn);
        /* v640: الشريط أول عنصر في body — عشان يبقى فوق الهيدر في التدفق مش تحت الصفحة. */
        try { document.body.insertBefore(b, document.body.firstChild); } catch (eIB) { document.body.appendChild(b); }
      }
      b.style.display = 'flex';
      /* v640 (بلاغ المالك 31/12): الشريط fixed فوق .topbar الـsticky، فكان بيغطي
         العنوان والأيقونات على الموبايل. بنحجز مساحة بارتفاع الشريط الفعلي في
         متغيّر واحد، والهيدر والدرج بيتزحزحوا بنفس القيمة. */
      try {
        var __h = Math.round(b.getBoundingClientRect().height || 34) || 34;
        root.document.documentElement.style.setProperty('--hsx-offline-h', __h + 'px');
        root.document.documentElement.classList.add('hsx-offline');
        if (!root.document.getElementById('hsxOfflineCss')) {
          var __st = root.document.createElement('style');
          __st.id = 'hsxOfflineCss';
          __st.textContent = 'html.hsx-offline .topbar{top:var(--hsx-offline-h,34px)!important}'
            + 'html.hsx-offline .sidebar{top:var(--hsx-offline-h,34px)!important;height:calc(100vh - var(--hsx-offline-h,34px))!important}';
          (root.document.head || root.document.body).appendChild(__st);
        }
      } catch (eH) { }
      drawerOfflineSync();
    } catch (e) { }
  }
  /* v641 (بلاغ المالك 31/12): جوّه درج كشف الحساب الصفحة بتتسكرول، والشريط (في التدفق)
     بيروح بره الشاشة. فبندخل مؤشر صغير جوّه الدرج نفسه — sticky جوه منطقة الدرج،
     مش fixed على الصفحة. */
  function drawerOfflineSync() {
    try {
      var d = document.querySelector('.drawer');
      if (!d) return;
      var off = false;
      try { off = root.document.documentElement.classList.contains('hsx-offline'); } catch (eC0) { }
      var cur = d.querySelector('#hsxDrawerOffline');
      if (!off) { if (cur && cur.parentNode) cur.parentNode.removeChild(cur); return; }
      if (cur) return;
      var s2 = root.document.createElement('div');
      s2.id = 'hsxDrawerOffline';
      s2.dir = 'rtl';
      s2.setAttribute('role', 'status');
      s2.textContent = 'آخر بيانات محفوظة — مفيش اتصال';
      s2.style.cssText = 'position:sticky;top:0;z-index:7;margin:0 0 8px;padding:6px 10px;border-radius:8px;background:#7c2d12;color:#fff7ed;font-family:Cairo,Arial,sans-serif;font-size:12px;font-weight:700;text-align:center;box-shadow:0 3px 10px rgba(0,0,0,.25)';
      try { d.insertBefore(s2, d.firstChild); } catch (eI) { d.appendChild(s2); }
    } catch (e) { }
  }
  try {
    if (root.MutationObserver && root.document && root.document.body) {
      var __mo = new root.MutationObserver(function () { drawerOfflineSync(); });
      __mo.observe(root.document.body, { childList: true, subtree: true });
    }
  } catch (eMO) { }

  function netBarHide() {
    try {
      var b = $('hsxNetBar');
      if (b) b.style.display = 'none';
      try { document.body.style.paddingTop = ''; } catch (eP0) { }
      try {
        document.documentElement.classList.remove('hsx-offline');
        document.documentElement.style.removeProperty('--hsx-offline-h');
      } catch (eH0) { }
      drawerOfflineSync();
    } catch (e) { }
  }
  function netRefresh() {
    try {
      if (root.navigator && root.navigator.onLine === false) { netBarShow(); return false; }
      netBarHide();
      return true;
    } catch (e) { return true; }
  }
  try { __netOfflineFlag = !!(root.navigator && root.navigator.onLine === false); } catch (eOF) { }
  try {
    root.addEventListener('offline', function () { __netOfflineFlag = true; netBarShow(); });
    root.addEventListener('online', function () { __netOfflineFlag = false;
      netBarHide();
      /* تعافي تلقائي: بنعيد المحاولة لوحدنا من غير ما المستخدم يعمل reload. */
      try { if (root.HSX_AUTH && root.HSX_AUTH.retry) root.HSX_AUTH.retry(); } catch (eR) { }
      try { root.dispatchEvent(new Event('hsbi-refresh')); } catch (eF) { }
      try { if (root.HSX && root.HSX._force) root.HSX._force(); } catch (eFo) { }
    });
    root.addEventListener('load', netRefresh);
    setTimeout(netRefresh, 300);
  } catch (eNet) { }
  root.HSX_NET = { refresh: netRefresh, show: netBarShow, hide: netBarHide };

  root.HSX_SHELL = {
    version: VERSION,
    _booted: function () { return !!root.__hsxShellBooted; },
    _ok: function () { return root.__hsxShellOk === true; },
    boot: boot,
    gate: showGate,
    hideBoot: hideBoot,
    _cache: CACHE
  };

  /* الرسم مابيستناش DOMContentLoaded: الـdefer بتاع app-bundle بيأخّره لآخر
     الصفحة، وإحنا عايزين الهيكل يبان أول ما عناصره تتوجد. بنستنى العناصر نفسها. */
  (function waitDom() {
    var tries = 0;
    (function check() {
      var okDom = document.getElementById('bottomNav') && document.getElementById('sideNav');
      if (okDom || document.readyState !== 'loading' || ++tries > 400) { boot(); return; }
      setTimeout(check, 10);
    })();
  })();
})(window);
