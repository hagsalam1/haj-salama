/* v377 — migrate.js: نقل مخزن الصفوف القديم (hsx-src-v1) لقاعدة crm-v2.
   قواعد صاحب المنصة:
   · مفيش مسح للقديم في النشرة دي — القراءة بترجع له لو النقل ما تمّش.
   · النقل: قراءة كل المفاتيح، كتابة في transaction واحدة، تحقق من الأعداد، بعدين flag.
   · أي فشل بيرجع للقديم بهدوء. */
(function (root) {
  var OLD_DB = 'hsx-src-v1', OK_KEY = 'src:ok', KEYS_KEY = 'src:keys', PFX = 'src:';

  function strict(v) {
    return JSON.stringify(v, function (k, x) {
      var r = this[k];
      if (r instanceof Map || r instanceof Set || r instanceof Date ||
          (typeof Blob !== 'undefined' && r instanceof Blob) ||
          (typeof ArrayBuffer !== 'undefined' && (r instanceof ArrayBuffer || ArrayBuffer.isView(r))))
        throw new Error('نوع ما يتحفظش في JSON: ' + k);
      return x;
    });
  }
  function count(v) {
    if (v == null) return 0;
    if (typeof v === 'string') { try { return count(JSON.parse(v)); } catch (e) { return 1; } }
    if (Array.isArray(v)) return v.length;
    if (typeof v === 'object') { var n = 0; Object.keys(v).forEach(function (k) { n += count(v[k]); }); return n; }
    return 1;
  }

  function readOld() {
    return new Promise(function (ok) {
      var idb = root.indexedDB;
      if (!idb) return ok(null);
      var r;
      try { r = idb.open(OLD_DB); } catch (e) { return ok(null); }
      var missing = false;
      r.onupgradeneeded = function () { missing = true; try { r.transaction.abort(); } catch (e) { } };
      r.onerror = function () { ok(null); };
      r.onblocked = function () { ok(null); };   /* v471: من غيرها كان ممكن يعلّق للأبد */
      r.onsuccess = function () {
        var db = r.result;
        if (!db || !db.objectStoreNames.length) { try { db && db.close(); } catch (e) { } return ok(null); }
        try {
          var tx = db.transaction(db.objectStoreNames[0]);
          var s = tx.objectStore(db.objectStoreNames[0]);
          var ks = s.getAllKeys(), vs = s.getAll();
          tx.oncomplete = function () {
            var out = {};
            try { ks.result.forEach(function (k, i) { out[String(k)] = vs.result[i]; }); } catch (e) { }
            try { db.close(); } catch (e) { }
            ok(out);
          };
          tx.onabort = function () { try { db.close(); } catch (e) { } ok(null); };
        } catch (e) { try { db.close(); } catch (e2) { } ok(null); }
      };
    });
  }

  function migrate(old) {
    if (!old || !count(old.rows)) return Promise.reject(new Error('rows فاضية'));
    var keys = Object.keys(old);
    var st = root.HSX_STORE;
    if (!st) return Promise.reject(new Error('HSX_STORE مش محمّل'));
    keys.forEach(function (k) { strict(old[k]); });
    var entries = keys.map(function (k) { return [PFX + k, old[k]]; });
    entries.push([KEYS_KEY, keys]);
    entries.push([OK_KEY, false]);
    return st.putAll(entries).then(function (okAll) {
      if (!okAll) throw new Error('الكتابة في crm-v2 فشلت');
      /* تحقق: العدد قبل = العدد بعد، لكل مفتاح. */
      return keys.reduce(function (chain, k) {
        return chain.then(function () {
          return st.get(PFX + k).then(function (back) {
            if (count(back) !== count(old[k])) throw new Error('عدم تطابق في العدد: ' + k);
            if (strict(back) !== strict(old[k])) throw new Error('عدم تطابق في المحتوى: ' + k);
          });
        });
      }, Promise.resolve()).then(function () {
        return st.putAll([[OK_KEY, true]]);
      });
    });
  }

  var __state = { ok: false, from: '', error: '', counts: {} };

  function loadSrc() {
    var st = root.HSX_STORE;
    if (!st) return Promise.resolve(null);
    return st.get(OK_KEY).then(function (ok) {
      if (ok === true) {
        return st.get(KEYS_KEY).then(function (keys) {
          keys = Array.isArray(keys) ? keys : [];
          return keys.reduce(function (chain, k) {
            return chain.then(function (acc) {
              return st.get(PFX + k).then(function (v) { acc[k] = v; return acc; });
            });
          }, Promise.resolve({})).then(function (out) {
            __state.ok = true; __state.from = 'crm-v2';
            return out;
          });
        });
      }
      return readOld().then(function (old) {
        if (!old) { __state.ok = false; __state.from = 'none'; return null; }
        return migrate(old).then(function () {
          __state.ok = true; __state.from = 'migrated';
          __state.counts = { rows: count(old.rows) };
          return old;
        }).catch(function (e) {
          __state.ok = false; __state.from = 'legacy'; __state.error = String(e && e.message || e);
          return old;   /* fallback: القديم لسه شغال */
        });
      });
    }).catch(function (e) {
      __state.ok = false; __state.error = String(e && e.message || e);
      return readOld();
    });
  }

  function saveSrc(k, v) {
    var st = root.HSX_STORE;
    if (!st) return Promise.resolve(false);
    return st.putAll([[PFX + k, v]]).then(function (ok) {
      if (!ok) return false;
      return st.get(KEYS_KEY).then(function (keys) {
        keys = Array.isArray(keys) ? keys.slice() : [];
        if (keys.indexOf(k) < 0) keys.push(k);
        return st.putAll([[KEYS_KEY, keys], [OK_KEY, true]]).then(function () { return true; });
      });
    });
  }

  /* واجهة موحّدة للقراءة والكتابة، ورا flag('db'):
     · القراءة من crm-v2 لما الـflag شغال، وإلا من المخزن القديم (fallback لو النقل ما تمّش).
     · الكتابة القديمة تفضل شغالة دايمًا + كتابة crm-v2 — عشان الرجوع يبقى آمن. */
  function flagOn(name) {
    try { return !!(root.HSX_FLAGS && root.HSX_FLAGS.flag && root.HSX_FLAGS.flag(name)); } catch (e) { return false; }
  }
  function getSrc(oldRead) {
    if (flagOn('db')) return loadSrc();
    return Promise.resolve().then(function () { return oldRead ? oldRead() : readOld(); });
  }
  function writeSrc(k, v, oldWrite) {
    var chain = Promise.resolve(true);
    if (oldWrite) chain = Promise.resolve().then(function () { return oldWrite(k, v); }).catch(function () { return false; });
    return chain.then(function () {
      return saveSrc(k, v).catch(function () {
        return root.HSX_STORE ? root.HSX_STORE.putAll([[OK_KEY, false]]).then(function () { return false; }) : false;
      });
    });
  }
  root.HSX_MIGRATE = { loadSrc: loadSrc, saveSrc: saveSrc, getSrc: getSrc, writeSrc: writeSrc, readOld: readOld,
    state: function () { return __state; }, count: count, strict: strict, OLD_DB: OLD_DB };
})(typeof globalThis !== 'undefined' ? globalThis : this);
