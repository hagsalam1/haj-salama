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

  /* v499 (بلاغ المستخدم 30/12): خيار العملة في المكتبة بيكسر الأرقام فوق 100 ألف
     (198,085 كانت بتطلع «تسعة وتسعين ألفًا وثمانمائة وخمسة وثمانون»). بنستخدم
     tafqeet بدون خيارات — الصياغة الصح — وبنضيف العملة هنا. */
  /* v582 (جولة 20 — 31/12): مطابقة العدد والمعدود. قبل كده كانت كلمة العملة بتتحط
     لوحدها: «واحد جنيه» · «اثنان جنيهان» · «أحد عشر جنيه». القواعد:
     ١ = المعدود + «واحد» (جنيه واحد) · ٢ = «جنيهان» بس · ٣–١٠ = جمع (جنيهات) ·
     ١١–٩٩ = مفرد منصوب (جنيهًا) · ١٠٠+ = حسب آخر رقمين (مائة جنيه · مائة وواحد جنيهًا). */
  var CUR = { one: 'جنيه', two: 'جنيهان', few: 'جنيهات', many: 'جنيهًا' };
  var PIA = { one: 'قرش', two: 'قرشان', few: 'قروش', many: 'قرشًا' };
  function nounFor(n, f) {
    if (n >= 3 && n <= 10) return f.few;
    if (n >= 11 && n <= 99) return f.many;
    var l2 = n % 100;
    if (l2 === 0) return f.one;
    if (l2 >= 3 && l2 <= 10) return f.few;
    if (l2 >= 11) return f.many;
    return f.many;   /* ١٠١ · ١٠٢ · ٢٠١ … = مفرد منصوب */
  }
  function currencyWords(n, f) {
    if (n === 1) return f.one + ' واحد';
    if (n === 2) return f.two;
    var w = root.Tafqeet.tafqeet(n);
    w = w.replace(/مائتان$/, 'مائتا');
    w = w.replace(/ألفًا$/, 'ألف').replace(/مليونًا$/, 'مليون').replace(/مليارًا$/, 'مليار');
    w = w.replace(/ألفان$/, 'ألفا').replace(/مليونان$/, 'مليونا').replace(/ملياران$/, 'مليارا');
    return w + ' ' + nounFor(n, f);
  }

  function amount(n) {
    if (!root.Tafqeet) return '';
    var v = Number(n);
    if (n === null || n === undefined || n === '' || !isFinite(v)) return '';
    v = Math.round(v * 100) / 100;
    if (v === 0) return 'فقط صفر جنيه لا غير';
    /* v582: المبلغ السالب (مرتجع/رصيد دائن) — «دائن» في آخر النص، ممنوع كلمة «سالب»
       جوه مبلغ مكتوب على فاتورة. */
    var neg = v < 0;
    var av = Math.abs(v);
    try {
      var whole = Math.floor(av);
      var pi = Math.round((av - whole) * 100);
      if (pi === 100) { whole += 1; pi = 0; }
      /* الصفر بيظهر زي ما هو («صفر جنيه وخمسة وسبعون قرشًا») — التغيير في صيغة العدد بس. */
      var out = currencyWords(whole, CUR);
      if (pi > 0) out += ' و' + currencyWords(pi, PIA);
      return 'فقط ' + out + ' لا غير' + (neg ? ' — دائن' : '');
    } catch (e) {
      return '';
    }
  }

  /* v499: الغلاف بيتحزّم لوحده، و`esc` بتاعة hsx7 مش موجودة في نطاقه — كان بينفّذ
     ReferenceError فيسقط السطر بصمت. بقى فيه تعمية محلية. */
  function escT(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function line(n, label) {
    var w = amount(n);
    if (!w) return '';
    return '<div style="font-size:11.5px;color:#334155;margin-top:6px;line-height:1.6"><b>' +
      escT(label || 'المبلغ كتابة') + ':</b> ' + escT(w) + '</div>';
  }

  root.HSX_TFQ = {
    load: load,
    amount: amount,
    line: line,
    fix: fix,
    ready: function () { return !!root.Tafqeet; }
  };
})(typeof window !== 'undefined' ? window : this);
