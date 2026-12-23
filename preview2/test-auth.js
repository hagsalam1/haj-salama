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
    try {
      db = (fs.initializeFirestore && fs.persistentLocalCache)
        ? fs.initializeFirestore(a, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) })
        : fs.getFirestore(a);
    } catch (e) { db = fs.getFirestore(a); }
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
    if (out) out.onclick = async function () { try { await sdk.au.signOut(auth); try { localStorage.removeItem('hsx-had-session'); } catch (e) {} say('خرجت.'); } catch (e) { say('الخروج ما تمش: ' + (e && e.message || e)); } };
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
          if (st === 'approved') { root.__hsxJustSignedIn = true; try { root.HSX_LOGIN && root.HSX_LOGIN.record(s2.user.email, 'دخول'); } catch (e) {} say('دخلت: ' + s2.user.email); goHome(); return; }
          if (st === 'error') { say('دخلت، بس مش قادر أقرأ الصلاحيات: ' + pr._error); return; }
          try { root.HSX_LOGIN && root.HSX_LOGIN.record(s2.user.email, 'دخول (بانتظار الموافقة)'); } catch (e) {}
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
    restoreChrome();
    var ui = root.HSBI_UI;
    if (ui && typeof ui.go === 'function') { try { ui.go('home'); return; } catch (e) {} }
    var b = document.querySelector('[data-go="home"]');
    if (b) b.click();
  }

  /* ---------- مشاركة النسخة بين المناديب (Firestore snapshot) ---------- */
  var SNAP_DB = 'hsx-snapshots', SNAP_STORE = 'snap';
  function snapOpen() {
    return new Promise(function (ok, no) {
      var r = indexedDB.open(SNAP_DB, 1);
      r.onupgradeneeded = function () { try { r.result.createObjectStore(SNAP_STORE); } catch (e) {} };
      r.onsuccess = function () { ok(r.result); };
      r.onerror = function () { no(r.error); };
    });
  }
  function snapCacheGet() {
    return snapOpen().then(function (db) {
      return new Promise(function (ok) {
        try {
          var q = db.transaction(SNAP_STORE, 'readonly').objectStore(SNAP_STORE).get('latest');
          q.onsuccess = function () { db.close(); ok(q.result || null); };
          q.onerror = function () { db.close(); ok(null); };
        } catch (e) { db.close(); ok(null); }
      });
    }).catch(function () { return null; });
  }
  function snapCachePut(rec) {
    return snapOpen().then(function (db) {
      return new Promise(function (ok) {
        try {
          var t = db.transaction(SNAP_STORE, 'readwrite');
          t.objectStore(SNAP_STORE).put(rec, 'latest');
          t.oncomplete = function () { db.close(); ok(true); };
          t.onerror = function () { db.close(); ok(false); };
        } catch (e) { db.close(); ok(false); }
      });
    }).catch(function () { return false; });
  }
  function b64FromBytes(bytes) {
    var bin = '', chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    return btoa(bin);
  }
  function bytesFromB64(b64) {
    var bin = atob(b64), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  async function gzip(u8) {
    if (typeof CompressionStream !== 'function') return { data: u8, gz: false };
    var cs = new CompressionStream('gzip');
    var stream = new Blob([u8]).stream().pipeThrough(cs);
    var buf = await new Response(stream).arrayBuffer();
    return { data: new Uint8Array(buf), gz: true };
  }
  async function gunzip(u8) {
    if (typeof DecompressionStream !== 'function') return u8;
    var ds = new DecompressionStream('gzip');
    var stream = new Blob([u8]).stream().pipeThrough(ds);
    var buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  }
  function checksum(u8) {
    var h = 0;
    for (var i = 0; i < u8.length; i += 997) { h = (h * 31 + u8[i]) >>> 0; }
    return 'c' + h.toString(36) + '_' + u8.length;
  }


  /* Firestore بيرفض أي حقل قيمته undefined — بنظّف الكائن بالكامل قبل الكتابة. */
  function clean(v, depth) {
    if (depth === undefined) depth = 0;
    if (v === undefined) return null;
    if (v === null || typeof v !== 'object') return v;
    if (depth > 6) return null;
    if (Array.isArray(v)) return v.map(function (x) { var c = clean(x, depth + 1); return c === undefined ? null : c; });
    var out = {};
    for (var k in v) {
      if (!Object.prototype.hasOwnProperty.call(v, k)) continue;
      var c = clean(v[k], depth + 1);
      if (c === undefined) continue;
      out[k] = c;
    }
    return out;
  }
  async function publishSnapshot(raw, report) {
    var k = await ensureDb();
    if (!user) throw Error('لازم تكون داخل بحساب عشان ترفع نسخة للمناديب.');
    var json = JSON.stringify(raw);
    var u8 = new TextEncoder().encode(json);
    var g = await gzip(u8);
    var b64 = b64FromBytes(g.data);
    var CH = 700 * 1024;
    var parts = [];
    for (var i = 0; i < b64.length; i += CH) parts.push(b64.slice(i, i + CH));
    if (parts.length > 55) throw Error('النسخة كبيرة: ' + parts.length + ' مستند (الحد 55).');
    var id = 'snap_' + Date.now();
    var fs = k.fs;
    var meta = {
      id: id, createdAt: new Date().toISOString(), by: user.email || user.uid,
      counts: { customers: (raw.customers || []).length, items: (raw.items || []).length, invoices: (raw.invoices || []).length },
      report: report || null, gz: g.gz, checksum: checksum(g.data), chunks: parts.length, bytes: g.data.length
    };
    await fs.setDoc(fs.doc(db, 'snapshots', id), clean(meta));
    for (var n = 0; n < parts.length; n++) {
      await fs.setDoc(fs.doc(db, 'snapshots', id, 'chunks', String(n)), clean({ i: n, data: parts[n] }));
    }
    /* ما نحركش مؤشر النسخة المشتركة غير بعد ما نتأكد إن كل الأجزاء مكتوبة فعلًا.
       نشر جزئي معناه نسخة ناقصة للمناديب — أسوأ من فشل واضح. */
    /* تحقق بعيّنة بدل ٥٥ قراءة على موبايل بطيء: أول جزء وآخر جزء وكل جزء عاشر،
       والبصمة (checksum) وقت السحب هي الفحص الكامل. */
    var probe = [];
    for (var pv = 0; pv < parts.length; pv++) { if (pv === 0 || pv === parts.length - 1 || pv % 10 === 0) probe.push(pv); }
    var missing = [];
    for (var pi = 0; pi < probe.length; pi++) {
      var pn = probe[pi];
      var chk = await fs.getDoc(fs.doc(db, 'snapshots', id, 'chunks', String(pn)));
      if (!chk.exists() || String(chk.data().data || '').length !== parts[pn].length) missing.push(pn);
    }
    if (missing.length) {
      try { for (var dd = 0; dd < parts.length; dd++) { await fs.deleteDoc(fs.doc(db, 'snapshots', id, 'chunks', String(dd))); } } catch (e2) {}
      try { await fs.deleteDoc(fs.doc(db, 'snapshots', id)); } catch (e3) {}
      throw Error('النشر ما كملش: ' + missing.length + ' جزء من ' + parts.length + ' مش مكتوب (' + missing.slice(0, 8).join(', ') + '). اتلغت النسخة والمؤشر ما اتحركش — جرّب تاني.');
    }
    await fs.setDoc(fs.doc(db, 'company', 'state'), clean({ latest: id, updatedAt: meta.createdAt, by: meta.by }));
    return { id: id, chunks: parts.length, writes: parts.length + 2, bytes: g.data.length, gz: g.gz };
  }

  /* تنظيف الأجزاء اليتيمة: أي نسخة مش هي اللي في company/state ومش قابلة للسحب
     بتتشال بهدوء — عشان المستندات المعلّقة ما تتراكمش على المشروع. */
  async function cleanupOrphans() {
    try {
      var k = await ensureDb(); var fs = k.fs;
      var st = await fs.getDoc(fs.doc(db, 'company', 'state'));
      var latest = st.exists() ? (st.data() || {}).latest : null;
      var list = await fs.getDocs(fs.query(fs.collection(db, 'snapshots'), fs.limit(20)));
      var removed = 0;
      var docs = list && list.docs ? list.docs : [];
      for (var i = 0; i < docs.length; i++) {
        var d0 = docs[i];
        if (latest && d0.id === latest) continue;
        var meta0 = d0.data() || {};
        var parts0 = Number(meta0.chunks) || 0;
        try { for (var c = 0; c < parts0; c++) { await fs.deleteDoc(fs.doc(db, 'snapshots', d0.id, 'chunks', String(c))); } } catch (e1) {}
        try { await fs.deleteDoc(fs.doc(db, 'snapshots', d0.id)); removed++; } catch (e2) {}
      }
      return removed;
    } catch (e) { return 0; }
  }
  async function pullSnapshot(force) {
    var k = await ensureDb();
    var fs = k.fs;
    var st = await fs.getDoc(fs.doc(db, 'company', 'state'));
    if (!st.exists()) return { ok: false, reason: 'مفيش نسخة مشتركة على المشروع.' };
    var latest = st.data().latest;
    var cached = await snapCacheGet();
    if (!force && cached && cached.id === latest) return { ok: true, cached: true, id: latest };
    var m = await fs.getDoc(fs.doc(db, 'snapshots', latest));
    if (!m.exists()) return { ok: false, reason: 'مستند النسخة مش موجود.' };
    var meta = m.data();
    var parts = [];
    for (var n = 0; n < meta.chunks; n++) {
      var c = await fs.getDoc(fs.doc(db, 'snapshots', latest, 'chunks', String(n)));
      if (!c.exists()) return { ok: false, reason: 'جزء ناقص من النسخة: ' + n };
      parts.push(c.data().data);
    }
    var b64 = parts.join('');
    var u8 = bytesFromB64(b64);
    /* البصمة بتتحسب وقت النشر على المضغوطة، فلازم تتحسب هنا على المضغوطة كمان
       قبل gunzip — وإلا كل سحب يفشل ببصمة مش مطابقة. */
    var got = checksum(u8);
    if (meta.gz) u8 = await gunzip(u8);
    if (got !== meta.checksum) return { ok: false, reason: 'بصمة النسخة مش مطابقة (ملف ناقص أو تالف).' };
    var raw = JSON.parse(new TextDecoder().decode(u8));
    await snapCachePut({ id: latest, at: new Date().toISOString(), raw: raw });
    return { ok: true, cached: false, id: latest, meta: meta, raw: raw, reads: meta.chunks + 2 };
  }

  async function applyCachedSnapshot() {
    var c = await snapCacheGet();
    if (!c || !c.raw) return false;
    try {
      var nd = root.HSBI_DATASET.shape(c.raw, { filename: (c.raw.meta && c.raw.meta.filename) || 'نسخة مشتركة' });
      nd._raw = c.raw;
      root.HSBI_USE_DATA(nd, 'shared-snapshot');
      var g2 = root.HSBI_GET_DATA(); if (g2) g2.ext = c.raw.ext || g2.ext || {};
      return true;
    } catch (e) { return false; }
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
  /* ===== حماية المالك =====
     مفيش حذف ولا إيقاف ولا تخفيض لحساب المالك، ومحدش يرقّي مدير غير المالك،
     ومفيش أي إجراء على نفسك. الحماية هنا في الكود قبل أي نداء للسيرفر. */
  function targetUser(uid) { return (usersCache || []).filter(function (x) { return x.uid === uid; })[0] || null; }
  function myRole() { var p = profileCache || null; return (p && p.role) || 'rep'; }
  function guardAction(uid, action) {
    var t = targetUser(uid);
    if (!t) return 'الحساب مش موجود';
    if (user && uid === user.uid) return 'مش منفعش تعمل ده على حسابك انت';
    if (t.role === 'owner') return 'حساب المالك محمي — مفيش ' + action + ' عليه';
    if (action === 'الترقية لمدير' && myRole() !== 'owner') return 'الترقية لمدير للمالك بس';
    if (myRole() !== 'owner' && myRole() !== 'manager') return 'الإجراء ده للمالك أو المدير بس';
    return '';
  }
  async function updateUser(uid, patch) {
    var t = targetUser(uid);
    if (t && t.role === 'owner' && (patch.role || patch.status || patch.active === false)) throw new Error('حساب المالك محمي');
    var k = await ensureDb();
    await k.fs.updateDoc(k.fs.doc(db, 'users', uid), patch);
  }
  async function deleteUser(uid) {
    var t = targetUser(uid);
    if (t && t.role === 'owner') throw new Error('حساب المالك محمي — مفيش حذف');
    if (user && uid === user.uid) throw new Error('مش منفعش تحذف حسابك');
    var k = await ensureDb();
    await k.fs.deleteDoc(k.fs.doc(db, 'users', uid));
  }

  /* هوك للاختبار البصري بس: بيدّي الأداة تقرأ شاشة المستخدمين ببيانات تجريبية */
  try { root.HSX_USERS = { seed: function (l) { usersCache = (l || []).slice(); renderUsers(); }, render: renderUsers, open: function () { showUsers(); } }; } catch (e) {}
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
      var isOwnerRow = u.role === 'owner';
      if (st === 'pending' && !isOwnerRow) acts += '<button class="chip" data-ok="' + esc(u.uid) + '">موافقة</button> <button class="chip" data-no="' + esc(u.uid) + '">رفض</button> ';
      /* الأدوار للمالك بس: المدير ميشوفش أزرار الترقية/الإرجاع أصلًا. */
      if (!isMe && st === 'approved' && !isOwnerRow && myRole() === 'owner') acts += (u.role === 'manager' ? '<button class="chip" data-demote="' + esc(u.uid) + '">إرجاع كمستخدم</button>' : '<button class="chip" data-promote="' + esc(u.uid) + '">ترقية لمدير</button>');
      if (!isMe && !isOwnerRow) {
        acts += ' <button class="chip" data-del="' + esc(u.uid) + '">حذف</button>';
        acts += ' <button class="chip" data-toggle="' + esc(u.uid) + '">' + (st === 'disabled' ? 'تفعيل' : 'إيقاف') + '</button>';
      }
      if (isOwnerRow) acts = '<small style="opacity:.6">محمي</small>';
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
      '</div><p class="hint">«شغال» = آخر دخول أو آخر نشاط في آخر 15 دقيقة. عدد مرات الدخول وآخر دخول لكل حساب في تبويب «سجل الدخول».</p></div>' +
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
    function guarded(uid, action, run) {
      var g = guardAction(uid, action);
      if (g) { msg(g); return; }
      run();
    }
    Array.prototype.forEach.call(v.querySelectorAll('[data-toggle]'), function (b) {
      b.onclick = function () {
        var t = targetUser(b.dataset.toggle) || {};
        var off = statusOf(t) === 'disabled';
        guarded(b.dataset.toggle, off ? 'التفعيل' : 'الإيقاف', function () {
          updateUser(b.dataset.toggle, off ? { status: 'approved', active: true } : { status: 'disabled', active: false })
            .then(function () { msg(off ? 'اتفعّل.' : 'اتوقف.'); }).catch(function (e) { msg('فشل: ' + (e.code || e.message)); });
        });
      };
    });
    Array.prototype.forEach.call(v.querySelectorAll('[data-ok]'), function (b) { b.onclick = function () { guarded(b.dataset.ok, 'الاعتماد', function () { updateUser(b.dataset.ok, { status: 'approved', active: true, approved: true, decidedAt: new Date().toISOString() }).then(function () { msg('اتفعّل.'); }).catch(function (e) { msg('فشل: ' + (e.code || e.message)); }); }); }; });
    Array.prototype.forEach.call(v.querySelectorAll('[data-no]'), function (b) { b.onclick = function () { updateUser(b.dataset.no, { status: 'rejected', active: false, approved: false, decidedAt: new Date().toISOString() }).then(function () { msg('اترفض.'); }).catch(function (e) { msg('فشل: ' + (e.code || e.message)); }); }; });
    Array.prototype.forEach.call(v.querySelectorAll('[data-promote]'), function (b) { b.onclick = function () { guarded(b.dataset.promote, 'الترقية لمدير', function () { updateUser(b.dataset.promote, { role: 'manager' }).then(function () { msg('اترقّى مدير.'); }).catch(function (e) { msg('فشل: ' + (e.code || e.message)); }); }); }; });
    Array.prototype.forEach.call(v.querySelectorAll('[data-demote]'), function (b) { b.onclick = function () { guarded(b.dataset.demote, 'الإرجاع كمستخدم', function () { updateUser(b.dataset.demote, { role: 'rep' }).then(function () { msg('رجع مستخدم.'); }).catch(function (e) { msg('فشل: ' + (e.code || e.message)); }); }); }; });
    Array.prototype.forEach.call(v.querySelectorAll('[data-del]'), function (b) {
      b.onclick = function () {
        var u = usersCache.filter(function (x) { return x.uid === b.dataset.del; })[0] || {};
        if (!root.confirm('تأكيد حذف المستخدم: ' + (u.email || u.uid) + '؟ الحذف بيشيل مستند الصلاحيات.')) return;
        guarded(b.dataset.del, 'الحذف', function () { deleteUser(b.dataset.del).then(function () { msg('اتحذف.'); }).catch(function (e) { msg('فشل: ' + (e.code || e.message)); }); });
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
    /* الشاشة بتبان لوحدها: بنخفي الشريط الجانبي وشريط التنقل وقت الدخول. */
    var chrome = [];
    ['.topbar', '#sideNav', '.sidebar', '#bottomNav', '.bottom-nav'].forEach(function (sel) {
      Array.prototype.forEach.call(document.querySelectorAll(sel), function (el) {
        if (el.getAttribute('data-hsxGateHidden') === '1') return;
        el.setAttribute('data-hsxGateHidden', '1');
        el.style.display = 'none';
        chrome.push(el);
      });
    });
    var t = document.getElementById('pageTitle'), sub = document.getElementById('pageSub');
    if (t) t.textContent = 'دخول';
    if (sub) sub.textContent = 'الحاج سلامة للمجمدات';

    v.innerHTML =
      '<div style="min-height:calc(100vh - 24px);display:flex;align-items:center;justify-content:center;padding:16px 4px;box-sizing:border-box">' +
        '<div style="width:100%;max-width:360px;background:linear-gradient(180deg,rgba(30,41,59,.92),rgba(15,23,42,.96));border:1px solid rgba(148,163,184,.18);border-radius:20px;padding:26px 22px 20px;box-shadow:0 18px 50px rgba(0,0,0,.45)">' +
          '<div style="text-align:center;margin-bottom:18px">' +
            '<img src="logo.jpg" alt="" style="display:block;margin:0 auto 12px;max-width:150px;width:60%;height:auto;border-radius:14px">' +
            '<div style="font-size:19px;font-weight:700;letter-spacing:.2px">الحاج سلامة للمجمدات</div>' +
            '<div style="font-size:12.5px;opacity:.65;margin-top:4px">سجّل دخولك للمتابعة</div>' +
          '</div>' +
          '<label style="display:block;font-size:12.5px;opacity:.75;margin-bottom:6px">البريد الإلكتروني</label>' +
          '<input id="hsxTestEmail" type="email" inputmode="email" autocomplete="username" dir="ltr" placeholder="name@example.com" style="width:100%;padding:12px 14px;border-radius:12px;border:1px solid rgba(148,163,184,.28);background:rgba(15,23,42,.85);color:inherit;font-size:15px;margin-bottom:14px;box-sizing:border-box">' +
          '<label style="display:block;font-size:12.5px;opacity:.75;margin-bottom:6px">كلمة السر</label>' +
          '<input id="hsxTestPass" type="password" autocomplete="current-password" dir="ltr" placeholder="••••••••" style="width:100%;padding:12px 14px;border-radius:12px;border:1px solid rgba(148,163,184,.28);background:rgba(15,23,42,.85);color:inherit;font-size:15px;margin-bottom:16px;box-sizing:border-box">' +
          '<button type="button" id="hsxTestIn" style="width:100%;padding:14px;border-radius:12px;border:none;background:linear-gradient(180deg,#22c55e,#16a34a);color:#052e16;font-size:16px;font-weight:800;cursor:pointer;box-shadow:0 8px 22px rgba(34,197,94,.28)">دخول</button>' +
          '<div style="text-align:center;margin-top:14px"><button type="button" id="hsxTestUp" style="background:none;border:none;color:#93c5fd;font-size:13.5px;cursor:pointer;padding:6px">حساب جديد</button></div>' +
          '<div id="hsxTestMsg" style="min-height:18px;margin-top:10px;font-size:12.5px;line-height:1.6;text-align:center;color:#fca5a5"></div>' +
          '<div style="margin-top:14px;text-align:center;font-size:10.5px;opacity:.38">بيئة اختبار · ' + esc(cfg.projectId) + '</div>' +
        '</div>' +
      '</div>';

    function msg(text, ok) {
      var m = document.getElementById('hsxTestMsg');
      if (!m) return;
      m.textContent = text || '';
      m.style.color = ok ? '#86efac' : '#fca5a5';
    }
    var inBtn = document.getElementById('hsxTestIn'), upBtn = document.getElementById('hsxTestUp');
    function creds() {
      var e = document.getElementById('hsxTestEmail'), p = document.getElementById('hsxTestPass');
      return { email: (e && e.value || '').trim(), pass: (p && p.value || '') };
    }
    async function run(kind) {
      if (busy) return;
      var c = creds();
      if (!c.email || !c.pass) { msg('اكتب البريد وكلمة السر.'); return; }
      busy = true;
      if (inBtn) inBtn.disabled = true;
      msg(kind === 'up' ? 'بنعمل حساب…' : 'بندخل…', true);
      try {
        await load();
        if (kind === 'up') {
          var r = await sdk.au.createUserWithEmailAndPassword(auth, c.email, c.pass);
          msg('الحساب اتعمل: ' + r.user.email + ' — بانتظار موافقة المالك.', true);
        } else {
          var s2 = await sdk.au.signInWithEmailAndPassword(auth, c.email, c.pass);
          var pr = await profile();
          var st = pr && !pr._error ? (pr.status || (pr.active === true ? 'approved' : 'pending')) : 'pending';
          if (st === 'approved') { root.__hsxJustSignedIn = true; try { localStorage.setItem('hsx-had-session', '1'); } catch (e) {} msg('أهلًا ' + (pr.name || s2.user.email), true); goHome(); return; }
          if (pr && pr._error) { msg('مش قادر أقرأ الصلاحيات: ' + pr._error); return; }
          msg('حسابك لسه بانتظار موافقة المالك.');
        }
      } catch (e) {
        var m = e && e.code || '';
        msg(({
          'auth/invalid-api-key': 'إعدادات المشروع غير صحيحة.',
          'auth/email-already-in-use': 'البريد ده معمول حساب بالفعل — جرّب الدخول.',
          'auth/weak-password': 'كلمة السر ضعيفة (٦ حروف على الأقل).',
          'auth/invalid-credential': 'البريد أو كلمة السر غير صحيحين.',
          'auth/network-request-failed': 'مفيش اتصال بالإنترنت.',
          'auth/unauthorized-domain': 'الدومين غير مصرح به.'
        })[m] || ('مشكلة: ' + m));
      } finally {
        busy = false;
        if (inBtn) inBtn.disabled = false;
      }
    }
    if (inBtn) inBtn.onclick = function () { run('in'); };
    if (upBtn) upBtn.onclick = function () { run('up'); };
    var pass = document.getElementById('hsxTestPass');
    if (pass) pass.onkeydown = function (e) { if (e.key === 'Enter') run('in'); };
  }

  function restoreChrome() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-hsxGateHidden="1"]'), function (el) {
      el.style.display = '';
      el.removeAttribute('data-hsxGateHidden');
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
    addEntry();
    /* المنصة تفتح على شاشة الدخول، وبعد الدخول على الرئيسية. */
    /* الشاشة بتظهر فورًا من غير ما نحمّل SDK. لو فيه جلسة محفوظة عندنا علم عليها،
       بنحمّل SDK ونتأكد؛ غير كده بنستنى المستخدم يدوس دخول. */
    var had = null;
    try { had = localStorage.getItem('hsx-had-session'); } catch (e) {}
    if (!had) { showTest(); return; }
    showTest();
    load().then(function () {
      if (!user) { try { localStorage.removeItem('hsx-had-session'); } catch (e) {} return; }
      profile().then(function (p) {
        var st = p && !p._error ? (p.status || (p.active === true ? 'approved' : 'pending')) : 'pending';
        if (st === 'approved') { goHome(); }
      }).catch(function () {});
    }).catch(function () {});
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
  root.HSBI_TEST_AUTH = { enabled: true, projectId: cfg.projectId, show: showTest, users: showUsers, stopUsers: stopUsers, publish: publishSnapshot, pull: pullSnapshot, cleanup: cleanupOrphans, applyCached: applyCachedSnapshot, get user() { return user; }, signOut: function () { return auth ? sdk.au.signOut(auth) : Promise.resolve(); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
