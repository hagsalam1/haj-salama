/* numfmt.js — دالة تنسيق الأرقام الوحيدة في المنصة.
   القاعدة: الأعداد الصحيحة من غير كسور (12,500) والكسور بقرشين (12,500.25).
   أي شاشة بتعرض فلوس أو أعداد بتستخدم HSBI_FMT_MONEY / HSBI_FMT_INT من هنا. */
(function (root) {
  'use strict';

  function money(n) {
    if (n === null || n === undefined || n === '') return '—';
    var v = Number(n);
    if (!isFinite(v)) return '—';
    var r = Math.round(v * 100) / 100;
    var whole = Math.abs(r - Math.round(r)) < 0.005;
    return r.toLocaleString('en-US', {
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: whole ? 0 : 2
    });
  }

  function int(n) {
    if (n === null || n === undefined || n === '') return '—';
    var v = Number(n);
    if (!isFinite(v)) return '—';
    return Math.round(v).toLocaleString('en-US');
  }

  root.HSBI_FMT_MONEY = money;
  root.HSBI_FMT_INT = int;
  root.HSBI_NUM = { money: money, int: int };
})(typeof window !== 'undefined' ? window : globalThis);
if (typeof module !== 'undefined' && module.exports) module.exports = (typeof window !== 'undefined' ? window : globalThis).HSBI_NUM;
