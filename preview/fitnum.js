/* fitnum.js — الرقم لازم يظهر كامل: لو أطول من مكانه، نصغّر خطه هو بس (من غير اختصار).
   بيتنادى بعد كل رسم وكل تغيير حجم شاشة. */
(function (root) {
  'use strict';
  var MIN = 10;
  /* المكان المتاح فعليًا للعنصر: صندوقه هو، أو المساحة الداخلية لأبوه لو كان متمدّد بالمحتوى. */
  function roomFor(n) {
    var own = n.clientWidth || 0;
    var box = n.parentElement;
    var inner = own;
    if (box) {
      var cs = getComputedStyle(box);
      inner = box.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
    }
    if (!own) return inner;
    if (!inner || inner < 0) return own;
    return Math.min(own, inner);
  }
  function fitOne(n) {
    var base = parseFloat(n.dataset.fitBase || '') || parseFloat(getComputedStyle(n).fontSize) || 16;
    n.dataset.fitBase = base;
    n.style.setProperty('white-space', 'nowrap', 'important');
    /* التصميم بيحدد مقاس الأرقام بـ !important، فالتصغير لازم يكون أهم منها. */
    var size = parseFloat(n.dataset.fitSize || '') || base;
    n.style.setProperty('font-size', size + 'px', 'important');
    var guard = 0;
    while (n.scrollWidth > roomFor(n) + 1 && size > MIN && guard++ < 60) {
      size -= 1;
      n.style.setProperty('font-size', size + 'px', 'important');
    }
    n.dataset.fitSize = size;
  }
  function fitAll() {
    var nodes = document.querySelectorAll('.kpi .val bdi, .kpi .val, .tbl td.num, .logcount, .i3 b, .invoice-kpis b, .sumtiles b, .report-totals b, .kv b, .stat b, .area-block .item b');
    for (var i = 0; i < nodes.length; i++) fitOne(nodes[i]);
  }
  var t = null;
  function later() { clearTimeout(t); t = setTimeout(fitAll, 60); }
  root.HSBI_FIT = { run: fitAll, later: later };
  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', later);
    root.addEventListener('resize', later);
    root.addEventListener('load', later);
  }
})(typeof window !== 'undefined' ? window : globalThis);
