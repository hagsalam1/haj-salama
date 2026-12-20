/* reps-local.js — أسماء البائعين (المندوبين) لكل فاتورة، من نسخة الباك نفسها.
   بيقرأ جدول سطور الفواتير (invoice) وعمود delegate_cod، وجدول الموظفين (employee)
   للأسماء. النتيجة بتتحفظ على الجهاز عشان تتحسب مرة واحدة بس. */
(function (root) {
  'use strict';
  var DB = 'hsbi-reps', STORE = 'map', KEY = 'current', VERSION = 1;

  function idb() {
    return new Promise(function (ok, no) {
      var r = indexedDB.open(DB, VERSION);
      r.onupgradeneeded = function () { var d = r.result; if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE); };
      r.onsuccess = function () { ok(r.result); };
      r.onerror = function () { no(r.error || new Error('تعذر فتح مخزن الأسماء')); };
    });
  }
  function readCache() {
    return idb().then(function (db) {
      return new Promise(function (ok, no) {
        var q = db.transaction(STORE, 'readonly').objectStore(STORE).get(KEY);
        q.onsuccess = function () { ok(q.result || null); };
        q.onerror = function () { no(q.error); };
      }).finally(function () { try { db.close(); } catch (e) { } });
    }).catch(function () { return null; });
  }
  function writeCache(payload) {
    return idb().then(function (db) {
      return new Promise(function (ok, no) {
        var q = db.transaction(STORE, 'readwrite').objectStore(STORE).put(payload, KEY);
        q.onsuccess = function () { ok(true); };
        q.onerror = function () { no(q.error); };
      }).finally(function () { try { db.close(); } catch (e) { } });
    }).catch(function () { return false; });
  }

  function fileKey(file) { return String(file && file.name || '') + '|' + String(file && file.size || 0); }

  async function build(file, onProgress) {
    if (!root.HSBAK) throw new Error('قارئ الفهرس مش محمّل.');
    onProgress && onProgress('بنجهز فهرس النسخة…');
    var db = await root.HSBAK.open(file, { onProgress: function (p) { onProgress && onProgress('بنقرأ فهرس القاعدة… ' + Math.round(p * 100) + '%'); } });
    if (!db.has('invoice')) throw new Error('جدول سطور الفواتير (invoice) مش موجود في النسخة، فمش ممكن نعرف اسم البائع.');
    onProgress && onProgress('بنقرأ سطور الفواتير وأسماء الموظفين…');
    var lines = await db.readRows('invoice', { limit: 400000 });
    var employees = db.has('employee') ? await db.readRows('employee', { limit: 5000 }) : { rows: [] };
    var numbers = {}, nullCount = 0, counted = 0;
    for (var i = 0; i < lines.rows.length; i++) {
      var r = lines.rows[i];
      var num = r.invoice_number != null ? String(r.invoice_number) : '';
      if (!num) continue;
      var code = r.delegate_cod;
      if (!(num in numbers)) {
        numbers[num] = (code == null || code === 0) ? null : Number(code);
        if (numbers[num] == null) nullCount++;
        counted++;
      }
    }
    var names = {};
    for (var e = 0; e < (employees.rows || []).length; e++) {
      var emp = employees.rows[e];
      if (emp && emp.employee_cod != null && emp.employee_name) names[String(emp.employee_cod)] = String(emp.employee_name).trim();
    }
    var payload = { key: fileKey(file), at: Date.now(), numbers: numbers, names: names, invoicesWithSeller: counted - nullCount, invoicesWithoutSeller: nullCount, rows: lines.rows.length };
    await writeCache(payload);
    return payload;
  }

  root.HSBI_REPS = {
    cached: readCache,
    build: build,
    key: fileKey,
    nameOf: function (payload, code) {
      if (code == null) return '';
      return (payload && payload.names && payload.names[String(code)]) || ('مندوب ' + code);
    }
  };
})(window);
