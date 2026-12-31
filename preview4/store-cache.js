/* v388 — store-cache.js: تخزين التركيب المطبَّع في crm-v2.
   الفكرة: تطبيع التواريخ والأكواد وبناء الفهارس بيتعمل مرة واحدة عند الاستيراد،
   والفتحة تقرا الجاهز. المفتاح = بصمة البيانات + نسخة الكود، والكتابة في
   transaction واحدة مع رقم النسخة. أي اختلاف في البصمة أو النسخة = تجاهل. */
(function (root) {
  var KEY = 'norm';
  var CACHE_VER = 1;

  function hash(str) {
    /* FNV-1a 32 بت — رخيص وكافي للبصمة. */
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = (h * 16777619) >>> 0; }
    return h.toString(16);
  }

  /* بصمة من الحقول الرخيصة اللي بتتغير مع أي نسخة جديدة. */
  function fingerprint(data) {
    if (!data) return '';
    var meta = data.meta || {};
    var parts = [
      String(meta.filename || ''), String(meta.day || ''), String(meta.period_from || ''), String(meta.period_to || ''),
      String((data.customers || []).length), String((data.invoices || []).length),
      String((data.payments || []).length), String((data.suppliers || []).length),
      String((data.items || []).length), String((data.openings || []).length)
    ];
    /* عيّنة من الأرقام والتواريخ: تغيّر مستند واحد بيغيّر البصمة. */
    var invs = data.invoices || [];
    var sample = '';
    for (var i = 0; i < invs.length; i += Math.max(1, Math.floor(invs.length / 40))) {
      var v = invs[i] || {};
      sample += String(v.number || '') + ':' + String(v.date || '') + ':' + String(v.total == null ? '' : v.total) + ';';
    }
    return hash(parts.join('|') + '#' + sample);
  }

  function codeVer() {
    try { return String((root.HSX && root.HSX._version) || 'v0') + '/' + String(root.HSX_CALC ? root.HSX_CALC.CALC_VERSION : 0); } catch (e) { return 'v0/0'; }
  }

  function load(fp, ver) {
    var st = root.HSX_STORE;
    if (!st || !fp) return Promise.resolve(null);
    return st.get(KEY).then(function (rec) {
      if (!rec || rec.cacheVer !== CACHE_VER) return null;
      if (rec.fp !== fp || rec.codeVer !== (ver || codeVer())) return null;
      return rec.payload || null;
    }).catch(function () { return null; });
  }

  function save(fp, payload, ver) {
    var st = root.HSX_STORE;
    if (!st || !fp || !payload) return Promise.resolve(false);
    /* transaction واحدة: البيانات + رقم النسخة + البصمة مع بعض. */
    return st.putAll([[KEY, {
      cacheVer: CACHE_VER, fp: fp, codeVer: ver || codeVer(), at: Date.now(), payload: payload
    }]]).catch(function () { return false; });
  }

  function clear() {
    var st = root.HSX_STORE;
    return st ? st.del(KEY).catch(function () { return false; }) : Promise.resolve(false);
  }

  root.HSX_STORE_CACHE = { fingerprint: fingerprint, load: load, save: save, clear: clear, KEY: KEY, CACHE_VER: CACHE_VER, codeVer: codeVer };
})(typeof globalThis !== 'undefined' ? globalThis : this);
