/* نسخة العمل محفوظة على الجهاز: بعد أول رفع، الفتحة الجاية بتفتح على نفس البيانات
   بدون اختيار ملف وبدون إعادة قراءة 190 ميجا. مخزن منفصل عن الخزنة المشفرة. */
(function (root) {
  'use strict';
  /* مفتاح واحد للسلوك ده: شغّال على نسخة الاختبار بس، ومقفول في الإنتاج. */
  /* نسخة العمل شغالة في كل مكان: لو الجهاز فيه نسخة محفوظة، التطبيق يفتح عليها
     بدل ما يطلب رفع الملف كل مرة. */
  const WORKING_COPY_ENABLED = true;
  const DB = 'hsbi-working-copy', STORE = 'dataset', KEY = 'current', VERSION = 1;
  const api = {};

  function open() {
    return new Promise((ok, no) => {
      const r = indexedDB.open(DB, VERSION);
      r.onupgradeneeded = () => { const db = r.result; if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE); };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error || Error('تعذر فتح مخزن النسخة'));
      r.onblocked = () => no(Error('أغلق التبويب الآخر ثم حاول تاني.'));
    });
  }
  function tx(db, mode) { return db.transaction(STORE, mode).objectStore(STORE); }

  api.save = async function (D, meta) {
    if (!WORKING_COPY_ENABLED) return { ok: false, reason: 'مقفول في هذا البناء' };
    if (!D || !D.meta) return { ok: false, reason: 'مفيش بيانات تحفظ' };
    const db = await open();
    /* بنحفظ الجداول الخام زي ما القارئ طلعها، مش D المشتقة (فيها Maps ومراجع دائرية).
       عند التحميل بنعيد بناء D بـHSBI_DATASET.shape عشان كل المشتقات تتولد من جديد. */
    const raw = (D && D._raw) || (window.HSBI_LAST_RAW) || null;
    if (!raw) return { ok: false, reason: 'الجداول الخام مش متاحة للحفظ' };
    let json = '';
    try { json = JSON.stringify(raw); } catch (e) { return { ok: false, reason: 'الحفظ فشل: ' + (e && e.name || 'Error') + ' — ' + (e && e.message || '') }; }
    const withLines = (raw.invoices || []).filter(v => v && Array.isArray(v.lines) && v.lines.length).length;
    if (!withLines) return { ok: false, reason: 'النسخة من غير سطور فواتير، مش هتتحفظ' };
    const payload = { at: new Date().toISOString(), schema: 2, meta: meta || {}, json };
    try {
      await new Promise((ok, no) => { const s = tx(db, 'readwrite'); const q = s.put(payload, KEY); q.onsuccess = ok; q.onerror = () => no(q.error); });
      return { ok: true, at: payload.at };
    } catch (e) {
      const quota = e && (e.name === 'QuotaExceededError' || /quota/i.test(String(e.message || '')));
      const msg = quota ? 'مساحة الجهاز مش كافية لحفظ النسخة' : 'الحفظ فشل: ' + (e && e.name || 'Error') + ' — ' + (e && e.message || '');
      try { console.error('[working-copy]', e); } catch (_) { }
      return { ok: false, quota: !!quota, reason: msg };
    } finally { try { db.close(); } catch (e) { } }
  };

  api.load = async function () {
    if (!WORKING_COPY_ENABLED) return null;
    try {
      const db = await open();
      const payload = await new Promise((ok, no) => { const q = tx(db, 'readonly').get(KEY); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
      try { db.close(); } catch (e) { }
      if (!payload || !payload.json) return null;
      /* النسخة القديمة اللي اتحفظت قبل ما سطور الفواتير تتحفظ مش بنستخدمها:
         كانت بتخلي الفاتورة تفتح من غير أصناف. بنرجّع المستخدم لشاشة الرفع بدل كده. */
      if (payload.schema !== 2) return null;
      let raw = null; try { raw = JSON.parse(payload.json); } catch (e) { return null; }
      if (!raw || !raw.meta) return null;
      const withLines = (raw.invoices || []).filter(v => v && Array.isArray(v.lines) && v.lines.length).length;
      if (!withLines) return null;
      let data = raw;
      try { if (root.HSBI_DATASET && root.HSBI_DATASET.shape) data = root.HSBI_DATASET.shape(raw, { filename: (payload.meta && payload.meta.filename) || 'نسخة محفوظة' }); } catch (e) { return null; }
      if (!data || !data.meta || data.meta.ok !== true) return null;
      return { at: payload.at, meta: payload.meta, data };
    } catch (e) { return null; }
  };

  api.clear = async function () {
    try { const db = await open(); await new Promise((ok, no) => { const q = tx(db, 'readwrite').delete(KEY); q.onsuccess = ok; q.onerror = () => no(q.error); }); db.close(); return true; } catch (e) { return false; }
  };

  api.enabled = WORKING_COPY_ENABLED;
  api.describe = function (payload) {
    if (!payload) return '';
    const m = payload.meta || {}, d = (payload.data && payload.data.meta) || {};
    return (m.filename || d.filename || 'نسخة محفوظة') + (d.period_from ? ' · من ' + d.period_from + ' إلى ' + d.period_to : '');
  };

  /* بنلف دالة تركيب البيانات نفسها، مش بنستنى حدث: أي قراءة ناجحة بتحفظ. */
  function wrapApply(){
    const orig = root.HSBI_USE_DATA;
    if (!orig || orig.__cacheWrapped) return;
    const wrapped = function(next, source){
      const out = orig.apply(this, arguments);
      try {
        const raw = root.HSBI_LAST_RAW || null;
        if (WORKING_COPY_ENABLED && raw) {
          api.save({ _raw: raw, meta: next && next.meta }, { filename: next && next.meta && next.meta.filename, day: next && next.meta && next.meta.day })
            .then(r => { const line = document.getElementById('cacheNote');
              if (line) line.textContent = r.ok ? 'النسخة محفوظة على الجهاز، وهتفتح لوحدها المرة الجاية. مسح بيانات المتصفح بيمسحها.'
                : 'النسخة مش اتحفظت على الجهاز: ' + (r.reason || 'سبب غير معروف');
              if (!r.ok) console.error('[working-copy]', r.reason); })
            .catch(e => { console.error('[working-copy]', e); });
        } else if (WORKING_COPY_ENABLED && !raw) {
          const line = document.getElementById('cacheNote');
          if (line) line.textContent = 'النسخة مش اتحفظت: الجداول الخام مش متاحة.';
        }
      } catch (e) { console.error('[working-copy]', e); }
      return out;
    };
    wrapped.__cacheWrapped = true;
    root.HSBI_USE_DATA = wrapped;
  }
  wrapApply();
  document.addEventListener('DOMContentLoaded', wrapApply);
  document.addEventListener('hsbi-local-data', async () => {
    if (!WORKING_COPY_ENABLED) return;
    try {
      const D = root.HSBI_GET_DATA && root.HSBI_GET_DATA();
      if (!D) return;
      const r = await api.save(D, { filename: D.meta && D.meta.filename, day: D.meta && D.meta.day });
      if (!r.ok) {
        const line = document.getElementById('cacheNote');
        if (line) line.textContent = 'النسخة مش اتحفظت على الجهاز: ' + (r.reason || 'سبب غير معروف');
        try { console.error('[working-copy]', r.reason); } catch (_) { }
      } else {
        const line = document.getElementById('cacheNote');
        if (line) line.textContent = 'النسخة محفوظة على الجهاز، وهتفتح لوحدها المرة الجاية. مسح بيانات المتصفح بيمسحها.';
      }
    } catch (e) { }
  });

  root.HSBI_DATASET_CACHE = api;

  document.addEventListener('DOMContentLoaded', async () => {
    if (!WORKING_COPY_ENABLED || root.HSBI_HAS_DATA) return;
    const payload = await api.load();
    if (!payload) return;
    if (!root.HSBI_USE_DATA) return;
    try {
      root.HSBI_USE_DATA(payload.data, 'local-file');
      /* بعد ما التطبيق يخلص تشغيله: بنستنى لحد ما يهدى وبعدين نحوّله للرئيسية. */
      let tries = 0;
      const settle = setInterval(() => {
        tries++;
        try {
          if (root.HSBI_HAS_DATA && root.HSBI_OWNER_AREA) {
            const up = document.getElementById('t-upload');
            const visible = up && !up.classList.contains('hide');
            if (visible || tries > 6) {
              root.HSBI_OWNER_AREA('home');
              /* بنرسم بطاقاتنا بعد التحويل مباشرة، عشان اللي يشوفه بعد إعادة الفتح هو نفس الشكل المعتمد. */
              try { if (root.HSBI_HOME_V2 && root.HSBI_HOME_V2.render) root.HSBI_HOME_V2.render(root.HSBI_GET_DATA()); } catch (e) { }
            }
          }
        } catch (e) { }
        if (tries >= 12) clearInterval(settle);
      }, 350);
      const line = document.getElementById('cacheNote');
      if (line) line.textContent = 'النسخة المحفوظة على الجهاز: ' + api.describe(payload);
    } catch (e) { }
  });
})(window);
