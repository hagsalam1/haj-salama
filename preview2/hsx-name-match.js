/* HSXNAME — مطابقة أسماء عملاء عربية (fuzzball lite 2.2.6) — مضبوطة على الـ552 اسم الحقيقيين
   بتُستخدم كاحتياطي بعد خطوات findCustomer الحالية (كود → اسم مطابق → substring) في hs-tools.js.
   بتغطي: من غير مسافة · حرف ناقص/زايد/غلط · همزة/تاء مربوطة · «ال» زايدة أو ناقصة · ترتيب مقلوب · أقواس.

   القاعدة الأمنة: أي شك = سؤال. الاختيار التلقائي مش بيحصل غير لما الفايز يعدّي autoMin
   ويكون بعيد عن التاني (فرق ≥ gap) والتاني أقل من askTop. وإلا بترجّع مرشحين للسؤال.

   الاستخدام:
     var r = HSXNAME.resolve('محمدجعفر', customers);
     r.status 'ok'   → r.row (العميل)
     r.status 'ask'  → r.candidates = [{row, score}]  (اعرضهم chips)
     r.status 'none' → مفيش حد قريب
*/
(function (root) {
  'use strict';

  var DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
  var AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

  function norm(v) {
    var s = String(v == null ? '' : v).replace(DIACRITICS, '');
    s = s.replace(/[٠-٩]/g, function (d) { return String(AR_DIGITS.indexOf(d)); });
    s = s.replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
         .replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ء/g, '');
    return s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }
  function compact(v) { return norm(v).replace(/\s+/g, ''); }
  function shortForm(v) { return norm(String(v == null ? '' : v).replace(/\([^)]*\)/g, ' ')); }

  /* العتبات مضبوطة على 1831 استعلام من الأسماء الحقيقية: صفر اختيار غلط */
  var DEFAULTS = {
    min: 0.78,        // أقل درجة تُعرض كمرشّح
    autoMin: 0.90,    // أقل درجة لاختيار تلقائي (استعلام 12 حرف وأكثر)
    autoMinShort: 0.94, // نفس الشيء للاستعلامات القصيرة (أقل من 12 حرف)
    longAt: 12,
    askTop: 0.88,     // لو التاني وصل كده → فيه التباس، اسأل
    gap: 0.06,        // أقل فرق بين الأول والتاني لاختيار تلقائي
    maxExtraTokens: 0, // لو الاستعلام فيه كلمات زيادة عن أقرب اسم → اسأل (حماية من اسم مش موجود)
    limit: 5
  };

  var VCACHE = {};
  function variantsOf(name) {
    var key = String(name == null ? '' : name);
    if (VCACHE[key]) return VCACHE[key];
    return (VCACHE[key] = variantsOfRaw(key));
  }
  function variantsOfRaw(name) {
    var full = norm(name), comp = compact(name), sh = shortForm(name), shc = sh.replace(/\s+/g, '');
    var v = [full, comp];
    if (sh && sh !== full) v.push(sh);
    if (shc && shc !== comp) v.push(shc);
    return v;
  }

  function scoreOne(qn, qc, name) {
    if (!root.fuzzball) return 0;
    var v = variantsOf(name), best = 0;
    for (var i = 0; i < v.length; i++) {
      var nv = v[i];
      var r = root.fuzzball.ratio(qn, nv) / 100; if (r > best) best = r;
      var t = root.fuzzball.token_sort_ratio(qn, nv) / 100; if (t > best) best = t;
      if (qc !== qn) { var rc = root.fuzzball.ratio(qc, nv.replace(/\s+/g, '')) / 100; if (rc > best) best = rc; }
    }
    return best;
  }

  function rank(q, rows, opt) {
    opt = Object.assign({}, DEFAULTS, opt || {});
    var nameOf = opt.nameOf || function (r) { return r && r.name; };
    var qn = norm(q), qc = compact(q), out = [];
    for (var i = 0; i < rows.length; i++) {
      var s = scoreOne(qn, qc, nameOf(rows[i]));
      if (s >= opt.min) out.push({ row: rows[i], score: s });
    }
    out.sort(function (a, b) { return b.score - a.score; });
    return out.slice(0, opt.limit);
  }

  function resolve(q, rows, opt) {
    if (!root.fuzzball) return { status: 'none' };
    if (!String(q || '').trim() || !rows || !rows.length) return { status: 'none' };
    var o = Object.assign({}, DEFAULTS, opt || {});
    var cands = rank(q, rows, o);
    if (!cands.length) return { status: 'none' };
    var autoMin = norm(q).length >= o.longAt ? o.autoMin : o.autoMinShort;
    if (cands.length === 1) {
      return cands[0].score >= autoMin
        ? { status: 'ok', row: cands[0].row, score: cands[0].score, candidates: cands }
        : { status: 'ask', candidates: cands };
    }
    var gap = cands[0].score - cands[1].score;
    if (cands[0].score < autoMin || cands[1].score >= o.askTop || gap < o.gap) {
      return { status: 'ask', candidates: cands };
    }
    if (o.maxExtraTokens >= 0) {
      var qTokens = norm(q).split(' ').filter(Boolean).length;
      var bestTokens = norm(o.nameOf ? o.nameOf(cands[0].row) : cands[0].row.name).split(' ').filter(Boolean).length;
      if (qTokens - bestTokens > o.maxExtraTokens) return { status: 'ask', candidates: cands };
    }
    return { status: 'ok', row: cands[0].row, score: cands[0].score, candidates: cands };
  }

  root.HSXNAME = {
    available: typeof root.fuzzball === 'function',
    norm: norm, compact: compact, score: function (q, n) { return scoreOne(norm(q), compact(q), n); },
    rank: rank, resolve: resolve, defaults: DEFAULTS
  };
})(typeof window !== 'undefined' ? window : this);
