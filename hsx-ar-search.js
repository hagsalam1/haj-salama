/* HSX عربي — بحث مُفهرس بتطبيع عربي كامل
   يعتمد على MiniSearch 7.3.0 (vendor/minisearch.umd.js — يعرّف MiniSearch على window)
   الوظيفة: تطبيع عربي (همزات · تاء مربوطة · ى · تشكيل · تطويل · أرقام هندية)
   + بحث بعدة كلمات (كل كلمة لازم تتحقق) + بادئة + اسم من غير مسافات + ترتيب بالنقاط.

   واجهة الاستخدام:
     HSXQ.set('customers', s.customers, { id: c => c.code, fields: ['name','code','notes','mobile','phone'], stamp: snapKey(D) });
     var hits = HSXQ.ids('customers', q);        // Set<string> أو null لو مفيش فهرس
     if (q && hits && !hits.has(String(c.code))) return false;   // بدل matchQ
     HSXQ.best('customers', q, 10)               // اقتراحات مرتبة (مع تحمّل خطأ حرف)

   لو MiniSearch مش متحمّل أو الفهرس لسه ما اتبناش، ids() بترجّع null → سيب matchQ القديم شغال كاحتياطي. */
(function (root) {
  'use strict';

  var DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
  var AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

  function norm(v) {
    var s = String(v == null ? '' : v).replace(DIACRITICS, '');
    s = s.replace(/[٠-٩]/g, function (d) { return String(AR_DIGITS.indexOf(d)); });
    s = s.replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
         .replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ء/g, '');
    return s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }
  function compact(v) { return norm(v).replace(/\s+/g, ''); }
  function stripAl(w) { return (w.length > 3 && w.slice(0, 2) === 'ال') ? w.slice(2) : w; }
  function processTerm(t) { var n = norm(t); return n ? stripAl(n) : n; }
  function tokenize(s) { return s.split(/[\s\-\/\\.,()]+/).filter(Boolean); }

  /* الفلتر الافتراضي: كل كلمة لازم تتحقق (AND) + بادئة + تحمّل خطأ حرف واحد في الكلمات
     4 حروف وأكثر — نفس سلوك matchQ الحالي في تحمّل الأخطاء، وزيادة عليه في تعدد الكلمات. */
  var FILTER_OPTS = { prefix: true, combineWith: 'AND',
    fuzzy: function (t) { return t.length >= 4 ? 0.2 : 0; } };
  /* strict: بدون تحمّل أخطاء — نتائج أدق (أقل) لو الأرقام لازم تفضل زي ما هي حرفيًا. */
  var STRICT_OPTS = { prefix: true, fuzzy: false, combineWith: 'AND' };

  var STORE = {};
  /* v234: MiniSearch (٨٩ ك.ب) بيتحمّل عند أول تفاعل مع أي خانة بحث، مش مع تحميل المنصة.
     لو لسه ما وصلش، الفلتر القديم (matchQ) شغال زي ما هو، وأول ما يوصل بيتحسب الفهرس. */
  var PENDING = {}, LOADING = null;
  function flushPending() {
    for (var k in PENDING) { var p = PENDING[k]; delete PENDING[k]; try { HSXQ.set(k, p.rows, p.cfg); } catch (e) { } }
  }
  function ensure() {
    if (typeof root.MiniSearch === 'function') { HSXQ.available = true; flushPending(); return Promise.resolve(true); }
    if (LOADING) return LOADING;
    LOADING = new Promise(function (ok) {
      try {
        var sc = document.createElement('script');
        sc.src = 'vendor/minisearch.umd.js';
        sc.async = true;
        sc.onload = function () { HSXQ.available = typeof root.MiniSearch === 'function'; flushPending(); ok(HSXQ.available); };
        sc.onerror = function () { LOADING = null; ok(false); };
        document.head.appendChild(sc);
      } catch (e) { LOADING = null; ok(false); }
    });
    return LOADING;
  }

  function build(rows, cfg) {
    var id = cfg.id || function (r) { return r.code != null ? String(r.code) : String(r.id); };
    var fields = cfg.fields || ['name'];
    var ms = new root.MiniSearch({
      fields: fields.concat(['__c']),
      storeFields: [],
      tokenize: tokenize,
      processTerm: processTerm
    });
    var docs = new Array(rows.length);
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i], d = { id: id(r) }, all = [];
      for (var f = 0; f < fields.length; f++) { d[fields[f]] = r[fields[f]]; all.push(r[fields[f]]); }
      d.__c = compact(all.join(' '));
      docs[i] = d;
    }
    ms.addAll(docs);
    return ms;
  }

  var HSXQ = {
    norm: norm,
    available: typeof root.MiniSearch === 'function',

    /* فهرس واحد لكل مجموعة بيانات. cfg = { id, fields, stamp }
       stamp: أي قيمة بتتغير لما البيانات تتغير (مثلاً snapKey(D)) — لو ما ادّيتش، بيتعتمد على الطول. */
    ensure: ensure,
    set: function (name, rows, cfg) {
      /* الفهرس مش محمّل؟ بنحفظ الصفوف ونستنى أول تفاعل مع خانة بحث — مش بنحمّل المكتبة لوحدنا. */
      if (!HSXQ.available || !rows) { if (rows && !HSXQ.available) PENDING[name] = { rows: rows, cfg: cfg }; return null; }
      cfg = cfg || {};
      var stamp = rows.length + '|' + (cfg.stamp == null ? '' : cfg.stamp);
      var cur = STORE[name];
      if (cur && cur.stamp === stamp) return cur;
      var t0 = (root.performance || Date).now();
      STORE[name] = { stamp: stamp, index: build(rows, cfg), buildMs: (root.performance || Date).now() - t0 };
      return STORE[name];
    },

    /* Set بالأكواد المطابقة، أو null لو مفيش فهرس (→ رجّع لمطابقة matchQ القديمة). */
    ids: function (name, q, opt) {
      var e = STORE[name];
      if (!e) return null;
      var needle = norm(q);
      if (!needle) return null;              // بحث فاضي = كل الصفوف، سيب الفلتر القديم يتصرف
      var res = e.index.search(q, (opt && opt.strict) ? STRICT_OPTS : FILTER_OPTS), out = new Set();
      for (var i = 0; i < res.length; i++) out.add(String(res[i].id));
      return out;
    },

    /* نقطة الدمج الآمنة: true/false لو الفهرس جاهز، أو null لو لأ (→ كمّل بـ matchQ القديم) */
    match: function (name, id, q) {
      var s2 = HSXQ.ids(name, q);
      if (!s2) return null;
      return s2.has(String(id));
    },

    /* أفضل n نتيجة بترتيبها (للاقتراحات / «هل تقصد؟») */
    best: function (name, q, n) {
      var e = STORE[name];
      if (!e || !q) return [];
      return e.index.search(q, FILTER_OPTS).slice(0, n || 10).map(function (r) { return String(r.id); });
    },

    stats: function (name) { var e = STORE[name]; return e ? { docs: e.index.documentCount, buildMs: +e.buildMs.toFixed(1) } : null; },
    reset: function () { STORE = {}; }
  };

  root.HSXQ = HSXQ;
  /* أول لمسة/تركيز على أي خانة بحث أو فلتر → حمّل الفهرس. */
  try {
    document.addEventListener('focusin', function (e) {
      var t2 = e && e.target;
      if (!t2 || !t2.tagName) return;
      var tag = String(t2.tagName).toLowerCase();
      if (tag !== 'input' && tag !== 'textarea' && tag !== 'select') return;
      var hint = String((t2.getAttribute('type') || '') + ' ' + (t2.getAttribute('class') || '') + ' ' + (t2.id || '') + ' ' + (t2.getAttribute('placeholder') || ''));
      if (/search|بحث|فلتر|filter|q\b/i.test(hint) || tag === 'select') ensure();
    }, true);
  } catch (e) { }
})(typeof window !== 'undefined' ? window : this);
