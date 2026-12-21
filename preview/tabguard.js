/* تحصين فتح التبويبات: لو رسم أي تبويب رمى خطأ، القسم بيفضل مخفي ومفيش حاجة بتحصل
   للمستخدم. هنا بنتأكد بعد الضغط إن القسم اتفتح فعلًا، ولو لأ بنفتحه إحنا. قراءة فقط. */
(function () {
  'use strict';
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('.ntab[data-t]') : null;
    if (!b) return;
    var t = b.dataset.t;
    if (!t) return;
    setTimeout(function () {
      var sec = document.getElementById('t-' + t);
      if (!sec) return;
      var hidden = sec.classList.contains('hide') || getComputedStyle(sec).display === 'none';
      if (!hidden) return;
      try { if (window.HSBI_OWNER_AREA) window.HSBI_OWNER_AREA(t); } catch (err) {}
    }, 400);
  }, true);
})();
