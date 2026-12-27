/* hsx-selfcheck.js — تفتيش تلقائي للشاشات قبل المستخدم
   بيشتغل جوه المنصة نفسها: بيمشي الشاشات (الملاحة بتيجي من برّه)، وبيفحص كل شاشة:
   NaN / undefined / [object Object] / خلايا فاضية مكان أرقام / جدول فاضي / كارت صفر / أرقام مرجعية.
*/
(function (root) {
  'use strict';
  var BAD = ['NaN', 'undefined', '[object Object]', 'Infinity'];
  var NUMISH = /^[\d٠-٩,.\-−\s٪%]+$/;
  function txt(el) { return (el && el.innerText ? el.innerText : '').replace(/\s+/g, ' ').trim(); }

  function probe(opt) {
    opt = opt || {};
    var rootEl = document.querySelector(opt.root || 'main') || document.body;
    var all = rootEl.innerText || '';
    var problems = [];
    BAD.forEach(function (b) {
      var i = all.indexOf(b), n = 0;
      while (i >= 0 && n < 4) {
        problems.push({ kind: 'leak', sev: 3, detail: '«' + b + '» ظاهر: ' + all.slice(Math.max(0, i - 45), i + 45) });
        i = all.indexOf(b, i + b.length); n++;
      }
    });
    var cells = [].slice.call(rootEl.querySelectorAll('td,th,.val,.item-val,.amount,.balance'));
    var dashes = 0, empties = 0, nums = 0;
    cells.forEach(function (c) {
      var t = txt(c);
      if (t === '—' || t === '-' || t === '–') dashes++;
      else if (t === '') empties++;
      else if (NUMISH.test(t)) nums++;
    });
    if (empties) problems.push({ kind: 'empty_cell', sev: 2, detail: empties + ' خلية فاضية وسط جدول' });
    if (dashes) problems.push({ kind: 'dash_cell', sev: 1, detail: dashes + ' خلية فيها «—» بدل رقم' });
    /* عمود أكتر من 30% «—» أو فاضي = شاشة هتبان بايظة للمستخدم */
    [].slice.call(rootEl.querySelectorAll('table')).forEach(function (tb, ti) {
      var heads = [].slice.call(tb.querySelectorAll('thead th')).map(function (h) { return txt(h); });
      var trs = [].slice.call(tb.querySelectorAll('tbody tr'));
      if (!trs.length || !heads.length) return;
      heads.forEach(function (hn, ci) {
        var dash = 0, tot = 0;
        trs.forEach(function (tr) {
          var cell = tr.children[ci]; if (!cell) return;
          var t2 = txt(cell); tot++;
          if (t2 === '' || t2 === '—' || t2 === '-' || t2 === '–') dash++;
        });
        if (tot >= 5 && dash / tot > 0.3) problems.push({ kind: 'dash_column', sev: 3, detail: 'عمود «' + hn + '» فيه ' + Math.round((dash / tot) * 100) + '% فاضي/«—» — يا يتشال يا يتقال سببه' });
      });
    });
    var tableRows = rootEl.querySelectorAll('table tbody tr').length;
    var listRows = rootEl.querySelectorAll('.list > .item-row, .list > .item, .pc-card, .hsx-list > *, .plr-list > .plr-item, [data-hsx-cust], [data-hsx-inv]').length;
    var rows = Math.max(tableRows, listRows);
    /* صفر صفوف في شاشة المفروض فيها بيانات = فشل أحمر، مش «سليم».
       أداة بتعدّي الفاضي على إنه سليم مش هتلاقي خطأ أبدًا. */
    if (opt.expectRows && rows === 0) problems.push({ kind: 'empty_table', sev: 3, detail: 'جدول من غير أي صف' });
    if (opt.minRows && rows === 0) problems.push({ kind: 'empty_screen', sev: 3, detail: 'الشاشة فاضية — مفيش ولا صف (متوقع ' + opt.minRows + '+)' });
    else if (opt.minRows && rows < opt.minRows) problems.push({ kind: 'few_rows', sev: 2, detail: rows + ' صف بس (متوقع ' + opt.minRows + '+)' });
    var cards = [].slice.call(rootEl.querySelectorAll('.kpi,.stat,.card,.strip-item,.metric')).map(txt).filter(Boolean);
    var zeros = cards.filter(function (c) { return /(^|\s)0(\s|$)/.test(c) && /(عميل|مورد|فاتورة|صنف|رصيد|مبيعات)/.test(c); });
    if (zeros.length) problems.push({ kind: 'zero_card', sev: 1, detail: 'كارت قيمته صفر: ' + zeros.slice(0, 2).join(' | ') });
    var h = rootEl.querySelector('h1,h2');
    return { screen: txt(h) || document.title, rows: rows, cards: cards.slice(0, 10), numericCells: nums, problems: problems,
      sev: problems.reduce(function (a, p) { return Math.max(a, p.sev); }, 0) };
  }

  function expect(ref, data) {
    ref = ref || {}; var problems = [];
    var cmp = function (name, got, want, tol) {
      if (want == null) return;
      if (got == null || !isFinite(got)) { problems.push({ kind: 'missing', sev: 3, detail: name + ' مش محسوب' }); return; }
      if (Math.abs(got - want) > (tol == null ? 0.5 : tol)) problems.push({ kind: 'mismatch', sev: 3, detail: name + ': المتوقع ' + want + ' واللي ظهر ' + got });
    };
    if (data) {
      cmp('عدد العملاء', (data.customers || []).length, ref.customers);
      cmp('عدد الموردين', (data.suppliers || []).length, ref.suppliers);
      cmp('عدد الأصناف', (data.items || []).length, ref.items);
      cmp('عدد الفواتير', (data.invoices || []).length, ref.invoices);
    }
    return problems;
  }

  function run(screens, opt) {
    opt = opt || {}; var wait = opt.wait || 350; var report = []; var i = 0;
    function step() {
      if (i >= screens.length) {
        var bad = report.filter(function (r) { return r.problems.length; });
        return Promise.resolve({ screens: report.length, withProblems: bad.length,
          total: report.reduce(function (a, r) { return a + r.problems.length; }, 0), report: report });
      }
      var s = screens[i++];
      return Promise.resolve().then(function () { return s.go ? s.go() : null; })
        .then(function () { return new Promise(function (r) { setTimeout(r, wait); }); })
        .then(function () {
          var p = probe(s); p.name = s.name || p.screen;
          if (s.expect) p.problems = p.problems.concat(expect(s.expect));
          report.push(p); return step();
        });
    }
    return step();
  }

  function headline(r) {
    if (!r.withProblems) return 'فحصت ' + r.screens + ' شاشة — كله سليم.';
    return 'فحصت ' + r.screens + ' شاشة، فيها ' + r.withProblems + ' شاشة محتاجة مراجعة (' + r.total + ' ملاحظة).';
  }

  var api = { probe: probe, expect: expect, run: run, headline: headline };
  root.HSXCHECK = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
