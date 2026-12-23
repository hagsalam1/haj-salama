/* hs-actions.js — ينقل أزرار الطباعة والواتساب والمدير الذكي من العائم إلى الشريط العلوي.
   اتعمل عشان hsx.js القديم المنشور لسه بيرسم شريط عائم فوق المحتوى. */
(function (root) {
  'use strict';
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
      b.innerHTML = b.innerHTML.replace(/طباعة \/ PDF|واتساب/g, '');
      b.title = id === 'hsxPrint' ? 'طباعة / PDF' : 'مشاركة على واتساب';
      b.setAttribute('aria-label', b.title);
      host.insertBefore(b, host.firstChild);
      moved = true;
    });
    if (bar && !bar.querySelector('button')) bar.style.display = 'none';
    if (bar) bar.style.display = 'none';
    var ai = document.getElementById('hsaiBtn');
    if (ai && !ai.dataset.hsMoved && ai.parentNode !== host) {
      ai.dataset.hsMoved = '1';
      ai.className = 'icon-btn hsai-top';
      ai.title = 'المدير الذكي';
      host.insertBefore(ai, host.firstChild);
      moved = true;
    }
    if (moved && root.HSX && root.HSX._icons) { try { root.HSX._icons.paint(); } catch (e) { } }
    if (moved && root.lucide && root.lucide.createIcons) { try { root.lucide.createIcons(); } catch (e) { } }
  }
  function boot() {
    move();
    try {
      new MutationObserver(function () { move(); }).observe(document.body, { childList: true, subtree: true });
    } catch (e) { }
    setTimeout(move, 800); setTimeout(move, 2500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof window === 'undefined' ? globalThis : window);
