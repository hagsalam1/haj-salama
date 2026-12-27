/* HSXSAY — الجملة النهائية تتكتب من الأرقام المحسوبة، مش من الموديل
   الموديل شغله يخلص عند اختيار الأداة وباراميتراتها. من هنا ورايح كل رقم في الرد
   جاي من نتيجة التنفيذ المحلية، والقوالب ثابتة.

   HSXSAY.render({ name, args, result }) → { text, numbers }
   numbers = كل رقم ظهر في الجملة (لاختبار إنها مطابقة للحساب)
*/
(function (root) {
  'use strict';

  function fmt(n) {
    if (n == null || !isFinite(n)) return '—';
    return Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function eg(n) { return fmt(n) + ' جنيه'; }
  function plural(n, one, two, few, many) {
    n = Math.abs(Number(n) || 0);
    if (n === 1) return one;
    if (n === 2) return two;
    if (n >= 3 && n <= 10) return few;
    return many;
  }
  function custWord(n) { return plural(n, 'عميل', 'عميلين', 'عملاء', 'عميل'); }
  function invWord(n) { return plural(n, 'فاتورة', 'فاتورتين', 'فواتير', 'فاتورة'); }
  function counted(n, wordFn) { return Number(n) === 2 ? wordFn(n) : (n + ' ' + wordFn(n)); }
  function balWord(n) {
    if (n == null) return '';
    if (n > 0.01) return 'عليه';
    if (n < -0.01) return 'ليه';
    return 'مسدد';
  }
  function listTop(rows, n) {
    return rows.slice(0, n).map(function (r) {
      return '«' + r.name + '» ' + eg(r.balance);
    }).join(' · ');
  }

  var T = {
    get_customer_balance: function (a, r) {
      if (!r) return { text: 'مش لاقي عميل بالاسم ده.', numbers: [] };
      var b = Number(r.balance || 0);
      return {
        text: 'رصيد «' + r.name + '» (كود ' + r.code + '): ' + eg(b) + ' — ' + balWord(b) + '.',
        numbers: [b]
      };
    },

    get_customer_statement: function (a, r) {
      if (!r) return { text: 'مش لاقي عميل بالاسم ده.', numbers: [] };
      var inv = Number(r.invoicesTotal || 0), paid = Number(r.paidTotal || 0), left = Number(r.balance != null ? r.balance : inv - paid);
      var period = (r.from && r.to) ? (' من ' + r.from + ' لـ ' + r.to) : '';
      return {
        text: 'كشف «' + r.name + '» (كود ' + r.code + ')' + period + ': ' +
          (r.invoicesCount != null ? counted(r.invoicesCount, invWord) + ' · ' : '') +
          'إجمالي ' + eg(inv) + ' · مدفوع ' + eg(paid) + ' · المتبقي ' + eg(left) + '.',
        numbers: [inv, paid, left]
      };
    },

    list_customers: function (a, rows) {
      rows = rows || [];
      if (!rows.length) return { text: 'مفيش عملاء بالشرط ده.', numbers: [] };
      var opText = { gt: 'أكتر من', gte: 'أكتر من أو يساوي', lt: 'أقل من', lte: 'أقل من أو يساوي', eq: 'يساوي' }[a.balance_op] || '';
      var total = rows.reduce(function (s, r) { return s + Number(r.balance || 0); }, 0);
      var extra = rows.length > 3 ? (' و' + (rows.length - 3) + ' كمان') : '';
      return {
        text: 'فيه ' + counted(rows.length, custWord) + ' رصيدهم ' + opText + ' ' + eg(a.balance_value) + '، وإجمالي أرصدتهم ' + eg(total) + '. أكبرهم: ' + listTop(rows, 3) + extra + '.',
        numbers: [rows.length, a.balance_value, total].concat(rows.slice(0, 3).map(function (r) { return Number(r.balance || 0); }))
      };
    },

    list_late_customers: function (a, rows) {
      rows = rows || [];
      var total = rows.reduce(function (s, r) { return s + Number(r.balance || 0); }, 0);
      if (!rows.length) return { text: 'مفيش عملاء متأخرين أكتر من ' + a.days + ' يوم.', numbers: [a.days] };
      return {
        text: counted(rows.length, custWord) + ' آخر دفعة ليهم أقدم من ' + a.days + ' يوم، وإجمالي اللي عليهم ' + eg(total) + '. أكبرهم: ' + listTop(rows, 3) + '.',
        numbers: [rows.length, a.days, total].concat(rows.slice(0, 3).map(function (r) { return Number(r.balance || 0); }))
      };
    },

    search_invoices: function (a, rows) {
      rows = rows || [];
      if (!rows.length) return { text: 'مفيش فواتير مطابقة لـ«' + a.q + '».', numbers: [] };
      var first = rows[0];
      return {
        text: counted(rows.length, invWord) + ' مطابقة. أولها رقم ' + (first.number || '—') + (first.date ? (' بتاريخ ' + first.date) : '') + ' بمبلغ ' + eg(Number(first.total || 0)) + '.',
        numbers: [rows.length, Number(first.total || 0)]
      };
    },

    ask_clarification: function (a) {
      return { text: a && a.question ? String(a.question) : 'محتاج تفصيل أكتر: تقصد مين أو أنهي فترة؟', numbers: [] };
    }
  };

  function render(input) {
    input = input || {};
    var fn = T[input.name];
    if (!fn) return { text: 'الأمر مش مفهوم عندي.', numbers: [] };
    try { return fn(input.args || {}, input.result); }
    catch (e) { return { text: 'حصل خطأ في تكوين الرد.', numbers: [], error: String(e && e.message) }; }
  }

  /* أسئلة محلية بحتة (مش من الموديل) */
  function notFound(q) { return { text: 'مش لاقي عميل اسمه «' + String(q || '').trim() + '». اكتب الاسم زي ما هو في الدفتر أو الكود.', numbers: [] }; }
  function ambiguous(q, candidates) {
    var names = (candidates || []).slice(0, 5).map(function (c) { return '«' + (c.name || c.row && c.row.name) + '»' + (c.code || c.row && c.row.code ? ' (' + (c.code || c.row.code) + ')' : ''); });
    return { text: 'فيه أكتر من عميل يطابق «' + q + '»: ' + names.join(' · ') + '. تقصد أنهي واحد؟', numbers: [] };
  }
  function localFallbackNotice() { return { text: 'المساعد الذكي مش متاح دلوقتي — بجاوبك من المحرك المحلي.', numbers: [] }; }


  /* ===== حارس الأرقام: نص الموديل مسموح بس لو كل رقم فيه موجود في النتيجة ===== */
  var AR_D = '٠١٢٣٤٥٦٧٨٩';
  var MULT = { 'الف': 1000, 'ألف': 1000, 'الاف': 1000, 'آلاف': 1000, 'مليون': 1e6, 'ملايين': 1e6, 'مليار': 1e9 };

  var ID_KEY = /^(code|customer_code|customer_code_?|id|number|invoice_number|item_code|supplier_code)$/i;
  function collectNumbers(obj, out, dates, key) {
    out = out || new Set(); dates = dates || new Set();
    if (obj == null) return { nums: out, dates: dates };
    if (Array.isArray(obj)) { out.add(obj.length); obj.forEach(function (x) { collectNumbers(x, out, dates, key); }); return { nums: out, dates: dates }; }
    if (typeof obj === 'object') {
      Object.keys(obj).forEach(function (k) {
        var v = obj[k];
        if (ID_KEY.test(k)) {                       // أكواد/أرقام فواتير: مش مبالغ
          String(v).replace(/[٠-٩]/g, function (d) { return String(AR_D.indexOf(d)); })
            .split(/\D+/).filter(Boolean).forEach(function (x) { dates.add('#' + Number(x)); });
          return;
        }
        collectNumbers(v, out, dates, k);
      });
      return { nums: out, dates: dates };
    }
    if (typeof obj === 'number' && isFinite(obj)) { out.add(Math.round(obj * 100) / 100); return { nums: out, dates: dates }; }
    var s = String(obj);
    (s.match(/\d{4}-\d{2}-\d{2}/g) || []).forEach(function (d) { dates.add(d); });
    (s.match(/-?\d+(?:[.,]\d+)*/g) || []).forEach(function (n) {
      var v = Number(n.replace(/,/g, ''));
      if (isFinite(v)) out.add(Math.round(v * 100) / 100);
    });
    return { nums: out, dates: dates };
  }

  /* أرقام النص: عربي/هندي · فواصل · «50 ألف» */
  function textNumbers(text) {
    var t = String(text == null ? '' : text);
    t = t.replace(/[٠-٩]/g, function (d) { return String(AR_D.indexOf(d)); }).replace(/٬/g, ',');
    var out = [];
    var re = /(-?\d+(?:[.,]\d+)*)\s*(ألف|الف|آلاف|الاف|مليون|ملايين|مليار)?/g, m;
    while ((m = re.exec(t))) {
      var v = Number(m[1].replace(/,/g, ''));
      if (!isFinite(v)) continue;
      if (m[2] && MULT[m[2]]) v = v * MULT[m[2]];
      out.push(Math.round(v * 100) / 100);
    }
    return out;
  }

  function numbersMatch(text, ctx) {
    ctx = ctx || {};
    var allowed = collectNumbers([ctx.result, ctx.args].filter(function (x) { return x != null; }));
    var tplNums = (ctx.templateNumbers || render(ctx).numbers || []);
    tplNums.forEach(function (n) { allowed.nums.add(Math.round(Number(n) * 100) / 100); });
    var datesInText = String(text || '').match(/\d{4}-\d{2}-\d{2}/g) || [];
    var strayDates = datesInText.filter(function (d) { return !allowed.dates.has(d); });
    var stray = [];
    /* v257: السقف بيتطبق على النص اللي بيتفحص فعلاً، ومفيش RegExp مبني من نص
       متغيّر من غير هروب — والمدخل الطويل بيتقطع قبل أي مطابقة. */
    var t = String(text || '').slice(0, 250).replace(/[٠-٩]/g, function (d) { return String(AR_D.indexOf(d)); });
    textNumbers(t).forEach(function (n) {
      if (allowed.nums.has(n)) return;
      /* رقم فاتورة/كود: مسموح لو مكتوب بعده أو قبله كود/رقم/فاتورة */
      var lit = String(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      var near = new RegExp('(كود|رقم|فاتورة|invoice|code)\\s*[:#]?\\s*' + lit + '\\b|\\b' + lit + '\\s*(كود|رقم)');
      if (allowed.dates.has('#' + n) && near.test(t)) return;
      stray.push(n);
    });
    return { ok: !stray.length && !strayDates.length, stray: stray, strayDates: strayDates, allowedCount: allowed.nums.size };
  }

  /* صياغة الموديل: تُقبل كما هي لو الأرقام مطابقة، وإلا نرفضها كلها ونرجّع القالب */
  function renderWithModel(modelText, ctx) {
    ctx = ctx || {};
    var tpl = render(ctx);
    var txt = String(modelText == null ? '' : modelText).trim();
    if (!txt) return { text: tpl.text, source: 'template', reason: 'empty' };
    if (txt.length > 600) return { text: tpl.text, source: 'template', reason: 'too_long' };
    var chk = numbersMatch(txt, ctx);
    if (!chk.ok) return { text: tpl.text, source: 'template', reason: 'numbers', stray: chk.stray, strayDates: chk.strayDates };
    return { text: txt, source: 'model' };
  }

  root.HSXSAY = { render: render, renderWithModel: renderWithModel, numbersMatch: numbersMatch, textNumbers: textNumbers, collectNumbers: collectNumbers, fmt: fmt, plural: plural, notFound: notFound, ambiguous: ambiguous, localFallbackNotice: localFallbackNotice, templates: Object.keys(T) };
})(typeof window !== 'undefined' ? window : this);
