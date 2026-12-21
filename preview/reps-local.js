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

  /* الأسماء بتيجي من مسار الاستخراج اللي أنتجت أرقام المبيعات المتحققة
     (ext.sale_invoices + ext.employees)، مش من قارئ الفهرس: جدول invoice فيه
     بيطلع صفوف غلط، وأي اسم من هناك يبقى تخمين.
     وبنقبل كود المندوب بس لو موجود فعلًا في جدول الموظفين — غير كده «بدون مندوب». */
  async function build(file, onProgress) {
    onProgress && onProgress('بنقرا أسماء المندوبين من النسخة المستخرجة…');
    var ext = (root.HSBI_LAST_RAW && root.HSBI_LAST_RAW.ext) || null;
    if (!ext && root.HSBI_GET_DATA) { var d = root.HSBI_GET_DATA(); ext = d && d.ext ? d.ext : null; }
    if (!ext) throw new Error('النسخة لسه ما اتقرأتش، فمفيش أسماء مناديب.');
    var sales = Array.isArray(ext.sale_invoices) ? ext.sale_invoices : [];
    if (!sales.length) throw new Error('جدول فواتير البيع مش مقروء من النسخة، فمش ممكن نعرف اسم البائع.');
    var names = {};
    var emps = Array.isArray(ext.employees) ? ext.employees : [];
    for (var e = 0; e < emps.length; e++) {
      var emp = emps[e];
      if (emp && emp.code != null && emp.name) names[String(emp.code)] = String(emp.name).trim();
    }
    var known = Object.keys(names).length;
    var numbers = {}, nullCount = 0, counted = 0, unmatched = 0;
    for (var i = 0; i < sales.length; i++) {
      var v = sales[i];
      if (!v || v.number == null) continue;
      var num = String(v.number);
      if (num in numbers) continue;
      var code = v.delegate_code;
      var ok = code != null && code !== 0 && names[String(code)] != null;
      numbers[num] = ok ? Number(code) : null;
      if (!ok) { nullCount++; if (code != null && code !== 0) unmatched++; }
      counted++;
    }
    var payload = {
      key: fileKey(file), at: Date.now(), numbers: numbers, names: names,
      invoicesWithSeller: counted - nullCount, invoicesWithoutSeller: nullCount,
      unmatchedSellerCodes: unmatched, employeeNames: known,
      source: 'extractor', rows: sales.length
    };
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
