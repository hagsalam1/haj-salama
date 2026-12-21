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
    var d = document.createElement('details');
    d.className = 'dn-more';
    var s = document.createElement('summary');
    s.textContent = title;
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

  window.HSBI_DECLUTTER = { run: run };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(run, 700); });
  else setTimeout(run, 700);
})();
