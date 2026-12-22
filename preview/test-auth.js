/* test-auth.js — دخول/تسجيل على مشروع الاختبار (haj-salama-erp-test) بس.
   بيشتغل فقط لو firebase-config.test.js موجود وفيه apiKey + projectId + appId.
   لو الإعدادات ناقصة: مفيش أي تحميل من الشبكة، والمنصة بتفضل محلية زي ما هي. */
(function (root) {
  'use strict';
  var cfg = root.HSBI_FIREBASE_TEST || null;
  function ready() {
    return !!(cfg && cfg.enabled !== false && cfg.config && cfg.config.apiKey && cfg.config.projectId && cfg.config.appId);
  }
  if (!ready()) {
    root.HSBI_TEST_AUTH = { enabled: false, reason: 'مفيش إعدادات مشروع اختبار — المنصة محلية.' };
    return;
  }
  var V = '10.12.2';
  var sdk = null, auth = null, db = null, user = null, busy = false;
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }

  function badge(text) {
    var b = $('hsxTestBadge');
    if (!b) {
      b = document.createElement('div');
      b.id = 'hsxTestBadge';
      b.style.cssText = 'position:fixed;inset-inline-start:10px;bottom:70px;z-index:9999;background:#f59e0b;color:#1c1917;font-weight:700;font-size:11px;padding:5px 9px;border-radius:999px;box-shadow:0 2px 8px rgba(0,0,0,.35)';
      document.body.appendChild(b);
    }
    b.textContent = text;
  }
  async function load() {
    if (sdk) return sdk;
    var app = await import('https://www.gstatic.com/firebasejs/' + V + '/firebase-app.js');
    var au = await import('https://www.gstatic.com/firebasejs/' + V + '/firebase-auth.js');
    var fs = await import('https://www.gstatic.com/firebasejs/' + V + '/firebase-firestore.js');
    var a = app.initializeApp(cfg.config);
    sdk = { app: app, au: au, fs: fs, instance: a };
    auth = au.getAuth(a);
    db = fs.getFirestore(a);
    au.onAuthStateChanged(auth, function (u) {
      user = u; render();
      if (u) {
        profile().then(function (p) {
          var st = p && !p._error ? (p.status || (p.active === true ? 'approved' : 'pending')) : 'pending';
          if (st === 'approved' && document.getElementById('view-test-x') && document.getElementById('view-test-x').classList.contains('active')) goHome();
        });
      }
    });
    return sdk;
  }
  function say(msg) { var el = $('hsxTestMsg'); if (el) el.textContent = msg; }

  async function profile() {
    if (!user || !db) return null;
    try {
      var fs = sdk.fs;
      var ref = fs.doc(db, 'users', user.uid);
      var snap = await fs.getDoc(ref);
      return snap.exists() ? snap.data() : null;
    } catch (e) { return { _error: String(e && e.code || e) }; }
  }
  function statusLabel(p) {
    if (!p) return 'بانتظار الموافقة — مفيش مستند صلاحيات للحساب لحد الآن';
    if (p._error) return 'مش قادر يقرأ الصلاحيات: ' + p._error;
    var s = p.status || (p.active === true ? 'approved' : 'pending');
    return ({ approved: 'مفعّل', pending: 'بانتظار الموافقة', rejected: 'مرفوض', disabled: 'موقوف' })[s] || s;
  }

  async function render() {
    var box = $('hsxTestBox');
    if (!box) return;
    var p = user ? await profile() : null;
    box.innerHTML =
      '<div class="note note-warn" style="margin-bottom:10px">بيئة اختبار — مشروع <b>' + esc(cfg.projectId) + '</b>. أي حساب أو بيانات هنا مالهاش علاقة بالإنتاج.</div>' +
      '<div class="card"><div class="sec-head"><h2>الحساب</h2></div><div class="ledger-box">' +
      '<div class="ledger-row"><span>البريد</span><b>' + esc(user ? user.email : 'مش داخل') + '</b></div>' +
      '<div class="ledger-row"><span>حالة الحساب</span><b>' + esc(user ? statusLabel(p) : 'مش داخل — سجّل الدخول أو اعمل حساب') + '</b></div>' +
      '<div class="ledger-row"><span>UID</span><b>' + esc(user ? user.uid.slice(0, 12) + '…' : '—') + '</b></div>' +
      '</div>' +
      (user
        ? '<button type="button" class="chip" id="hsxTestOut" style="margin-top:10px">خروج</button>'
        : '<div class="upload-box" style="margin-top:10px"><strong>دخول / حساب جديد</strong>' +
          '<input type="email" id="hsxTestEmail" placeholder="البريد" dir="ltr" style="margin-top:8px">' +
          '<input type="password" id="hsxTestPass" placeholder="كلمة السر" dir="ltr" style="margin-top:8px">' +
          '<div style="display:flex;gap:8px;margin-top:10px"><button type="button" class="chip" id="hsxTestIn">دخول</button><button type="button" class="chip" id="hsxTestUp">حساب جديد</button></div>' +
          '</div>') +
      '<p class="hint" id="hsxTestMsg" style="margin-top:8px"></p></div>';

    var out = $('hsxTestOut');
    if (out) out.onclick = async function () { try { await sdk.au.signOut(auth); say('خرجت.'); } catch (e) { say('الخروج ما تمش: ' + (e && e.message || e)); } };
    var inBtn = $('hsxTestIn'), upBtn = $('hsxTestUp');
    function creds() { return { email: ($('hsxTestEmail').value || '').trim(), pass: $('hsxTestPass').value || '' }; }
    async function run(kind) {
      if (busy) return; busy = true;
      var c = creds();
      if (!c.email || !c.pass) { say('اكتب البريد وكلمة السر.'); busy = false; return; }
      say(kind === 'up' ? 'بنعمل حساب…' : 'بندخل…');
      try {
        await load();
        if (kind === 'up') {
          var r = await sdk.au.createUserWithEmailAndPassword(auth, c.email, c.pass);
          say('الحساب اتعمل: ' + r.user.email + ' — بانتظار موافقة المالك.');
        } else {
          var s2 = await sdk.au.signInWithEmailAndPassword(auth, c.email, c.pass);
          var pr = await profile();
          var st = pr && !pr._error ? (pr.status || (pr.active === true ? 'approved' : 'pending')) : (pr && pr._error ? 'error' : 'pending');
          if (st === 'approved') { say('دخلت: ' + s2.user.email); goHome(); return; }
          if (st === 'error') { say('دخلت، بس مش قادر أقرأ الصلاحيات: ' + pr._error); return; }
          say('دخلت: ' + s2.user.email + ' — الحساب لسه بانتظار موافقة المالك، مش هيفتح الرئيسية لحد ما يتفعّل.');
        }
      } catch (e) {
        var m = e && e.code || '';
        say(({
          'auth/invalid-api-key': 'إعدادات المشروع غلط (apiKey).',
          'auth/email-already-in-use': 'البريد ده معمول حساب بالفعل — جرّب دخول.',
          'auth/weak-password': 'كلمة السر ضعيفة (6 حروف على الأقل).',
          'auth/invalid-credential': 'البريد أو كلمة السر غلط.',
          'auth/network-request-failed': 'مفيش اتصال بالإنترنت.',
          'auth/unauthorized-domain': 'الدومين ده مش مضاف في Authorized domains.'
        })[m] || ('مشكلة: ' + m + ' — ' + (e && e.message || e)));
      } finally { busy = false; }
    }
    if (inBtn) inBtn.onclick = function () { run('in'); };
    if (upBtn) upBtn.onclick = function () { run('up'); };
  }

  function goHome() {
    var ui = root.HSBI_UI;
    if (ui && typeof ui.go === 'function') { try { ui.go('home'); return; } catch (e) {} }
    var b = document.querySelector('[data-go="home"]');
    if (b) b.click();
  }
  function showTest() {
    var v = document.getElementById('view-test-x');
    if (!v) {
      v = document.createElement('section');
      v.id = 'view-test-x'; v.className = 'view';
      var c = document.querySelector('.container');
      if (c) c.appendChild(v);
    }
    Array.prototype.forEach.call(document.querySelectorAll('.view'), function (x) {
      var on = x.id === 'view-test-x';
      x.classList.toggle('active', on);
      x.style.display = on ? 'block' : '';
    });
    var t = document.getElementById('pageTitle'), s = document.getElementById('pageSub');
    if (t) t.textContent = 'دخول الاختبار';
    if (s) s.textContent = 'بيئة اختبار منفصلة — ' + cfg.projectId;
    v.innerHTML = '<div id="hsxTestBox"><div class="card"><div class="sec-head"><h2>الحساب</h2></div><p class="hint">بيحمّل…</p></div></div>';
    load().then(render).catch(function (e) {
      var box = document.getElementById('hsxTestBox');
      if (box) box.innerHTML = '<div class="note note-warn">مش قادر يحمّل Firebase: ' + esc(e && e.message || e) + '</div>';
    });
  }

  function addEntry() {
    var g = document.getElementById('moreGrid');
    if (!g || g.querySelector('[data-hsx-test]')) return;
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'more-btn'; b.dataset.hsxTest = '1';
    b.textContent = 'دخول الاختبار';
    b.onclick = function () {
      var sh = document.getElementById('moreSheet'), bd = document.getElementById('moreBackdrop');
      if (sh) sh.hidden = true; if (bd) bd.hidden = true;
      showTest();
    };
    g.appendChild(b);
  }
  function init() {
    badge('نسخة اختبار · ' + cfg.projectId);
    addEntry();
    /* المنصة تفتح على شاشة الدخول، وبعد الدخول على الرئيسية. */
    load().then(function () {
      if (!user) showTest();
    }).catch(function () { showTest(); });
    var n = 0;
    (function loop() { addEntry(); if (n++ < 20) setTimeout(loop, 300); })();
    load().then(function () {
      var bar = document.getElementById('updateBar');
      if (bar) bar.style.borderBottomColor = '#f59e0b';
    }).catch(function () {});
  }
  root.HSBI_TEST_AUTH = { enabled: true, projectId: cfg.projectId, show: showTest, signOut: function () { return auth ? sdk.au.signOut(auth) : Promise.resolve(); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
