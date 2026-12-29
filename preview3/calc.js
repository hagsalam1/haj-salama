/* v374 — calc.js: الحساب في مكان واحد.
   buildView() بترجّع الملخص الجاهز اللي الشاشة بترسمه: { calcVersion, savedAt, customers }.
   CALC_VERSION بيزيد مع أي تغيير في المعادلة أو شكل الملخص — وأي عرض محفوظ بإصدار
   قديم بيتبني من جديد بدل ما يترسم غلط. */
(function (root) {
  /* v455 (R3 — ملاحظة المراجع): رقم صيغة الحساب في مكان واحد. calc.js هو المصدر
     وبيحطه على root.HSX_FORMULA_V، وhsx7.js بيقراه — عشان CALC_VERSION
     وSUM_FORMULA_V ما يختلفوش تاني. */
  var CALC_VERSION = 3;
  try { root.HSX_FORMULA_V = CALC_VERSION; } catch (eV) { }
  /* تقريب الفلوس في مكان واحد كمان (R3): نفس الدالة للشاشة وللمحرك. */
  function r2(v) { var n = Number(v); return Math.round((isFinite(n) ? n : 0) * 100) / 100; }
  /* v471: num كانت مستخدمة هنا ومش معرّفة في الملف — أي totals.customers جاهزة
     كانت بترمي ReferenceError وتوقف buildView. */
  function num(v) { var n = Number(v); return isFinite(n) ? n : null; }
  try { root.HSX_ROUND2 = r2; } catch (eR) { }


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
        customers: (totals.customers != null && num(totals.customers) != null) ? num(totals.customers) : customers.length,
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
