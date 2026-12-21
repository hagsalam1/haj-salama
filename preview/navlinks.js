/* ربط التنقل: كارت الرقم يفتح شاشته، والتنبيه يفتح القائمة المفلترة.
   مفيش أي تغيير في الحساب — تنقل وعرض بس. */
(function () {
  'use strict';
  var LAST = 'hsbi:last-tab:v1';
  var MAP = [
    [/مشتريات|موردين|المورد/, 'purchases'],
    [/مخزون|أصناف|الحد الأدنى/, 'inventory'],
    [/عميل|عملاء|مديون/, 'customers'],
    [/ربح|هامش|تكلفة/, 'profit'],
    [/مبيعات|بيع|مرتجع/, 'sales'],
    [/خزنة|بنك|شيك/, 'treasury']
  ];
  function btn(t) { return document.querySelector('.ntab[data-t="' + t + '"]') || document.querySelector('button[data-t="' + t + '"]') || document.querySelector('[data-t="' + t + '"]'); }
  function go(t) {
    if (!t) return false;
    var b = btn(t);
    if (!b) return false;
    b.click();
    try { localStorage.setItem(LAST, t); } catch (e) {}
    /* بنسيب التطبيق هو اللي يفتح القسم. أي محاولة إجبار من برّه بتتصادم مع مؤقّتاته
       وبتخلي الشاشة ترمش — فالتنقل بيضغط الزرار الحقيقي وبس. */
    try { setTimeout(function () { var sec = document.getElementById('t-' + t); if (sec) sec.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 120); } catch (e) {}
    return true;
  }
  function guess(el) {
    var s = String(el.textContent || '').slice(0, 80);
    for (var i = 0; i < MAP.length; i++) if (MAP[i][0].test(s)) return MAP[i][1];
    return '';
  }
  window.HSBI_GO = go;

  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('[data-goto]') : null;
    if (el) { e.preventDefault(); go(el.getAttribute('data-goto')); return; }
    var k = e.target && e.target.closest ? e.target.closest('.kpi') : null;
    if (!k) return;
    var t = guess(k);
    if (!t) return;
    k.style.cursor = 'pointer';
    k.setAttribute('role', 'link');
    k.title = 'افتح ' + t;
    go(t);
  }, false);

  /* التنبيهات: «زيادة أسعار الشراء» بتفتح قائمة الأسعار على الأصناف اللي زادت. */
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('[data-open="buy-rise"]') : null;
    if (!a) return;
    e.preventDefault();
    go('purchases');
    setTimeout(function () {
      var b = document.querySelector('.pl-up-btn');
      if (b && !b.classList.contains('on')) b.click();
    }, 350);
  }, false);
})();
