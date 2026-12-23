/* ===== التفقيط: المبلغ كتابة =====
   غلاف مستقل فوق مكتبة gamal215/tafqeet (Apache-2.0 · vendor/tafqeet.min.js).
   ملف المكتبة نفسه ما يتعدّلش خالص — كل قواعد الصياغة العربية هنا.

   الاستخدام:
     HSX_TFQ.load();                       // يحمّل المكتبة مرة واحدة (Promise<boolean>)
     HSX_TFQ.amount(5800.75);              // "فقط خمسة آلاف وثمانمائة جنيه وخمسة وسبعون قرشًا لا غير"
     HSX_TFQ.amount(0);                    // "فقط صفر جنيه لا غير"
     HSX_TFQ.amount(null);                 // ""   (مفيش مبلغ)
     HSX_TFQ.line(5800.75);                // سطر HTML صغير جاهز للفاتورة/الكشف، أو "" لو مفيش مبلغ
     HSX_TFQ.line(5800.75, 'المدفوع كتابة') // عنوان مخصّص

   القواعد الخمس (كلها هنا، مش في المكتبة):
     ١) «مائتان» ← «مائتا» قبل العملة بس (200 · 1200) — حالة الإضافة.
     ٢) «ألفًا / مليونًا / مليارًا» ← «ألف / مليون / مليار» قبل العملة (11000).
     ٣) الصفر ← «صفر جنيه».
     ٤) الفاضي / null / غير الرقم ← مفيش سطر خالص.
     ٥) «ألفان / مليونان / ملياران» ← «ألفا / مليونا / مليارا» قبل العملة (2000 · 2000000).
   العملة: الجنيه المصري (EGP) والقرش. «مصري» مش بتتكتب في آخر الجملة.
*/
(function (root) {
  'use strict';

  var SRC = 'vendor/tafqeet.min.js';
  var pending = null;

  function load() {
    if (root.Tafqeet) return Promise.resolve(true);
    if (pending) return pending;
    if (typeof document === 'undefined') return Promise.resolve(false);
    pending = new Promise(function (done) {
      var s = document.createElement('script');
      s.src = SRC;
      s.async = true;
      s.onload = function () { done(!!root.Tafqeet); };
      s.onerror = function () { done(false); };
      document.head.appendChild(s);
    });
    return pending;
  }

  /* القواعد الخمس — كلها هنا */
  function fix(s) {
    s = s.replace(/مائتان (?=(جنيه|قرش))/g, 'مائتا ');
    s = s.replace(/(ألفًا|مليونًا|مليارًا) (?=(جنيه|قرش))/g, function (m, w) { return w.replace('ًا', '') + ' '; });
    s = s.replace(/(ألفان|مليونان|ملياران) (?=(جنيه|قرش))/g, function (m, w) { return w.replace('ان', 'ا') + ' '; });
    return s;
  }

  function amount(n) {
    if (!root.Tafqeet) return '';
    var v = Number(n);
    if (n === null || n === undefined || n === '' || !isFinite(v)) return '';
    v = Math.round(v * 100) / 100;
    if (v === 0) return 'فقط صفر جنيه لا غير';
    try {
      return 'فقط ' + fix(root.Tafqeet.tafqeet(v, { currency: 'EGP' })) + ' لا غير';
    } catch (e) {
      return '';
    }
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /* سطر واحد صغير — بيظهر بس لو فيه مبلغ. نفس الستايل المستخدم في الفاتورة والكشف. */
  function line(n, label) {
    var w = amount(n);
    if (!w) return '';
    return '<div style="font-size:11.5px;color:#334155;margin-top:6px;line-height:1.6"><b>' +
      esc(label || 'المبلغ كتابة') + ':</b> ' + esc(w) + '</div>';
  }

  root.HSX_TFQ = {
    load: load,
    amount: amount,
    line: line,
    fix: fix,
    ready: function () { return !!root.Tafqeet; }
  };
})(typeof window !== 'undefined' ? window : this);
