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
    try { if (fs.enableIndexedDbPersistence) fs.enableIndexedDbPersistence(db).catch(function () {}); } catch (e) {}
    au.onAuthStateChanged(auth, function (u) {
      user = u; render();
      /* الجلسة المحفوظة ما تتخطاش شاشة الدخول: بنروح الرئيسية بس بعد دخول في نفس الفتحة. */
      if (u) {
        profile().then(function (p) {
          var st = p && !p._error ? (p.status || (p.active === true ? 'approved' : 'pending')) : 'pending';
          if (st === 'approved') goHome();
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
          if (st === 'approved') { root.__hsxJustSignedIn = true; say('دخلت: ' + s2.user.email); goHome(); return; }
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

  /* ---------- تبويب المستخدمين (مشروع الاختبار) ---------- */
  var usersCache = [], usersFilter = { q: '', status: 'all', role: 'all' }, unsub = null;
  function statusOf(u) { return u.status || (u.active === true ? 'approved' : 'pending'); }
  function statusAr(s) { return ({ approved: 'مفعّل', pending: 'بانتظار الموافقة', rejected: 'مرفوض', disabled: 'موقوف' })[s] || s; }
  function roleAr(r) { return ({ owner: 'مالك', manager: 'مدير', rep: 'مندوب' })[r] || (r || '—'); }
  function fmtTs(v) {
    if (!v) return '—';
    try {
      var d = (v && v.toDate) ? v.toDate() : new Date(v);
      if (isNaN(d.getTime())) return '—';
      return d.toISOString().slice(0, 16).replace('T', ' ');
    } catch (e) { return '—'; }
  }
  function isOnline(u) {
    var v = u.lastSeenAt || u.lastLoginAt || u.lastSeen || null;
    if (!v) return false;
    var d = (v && v.toDate) ? v.toDate() : new Date(v);
    return (Date.now() - d.getTime()) < 15 * 60 * 1000;
  }
  async function ensureDb() { if (!sdk) await load(); return sdk; }

  async function watchUsers(cb) {
    var k = await ensureDb();
    if (unsub) { try { unsub(); } catch (e) {} unsub = null; }
    var fs = k.fs;
    var q = fs.query(fs.collection(db, 'users'), fs.limit(50));
    unsub = fs.onSnapshot(q, function (snap) {
      usersCache = snap.docs.map(function (d) { var o = d.data() || {}; o.uid = d.id; return o; });
      cb(null, usersCache);
    }, function (err) { cb(err, usersCache); });
  }
  async function updateUser(uid, patch) {
    var k = await ensureDb();
    await k.fs.updateDoc(k.fs.doc(db, 'users', uid), patch);
  }
  async function deleteUser(uid) {
    var k = await ensureDb();
    await k.fs.deleteDoc(k.fs.doc(db, 'users', uid));
  }

  function renderUsers() {
    var v = document.getElementById('view-users-x');
    if (!v) return;
    var list = usersCache.slice();
    var q = usersFilter.q.trim().toLowerCase();
    var shown = list.filter(function (u) {
      if (usersFilter.status !== 'all' && statusOf(u) !== usersFilter.status) return false;
      if (usersFilter.role !== 'all' && (u.role || 'rep') !== usersFilter.role) return false;
      if (!q) return true;
      return String(u.email || '').toLowerCase().indexOf(q) >= 0 || String(u.name || '').toLowerCase().indexOf(q) >= 0;
    }).sort(function (a, b) { return String(fmtTs(b.lastLoginAt)).localeCompare(String(fmtTs(a.lastLoginAt))); });
    var total = list.length;
    var approved = list.filter(function (u) { return statusOf(u) === 'approved'; }).length;
    var pending = list.filter(function (u) { return statusOf(u) === 'pending'; }).length;
    var online = list.filter(isOnline).length;
    var me = user ? user.uid : null;
    var rows = shown.map(function (u) {
      var st = statusOf(u), isMe = u.uid === me;
      var acts = '';
      if (st === 'pending') acts += '<button class="chip" data-ok="' + esc(u.uid) + '">موافقة</button> <button class="chip" data-no="' + esc(u.uid) + '">رفض</button> ';
      if (!isMe && st === 'approved') acts += (u.role === 'manager' ? '<button class="chip" data-demote="' + esc(u.uid) + '">إرجاع كمستخدم</button>' : '<button class="chip" data-promote="' + esc(u.uid) + '">ترقية لمدير</button>');
      if (!isMe && u.role !== 'owner') acts += ' <button class="chip" data-del="' + esc(u.uid) + '">حذف</button>';
      return '<div class="ledger-row" style="align-items:flex-start"><span>' + esc(u.email || u.uid.slice(0, 8)) +
        '<br><small style="opacity:.7">' + esc(roleAr(u.role)) + ' · ' + esc(statusAr(st)) + (isOnline(u) ? ' · شغال' : ' · مش شغال') + ' · آخر دخول: ' + esc(fmtTs(u.lastLoginAt)) + '</small></span><b style="font-weight:400">' + acts + '</b></div>';
    }).join('') || '<div class="ledger-row"><span>مفيش مستخدمين مطابقين</span><b>—</b></div>';

    v.innerHTML =
      '<div class="note note-warn" style="margin-bottom:10px">بيئة اختبار — مشروع ' + esc(cfg.projectId) + '. الأرقام من Firestore بتاع المشروع ده بس.</div>' +
      '<div class="card" style="margin-bottom:10px"><div class="sec-head"><h2>الملخص</h2></div><div class="ledger-box">' +
      '<div class="ledger-row"><span>إجمالي المستخدمين</span><b>' + total + '</b></div>' +
      '<div class="ledger-row"><span>دخلوا فعلًا (مفعّلين)</span><b>' + approved + '</b></div>' +
      '<div class="ledger-row"><span>مسجلين وبانتظار الموافقة</span><b>' + pending + '</b></div>' +
      '<div class="ledger-row"><span>شغالين دلوقتي</span><b>' + online + '</b></div>' +
      '</div><p class="hint">«شغال» = آخر دخول أو آخر نشاط في آخر 15 دقيقة. عدد مرات الدخول محتاج جدول سجل دخول — لسه مش موجود.</p></div>' +
      '<div class="card"><div class="sec-head"><h2>المستخدمين</h2></div>' +
      '<div class="search" style="margin-bottom:8px"><input id="hsxUq" type="search" placeholder="بحث بالبريد أو الاسم" value="' + esc(usersFilter.q) + '"></div>' +
      '<div class="chips" style="margin-bottom:8px">' +
      ['all', 'approved', 'pending', 'rejected', 'disabled'].map(function (k) { return '<button class="chip' + (usersFilter.status === k ? ' active' : '') + '" data-st="' + k + '">' + (k === 'all' ? 'الكل' : statusAr(k)) + '</button>'; }).join('') +
      '</div><div class="chips" style="margin-bottom:8px">' +
      ['all', 'owner', 'manager', 'rep'].map(function (k) { return '<button class="chip' + (usersFilter.role === k ? ' active' : '') + '" data-rl="' + k + '">' + (k === 'all' ? 'كل الأدوار' : roleAr(k)) + '</button>'; }).join('') +
      '</div><div class="ledger-box">' + rows + '</div><p class="hint" id="hsxUmsg" style="margin-top:8px"></p></div>';

    var qi = document.getElementById('hsxUq');
    if (qi) qi.oninput = function () { usersFilter.q = qi.value; renderUsers(); var n = document.getElementById('hsxUq'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } };
    Array.prototype.forEach.call(v.querySelectorAll('[data-st]'), function (b) { b.onclick = function () { usersFilter.status = b.dataset.st; renderUsers(); }; });
    Array.prototype.forEach.call(v.querySelectorAll('[data-rl]'), function (b) { b.onclick = function () { usersFilter.role = b.dataset.rl; renderUsers(); }; });
    function msg(t) { var m = document.getElementById('hsxUmsg'); if (m) m.textContent = t; }
    Array.prototype.forEach.call(v.querySelectorAll('[data-ok]'), function (b) { b.onclick = function () { updateUser(b.dataset.ok, { status: 'approved', active: true, approved: true, decidedAt: new Date().toISOString() }).then(function () { msg('اتفعّل.'); }).catch(function (e) { msg('فشل: ' + (e.code || e.message)); }); }; });
    Array.prototype.forEach.call(v.querySelectorAll('[data-no]'), function (b) { b.onclick = function () { updateUser(b.dataset.no, { status: 'rejected', active: false, approved: false, decidedAt: new Date().toISOString() }).then(function () { msg('اترفض.'); }).catch(function (e) { msg('فشل: ' + (e.code || e.message)); }); }; });
    Array.prototype.forEach.call(v.querySelectorAll('[data-promote]'), function (b) { b.onclick = function () { updateUser(b.dataset.promote, { role: 'manager' }).then(function () { msg('اترقّى مدير.'); }).catch(function (e) { msg('فشل: ' + (e.code || e.message)); }); }; });
    Array.prototype.forEach.call(v.querySelectorAll('[data-demote]'), function (b) { b.onclick = function () { updateUser(b.dataset.demote, { role: 'rep' }).then(function () { msg('رجع مستخدم.'); }).catch(function (e) { msg('فشل: ' + (e.code || e.message)); }); }; });
    Array.prototype.forEach.call(v.querySelectorAll('[data-del]'), function (b) {
      b.onclick = function () {
        var u = usersCache.filter(function (x) { return x.uid === b.dataset.del; })[0] || {};
        if (!root.confirm('تأكيد حذف المستخدم: ' + (u.email || u.uid) + '؟ الحذف بيشيل مستند الصلاحيات.')) return;
        deleteUser(b.dataset.del).then(function () { msg('اتحذف.'); }).catch(function (e) { msg('فشل: ' + (e.code || e.message)); });
      };
    });
  }

  function stopUsers() { if (unsub) { try { unsub(); } catch (e) {} unsub = null; } }
  function showUsers() {
    var v = document.getElementById('view-users-x');
    if (!v) {
      v = document.createElement('section'); v.id = 'view-users-x'; v.className = 'view';
      var c = document.querySelector('.container'); if (c) c.appendChild(v);
    }
    Array.prototype.forEach.call(document.querySelectorAll('.view'), function (x) { var on = x.id === 'view-users-x'; x.classList.toggle('active', on); x.style.display = on ? 'block' : ''; });
    var t = document.getElementById('pageTitle'), s = document.getElementById('pageSub');
    if (t) t.textContent = 'المستخدمين';
    if (s) s.textContent = 'مستخدمين مشروع الاختبار — ' + cfg.projectId;
    v.innerHTML = '<div class="card"><div class="sec-head"><h2>المستخدمين</h2></div><p class="hint">بيقرأ من المشروع…</p></div>';
    watchUsers(function (err) {
      if (err) {
        v.innerHTML = '<div class="note note-warn">مش قادر يقرأ المستخدمين: ' + esc(err.code || err.message || err) + '</div>';
        return;
      }
      renderUsers();
      var pend = usersCache.filter(function (u) { return statusOf(u) === 'pending'; }).length;
      var entry = document.querySelector('[data-hsx-test-users]');
      if (entry) entry.textContent = 'المستخدمين' + (pend ? ' (' + pend + ')' : '');
      if (pend && !window.__hsxPendingSeen) { window.__hsxPendingSeen = pend; }
    });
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
    /* جلسة محفوظة ومفعّلة → الرئيسية على طول. شاشة الدخول بس لو مفيش جلسة أو بعد خروج. */
    load().then(function () {
      if (!user) { showTest(); return; }
      profile().then(function (p) {
        var st = p && !p._error ? (p.status || (p.active === true ? 'approved' : 'pending')) : 'pending';
        if (st === 'approved') { goHome(); } else { showTest(); }
      }).catch(function () { showTest(); });
    }).catch(function () { showTest(); });
    var n = 0;
    (function loop() { addEntry(); if (n++ < 20) setTimeout(loop, 300); })();
    load().then(function () {
      var bar = document.getElementById('updateBar');
      if (bar) bar.style.borderBottomColor = '#f59e0b';
    }).catch(function () {});
  }
  document.addEventListener('click', function (e) {
    var v = document.getElementById('view-users-x');
    if (!v || !v.classList.contains('active')) return;
    var t = e.target;
    if (t && v.contains(t)) return;
    if (t && (t.closest('[data-go]') || t.closest('.snav-btn') || t.closest('.bnav-btn'))) stopUsers();
  }, true);
  root.HSBI_TEST_AUTH = { enabled: true, projectId: cfg.projectId, show: showTest, users: showUsers, stopUsers: stopUsers, signOut: function () { return auth ? sdk.au.signOut(auth) : Promise.resolve(); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
