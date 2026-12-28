/* v374 — calc.js: الحساب في مكان واحد.
   buildView() بترجّع الملخص الجاهز اللي الشاشة بترسمه: { calcVersion, savedAt, customers }.
   CALC_VERSION بيزيد مع أي تغيير في المعادلة أو شكل الملخص — وأي عرض محفوظ بإصدار
   قديم بيتبني من جديد بدل ما يترسم غلط. */
(function (root) {
  var CALC_VERSION = 2;

  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function r2(v) { return Math.round(num(v) * 100) / 100; }

  /* المدخل: نفس اللي الشاشة بتستخدمه (D() أو أي كائن فيه customers + totals). */
  function buildView(src, opts) {
    opts = opts || {};
    src = src || {};
    var list = Array.isArray(src.customers) ? src.customers : [];
    var customers = list.map(function (c) {
      return {
        id: String(c && c.code != null ? c.code : (c && c.id != null ? c.id : '')),
        name: String(c && (c.name || c.customer_name) || ''),
        balance: r2(c && (c.balance != null ? c.balance : c.bal))
      };
    }).filter(function (c) { return c.id !== ''; });

    var totals = src.totals || {};
    var out = {
      calcVersion: CALC_VERSION,
      savedAt: opts.savedAt || Date.now(),
      customers: customers,
      totals: {
        customers: totals.customers != null ? num(totals.customers) : customers.length,
        balances: totals.balances != null ? r2(totals.balances) : r2(customers.reduce(function (a, c) { return a + c.balance; }, 0)),
        sales: totals.sales != null ? r2(totals.sales) : null,
        payments: totals.payments != null ? r2(totals.payments) : null,
        suppliersDue: totals.suppliersDue != null ? r2(totals.suppliersDue) : null
      }
    };
    return out;
  }

  function isFresh(view) { return !!(view && Number(view.calcVersion) === CALC_VERSION && Array.isArray(view.customers)); }

  root.HSX_CALC = { CALC_VERSION: CALC_VERSION, buildView: buildView, isFresh: isFresh, round2: r2 };
})(typeof globalThis !== 'undefined' ? globalThis : this);
