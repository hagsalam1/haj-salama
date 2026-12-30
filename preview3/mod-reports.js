/* mod-reports.js — وحدة التقارير (v300): كانت جوه hsx7.js وبتتفسّر في كل فتحة.
   بقت ملف بيتحمّل عند أول فتح للتقارير، وبتستخدم الجسر HSX_INT. */
(function () {
  var INT = window.HSX_INT || {};
  if (!INT.D) { window.__hsxModReportsErr = 'bridge'; return; }
  /* v490 (ملاحظة المراجعة): الأسماء دي كانت جوه hsx7 (IIFE) وماانتقلتش مع الملف،
     فكانت بترمي ReferenceError في نص التقارير — وده اللي كان بيخلي تقرير يفتح
     تحت عنوان تقرير تاني. بقت معرّفة هنا، والقيم من الجسر لو موجودة. */
  var root = window;
  var NA = (INT.NA != null ? INT.NA : 'غير متاح');
  function lateMinNow() { try { return Number(INT.lateMin ? INT.lateMin() : 60) || 60; } catch (e) { return 60; } }
  var lateMin = lateMinNow();
  /* ===================== قسم التقارير =====================
     سبعة تقارير من نفس البيانات المتحققة اللي الشاشات بتقراها. كل تقرير
     بياخد فلتر تاريخ (من/إلى) وطباعة بالشعار وواتساب وتصدير CSV، وإجمالي
     في الآخر وعدد الصفوف. أرصدة العملاء والموردين أرصدة حالية — الفلتر
     مش بيأثر عليها وده مكتوب في التقرير نفسه. */
  var REPORTS = (INT.REPORTS && INT.REPORTS.length) ? INT.REPORTS : [
    { id: 'cust-debts', name: 'مديونيات العملاء', filter: 'bal' },
    { id: 'late', name: 'العملاء المتأخرين', filter: 'bal' },
    { id: 'cust-st', name: 'كشف حساب عميل', filter: 'pick' },
    { id: 'sup-st', name: 'كشف حساب مورد', filter: 'pick' },
    { id: 'sup-bal', name: 'أرصدة الموردين', filter: 'bal' },
    { id: 'reps', name: 'مبيعات المناديب', filter: 'date' },
    /* v426 (جرد 59 بند): التقرير السابع اللي العنوان كان بيوعد بيه. */
    { id: 'stopped', name: 'توقفوا عن الشراء', filter: 'date' }
  ];
  var repId = '', repFrom = '', repTo = '', repPick = '';
  function C(v, t) { return { v: v, t: t || 'text' }; }
  function cellText(c) {
    if (!c) return '';
    if (c.t === 'INT.money') return INT.money(c.v);
    if (c.t === 'INT.num') return (c.v == null || !isFinite(c.v)) ? NA : Number(c.v).toLocaleString('en-US');
    if (c.t === 'dec') return (c.v == null || !isFinite(c.v)) ? NA : Number(c.v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (c.t === 'pct') return (c.v == null || !isFinite(c.v)) ? NA : (Math.round(c.v * 10) / 10) + '%';
    return INT.esc(String(c.v == null ? '' : c.v));
  }
  /* PapaParse (MIT · vendored) للتصدير — ولو ماتحمّلش، الطريقة القديمة بتكمل. */
  function papaUnparse(rows) {
    try {
      if (root.Papa && root.Papa.unparse) return root.Papa.unparse(rows, { newline: '\r\n' });
    } catch (e) { }
    return null;
  }
  function csvText(c) {
    if (!c) return '';
    if (c.t === 'INT.money' || c.t === 'dec') return (c.v == null || !isFinite(c.v)) ? '' : Number(c.v).toFixed(2);
    if (c.t === 'pct') return (c.v == null || !isFinite(c.v)) ? '' : String(Math.round(c.v * 10) / 10);
    return String(c.v == null ? '' : c.v);
  }
  function inRange(dt) { var x = INT.normDate(dt); if (!x) return true; if (repFrom && x < repFrom) return false; if (repTo && x > repTo) return false; return true; }
  /* v491 (مراجعة): بنعدّ الصفوف اللي قيمتها مش رقم — الإجمالي نفسه مايتغيّرش (نفس
     السلوك بالحرف)، بس أي إجمالي فيه صف ناقص بيتقال عليه في الملاحظة. */
  var __moneySumUnknown = 0;
  function moneySum(rows, i) {
    var unk = 0;
    var tot = rows.reduce(function (a, r) {
      var v = r[i] && r[i].v;
      if (v == null || !isFinite(Number(v))) { unk++; return a; }
      return a + Number(v);
    }, 0);
    if (unk) __moneySumUnknown += unk;
    return Math.round(tot * 100) / 100;
  }
  function moneySumUnknown() { return __moneySumUnknown; }

  function reportData(id) {
    try { __moneySumUnknown = 0; } catch (eR0) { }
    var d = INT.D() || {}, rows = [], cols = [], total = null, note = '', filter = 'bal', title = '', wordsAmount = null;
    if (id === 'cust-debts') {
      title = 'تقرير مديونيات العملاء';
      cols = ['كود', 'العميل', 'المندوب', 'الرصيد'];
      /* v266 (بلوكر المدير 28/12): التقرير ده لقطة حالية — مش رصيد فترة. فلتر الفترة
         في الشاشة مش بيغيّر الرقم، فالسطر ممنوع يعلن تاريخ فترة؛ بيعلن تاريخ اللقطة. */
      rows = (d.customers || []).map(function (c) {
        var b = INT.custBal(c);
        return [C(String(c.code == null ? '' : c.code)), C(String(c.name || '').trim() || ('كود ' + c.code)), C(INT.repLabel(c.delegate)), C(b, 'INT.money')];
      }).filter(function (r) { return r[3].v != null && isFinite(Number(r[3].v)); });
      rows.sort(function (a, b) { return (b[3].v || 0) - (a[3].v || 0); });
      /* v266 (قرار المدير 28/12): سطر تعريف ديناميكي — المصدر · عدد العملاء · الفترة.
         الرقم ده صافي كل العملاء، والرئيسية 421 عميل من ملف المديونات — السطر بيوضح الفرق. */
      total = [C('الإجمالي — ' + INT.debtScopeLabel(rows.length, 'كل العملاء'), 'text'), C(''), C(rows.length + ' عميل (كل العملاء)'), C(moneySum(rows, 3), 'INT.money')];
      note = ('لقطة حالية — الأرصدة الحالية لكل العملاء حتى آخر يوم في النسخة (' + INT.refDay() + ')، مش رصيد فترة. ') + INT.debtScopeLabel(rows.length) + ' (صافي بعد اللي ليهم، عشان كده مختلف عن رقم الرئيسية اللي لـ421 عميل من ملف المديونات).';
    } else if (id === 'late') {
      title = 'تقرير العملاء المتأخرين';
      cols = ['العميل', 'الكود', 'الرصيد', 'آخر دفعة', 'أيام'];
      /* v491: العتبة من lateMinNow() (60 يوم افتراضيًا) — التعليق كان بيقول 30. */
      /* مصدر واحد للرقم: نفس حساب تبويب «التقارير» — عشان ميبقاش عندنا
         رقمين لنفس السؤال (كان 416 هنا و213 هناك). */
      /* v266 (بلوكر المراجع 28/12): الرقم كان 213 هنا و174 في الشاشة لأن التقرير
         كان مثبّت على 30 يوم والشاشة على 60. بقى مصدر واحد: نفس عتبة الشاشة. */
      /* v266 (بلوكر المراجع 28/12): مصدر واحد للرقم — نفس دالة الشاشة بالحرف.
         قبل كده التقرير كان بياخد من HSX_FOLLOWUP وكان بيفرق 4 عملاء عن الشاشة. */
      /* v491: lateMin مبقاش متعرّف هنا — فيه واحد على مستوى الموديول بنفس القيمة */
      var lateSrc = INT.lateRows(lateMin);
      rows = lateSrc.map(function (r) {
        return [C(r.name), C(r.code), C(r.balance, 'INT.money'), C(r.last || 'مفيش'), C(r.days == null ? 'غير متاح (لا يوجد تاريخ حركة صالح)' : r.days, 'INT.num')];
      });
      total = [C('الإجمالي'), C(''), C(moneySum(rows, 2), 'INT.money'), C(''), C('')];
      note = 'متأخر = عنده دفعة مسجّلة ومضى عليها ' + lateMin + ' يوم أو أكتر · الأيام محسوبة من آخر دفعة لحد يوم البيانات (' + INT.refDay() + '). اللي مادفعش ولا قرش في تقرير «اشتروا ومادفعوش».';
    } else if (id === 'sup-bal') {
      title = 'تقرير أرصدة الموردين';
      cols = ['كود', 'المورد', 'الرصيد'];
      rows = INT.supplierRows().map(function (x) { return [C(String(x.code == null ? '' : x.code)), C(String(x.name || '')), C(INT.supBal(x), 'INT.money')]; })
        .filter(function (r) { return r[2].v !== null; })
        .sort(function (a, b) { return (b[2].v || 0) - (a[2].v || 0); });
      total = [C('الإجمالي'), C(rows.length + ' مورد'), C(moneySum(rows, 2), 'INT.money')];
      note = INT.PERIOD.to ? ('أرصدة «حتى ' + INT.PERIOD.to + '» محسوبة من الحركة.') : ('أرصدة حالية حتى ' + INT.refDay() + '.');
    } else if (id === 'cust-st') {
      title = 'كشف حساب عميل';
      filter = 'pick';
      var who = String(repPick || '').trim();
      var cust = null;
      if (who) {
        var all = (d.customers || []);
        cust = all.filter(function (c) { return INT.normCode(c.code) === INT.normCode(who); })[0] ||
               all.filter(function (c) { return INT.matchQ(who, [c.name, c.code]); })[0] || null;
      }
      cols = ['التاريخ', 'المستند', 'النوع', 'قيمة', 'مدفوع', 'متبقي'];
      if (cust) {
        var moves = INT.invoices().filter(function (v) { return INT.normCode(v.customer_code) === INT.normCode(cust.code) && (v.kind === 'sale' || v.kind === 'saleback' || !v.kind); })
          .filter(function (v) { return inRange(v.date); })
          .map(function (v) {
            var t = INT.num(v.total), p = INT.num(v.creditor);
            var lbl = INT.moveTypeLabel(v);
            if ((lbl === 'فاتورة بيع' || lbl === 'فاتورة شراء') && p > 0) lbl += ' · مدفوع منها';
            return { date: INT.normDate(v.date), number: String(v.number || ''), kind: String(v.kind || 'sale'), label: lbl, amount: t, paid: p, rem: (t !== null && p !== null) ? t - p : null };
          }).sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
        rows = moves.map(function (m) {
          return [C(m.date), C(m.number), C(m.label || ''), C(m.amount, 'INT.money'), C(m.paid, 'INT.money'), C(m.rem, 'INT.money')];
        });
        var bal = INT.custBal(cust);
        /* المبلغ كتابة لكشف الحساب — بيظهر بس لما الرصيد رقم فعلي. */
        wordsAmount = (bal != null && isFinite(bal)) ? bal : null;
        total = [C('الإجمالي'), C(cust.name), C((INT.PERIOD.to ? 'الرصيد حتى ' + INT.PERIOD.to + ' ' : 'الرصيد الحالي ') + INT.money(bal)), C(moneySum(rows, 3), 'INT.money'), C(moneySum(rows, 4), 'INT.money'), C(moneySum(rows, 5), 'INT.money')];
        note = (INT.PERIOD.to ? ('الرصيد حتى ' + INT.PERIOD.to + ': ' + INT.money(bal) + ' — محسوب من الحركة.') : ('الرصيد الحالي من بطاقة العميل: ' + INT.money(bal) + '.')) + ' الحركات مفلترة بالفترة المختارة.';
      } else {
        note = who ? 'مفيش عميل مطابق لـ«' + who + '».' : 'اكتب اسم العميل أو كوده فوق.';
      }
    } else if (id === 'sup-st') {
      title = 'كشف حساب مورد';
      filter = 'pick';
      var who2 = String(repPick || '').trim();
      var sup = null;
      if (who2) {
        var allS = INT.supplierRows();
        sup = allS.filter(function (x) { return INT.normCode(x.code) === INT.normCode(who2); })[0] ||
              allS.filter(function (x) { return INT.matchQ(who2, [x.name, x.code]); })[0] || null;
      }
      cols = ['التاريخ', 'المستند', 'قيمة', 'مدفوع', 'متبقي'];
      if (sup) {
        var bm = INT.buyHeaders().filter(function (b) { return INT.normCode(b.supplier_code) === INT.normCode(sup.code); })
          .filter(function (b) { return inRange(b.date); })
          .map(function (b) {
            var c = INT.num(b.creditor), p = INT.num(b.debtor);
            var lbl = INT.moveTypeLabel(b);
            if ((lbl === 'فاتورة شراء' || lbl === 'فاتورة بيع') && p > 0) lbl += ' · مدفوع منها';
            return { date: INT.normDate(b.date), number: String(b.number || ''), label: lbl, amount: c, paid: p, rem: (c !== null && p !== null) ? c - p : null };
          })
          .sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
        rows = bm.map(function (m) { return [C(m.date), C((m.label ? m.label + ' · ' : '') + m.number), C(m.amount, 'INT.money'), C(m.paid, 'INT.money'), C(m.rem, 'INT.money')]; });
        var sbal = INT.supBal(sup);
        total = [C('الإجمالي'), C(sup.name), C(moneySum(rows, 2), 'INT.money'), C(moneySum(rows, 3), 'INT.money'), C(moneySum(rows, 4), 'INT.money')];
        note = (INT.PERIOD.to ? ('الرصيد حتى ' + INT.PERIOD.to + ': ' + INT.money(sbal) + ' — محسوب من الحركة.') : ('الرصيد الحالي من بطاقة المورد: ' + INT.money(sbal) + '.')) + ' الحركات مفلترة بالفترة المختارة.';
      } else {
        note = who2 ? 'مفيش مورد مطابق لـ«' + who2 + '».' : 'اكتب اسم المورد أو كوده فوق.';
      }
    } else if (id === 'stopped') {
      /* v426: عميل كان بيشتري وبقى من غير فواتير بيع من مدة (العتبة 60 يوم، قابلة للتغيير). */
      title = 'تقرير توقفوا عن الشراء';
      cols = ['العميل', 'الكود', 'آخر فاتورة', 'أيام من غير شراء', 'الرصيد'];
      var __stopDays = 60;
      /* v491: fallback بتاريخ محلي مش UTC — toISOString كانت بترجّع يوم مختلف قرب منتصف الليل */
      var __today = INT.normDate(INT.refDay ? INT.refDay() : '') || (function () { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); })();
      var __lastByCust = {};
      INT.invoices().forEach(function (v) {
        if (!v || String(v.kind || 'sale') !== 'sale') return;
        var ck = INT.normCode(v.customer_code);
        var dtx = INT.normDate(v.date);
        if (!ck || !dtx) return;
        if (!__lastByCust[ck] || dtx > __lastByCust[ck]) __lastByCust[ck] = dtx;
      });
      rows = (d.customers || []).map(function (c) {
        var ck = INT.normCode(c.code);
        var last = __lastByCust[ck];
        if (!last) return null;
        var diff = Math.round((Date.parse(__today) - Date.parse(last)) / 86400000);
        if (!isFinite(diff) || diff < __stopDays) return null;
        return [C(String(c.name || '').trim() || ('كود ' + c.code)), C(String(c.code == null ? '' : c.code)), C(INT.dmy ? INT.dmy(last) : last), C(diff, 'INT.num'), C(INT.custBal(c), 'INT.money')];
      }).filter(Boolean);
      rows.sort(function (a, b) { return (b[3].v || 0) - (a[3].v || 0); });
      total = [C('الإجمالي'), C(''), C(rows.length + ' عميل'), C(''), C(moneySum(rows, 4), 'INT.money')];
      note = 'العملاء اللي كانوا بيشتروا ومعدّوش ' + __stopDays + ' يوم من غير فاتورة بيع، حتى ' + INT.refDay() + '.';
    } else if (id === 'reps') {
      title = 'تقرير مبيعات المناديب';
      filter = 'date';
      /* v551 (أمر صاحب المنصة 30/12): ممنوع رقم من غير تسمية تشرحه. «متبقي» مش رقم
         واحد: بواقي موجبة على الفواتير، وفواتير مدفوعة زيادة. العمودين مسمّيين
         والاتنين معروضين، والصافي (مبيعات − محصّل) جنبهم. */
      cols = ['المندوب', 'فواتير', 'عملاء', 'المبيعات', 'متوسط الفاتورة', 'محصّل', 'متبقي موجب', 'زيادة سداد', 'الصافي (مبيعات − محصّل)', 'نسبة التحصيل'];
      /* v244: تقرير مبيعات المناديب يقرا من ملف المبيعات (عمود اسم البائع) — نفس
         مصدر شاشة المناديب — بدل كود المندوب الفاضي في الباك اللي كان بيطلّع
         «بدون بائع» لكل الفواتير. */
      var __sfR = [];
      try { __sfR = INT.srcFileRows('sales') || []; } catch (eSFR) { __sfR = []; }
      var __repSrc;
      if (__sfR.length) {
        var __faR = INT.repFileAgg();
        __repSrc = (__faR.list || []).map(function (o) {
          /* v551: «over» (زيادة السداد) كان مش منقول في الخريطة، فالعمود الجديد كان
             بيطلع صفر والرقم الكبير كله كان بيتحسب باقي موجب. */
          return { name: o.name, invoices: o.invoices, customers: o.customersN, sales: o.sales, avg: o.avg, paid: o.paid, remaining: o.remaining, over: o.over, rate: o.rate };
        });
      } else {
        __repSrc = INT.repTable(repFrom, repTo);
      }
      rows = __repSrc.map(function (o) {
        var noS = o.invoices === 0;
        var __rm = Number(o.remaining) || 0;
        var __ov = Number(o.over) || 0;
        var __pos = __rm > 0 ? Math.round(__rm * 100) / 100 : 0;
        var __neg = Math.round(((__ov > 0 ? __ov : 0) + (__rm < 0 ? Math.abs(__rm) : 0)) * 100) / 100;
        var __net = Math.round(((Number(o.sales) || 0) - (Number(o.paid) || 0)) * 100) / 100;
        return [C(o.name), C(o.invoices, 'INT.num'), C(o.customers, 'INT.num'), C(o.sales, 'INT.money'),
          C(noS ? 'مفيش مبيعات' : o.avg, noS ? 'text' : 'INT.money'), C(o.paid, 'INT.money'),
          C(__pos, 'INT.money'), C(__neg, 'INT.money'), C(__net, 'INT.money'),
          C(noS ? 'مفيش مبيعات' : o.rate, noS ? 'text' : 'pct')];
      });
      total = [C('الإجمالي'), C(rows.reduce(function (a, r) { return a + (r[1].v || 0); }, 0), 'INT.num'), C(''), C(moneySum(rows, 3), 'INT.money'), C(''), C(moneySum(rows, 5), 'INT.money'), C(moneySum(rows, 6), 'INT.money'), C(moneySum(rows, 7), 'INT.money'), C(moneySum(rows, 8), 'INT.money'), C('')];
      note = (__sfR.length
        ? 'المصدر: ملف المبيعات — عمود «اسم البائع» (نفس مصدر شاشة المناديب). «سداد نقدي» مش محسوب فاتورة.'
        : '«سداد نقدي» مش محسوب فاتورة. المبيعات والتحصيل داخلين فيه. (النسخة مفيهاش أسماء مناديب — ارفع ملف المبيعات.)')
        + ' «متبقي موجب» = مجموع بواقي الفواتير اللي لسه عليها باقي · «زيادة سداد» = فواتير مدفوعة أكتر من قيمتها · «الصافي» = مبيعات − محصّل = متبقي موجب − زيادة سداد.';
    }
    try {
      var __unk = moneySumUnknown();
      if (__unk > 0) note = String(note || '') + ' · الإجمالي ناقص: ' + __unk + ' صف قيمته غير متاحة.';
    } catch (eU) { }
    return { id: id, title: title, cols: cols, rows: rows, total: total, note: note, filter: filter, wordsAmount: wordsAmount };
  }

  function repTableHtml(rep) {
    if (!rep.rows.length) return '<div class="empty">' + INT.esc(rep.note || 'مفيش صفوف في التقرير.') + '</div>';
    return '<div class="hsx-tbl-wrap"><table class="hsx-rtbl"><thead><tr>' + rep.cols.map(function (c) { return '<th>' + INT.esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rep.rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td class="' + (c.t === 'text' ? '' : 'n') + '">' + cellText(c) + '</td>'; }).join('') + '</tr>'; }).join('') +
      '</tbody>' + (rep.total ? '<tfoot><tr>' + rep.total.map(function (c) { return '<td class="' + (c.t === 'text' ? '' : 'n') + '">' + cellText(c) + '</td>'; }).join('') + '</tr></tfoot>' : '') +
      '</table></div>';
  }
  function repPrint(rep) {
    var head = '<div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #111;padding-bottom:8px;margin-bottom:12px">' +
      '<div><img src="' + INT.logoUrl() + '" alt="" style="width:72px;height:auto;display:block;margin-bottom:6px"><h1 style="font-size:18px;margin:0">' + INT.esc(INT.companyName()) + '</h1>' +
      '<div style="font-size:12px;color:#444">' + INT.esc(rep.title) + '</div></div>' +
      '<div style="font-size:12px;color:#444">الفترة: ' + INT.esc(INT.periodTitle()) + '<br>' + INT.esc(INT.refDay()) + '</div></div>';
    var tbl = '<table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr>' +
      rep.cols.map(function (c) { return '<th style="border:1px solid #cbd5e1;background:#f1f5f9;padding:5px;text-align:right">' + INT.esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rep.rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td style="border:1px solid #cbd5e1;padding:5px;text-align:right">' + cellText(c) + '</td>'; }).join('') + '</tr>'; }).join('') +
      '</tbody>' + (rep.total ? '<tfoot><tr>' + rep.total.map(function (c) { return '<td style="border:1px solid #cbd5e1;padding:5px;text-align:right;font-weight:800;background:#f8fafc">' + cellText(c) + '</td>'; }).join('') + '</tr></tfoot>' : '') + '</table>';
    INT.printVia('<div dir="rtl" style="font-family:Cairo,Arial,sans-serif;color:#111">' + head + tbl +
      (rep.wordsAmount != null && root.HSX_TFQ ? root.HSX_TFQ.line(rep.wordsAmount) : '') +
      '<div style="margin-top:10px;font-size:11px;color:#475569">' + INT.esc(rep.rows.length + ' صف · ' + (rep.note || '')) + '</div></div>');
  }
  function repCsv(rep) {
    /* v491: escaping لأي خلية فيها فاصلة أو علامة تنصيص أو سطر جديد */
    var __cell = function (v) {
      var t = String(v == null ? '' : v);
      return /[",\n\r]/.test(t) ? ('"' + t.replace(/"/g, '""') + '"') : t;
    };
    var lines = [rep.cols.map(__cell).join(',')];
    var matrix = [rep.cols || []].concat(rep.rows || []);
    if (rep.total) matrix.push(rep.total);
    var papa = papaUnparse(matrix.map(function (r) { return r.map(function (c) { return csvText(c); }); }));
    var blob;
    if (papa != null) { blob = new Blob(['\ufeff' + papa], { type: 'text/csv;charset=utf-8' }); }
    else {
      rep.rows.forEach(function (r) { lines.push(r.map(function (c) { return '"' + csvText(c).replace(/"/g, '""') + '"'; }).join(',')); });
      if (rep.total) lines.push(rep.total.map(function (c) { return '"' + csvText(c).replace(/"/g, '""') + '"'; }).join(','));
      blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    }
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (rep.title || 'report').replace(/\s+/g, '-') + '-' + (repFrom || 'all') + '_' + (repTo || 'all') + '.csv';
    document.body.appendChild(a); a.click();
    setTimeout(function () { try { URL.revokeObjectURL(a.href); a.remove(); } catch (e) {} }, 800);
    INT.toast('اتنزّل ملف CSV');
  }
  function repWhats(rep) {
    var head = INT.companyName() + '\n' + rep.title + '\nالفترة: ' + INT.periodTitle() + '\n\n';
    var lines = rep.rows.slice(0, 40).map(function (r) {
      return r.map(function (c) { return cellText(c).replace(/<[^>]+>/g, ''); }).filter(Boolean).join(' · ');
    }).join('\n');
    var tail = rep.total ? ('\n\n' + rep.total.map(function (c) { return cellText(c).replace(/<[^>]+>/g, ''); }).filter(Boolean).join(' · ')) : '';
    var more = rep.rows.length > 40 ? ('\n… و' + (rep.rows.length - 40) + ' صف كمان') : '';
    INT.shareToWhatsApp((head + lines + more + tail + '\n(' + rep.rows.length + ' صف)').slice(0, 3500));
  }
  function renderReports() {
    if (repId === 'cust-st' || repId === 'sup-st') { INT.renderStatement(repId === 'sup-st' ? 'sup' : 'cust'); return; }
    var v = INT.ensureView('view-reports-x');
    var chips = REPORTS.map(function (r) {
      return '<button type="button" class="chip' + (repId === r.id ? ' active' : '') + '" data-rep="' + r.id + '">' + INT.esc(r.name) + '</button>';
    }).join('');
    var body = '';
    var rep = null;
    if (!repId) {
      body = '<div class="hsx-list">' + REPORTS.map(function (r) {
        return '<button type="button" class="hsx-card hsx-row" data-rep="' + r.id + '"><div class="hsx-row-m"><div class="hsx-row-t">' + INT.esc(r.name) + '</div>' +
          '<div class="hsx-row-s">' + (r.filter === 'bal' ? 'أرصدة حالية' : (r.filter === 'pick' ? 'كشف بحركات الفترة' : 'مفلتر بالتاريخ')) + '</div></div>' +
          '</button>';
      }).join('') + '</div>';
    } else {
      rep = reportData(repId);
      /* v266 (بلوكر المدير 28/12): تقرير «مديونيات العملاء» لقطة حالية لكل الـ553 —
         مفيش فلتر فترة عليه، عشان مفيش سطر يعلن تاريخ والرقم مش بتاعه. */
      var filterRow = (repId === 'cust-debts')
        ? ('<div class="note" style="white-space:normal;margin:6px 0">لقطة حالية — الأرصدة الحالية لكل العملاء حتى آخر يوم في النسخة (' + INT.esc(INT.refDay()) + ')، مش رصيد فترة. التقرير ده مش مربوط بفلتر فترة.</div>')
        : INT.periodBar(rep.filter === 'bal'
        ? (INT.PERIOD.to ? ('الرصيد «حتى ' + INT.esc(INT.PERIOD.to) + '» محسوب من الحركة — فلتر «من» مش بيأثر على الرصيد.') : 'الأرصدة الحالية حتى آخر يوم في النسخة.')
        : ('التقرير محسوب على حركات ' + INT.esc(INT.periodTitle()) + '.')) +
        (rep.filter === 'pick' ? '<div class="hsx-repfilter"><label>الاسم أو الكود <input type="search" id="hsxRepPick" value="' + INT.esc(repPick) + '" placeholder="اكتب واختار"></label>' +
          '<button type="button" class="chip" id="hsxRepPickGo">اعرض</button></div>' : '');
      body = filterRow +
        '<div class="chips" style="margin:8px 0">' +
          '<button type="button" class="chip" id="hsxRepPrint">' + INT.ico('printer') + 'طباعة / PDF</button>' +
          '<button type="button" class="chip" id="hsxRepWa">' + INT.ico('message-circle') + 'واتساب</button>' +
          '<button type="button" class="chip" id="hsxRepCsv">تصدير CSV</button>' +
          '<button type="button" class="chip" id="hsxRepXlsx">تصدير Excel</button>' +
          '<button type="button" class="chip" id="hsxRepPdf">تصدير PDF</button>' +
          '<span class="tag tag-mute" style="align-self:center">' + rep.rows.length + ' صف</span>' +
        '</div>' +
        (rep.filter === 'bal' ? '' : '<div class="hint">' + INT.esc(rep.note) + '</div>') +
        repTableHtml(rep);
    }
    v.innerHTML = INT.toolbar('التقارير', 'سبعة تقارير من البيانات المتحققة — ' + INT.periodTitle() + ' · فلتر وطباعة وتصدير') +
      '<div class="chips" style="margin-bottom:10px">' + chips + '</div>' + body;
    Array.prototype.forEach.call(v.querySelectorAll('[data-rep]'), function (b) {
      b.onclick = function () { repId = (repId === b.dataset.rep) ? '' : b.dataset.rep; repPick = repId === 'cust-st' || repId === 'sup-st' ? repPick : ''; renderReports(); };
    });
    INT.wirePeriod(v, renderReports);
    var pickEl = v.querySelector('#hsxRepPick');
    if (pickEl) {
      pickEl.onchange = function () { repPick = pickEl.value; renderReports(); };
      pickEl.onkeydown = function (e) { if (e.key === 'Enter') { repPick = pickEl.value; renderReports(); } };
    }
    var pgo = v.querySelector('#hsxRepPickGo');
    if (pgo) pgo.onclick = function () { var i = v.querySelector('#hsxRepPick'); repPick = i ? i.value : ''; renderReports(); };
    if (rep) {
      var pb = v.querySelector('#hsxRepPrint'); if (pb) pb.onclick = function () { repPrint(rep); };
      var wb = v.querySelector('#hsxRepWa'); if (wb) wb.onclick = function () { repWhats(rep); };
      var cb = v.querySelector('#hsxRepCsv'); if (cb) cb.onclick = function () { repCsv(rep); };
      var xb = v.querySelector('#hsxRepXlsx'); if (xb) xb.onclick = function () { repXlsx(rep); };
      var pb2 = v.querySelector('#hsxRepPdf'); if (pb2) pb2.onclick = function () { INT.pdfReport(rep); };
      INT.wireToolbar(v, rep.title, rep.title + ' · ' + rep.rows.length + ' صف');
    }
    try { root.__hsxCurrentView = 'reports'; } catch (eCur) { }
    INT.activate('view-reports-x', 'التقارير', 'مديونيات · متأخرين · كشوف · موردين · مناديب · أصناف');
    INT.reapply();
  }
  function showReports() { renderReports(); }

  /* ===================== فحص النسخة: أي مسار اشتغل · صفوف كل جدول · تحذير للفاضي ===================== */
  /* v266: أكبر صنف مبيعًا — من سطور فواتير البيع في الباك. */
  function repXlsx(rep) {
    INT.ensureExcel().then(function (ok) {
      if (!ok || !window.ExcelJS) { INT.toast('مكتبة Excel ماتحمّلتش — بنصدّر CSV', 'warn'); repCsv(rep); return; }
      try {
        var wb = new window.ExcelJS.Workbook();
        wb.creator = INT.companyName();
        var ws = wb.addWorksheet((rep.title || 'تقرير').slice(0, 30), { views: [{ rightToLeft: true }] });
        var head = ws.addRow(['الفترة', INT.periodTitle(), INT.refDay()]);
        head.font = { bold: true };
        ws.addRow([]);
        var cols = rep.cols || [];
        var hr = ws.addRow(cols);
        hr.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        hr.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF16324F' } };
        hr.alignment = { horizontal: 'center' };
        (rep.rows || []).forEach(function (r) {
          ws.addRow(r.map(function (c) {
            if (c && typeof c === 'object' && 'v' in c) return (c.t === 'text' || c.v == null) ? String(c.v == null ? '' : c.v) : Number(c.v);
            return c;
          }));
        });
        if (rep.total) {
          var tr = ws.addRow(rep.total.map(function (c) {
            if (c && typeof c === 'object' && 'v' in c) return (c.t === 'text' || c.v == null) ? String(c.v == null ? '' : c.v) : Number(c.v);
            return c;
          }));
          tr.font = { bold: true };
          tr.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCE9F7' } };
        }
        ws.columns.forEach(function (col, i) { col.width = i === 1 ? 30 : 16; });
        wb.xlsx.writeBuffer().then(function (buf) {
          var blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url;
          a.download = (rep.title || 'report').replace(/\s+/g, '-') + '-' + (repFrom || 'all') + '_' + (repTo || 'all') + '.xlsx';
          document.body.appendChild(a); a.click();
          setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 1500);
          INT.toast('اتنزّل ملف Excel (.xlsx)');
        });
      } catch (e) { INT.toast('Excel فشل — بنصدّر CSV', 'warn'); repCsv(rep); }
    });
  }
  /* PDF حقيقي: بنصوّر نفس HTML الطباعة بالـbrowser (html2canvas) وبعدين نحطه
     في jsPDF — عشان العربي يطلع متصل وزي الشاشة بالحرف. */
  window.HSX_MODS = window.HSX_MODS || {};
  window.HSX_MODS.reports = {
    render: renderReports,
    list: function () { return REPORTS; },
    open: function (id) { repId = id; renderReports(); },
    print: repPrint, csv: repCsv, xls: repXlsx, wa: repWhats
  };
})();
