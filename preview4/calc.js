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
  /* v491 (مراجعة): r2 بتفضل ترجّع رقم دايمًا لأنها بتغذّي حساب المحرك — لو رجّعت null
     أي مجموع بيبقى NaN. للعرض «غير متاح» فيه r2n اللي بترجّع null. */
  function r2(v) { var n = Number(v); return Math.round((isFinite(n) ? n : 0) * 100) / 100; }
  function r2n(v) { if (v == null || v === '') return null; var n = Number(v); return isFinite(n) ? Math.round(n * 100) / 100 : null; }
  /* v471: num كانت مستخدمة هنا ومش معرّفة في الملف — أي totals.customers جاهزة
     كانت بترمي ReferenceError وتوقف buildView. */
  function num(v) { var n = Number(v); return isFinite(n) ? n : null; }
  try { root.HSX_ROUND2 = r2; } catch (eR) { }


  /* المدخل: نفس اللي الشاشة بتستخدمه (D() أو أي كائن فيه customers + totals). */
  function buildView(src, opts) {
    opts = opts || {};
    /* v490 (ملاحظة المراجعة): الملخص المحفوظ كان بيتحقق من رقم الصيغة بس، مش من
       بصمة البيانات — فجهاز عنده view قديم كان بيعتبره طازة ويعرض أرقام قديمة
       بعد رفع جديد. بقت بصمة البيانات جزء من الملخص ومن شرط التحقق. */
    var __sig = String(opts.dataSig || src.dataSig || '');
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
      dataSig: __sig,
      savedAt: opts.savedAt || Date.now(),
      customers: customers,
      totals: {
        customers: (totals.customers != null && num(totals.customers) != null) ? num(totals.customers) : customers.length,
        balances: totals.balances != null ? r2(totals.balances) : r2(customers.reduce(function (a, c) { return a + c.balance; }, 0)),
        sales: totals.sales != null ? r2(totals.sales) : null,
        payments: totals.payments != null ? r2(totals.payments) : null,
        /* v490: نفس أرقام الشاشة بالحرف — التحصيل من paidInvoices والمديونية من net.
           قبل كده الكاش كان بيرسم payments/balances والشاشة paidInvoices/net،
           فكان يبان رقمين لنفس الحاجة. */
        paidInvoices: totals.paidInvoices != null ? r2(totals.paidInvoices) : (totals.payments != null ? r2(totals.payments) : null),
        /* v491 (قرار المستخدم): «إجمالي التحصيلات» = ملف الدفعات − المرتجعات، مطابق لملفات
           حساباتي بالقرش. المدفوع داخل الفواتير بيفضل متاح لوحده في paidInvoices. */
        collections: totals.collections != null ? r2(totals.collections)
          : ((totals.payments != null && totals.returns != null) ? r2(Number(totals.payments) - Number(totals.returns)) : null),
        net: totals.net != null ? r2(totals.net) : (totals.balances != null ? r2(totals.balances) : null),
        suppliersDue: totals.suppliersDue != null ? r2(totals.suppliersDue) : null,
        /* v490: قيمة المخزون محسوبة وقت الرفع (نفس قواعد شاشة المخزون) عشان
           الشاشة تفتح جاهزة على جهاز المندوب من غير حساب من ملف المخزون. */
        stock: (totals.stock && typeof totals.stock === 'object') ? {
          value: totals.stock.value != null ? r2(totals.stock.value) : null,
          items: totals.stock.items != null ? Number(totals.stock.items) : 0,
          negValue: totals.stock.negValue != null ? r2(totals.stock.negValue) : 0,
          negItems: totals.stock.negItems != null ? Number(totals.stock.negItems) : 0,
          complete: !!totals.stock.complete
        } : null
      }
    };
    return out;
  }

  /* v490: شرط الطزاجة = نفس صيغة الحساب + نفس بصمة البيانات (لو معروف). */
  function isFresh(view, dataSig) {
    if (!view || Number(view.calcVersion) !== CALC_VERSION || !Array.isArray(view.customers)) return false;
    var want = String(dataSig == null ? '' : dataSig);
    if (!want) return true;
    return String(view.dataSig || '') === want;
  }

  root.HSX_CALC = { CALC_VERSION: CALC_VERSION, buildView: buildView, isFresh: isFresh, round2: r2, round2n: r2n };
})(typeof globalThis !== 'undefined' ? globalThis : this);
