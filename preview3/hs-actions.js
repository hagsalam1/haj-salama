/* hs-actions.js — ينقل أزرار الطباعة والواتساب والمدير الذكي من العائم إلى الشريط العلوي.
   اتعمل عشان hsx.js القديم المنشور لسه بيرسم شريط عائم فوق المحتوى. */
(function (root) {
  'use strict';
  var SVG = {
    printer: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8" rx="1"/></svg>',
    chat: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>',
    spark: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z"/></svg>'
  };
  function move() {
    var host = document.querySelector('.topbar-end');
    if (!host) return;
    var bar = document.getElementById('hsxActions');
    var moved = false;
    ['hsxPrint', 'hsxShare'].forEach(function (id) {
      var b = document.getElementById(id);
      if (!b || b.dataset.hsMoved) return;
      b.dataset.hsMoved = '1';
      b.className = 'icon-btn';
      /* أيقونة SVG جوّه الزرار نفسه — مش معتمدين على Lucide عشان لو مامتحملش */
      b.innerHTML = (id === 'hsxPrint' ? SVG.printer : SVG.chat);
      b.title = id === 'hsxPrint' ? 'طباعة / PDF' : 'مشاركة على واتساب';
      b.setAttribute('aria-label', b.title);
      host.insertBefore(b, host.firstChild);
      moved = true;
    });
    if (bar && !bar.querySelector('button')) bar.style.display = 'none';
    if (bar) bar.style.display = 'none';
    var ai = document.getElementById('hsaiBtn');
    if (ai && !ai.querySelector('svg')) { ai.innerHTML = SVG.spark; moved = true; }
    if (ai && !ai.dataset.hsMoved && ai.parentNode !== host) {
      ai.dataset.hsMoved = '1';
      ai.className = 'icon-btn hsai-top';
      ai.innerHTML = SVG.spark;
      ai.title = 'المدير الذكي';
      host.insertBefore(ai, host.firstChild);
      moved = true;
    }
    if (moved && root.HSX && root.HSX._icons) { try { root.HSX._icons.paint(); } catch (e) { } }
    if (moved && root.lucide && root.lucide.createIcons) { try { root.lucide.createIcons(); } catch (e) { } }
  }
  function boot() {
    move();
    /* v473: move() كان بيتنفّذ مع كل تغيير في الصفحة. بقى throttle 180 مللي،
       والمراقب بيتفصل بعد 12 ثانية (الشريط اتركب خلاص). */
    try {
      var __t = 0;
      var mo = new MutationObserver(function () {
        if (__t) return;
        __t = setTimeout(function () { __t = 0; try { move(); } catch (e) { } }, 180);
      });
      mo.observe(document.body, { childList: true, subtree: true });
      setTimeout(function () { try { mo.disconnect(); } catch (e) { } }, 12000);
    } catch (e) { }
    setTimeout(move, 800); setTimeout(move, 2500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof window === 'undefined' ? globalThis : window);
