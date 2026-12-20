/* طبقة النسخ (snapshots) — الشكل الجديد للتخزين على Firestore.
   كل رفعة بقت نسخة كاملة بتاريخها: مستندات مجزّأة بحجم 256 كيلو،
   ومستند نسخة واحد فيه الملخّص وخريطة الأجزاء، ومؤشر meta/current
   بيقول أنهي نسخة هي المعروضة.

   بنثبت معرّف نسخة واحدة ونقرأ كل أجزائها المطلوبة قبل عرض أي أرقام منها. */
(function () {
  var CHUNK_BYTES = 256 * 1024;     // هدف حجم الجزء
  var HARD_BYTES = 700 * 1024;      // سقف أمان تحت حد 1 ميجا للمستند
  var BATCH_BYTES = 2 * 1024 * 1024; // أقصى حجم في دفعة كتابة واحدة
  var SLOTS = { main: "main", daily: "daily" };   // خانتين بس: نسخة أساسية محمية، ونسخة يومية بتتبدّل
  var SNAP = "company/data/snapshots";
  var META = "meta";

  var te = new TextEncoder();
  function bytesOf(v) { return te.encode(JSON.stringify(v)).length; }
  function pad(n) { return ("000" + n).slice(-3); }
  function existsOf(snap) {
    if (!snap) return false;
    return typeof snap.exists === "function" ? !!snap.exists() : !!snap.exists;
  }
  function nowMs() { return Date.now(); }
  function today(d) {
    d = d || new Date();
    var parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(d);
    var p={};parts.forEach(function(x){p[x.type]=x.value;});return p.year+"-"+p.month+"-"+p.day;
  }
  function newVersionId(date) {
    return "v" + date.replace(/-/g, "") + "-" + nowMs().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
  }


  /* ---------- طبقة توافق ----------
     التطبيق بيوصل Firestore بشكلين: modular (getDoc/setDoc/writeBatch)
     أو compat (db.doc/db.collection/db.batch). الاتنين بيتحوّلوا لواجهة واحدة. */
  function api(fb) {
    if (typeof fb.getDoc === "function") {
      return {
        docRef: function (path) { return fb.doc(fb.db, path); },
        collPath: function (path) { return path; },
        getDoc: function (ref) { return fb.getDoc(ref); },
        getColl: function (path) { return fb.getDocs(fb.collection(fb.db, path)); },
        setDoc: function (ref, body) { return fb.setDoc(ref, body); },
        deleteDoc: function (ref) { return fb.deleteDoc(ref); },
        transaction: typeof fb.runTransaction === "function" ? function (fn) { return fb.runTransaction(fb.db,fn); } : null,
        batch: function () {
          var b = fb.writeBatch(fb.db);
          return { set: function (r, body) { b.set(r, body); }, del: function (r) { b.delete(r); }, commit: function () { return b.commit(); } };
        }
      };
    }
    var db = fb.db || fb;
    return {
      docRef: function (path) { return db.doc(path); },
      collPath: function (path) { return path; },
      getDoc: function (ref) { return ref.get(); },
      getColl: function (path) { return db.collection(path).get(); },
      setDoc: function (ref, body) { return ref.set(body); },
      deleteDoc: function (ref) { return ref.delete(); },
      transaction: typeof db.runTransaction === "function" ? function (fn) { return db.runTransaction(fn); } : null,
      batch: function () {
        var b = db.batch();
        return { set: function (r, body) { b.set(r, body); }, del: function (r) { b.delete(r); }, commit: function () { return b.commit(); } };
      }
    };
  }

  /* ---------- الكاتب ---------- */
  function makeWriter(fb, opts) {
    opts = opts || {};
    var date = opts.date || today();
    var vid = opts.versionId || newVersionId(date);
    var tables = {};        // name -> {i, cur:[], curBytes, chunks:[{id,count,bytes}]}
    var pending = [];       // عمليات كتابة لم تُنفّذ
    var pendingBytes = 0;
    var stored = 0;
    var failed = null;
    var dayTotals = [];   // ملخّص الأيام بيتجمّع وقت الكتابة، فالشاشة الرئيسية ماتقراش جدول

    function t(name) {
      if (!tables[name]) tables[name] = { i: 0, cur: [], curBytes: 0, chunks: [] };
      return tables[name];
    }
    var A = api(fb);
    if(opts.atomic&&!A.transaction)throw new Error("Firestore transaction support is required");
    var published=false;
    function chunkRef(name, i) {
      return A.docRef(SNAP + "/" + vid + "/chunks/" + name + "-" + pad(i));
    }
    function queueWrite(ref, body) {
      pending.push({ ref: ref, body: body });
      pendingBytes += bytesOf(body);
    }
    async function flushPending(force) {
      if (!pending.length) return;
      if (!force && pendingBytes < BATCH_BYTES) return;
      var batch = A.batch();
      pending.forEach(function (op) { batch.set(op.ref, op.body); });
      await batch.commit();
      stored += pending.length;
      pending = []; pendingBytes = 0;
    }
    async function flushTable(name, force) {
      var tb = t(name);
      if (!tb.cur.length) return;
      if (!force && tb.curBytes < CHUNK_BYTES) return;
      var id = name + "-" + pad(tb.i);
      var body = { table: name, i: tb.i, rows: tb.cur };
      queueWrite(chunkRef(name, tb.i), body);
      tb.chunks.push({ id: id, count: tb.cur.length, bytes: bytesOf(body) });
      tb.i += 1; tb.cur = []; tb.curBytes = 0;
      await flushPending(false);
    }

    return {
      versionId: vid,
      date: date,
      /* يستقبل دفعة مستندات من محرّك القراءة: [{c, id, body}] */
      async add(docs) {
        for (var k = 0; k < docs.length; k++) {
          var d = docs[k];
          var name = d.c || "other";
          var row = d.body;
          if (row && typeof row === "object" && !Array.isArray(row)) {
            row = Object.assign({}, row);
            if (d.id !== undefined && row.id === undefined) row.id = d.id;
          }
          var sz = bytesOf(row);
          var tb = t(name);
          if (tb.cur.length && tb.curBytes + sz > HARD_BYTES) await flushTable(name, true);
          if (name === "days" && row && typeof row === "object") {
            dayTotals.push({ d: row.date, t: row.total, n: (row.count !== undefined ? row.count : (row.invoices || []).length) });
          }
          tb.cur.push(row); tb.curBytes += sz;
          if (tb.curBytes >= CHUNK_BYTES) await flushTable(name, true);
        }
        return { staged: stored + pending.length };
      },

      /* يقفل النسخة: يكتب الأجزاء الباقية، ثم يتحقق منها، ثم يبدّل مؤشر الخانة.
         slot = daily (افتراضي) أو main. الخانة الأساسية مابتتبدّلش ولا بتتمسح. */
      async finish(summary, fin) {
        fin = fin || {};
        var slot = fin.slot === SLOTS.main ? SLOTS.main : SLOTS.daily;
        var names = Object.keys(tables);
        for (var i = 0; i < names.length; i++) await flushTable(names[i], true);
        await flushPending(true);

        var chunks = {}, totalBytes = 0, docCount = 0, counts = {};
        names.forEach(function (n) {
          chunks[n] = tables[n].chunks;
          counts[n] = tables[n].chunks.reduce(function (a, c) { return a + c.count; }, 0);
          totalBytes += tables[n].chunks.reduce(function (a, c) { return a + c.bytes; }, 0);
          docCount += tables[n].chunks.length;
        });

        var pointer=A.docRef(META + "/" + slot), previous=null;
        var version = {
          schema: 2,
          slot: slot,
          date: date,
          createdAt: nowMs(),
          fileName: (opts.fileName || "").slice(0, 200),
          fileBytes: Number(opts.fileBytes || 0),
          counts: counts,
          chunks: chunks,
          chunkBytes: totalBytes,
          docCount: docCount + 1,
          summary: Object.assign({}, summary || {}, { day_totals: dayTotals }),
          status: "complete"
        };

        // 1) تحقق: كل جزء موجود وبنفس عدد السجلات
        var verified=0, needed=[];
        for(var name of names)for(var desc of chunks[name])needed.push({name:name,desc:desc});
        for(var by=0;by<needed.length;by+=8){
          var countsInBatch=await Promise.all(needed.slice(by,by+8).map(async function(item){
            var got=await A.getDoc(A.docRef(SNAP+"/"+vid+"/chunks/"+item.desc.id));
            if(!existsOf(got))throw new Error("جزء مش موجود بعد الكتابة: "+item.desc.id);
            var part=got.data(), rows=part.rows;
            if(part.table!==item.name||!Number.isInteger(part.i)||item.desc.id!==item.name+"-"+pad(part.i)||!Array.isArray(rows)||rows.length!==item.desc.count)throw new Error("جزء ناقص أو مختلف: "+item.desc.id);
            return rows.length;
          }));
          verified+=countsInBatch.reduce(function(total,n){return total+n;},0);
        }
        // The candidate is complete but invisible until the slot transaction commits.
        await A.setDoc(A.docRef(SNAP + "/" + vid), version);
        var viewRef=A.docRef(META+"/view"), view={slot:slot,updatedAt:nowMs()};
        function validatePrev(old){
          var data=existsOf(old)?(old.data()||{}):{};
          if(slot===SLOTS.main&&existsOf(old))throw new Error("النسخة الأساسية موجودة بالفعل ومش بتتبدّل");
          var pending=Array.isArray(data.cleanupPending)?data.cleanupPending.filter(function(x){return typeof x==="string"&&x&&x!==vid;}):[];
          return {active:data.active||null,pending:pending};
        }
        var prevState;
        if(A.transaction){
          prevState=await A.transaction(async function(tx){
            var before=validatePrev(await tx.get(pointer));
            var cleanup=slot===SLOTS.daily?[before.active].concat(before.pending).filter(function(x,i,a){return x&&x!==vid&&a.indexOf(x)===i;}):[];
            var next={active:vid,slot:slot,date:date,updatedAt:nowMs(),cleanupPending:cleanup};
            tx.set(pointer,next);
            if(fin.view!==false)tx.set(viewRef,view);
            return before;
          });
          published=true;
        }else{
          // Compatibility for the local preview and existing in-memory harness only.
          prevState=validatePrev(await A.getDoc(pointer));
          var cleanup=slot===SLOTS.daily?[prevState.active].concat(prevState.pending).filter(function(x,i,a){return x&&x!==vid&&a.indexOf(x)===i;}):[];
          await A.setDoc(pointer,{active:vid,slot:slot,date:date,updatedAt:nowMs(),cleanupPending:cleanup});published=true;
          if(fin.view!==false)try{await A.setDoc(viewRef,view);}catch(e){}
        }
        previous=prevState&&prevState.active;
        // Retry every previously failed daily cleanup, but never touch the main slot.
        var removed=[], cleanupFailed=false, pendingCleanup=[];
        if(slot===SLOTS.daily){
          var cleanupIds=[previous].concat(prevState.pending||[]).filter(function(x,i,a){return x&&x!==vid&&a.indexOf(x)===i;});
          for(var cleanupId of cleanupIds){
            try{await removeVersion(fb,cleanupId);removed.push(cleanupId);}
            catch(e){cleanupFailed=true;pendingCleanup.push(cleanupId);}
          }
          if(A.transaction){
            await A.transaction(async function(tx){
              var current=await tx.get(pointer);
              if(existsOf(current)&&(current.data()||{}).active===vid){
                var data=current.data()||{};data.cleanupPending=pendingCleanup;tx.set(pointer,data);
              }
            });
          }else{
            var current=await A.getDoc(pointer);
            if(existsOf(current)&&(current.data()||{}).active===vid){var data=current.data()||{};data.cleanupPending=pendingCleanup;await A.setDoc(pointer,data);}
          }
        }
        return {
          versionId: vid, slot: slot, date: date, counts: counts, docCount: docCount + 1,
          verified: verified, bytes: totalBytes + bytesOf(version), chunks: chunks, removed: removed, cleanupFailed: cleanupFailed
        };
      },

      /* فشل قبل التبديل: امسح النسخة الجزئية دي، وسيب المعروض زي ما هو */
      async abort(err) {
        failed = err;
        if(published)return failed;
        try { await removeVersionInternal(fb, vid, true); }
        catch (e) { /* لو المسح نفسه فشل، المؤشر لسه على النسخة القديمة */ }
        return failed;
      },
      stats() { return { staged: stored + pending.length, tables: Object.keys(tables) }; }
    };

    function chunksOf(ts) {
      var out = {};
      Object.keys(ts).forEach(function (n) { out[n] = ts[n].chunks; });
      return out;
    }
  }

  /* ---------- القارئ ---------- */
  /* أنهي خانة معروضة دلوقتي */
  async function viewSlot(fb) {
    var A = api(fb);
    var v = await A.getDoc(A.docRef(META + "/view"));
    return existsOf(v) ? ((v.data() || {}).slot || SLOTS.daily) : SLOTS.daily;
  }

  async function setView(fb, slot) {
    var A = api(fb);
    if (slot !== SLOTS.main && slot !== SLOTS.daily) throw new Error("خانة غير معروفة");
    var s2 = await A.getDoc(A.docRef(META + "/" + slot));
    if (!existsOf(s2) || !(s2.data() || {}).active) throw new Error("الخانة دي فاضية");
    await A.setDoc(A.docRef(META + "/view"), { slot: slot, updatedAt: nowMs() });
    return slot;
  }

  /* يفتح الخانة المطلوبة (أو المعروضة). قراءتين: مؤشر الخانة + مستند النسخة */
  async function open(fb, slot) {
    var A = api(fb);
    if (!slot) slot = await viewSlot(fb);
    var ptr = await A.getDoc(A.docRef(META + "/" + slot));
    if (!existsOf(ptr) || !(ptr.data() || {}).active) return { empty: true, slot: slot };
    var active = ptr.data().active;
    var v = await A.getDoc(A.docRef(SNAP + "/" + active));
    if (!existsOf(v)) return { empty: true, slot: slot, missing: active };
    var version = v.data();
    if(version.status!=="complete"||version.slot!==slot)throw new Error("النسخة غير مكتملة أو مش في الخانة المطلوبة");
    return { empty: false, slot: slot, versionId: active, version: version, summary: version.summary || null };
  }

  /* كل الخانات وحالتها، للزر اللي بيقول هو شايف أنهي نسخة */
  async function slots(fb) {
    var A = api(fb);
    var out = {};
    for (var k of ["main", "daily"]) {
      var r = await A.getDoc(A.docRef(META + "/" + k));
      out[k] = existsOf(r) ? (r.data() || null) : null;
    }
    out.view = await viewSlot(fb);
    return out;
  }

  async function table(fb, versionId, name, onProgress, verifiedHeader) {
    var A=api(fb), version=verifiedHeader;
    if(!version){
      var v=await A.getDoc(A.docRef(SNAP+"/"+versionId));
      if(!existsOf(v))throw new Error("النسخة غير موجودة");
      version=v.data();
    }
    var desc=(version.chunks||{})[name]||[];
    var out=[];
    for(var from=0;from<desc.length;from+=4){
      var parts=await Promise.all(desc.slice(from,from+4).map(async function(d,partsIndex){
        var chunk=await A.getDoc(A.docRef(SNAP+"/"+versionId+"/chunks/"+d.id));
        if(!existsOf(chunk))throw new Error("جزء من النسخة غير موجود: "+name);
        var part=chunk.data(), rows=part.rows, expectedIndex=from+partsIndex;
        if(part.table!==name||part.i!==expectedIndex||d.id!==name+"-"+pad(expectedIndex)||!Array.isArray(rows)||rows.length!==d.count)throw new Error("النسخة ناقصة أو غير مطابقة: "+name);
        return rows;
      }));
      for(var i=0;i<parts.length;i++){
        for(var j=0;j<parts[i].length;j++)out.push(parts[i][j]);
        if(onProgress)onProgress(from+i+1,desc.length);
      }
    }
    return out;
  }

  async function versions(fb) {
    var A = api(fb);
    var snap = await A.getColl(SNAP);
    return snap.docs.map(function (d) {
      var x = d.data() || {};
      return {
        id: d.id, date: x.date, createdAt: x.createdAt, status: x.status,
        counts: x.counts, bytes: x.chunkBytes, fileName: x.fileName, fileBytes: x.fileBytes
      };
    }).sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
  }

  /* مفيش حذف بالعمر خلاص: الرفعة بتمسح نسخة اليوم اللي قبلها بالظبط، ومفيش أي
     مسح بيعدّي على النسخ بالتاريخ — عشان ماياكلش النسخة الأساسية يوم. */

  async function removeVersionInternal(fb, vid, allowUnpublishedMainCandidate) {
    var A = api(fb);
    for(var slot of [SLOTS.main,SLOTS.daily]){
      var ptr=await A.getDoc(A.docRef(META+"/"+slot));
      if(existsOf(ptr)&&(ptr.data()||{}).active===vid)throw new Error("النسخة النشطة محمية ومش بتتمسح");
    }
    var versionSnap=await A.getDoc(A.docRef(SNAP+"/"+vid));
    if(existsOf(versionSnap)){
      var versionData=versionSnap.data()||{};
      if(versionData.slot===SLOTS.main&&!allowUnpublishedMainCandidate)
        throw new Error("النسخة الأساسية الأصلية محمية نهائيًا وممنوع حذفها أو استبدالها");
    }
    var snap = await A.getColl(SNAP + "/" + vid + "/chunks");
    for (var i = 0; i < snap.docs.length; i++) await A.deleteDoc(snap.docs[i].ref);
    await A.deleteDoc(A.docRef(SNAP + "/" + vid));
  }
  async function removeVersion(fb, vid) {
    return removeVersionInternal(fb,vid,false);
  }

  window.HSBI_SNAP = {
    CHUNK_BYTES: CHUNK_BYTES, SLOTS: SLOTS,
    writer: makeWriter, open: open, table: table, versions: versions,
    removeVersion: removeVersion, today: today,
    viewSlot: viewSlot, setView: setView, slots: slots
  };
})();
