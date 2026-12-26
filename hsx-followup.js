/* hsx-followup.js — تبويب «التقارير»: متابعة التحصيل + تحليل المناديب.
   كل الأرقام من account() بتاع core (نفس مصدر باقي الشاشات) — مفيش حسبة تانية. */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : this;
  function D() { return (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || null; }
  function A() { return root.HSBI_ACCOUNTS || null; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function money(n) { if (n == null || isNaN(n)) return '—'; return Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function num(v) { var n = Number(v); return isFinite(n) ? n : null; }
  function today() { try { return root.HSX_REFDAY ? root.HSX_REFDAY() : null; } catch (e) { return null; } }
  function refDay() {
    var d = D() || {};
    var s = String((d.meta && (d.meta.day || d.meta.source)) || '');
    var m = s.match(/(\d{4})-(\d{2})-(\d{2})/);
    if (m) return m[1] + '-' + m[2] + '-' + m[3];
    var last = '';
    (d.invoices || []).forEach(function (v) { var x = String(v.date || '').slice(0, 10); if (/^\d{4}-\d{2}-\d{2}$/.test(x) && x > last) last = x; });
    return last || new Date().toISOString().slice(0, 10);
  }
  function daysBetween(a, b) {
    if (!a || !b) return null;
    var t1 = Date.parse(a + 'T00:00:00'), t2 = Date.parse(b + 'T00:00:00');
    if (isNaN(t1) || isNaN(t2)) return null;
    return Math.round((t2 - t1) / 86400000);
  }
  var LATE_DAYS = 30;   /* متأخر في الدفع: آخر دفعة أقدم من 30 يوم */
  var STOP_DAYS = 90;   /* وقفوا الشراء: مفيش فواتير من 90 يوم */

  /* ---------- بناء صفوف العملاء من account() ---------- */
  var CACHE = null, CACHE_KEY = '';
  function build() {
    var d = D();
    if (!d) return { rows: [], day: '', ready: false };
    var day = refDay();
    var key = String((d.meta && d.meta.source) || '') + '|' + (d.invoices || []).length + '|' + (d.customers || []).length + '|' + day;
    if (CACHE && CACHE_KEY === key) return CACHE;
    var acc = A();
    var out = (d.customers || []).map(function (c) {
      var code = String(c.code == null ? '' : c.code).trim();
      var a = null;
      try { a = acc ? acc.account(d, code) : null; } catch (e) { a = null; }
      var rows = (a && a.rows) || [];
      var lastPay = '', lastInv = '', payCount = 0, invCount = 0;
      rows.forEach(function (r) {
        var dt = String(r.date || '').slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dt)) return;
        /* الدفعة في ملفات حساباتي مش صف في جدول دفعات: هي إما صف «سداد نقدي»
           جوه invoice_sale، أو «مدفوع داخل الفاتورة» (creditor على صف البيع).
           الاتنين فلوس دخلت — لازم يتحسبوا آخر دفعة. */
        var st = String((r.invoice && r.invoice.statement) || '');
        var isCash = /سداد/.test(st);
        var paidIn = (r.type === 'sale' && Number(r.credit) > 0);
        if (r.type === 'receipt' || isCash || paidIn) { payCount++; if (dt > lastPay) lastPay = dt; }
        if (r.type === 'sale' && !isCash) invCount++;
        if ((r.type === 'sale' && !isCash) || r.type === 'saleback') { if (dt > lastInv) lastInv = dt; }
      });
      var bal = a ? a.closing : null;
      return {
        code: code, name: String(c.name || '').trim() || ('عميل ' + code),
        delegate: String(c.delegate == null ? '' : c.delegate).trim(),
        bal: bal, lastPay: lastPay, lastInv: lastInv, payCount: payCount, invCount: invCount,
        daysPay: lastPay ? daysBetween(lastPay, day) : null,
        daysInv: lastInv ? daysBetween(lastInv, day) : null
      };
    }).filter(function (r) { return r.bal != null && r.bal > 0.004; });
    CACHE = { rows: out, day: day, ready: true };
    CACHE_KEY = key;
    return CACHE;
  }

  var TAB = 'late', Q = '', REP = '';
  function filtered() {
    var b = build(), day = b.day;
    var rows = b.rows.slice();
    if (TAB === 'late') rows = rows.filter(function (r) { return r.payCount > 0 && r.daysPay != null && r.daysPay > LATE_DAYS; });
    else if (TAB === 'stopped') rows = rows.filter(function (r) { return r.lastInv && r.daysInv != null && r.daysInv > STOP_DAYS; });
    /* «ما اشتغلوش خالص» = رصيد ومفيش أي فاتورة بيع ومفيش أي دفعة (رصيد افتتاحي بس).
       «اشتروا ومادفعوش» = عنده فاتورة بيع واحدة على الأقل ومفيش أي دفعة. */
    else if (TAB === 'never') rows = rows.filter(function (r) { return r.invCount === 0 && r.payCount === 0; });
    else if (TAB === 'unpaid') rows = rows.filter(function (r) { return r.invCount > 0 && r.payCount === 0; });
    else if (TAB === 'top20') rows = rows.sort(function (a, b2) { return b2.bal - a.bal; }).slice(0, 20);
    if (Q) { var q = Q.toLowerCase(); rows = rows.filter(function (r) { return (r.name + ' ' + r.code).toLowerCase().indexOf(q) >= 0; }); }
    if (TAB !== 'top20') rows.sort(function (a, b2) { return (b2.daysPay || 0) - (a.daysPay || 0); });
    return { rows: rows, day: day, all: b.rows };
  }

  function card(label, val, cls) {
    return '<div class="fu-card' + (cls ? ' ' + cls : '') + '"><span>' + esc(label) + '</span><b>' + esc(val) + '</b></div>';
  }
  function chipsHtml() {
    var t = [['late', 'متأخرين في الدفع'], ['stopped', 'وقفوا الشراء'], ['never', 'ما اشتغلوش خالص'], ['unpaid', 'اشتروا ومادفعوش'], ['top20', 'أعلى 20 مديونية']];
    return '<div class="fu-chips">' + t.map(function (x) {
      return '<button type="button" class="fu-chip' + (TAB === x[0] ? ' on' : '') + '" data-fu-tab="' + x[0] + '">' + x[1] + '</button>';
    }).join('') + '</div>';
  }
  function tableHtml(rows) {
    if (!rows.length) return '<div class="empty">مفيش عملاء مطابقين في التقرير ده.</div>';
    return '<div class="fu-tblwrap"><table class="fu-tbl"><thead><tr><th>العميل</th><th>الرصيد</th><th>آخر دفعة</th><th>عدد الأيام</th></tr></thead><tbody>' +
      rows.map(function (r) {
        var days = TAB === 'stopped' ? r.daysInv : r.daysPay;
        return '<tr><td class="fu-name">' + esc(r.name) + '<small>' + esc(r.code) + '</small></td><td class="fu-n">' + money(r.bal) + '</td><td class="fu-d">' +
          (TAB === 'stopped' ? (r.lastInv || '—') : (r.lastPay || 'مفيش')) + '</td><td class="fu-n">' + (days == null ? '—' : days) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  function titleOf() {
    return { late: 'متأخرين في الدفع (' + LATE_DAYS + ' يوم+)', stopped: 'وقفوا الشراء (' + STOP_DAYS + ' يوم+)', never: 'ما اشتغلوش خالص', unpaid: 'اشتروا ومادفعوش ولا قرش', top20: 'أعلى 20 مديونية' }[TAB];
  }

  /* ---------- تحليل المناديب ---------- */
  function repAnalysis() {
    var d = D() || {}, day = refDay();
    /* كل صفوف البيع اللي في النسخة — بما فيها أي فاتورة بتاريخ بعد آخر يوم
       (قاعدة المستخدم: مفيش cutoff مخفي في المعادلة؛ الفلاتر الزمنية بس هي اللي تقص). */
    var inv = (d.invoices || []).concat(d.futureInvoices || []);
    var byRep = {}, byCustRep = {};
    var total = 0;
    inv.forEach(function (v) {
      var kind = String(v.kind || 'sale');
      if (kind !== 'sale' && kind !== 'saleback') return;
      var dcv = (v.delegate_code != null && String(v.delegate_code).trim() !== '') ? v.delegate_code
        : ((v.delegate_cod != null && String(v.delegate_cod).trim() !== '') ? v.delegate_cod : v.delegate);
      var code = String(dcv == null ? '' : dcv).trim();
      var k = code || '__none__';
      var b = byRep[k] || (byRep[k] = { code: code, invoices: 0, sales: 0, returns: 0, collected: 0, months: {} });
      var debtor = num(v.debtor) || 0, cred = num(v.creditor) || 0, tot = num(v.total) || 0;
      /* صف «سداد نقدي» فلوس محصّلة، مش فاتورة: ميتحسبش في عدد الفواتير. */
      var isCashRow = /سداد/.test(String(v.statement || ''));
      if (kind === 'sale' && isCashRow) { b.collected += cred; return; }
      if (kind === 'sale') {
        var garbageF = tot === 0 && !(v.lines && v.lines.length) && !isCashRow && !v.is_opening_row;
        if (!garbageF) b.invoices++;
        /* إجمالي المبيعات = الإجمالي − الخصم (قرار المستخدم) */
        b.sales += Math.round((tot - (num(v.discount) || 0)) * 100) / 100;
        b.collected += cred;
        total += debtor;
        var mth = String(v.date || '').slice(0, 7);
        if (/^\d{4}-\d{2}$/.test(mth)) b.months[mth] = (b.months[mth] || 0) + debtor;
      } else { b.returns += tot || debtor; }
    });
    var cust = build().rows;
    cust.forEach(function (r) {
      var k = r.delegate || '__none__';
      var b = byCustRep[k] || (byCustRep[k] = { code: r.delegate, customers: 0, bal: 0, stopped: 0 });
      b.customers++; b.bal += r.bal;
      if (r.lastInv && r.daysInv != null && r.daysInv > STOP_DAYS) b.stopped++;
    });
    /* v244: ملف المبيعات هو مصدر تحليل المناديب — نفس عمود «اسم البائع» اللي شاشة
       المناديب بتقرا منه. الباك مالوش أسماء مناديب، فكان بيطلع «100% غير محدد». */
    var __sf = [];
    try { __sf = (window.HSX && window.HSX._srcGet) ? ((window.HSX._srcGet().rows || {}).sales || []) : []; } catch (eSF) { __sf = []; }
    if (__sf.length) {
      var fBy = {}, fTot = 0;
      __sf.forEach(function (r) {
        if (!r) return;
        var nm = String(r.seller || '').trim() || 'بدون مندوب';
        var o = fBy[nm] || (fBy[nm] = { code: nm, invoices: 0, sales: 0, collected: 0, returns: 0, months: {}, custSet: {} });
        var t = Number(r.total) || 0, pd = Number(r.paid) || 0;
        o.invoices++; o.sales += t; o.collected += pd; fTot += t;
        if (r.customer) o.custSet[String(r.customer)] = 1;
      });
      var fCust = {};
      Object.keys(fBy).forEach(function (k) {
        var o = fBy[k];
        fCust[k] = { code: k, customers: Object.keys(o.custSet).length, bal: o.sales, stopped: 0 };
        o.sales = Math.round(o.sales * 100) / 100; o.collected = Math.round(o.collected * 100) / 100;
      });
      return { byRep: fBy, byCustRep: fCust, total: Math.round(fTot * 100) / 100, day: day, fromFile: true };
    }
    return { byRep: byRep, byCustRep: byCustRep, total: total, day: day };
  }
  function repLabel(code, d) {
    if (!code || code === '__none__') return 'غير محدد';
    var r = ((d && d.delegates) || []).filter(function (x) { return String(x.code) === String(code); })[0];
    return r ? (String(r.name || '').trim() || ('مندوب ' + code)) : ('مندوب ' + code);
  }
  function repHtml() {
    var d = D() || {}, an = repAnalysis();
    /* الأكواد اللي مش في بطاقات العملاء وملهاش فواتير بتتجمع في سطر واحد
       بدل ما تتفرج عليها كأنها مناديب. */
    var knownCodes = {};
    build().rows.forEach(function (r) { if (r.delegate) knownCodes[r.delegate] = 1; });
    var unknownCodes = [];
    var keys = Object.keys(an.byRep).sort(function (a, b) { return an.byRep[b].sales - an.byRep[a].sales; })
      .filter(function (k) {
        var b = an.byRep[k];
        var code = String(b.code || '');
        var unknown = code && code !== '__none__' && !knownCodes[code] && !b.invoices;
        if (unknown) { unknownCodes.push(code); return false; }
        return true;
      });
    var rows = keys.map(function (k) {
      var b = an.byRep[k], c = an.byCustRep[k] || { customers: 0, bal: 0, stopped: 0 };
      var avg = b.invoices ? b.sales / b.invoices : 0;
      return '<div class="fu-rep" data-rep="' + esc(b.code || '') + '">' +
        '<div class="fu-rep-h"><b>' + esc(repLabel(b.code, d)) + '</b><span>' + b.invoices + ' فاتورة</span></div>' +
        '<div class="fu-rep-g">' +
        '<div><span>مبيعات الفواتير</span><b>' + money(b.sales) + '</b></div>' +
        '<div><span>مبيعات العملاء</span><b>' + money(c.bal) + '</b></div>' +
        '<div><span>المرتجعات</span><b>' + money(b.returns) + '</b></div>' +
        '<div><span>الصافي</span><b>' + money(b.sales - b.returns) + '</b></div>' +
        '<div><span>المحصّل</span><b>' + money(b.collected) + '</b></div>' +
        '<div><span>المتبقي</span><b>' + money(b.sales - b.collected) + '</b></div>' +
        '<div><span>متوسط الفاتورة</span><b>' + money(avg) + '</b></div>' +
        '<div><span>عدد العملاء</span><b>' + c.customers + '</b></div>' +
        '<div><span>وقفوا الشراء</span><b>' + c.stopped + '</b></div>' +
        '</div></div>';
    }).join('');
    var sum = keys.reduce(function (s, k) { return s + an.byRep[k].sales; }, 0);
    var biggest = keys.slice().sort(function (a, b) { return an.byRep[b].invoices - an.byRep[a].invoices; })[0];
    var share = biggest && an.byRep[biggest].invoices && sum ? Math.round(an.byRep[biggest].sales / sum * 100) : 0;
    /* v244: لما المصدر ملف المبيعات، مفيش «غير محدد» — الرسالة بتوصف الواقع بدل ما تقول
       للمالك إن 100% من مبيعاته مجهولة. */
    var warn;
    if (an.fromFile) {
      warn = (share >= 80 ? '<div class="fu-check" style="opacity:.85">أغلب المبيعات (' + share + '٪) مسجلة باسم «' + esc(repLabel(biggest, d)) + '» — ده طبيعي لو الشغل كله عليه.</div>' : '') +
        '<div class="fu-check" style="opacity:.85">المصدر: ملف المبيعات — عمود «اسم البائع» (نفس مصدر شاشة المناديب).</div>';
    } else {
      warn = share >= 80 ? '<div class="fu-warn">' + share + '٪ من المبيعات مسجلة على «' + esc(repLabel(biggest, d)) + '» — راجع إعداد المندوب الافتراضي في حساباتي. الأرقام دي مبيعات الفواتير؛ مبيعات العملاء (بند «customers.delegate») متوزعة طبيعي.</div>'
        + '<div class="fu-check" style="opacity:.85">النسخة (الباك) مفيهاش أسماء مناديب — ارفع ملف المبيعات عشان يظهر توزيع المناديب الحقيقي.</div>' : '';
    }
    var unknownLine = unknownCodes.length
      ? '<div class="fu-check" style="opacity:.8">أكواد مش معروفة في بطاقات العملاء وملهاش فواتير: ' + unknownCodes.map(esc).join(' · ') + '</div>'
      : '';
    return warn + '<div class="fu-reps">' + rows + '</div>' + unknownLine +
      '<div class="fu-check">مجموع مبيعات المناديب: <b>' + money(sum) + '</b> · إجمالي المبيعات: <b>' + money(an.total) + '</b> · ' + (Math.abs(sum - an.total) < 0.01 ? 'مطابق ✓' : 'فرق ' + money(sum - an.total)) + '</div>';
  }

  function render() {
    var v = document.getElementById('view-followup-x') || document.getElementById('view-followup');
    if (!v) {
      /* الشاشة بتتعمل هنا لو التنقل مامرّش عليها — قبل كده render() كانت بترجع
         من غير ما ترسم حاجة فتبان فاضية. */
      v = document.createElement('section');
      v.id = 'view-followup-x';
      v.className = 'view';
      (document.querySelector('.container') || document.body).appendChild(v);
    }
    var b = build();
    if (!b.ready) { v.innerHTML = '<div class="empty">ارفع نسخة البيانات الأول.</div>'; return; }
    var f = filtered();
    var neverCount = b.rows.filter(function (r) { return r.invCount === 0 && r.payCount === 0; }).length;
    var unpaidCount = b.rows.filter(function (r) { return r.invCount > 0 && r.payCount === 0; }).length;
    var lateCount = b.rows.filter(function (r) { return r.payCount > 0 && r.daysPay != null && r.daysPay > LATE_DAYS; }).length;
    v.innerHTML =
      '<div class="fu">' +
      chipsHtml() +
      '<div class="fu-search"><input id="fuQ" type="search" placeholder="بحث بالاسم" value="' + esc(Q) + '"></div>' +
      '<div class="fu-btns"><button type="button" class="chip" id="fuPrint">طباعة</button><button type="button" class="chip" id="fuXls">تصدير Excel</button><button type="button" class="chip" id="fuRefresh">تحديث البيانات</button></div>' +
      '<div class="fu-cards">' + (TAB === 'never' || TAB === 'unpaid' ? '' : card(titleOf(), f.rows.length)) +
        card('ما اشتغلوش خالص', neverCount) + card('اشتروا ومادفعوش', unpaidCount) + '</div>' +
      '<div class="fu-h">' + esc(titleOf()) + ' — يوم البيانات ' + esc(f.day) + '</div>' +
      tableHtml(f.rows) +
      '<div class="fu-h">تحليل المناديب</div>' + repHtml() +
      '</div>';
    var q = document.getElementById('fuQ');
    if (q) q.oninput = function () { Q = q.value; var keep = q.value; render(); var n = document.getElementById('fuQ'); if (n) { n.focus(); n.value = keep; } };
    Array.prototype.forEach.call(v.querySelectorAll('[data-fu-tab]'), function (btn) {
      btn.onclick = function () { TAB = btn.dataset.fuTab; render(); };
    });
    var pr = document.getElementById('fuPrint');
    if (pr) pr.onclick = function () {
      var rows = filtered().rows;
      var head = '<h2>' + esc(titleOf()) + ' — يوم البيانات ' + esc(f.day) + '</h2>';
      var tbl = '<table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr>' +
        ['العميل', 'الرصيد', 'آخر دفعة', 'عدد الأيام'].map(function (h) { return '<th style="border:1px solid #cbd5e1;background:#f1f5f9;padding:5px;text-align:right">' + h + '</th>'; }).join('') +
        '</tr></thead><tbody>' + rows.map(function (r) {
          var days = TAB === 'stopped' ? r.daysInv : r.daysPay;
          return '<tr><td style="border:1px solid #cbd5e1;padding:5px">' + esc(r.name) + '</td><td style="border:1px solid #cbd5e1;padding:5px">' + money(r.bal) + '</td><td style="border:1px solid #cbd5e1;padding:5px">' + (TAB === 'stopped' ? (r.lastInv || '—') : (r.lastPay || 'مفيش')) + '</td><td style="border:1px solid #cbd5e1;padding:5px">' + (days == null ? '—' : days) + '</td></tr>';
        }).join('') + '</tbody></table>';
      var fn = root.HSX && root.HSX.printVia;
      if (fn) fn('<div dir="rtl" style="font-family:Cairo,Arial,sans-serif;color:#111">' + head + tbl + '</div>');
      else root.print();
    };
    var xl = document.getElementById('fuXls');
    var fuCsv = function () {
      var rows = filtered().rows;
      var csv = '\ufeffالعميل,الكود,الرصيد,آخر دفعة,عدد الأيام\n' + rows.map(function (r) {
        var days = TAB === 'stopped' ? r.daysInv : r.daysPay;
        return [r.name, r.code, r.bal, (TAB === 'stopped' ? r.lastInv : r.lastPay) || '', days == null ? '' : days].map(function (x) { return '"' + String(x).replace(/"/g, '""') + '"'; }).join(',');
      }).join('\n');
      var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'followup-' + TAB + '-' + f.day + '.csv';
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); if (a.parentNode) a.parentNode.removeChild(a); }, 1500);
      if (root.toast) root.toast('مكتبة Excel ماتحمّلتش — اتصدّر CSV');
    };
    if (xl) xl.onclick = function () {
      var rows = filtered().rows;
      var headers = ['العميل', 'الكود', 'الرصيد', 'آخر دفعة', 'عدد الأيام'];
      var data = rows.map(function (r) {
        var days = TAB === 'stopped' ? r.daysInv : r.daysPay;
        return [r.name, r.code, r.bal, (TAB === 'stopped' ? (r.lastInv || '') : (r.lastPay || 'مفيش')), days == null ? '—' : days];
      });
      var fn = root.HSX && root.HSX._xlsx;
      if (!fn) { fuCsv(); return; }
      fn({ title: titleOf(), headers: headers, rows: data, file: 'followup-' + TAB + '-' + f.day + '.xlsx' }).then(function (ok) {
        if (ok) { if (root.toast) root.toast('اتنزّل ملف Excel (.xlsx)'); } else fuCsv();
      });
    };
    /* الشاشة بتتفعّل بعد الرسم: التنقل بيعيد ضبط الأصناف، فبنثبّت الحالة هنا. */
    v.classList.add('active'); v.style.display = 'block';
    var rf = document.getElementById('fuRefresh');
    if (rf) rf.onclick = function () { CACHE = null; render(); if (root.toast) root.toast('اتحدّث'); };
  }
  root.HSX_FOLLOWUP = { render: render, _build: build, _reps: repAnalysis, _setTab: function (t) { TAB = t; render(); } };
})();
