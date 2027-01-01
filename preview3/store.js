/* v374 — store.js: تخزين موثوق في IndexedDB (قاعدة crm-v2 · مخزن kv).
   قاعدة واحدة، transaction واحدة لكل كتابة (يا تنجح كلها يا القديم يفضل)،
   ضغط gzip لو المتصفح بيدعمه، وطلب تخزين دائم من المتصفح.
   لو الجهاز مش فيه IndexedDB (زي بيئة الاختبار) بيرجع localStorage — نفس الواجهة. */
(function (root) {
  var DB = 'crm-v2', STORE = 'kv', VER = 1, _db = null, _opening = null;
  var LS_PREFIX = 'crm-v2:';

  function hasIDB() { try { return !!(root.indexedDB && root.indexedDB.open); } catch (e) { return false; } }

  function open() {
    if (_db) return Promise.resolve(_db);
    if (_opening) return _opening;
    if (!hasIDB()) return Promise.resolve(null);
    _opening = new Promise(function (res) {
      var r;
      try { r = root.indexedDB.open(DB, VER); } catch (e) { _opening = null; return res(null); }
      r.onupgradeneeded = function () { try { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE); } catch (e) { } };
      r.onsuccess = function () { _db = r.result; res(_db); };
      /* v471: لو الفتح فشل أو اتحجب، _opening لازم يتصفّر عشان المحاولة الجاية
         تفتح من جديد — قبل كده كان بيفضل وعد فاشل محفوظ للأبد. */
      r.onerror = function () { _opening = null; res(null); };
      r.onblocked = function () { _opening = null; res(null); };
    });
    return _opening;
  }

  function compress(text) {
    if (!root.CompressionStream || typeof root.Blob !== 'function' || !root.Response) return Promise.resolve({ z: 0, s: text });
    try {
      var cs = new root.CompressionStream('gzip');
      var stream = new root.Blob([text]).stream().pipeThrough(cs);
      return new root.Response(stream).arrayBuffer().then(function (buf) { return { z: 1, b: buf }; });
    } catch (e) { return Promise.resolve({ z: 0, s: text }); }
  }

  function decompress(rec) {
    if (!rec || rec.z !== 1) return Promise.resolve(rec ? rec.s : null);
    if (!root.DecompressionStream || !root.Response) return Promise.resolve(null);
    try {
      var ds = new root.DecompressionStream('gzip');
      var stream = new root.Blob([rec.b]).stream().pipeThrough(ds);
      return new root.Response(stream).text();
    } catch (e) { return Promise.resolve(null); }
  }

  function set(key, value) {
    var text;
    try { text = JSON.stringify(value); } catch (e) { return Promise.reject(e); }
    return compress(text).then(function (rec) {
      return open().then(function (db) {
        if (!db) { try { root.localStorage.setItem(LS_PREFIX + key, JSON.stringify(rec)); return true; } catch (e) { return false; } }
        return new Promise(function (res) {
          var t;
          try { t = db.transaction(STORE, 'readwrite'); } catch (e) { return res(false); }
          /* transaction واحدة: put واحد وبس، مفيش حالة وسط. */
          t.objectStore(STORE).put(rec, key);
          t.oncomplete = function () { res(true); };
          t.onerror = function () { res(false); };
          t.onabort = function () { res(false); };
        });
      });
    });
  }

  function get(key) {
    return open().then(function (db) {
      if (!db) {
        var raw = null;
        try { raw = JSON.parse(root.localStorage.getItem(LS_PREFIX + key) || 'null'); } catch (e) { raw = null; }
        return decompress(raw);
      }
      return new Promise(function (res) {
        var t, req;
        try { t = db.transaction(STORE, 'readonly'); } catch (e) { return res(null); }
        req = t.objectStore(STORE).get(key);
        /* v657 (ESLint type-aware): وعد مش منتظر — بنمسك الفشل صريح بدل ما يضيع. */
        req.onsuccess = function () { decompress(req.result).then(res, function () { res(null); }); };
        req.onerror = function () { res(null); };
      });
    }).then(function (text) {
      if (text == null) return null;
      try { return JSON.parse(text); } catch (e) { return null; }
    });
  }

  function del(key) {
    return open().then(function (db) {
      if (!db) { try { root.localStorage.removeItem(LS_PREFIX + key); } catch (e) { } return true; }
      return new Promise(function (res) {
        var t;
        try { t = db.transaction(STORE, 'readwrite'); } catch (e) { return res(false); }
        t.objectStore(STORE).delete(key);
        t.oncomplete = function () { res(true); };
        t.onerror = function () { res(false); };
      });
    });
  }

  function clear() {
    return open().then(function (db) {
      if (!db) {
        try {
          var ls = root.localStorage || {}, doomed = [];
          if (typeof ls.length === 'number' && typeof ls.key === 'function') {
            for (var i = 0; i < ls.length; i++) { var kk = ls.key(i); if (kk && kk.indexOf(LS_PREFIX) === 0) doomed.push(kk); }
          } else {
            Object.keys(ls).forEach(function (k) { if (k.indexOf(LS_PREFIX) === 0) doomed.push(k); });
          }
          doomed.forEach(function (k) { ls.removeItem(k); });
        } catch (e) { }
        return true;
      }
      return new Promise(function (res) {
        var t;
        try { t = db.transaction(STORE, 'readwrite'); } catch (e) { return res(false); }
        t.objectStore(STORE).clear();
        t.oncomplete = function () { res(true); };
        t.onerror = function () { res(false); };
      });
    });
  }

  /* putAll: كل المفاتيح في transaction واحدة — يا كلها تتكتب يا مفيش حاجة. */
  function putAll(entries) {
    entries = Array.isArray(entries) ? entries : [];
    if (!entries.length) return Promise.resolve(true);
    return Promise.all(entries.map(function (e) {
      var text;
      try { text = JSON.stringify(e[1]); } catch (err) { return Promise.reject(err); }
      return compress(text).then(function (rec) { return [e[0], rec]; });
    })).then(function (recs) {
      return open().then(function (db) {
        if (!db) {
          try { recs.forEach(function (r) { root.localStorage.setItem(LS_PREFIX + r[0], JSON.stringify(r[1])); }); return true; } catch (e) { return false; }
        }
        return new Promise(function (res) {
          var t;
          try { t = db.transaction(STORE, 'readwrite'); } catch (e) { return res(false); }
          var os = t.objectStore(STORE);
          recs.forEach(function (r) { os.put(r[1], r[0]); });
          t.oncomplete = function () { res(true); };
          t.onerror = function () { res(false); };
          t.onabort = function () { res(false); };
        });
      });
    });
  }

  function persist() {
    try {
      if (root.navigator && root.navigator.storage && root.navigator.storage.persist) return root.navigator.storage.persist();
    } catch (e) { }
    return Promise.resolve(false);
  }

  root.HSX_STORE = { set: set, get: get, putAll: putAll, del: del, clear: clear, persist: persist, dbName: DB, storeName: STORE, hasIDB: hasIDB };
})(typeof globalThis !== 'undefined' ? globalThis : this);
