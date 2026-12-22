/* جسر بين الهيكل الجديد (7 شاشات) وشاشاتنا القديمة (رفع النسخة، النسخة المشفرة، التشخيص…)
   ستايل جديد للكل، ومنطق الشاشات القديمة زي ما هو — مفيش أي حساب هنا. */
(function () {
  'use strict';
  var LEGACY = [
    ['upload', 'رفع النسخة'], ['vault', 'النسخة المشفرة'], ['reports', 'التقارير'],
    ['customers', 'العملاء'], ['invoices', 'الفواتير'], ['ageing', 'أعمار الديون'],
    ['treasury', 'الخزنة'], ['notes', 'الملاحظات'], ['diag', 'التشخيص'],
    ['search', 'البحث'], ['loginlog', 'سجل الدخول']
  ];
  function id(x) { return document.getElementById(x); }
  function container() { return document.querySelector('.container'); }
  function hideLegacy() {
    var c = container(); if (!c) return;
    Array.prototype.forEach.call(c.querySelectorAll('section[id^="t-"]'), function (sec) {
      sec.classList.add('hide');
      sec.style.display = '';
      var home = id('hsOld'); if (home) home.appendChild(sec);
    });
  }
  function openLegacy(key) {
    var sec = id('t-' + key), c = container();
    if (!sec || !c) return;
    Array.prototype.forEach.call(document.querySelectorAll('.view'), function (v) { v.classList.remove('active'); });
    hideLegacy();
    c.appendChild(sec);
    sec.classList.remove('hide');
    sec.style.display = 'block';
    var label = (LEGACY.filter(function (x) { return x[0] === key; })[0] || [])[1] || '';
    var t = id('hsTitle'), sub = id('hsSub');
    if (t) t.textContent = label;
    if (sub) sub.textContent = 'شاشة تفاصيل — نفس بيانات المنصة';
    var sh = id('moreSheet'), bd = id('moreBackdrop');
    if (sh) sh.hidden = true; if (bd) bd.hidden = true;
    window.scrollTo({ top: 0, behavior: 'auto' });
    try { window.dispatchEvent(new Event('resize')); } catch (e) {}
  }
  window.HSBI_LEGACY_OPEN = openLegacy;
  (function patchGo() {
    var n = 0;
    (function loop() {
      var u = window.HSBI_UI;
      if (u && typeof u.go === 'function' && !u.__hsPatched) {
        var g = u.go;
        u.go = function () { hideLegacy(); return g.apply(this, arguments); };
        u.__hsPatched = true;
        return;
      }
      if (n++ < 40) setTimeout(loop, 150);
    })();
  })();

  function patchMore() {
    var g = id('moreGrid'); if (!g || g.dataset.legacyPatched === '1') return;
    g.dataset.legacyPatched = '1';
    var wrap = document.createElement('div');
    wrap.className = 'more-legacy';
    wrap.innerHTML = '<div class="sheet-title" style="margin:10px 0 6px">شاشات المنصة</div>' +
      LEGACY.map(function (x) {
        return '<button type="button" class="more-btn" data-legacy="' + x[0] + '">' + x[1] + '</button>';
      }).join('');
    g.appendChild(wrap);
    Array.prototype.forEach.call(wrap.querySelectorAll('[data-legacy]'), function (b) {
      b.onclick = function () { openLegacy(b.dataset.legacy); };
    });
  }
  /* أي تنقل في الهيكل الجديد بيقفل الشاشة القديمة */
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-go],#btnMore') : null;
    if (t) { hideLegacy(); }
  }, true);
  /* المزيد بيتعاد رسمه كل مرة، فبنرقّعه بعد كل تنقل */
  document.addEventListener('click', function () { setTimeout(patchMore, 30); }, false);
  var tries = 0;
  var iv = setInterval(function () {
    tries++;
    patchMore();
    if ((id('moreGrid') && id('moreGrid').dataset.legacyPatched === '1') || tries > 60) clearInterval(iv);
  }, 400);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(patchMore, 600); });
  else setTimeout(patchMore, 600);
})();
