/* تخفيف الشاشات: كل تبويب يبدأ بأهم عناصره، وأي بلوك تاني يتحول لسطر واحد «تفاصيل»
   قابل للفتح — مش بيتشال بالكامل عشان مفيش معلومة تضيع. قراءة فقط، صفر كتابة. */
(function () {
  'use strict';
  /* البلوكات اللي بتتحول لـ«تفاصيل» في كل تبويب (بترتيب الظهور) */
  var RULES = {
    't-sales': { collapse: [['.charts', 'رسوم المبيعات'], ['.panel', 'تفاصيل الشهور والمناديب']] },
    't-purchases': { collapse: [['#purchasesArea', 'تفاصيل المشتريات (المدفوعات والأسعار)']] },
    't-inventory': { collapse: [['.card', 'تفاصيل المخزون (النواقص والراكد والحركة)']] },
    't-reports': { collapse: [['#followupReports', 'تقارير المتابعة']] }
  };


  function wrap(el, title) {
    if (!el || el.dataset.dnCollapsed === '1') return;
    var h = el.querySelector('h1,h2,h3,h4');
    var label = (h && h.textContent.trim()) || title;
    var d = document.createElement('details');
    d.className = 'dn-more';
    var s = document.createElement('summary');
    s.textContent = label;
    d.appendChild(s);
    el.parentNode.insertBefore(d, el);
    d.appendChild(el);
    el.dataset.dnCollapsed = '1';
  }

  function run() {
    Object.keys(RULES).forEach(function (secId) {
      var sec = document.getElementById(secId);
      if (!sec) return;
      RULES[secId].collapse.forEach(function (pair) {
        Array.prototype.forEach.call(sec.querySelectorAll(pair[0]), function (el) {
          if (el.closest('.dn-more')) return;
          if (el.parentElement !== sec) return;
          wrap(el, pair[1]);
        });
      });
    });
  }

  /* الرئيسية: ٤ أرقام أساسية فوق والباقي ورا زر */
  function runHome() {
    var home = document.getElementById('t-home');
    if (!home) return;
    var n = markExtras(home, 4);
    if (n > 0) ensureToggle(home, 'dnHomeMore', n);
  }

  /* المبيعات: ٣ أرقام كبيرة فوق والباقي مخفي ورا زر «بقية الأرقام».
     بنعلّم الكروت كلاس بدل ما ننقلها، عشان لو الشاشة أعادت الرسم ما يتبوّش الترتيب. */
  function markExtras(sec, keep) {
    if (!sec) return 0;
    var cards = Array.prototype.slice.call(sec.querySelectorAll('.kpi'));
    cards.forEach(function (c, i) { c.classList.toggle('dn-kpi-extra', i >= keep); });
    return Math.max(0, cards.length - keep);
  }
  function ensureToggle(sec, id, count) {
    var btn = document.getElementById(id);
    if (!btn) {
      btn = document.createElement('button');
      btn.id = id;
      btn.type = 'button';
      btn.className = 'dn-kpi-toggle';
      btn.onclick = function () {
        sec.classList.toggle('dn-show-extra');
        btn.textContent = (sec.classList.contains('dn-show-extra') ? 'إخفاء بقية الأرقام (' : 'بقية الأرقام (') + count + ')';
      };
      var lastKpi = sec.querySelector('.kpi');
      var grid = lastKpi ? (lastKpi.closest('.dash-kpis') || lastKpi.parentNode) : null;
      if (grid && grid.parentNode) grid.parentNode.insertBefore(btn, grid.nextSibling);
      else sec.insertBefore(btn, sec.firstChild);
    }
    if (!sec.classList.contains('dn-show-extra')) btn.textContent = 'بقية الأرقام (' + count + ')';
  }
  function runSales() {
    var sec = document.getElementById('t-sales');
    if (!sec) return;
    var n = markExtras(sec, 3);
    if (n > 0) ensureToggle(sec, 'dnSalesMore', n);
  }


  /* التقارير: معاينة أول ١٠ سطور بس، والباقي ورا «اعرض كل السطور» */
  function runReports() {
    var sec = document.getElementById('t-reports');
    if (!sec) return;
    var tbl = sec.querySelector('.report-table');
    if (!tbl) return;
    var all = Array.prototype.slice.call(tbl.querySelectorAll('tr'));
    var rows = all.filter(function (r) { return !r.querySelector('th') && r.querySelector('td'); });
    if (rows.length <= 10) return;
    var open = sec.classList.contains('dn-rep-open');
    rows.forEach(function (r, i) { r.style.display = (i >= 10 && !open) ? 'none' : ''; });
    var btn = document.getElementById('dnRepMore');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'dnRepMore';
      btn.type = 'button';
      btn.className = 'dn-kpi-toggle';
      btn.onclick = function () {
        sec.classList.toggle('dn-rep-open');
        var o = sec.classList.contains('dn-rep-open');
        rows.forEach(function (r, i) { r.style.display = (i >= 10 && !o) ? 'none' : ''; });
        btn.textContent = (o ? 'اعرض أقل' : 'اعرض كل السطور (' + rows.length + ')');
      };
      var wrapEl = tbl.closest('.report-table-wrap') || tbl.parentNode;
      wrapEl.parentNode.insertBefore(btn, wrapEl.nextSibling);
    }
    btn.textContent = (open ? 'اعرض أقل' : 'اعرض كل السطور (' + rows.length + ')');
  }

  function runAll() { try { run(); } catch (e) {} try { runHome(); } catch (e) {} try { runSales(); } catch (e) {} try { runReports(); } catch (e) {} }

  window.HSBI_DECLUTTER = { run: runAll };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(runAll, 700); });
  else setTimeout(runAll, 700);
  /* الشاشات بترسم بعد تحميل البيانات: نعيد المحاولة بحد أقصى ١٢ مرة بعد الفتح */
  (function () {
    var n = 0;
    var t = setInterval(function () {
      n++;
      try { runAll(); } catch (e) {}
      if (n >= 25) clearInterval(t);
    }, 800);
  })();
  /* بعد أي رفع نسخة أو رجوع للرئيسية، نعيد الترتيب */
  (function () {
    var orig = window.HSBI_USE_DATA;
    if (typeof orig === 'function' && !orig.__wrapped) {
      var wrapped = function () { var r = orig.apply(this, arguments); setTimeout(runAll, 900); return r; };
      wrapped.__wrapped = true;
      window.HSBI_USE_DATA = wrapped;
    }
    document.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('.ntab[data-t="home"],.ntab[data-t="sales"]') : null;
      if (b) setTimeout(runAll, 300);
    }, true);
  })();
  if (window.HSBI_LIVE) window.HSBI_LIVE.on(function () { try { runAll(); } catch (e) {} });
})();
