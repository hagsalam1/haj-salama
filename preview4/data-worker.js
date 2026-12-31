/* v374 — data-worker.js: التخزين بره الـmain thread.
   boot: اقرا الـview المحفوظ — لو إصداره مطابق ابعته فورًا (ده اللي بيخلي الفتح سريع)،
   وبعدين بلّغ إن البيانات والصفوف جاهزة. rows: ادمج واحفظ في transaction واحدة.
   ممنوع نبعت view من بيانات ناقصة. */
/* global HSX_STORE, HSX_CALC */
/* v491: نفس رقم النسخة في روابط الـworker — كان بيحمّل calc.js من الكاش القديم
   فـCALC_VERSION يختلف والفحص يرفض الـview الجاهز. */
var __Q = (function () { try { return String((self.location && self.location.search) || ''); } catch (e) { return ''; } })();
try { importScripts('./store.js' + __Q, './calc.js' + __Q); } catch (e) { /* في الاختبار بيتحمّلوا قبلنا */ }

var VIEW_KEY = 'view', META_KEY = 'meta', ROWS_KEY = 'rows';

function store() { return self.HSX_STORE; }
function calc() { return self.HSX_CALC; }

function post(msg) { try { self.postMessage(msg); } catch (e) { } }

function boot(dataSig) {
  var st = store();
  if (!st) { post({ type: 'ready', hasStore: false }); return; }
  st.get(VIEW_KEY).then(function (view) {
    /* v490: بصمة البيانات بقت شرط في الطزاجة — view قديم بعد رفع جديد = مش طازة. */
    var fresh = calc() ? calc().isFresh(view, dataSig) : false;
    if (fresh) post({ type: 'view', view: view, from: 'cache' });
    return st.get(META_KEY).then(function (meta) {
      return st.get(ROWS_KEY).then(function (rows) {
        post({ type: 'ready', hasStore: true, fresh: fresh, meta: meta || null, rows: rows || null });
      });
    });
  }).catch(function (e) { post({ type: 'error', where: 'boot', message: String(e && e.message || e) }); });
}

function saveRows(rows) {
  var st = store();
  if (!st) return Promise.resolve(false);
  /* صفوف كاملة بس: أي مجموعة ناقصة ما بتتحفظش. */
  if (!rows || !Array.isArray(rows.customers) || !Array.isArray(rows.invoices)) return Promise.resolve(false);
  return st.set(ROWS_KEY, rows).then(function (ok) {
    return st.set(META_KEY, { savedAt: Date.now(), calcVersion: calc() ? calc().CALC_VERSION : 0, complete: true }).then(function () {
      post({ type: 'saved', ok: ok });
      return ok;
    });
  });
}

function compute(src) {
  var c = calc();
  if (!c) { post({ type: 'error', where: 'calc', message: 'calc.js مش محمّل' }); return; }
  var src2 = src || {};
  /* ممنوع نبعت أو نحفظ view من بيانات ناقصة. */
  if (!Array.isArray(src2.customers) || !src2.customers.length) { post({ type: 'skip', where: 'calc', reason: 'empty' }); return; }
  var view = c.buildView(src2, { dataSig: src2.dataSig });
  store().set(VIEW_KEY, view).then(function () { post({ type: 'view', view: view, from: 'calc' }); });
}

self.onmessage = function (ev) {
  /* v714 (CodeQL missing-origin-check): رسائل من أوريجين تاني مرفوضة */
  try {
    var __own2 = (self.location && self.location.origin) || '';
    if (ev && ev.origin && __own2 && ev.origin !== __own2) return;
  } catch (eOrg2) { }
  var m = ev && ev.data || {};
  if (m.type === 'boot') return boot(m.dataSig);
  if (m.type === 'rows') return saveRows(m.rows);
  if (m.type === 'calc') return compute(m.data);
  /* v490: المانيفست بقى شايل الملخص المحسوب على جهاز المدير — بنحفظه هنا زي ما هو
     (بعد التحقق من البصمة في hsx7) عشان الفتحة الجاية تلاقيه «طازة» من غير حساب. */
  if (m.type === 'setview') {
    var sv = m.view;
    /* v491 (مراجعة): قبل كده كنا بنقارن الـview بالبصمة اللي جواه هو نفسه — أي view
       شايل dataSig كان بيعدّي. دلوقتي البصمة المتوقعة بتيجي مع الرسالة. */
    var expect = String(m.expectSig || '');
    if (!expect || !sv || !Array.isArray(sv.customers) || !calc() || !calc().isFresh(sv, expect)) {
      var __why = !expect ? 'no-expectSig' : (!sv ? 'no-view' : (!Array.isArray(sv.customers) ? 'no-customers' : (!calc() ? 'no-calc' : ('stale:' + (calc().CALC_VERSION || '?') + ':' + (sv.calcVersion || '?')))));
      try { console.warn('[HSX-WORKER] viewskip — ' + __why); } catch (eL) { }
      post({ type: 'viewskip', why: __why, reqId: m.reqId || null });
      return;
    }
    var st3 = store();
    if (!st3) { post({ type: 'viewskip', why: 'nostore' }); return; }
    return st3.set(VIEW_KEY, sv).then(function () { post({ type: 'view', view: sv, from: 'seed' }); });
  }
  if (m.type === 'view') { var st = store(); if (st) st.get(VIEW_KEY).then(function (v) { post({ type: 'view', view: v, from: 'cache' }); }); return; }
  if (m.type === 'clear') { var s2 = store(); if (s2) s2.clear().then(function () { post({ type: 'cleared' }); }); return; }
};
