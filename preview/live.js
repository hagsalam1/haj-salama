/* تحديث تلقائي بعد أي رفع نسخة: نلف HSBI_USE_DATA ونبلّغ المكوّنات مرة واحدة لكل رفع. */
(function () {
  'use strict';
  var subs = [];
  var scheduled = false;
  function fire() { subs.forEach(function (f) { try { f(); } catch (e) {} }); }
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(function () { scheduled = false; fire(); }, 700);
  }
  function wrap() {
    var orig = window.HSBI_USE_DATA;
    if (!orig || orig.__hsbiLive) return;
    var w = function () { var r = orig.apply(this, arguments); schedule(); return r; };
    w.__hsbiLive = true;
    window.HSBI_USE_DATA = w;
  }
  window.HSBI_LIVE = { on: function (f) { if (typeof f === 'function') subs.push(f); }, refresh: schedule };
  wrap();
  var n = 0;
  var t = setInterval(function () { wrap(); if (++n > 60) clearInterval(t); }, 1000);
})();
