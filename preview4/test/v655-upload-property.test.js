/* v655 (أمر صاحب المنصة 31/12): property-based بـfast-check — أي تركيبة رفعات
   (كاملة · مقطوعة · متتالية · متداخلة) ما تنتجش أبدًا خليط: ملخص من رفعة وتفاصيل
   من رفعة تانية. الاختبار بيشغّل نفس دوال المسارات والمؤشر الحقيقية على مخزن وهمي. */
const test = require('node:test');
const assert = require('node:assert');
/* v687: تشغيل السويت من الزيب من غير npm ci مفيش فيه fast-check — نتخطى بدل ما نفشل. */
let fc = null;
try { fc = require('fast-check'); } catch (e) { fc = null; }
const fcAvailable = !!fc;
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

function fakeStore() {
  const store = Object.create(null);
  const F = {
    doc: function (db) { return { path: Array.prototype.slice.call(arguments, 1).join('/') }; },
    getDoc: function (ref) {
      const v = store[ref.path];
      return Promise.resolve({ exists: function () { return v != null; }, data: function () { return v; } });
    },
    setDoc: function (ref, val) { store[ref.path] = val; return Promise.resolve(); },
    deleteDoc: function (ref) { delete store[ref.path]; return Promise.resolve(); },
    runTransaction: function (db, fn) {
      return Promise.resolve(fn({
        get: function (ref) { const v = store[ref.path]; return Promise.resolve({ exists: function () { return v != null; }, data: function () { return v; } }); },
        set: function (ref, val) { store[ref.path] = val; }
      }));
    }
  };
  return { store: store, F: F };
}

function makeSb() {
  const s = makeSandbox();
  loadData(s, rawData({ invoices: [] }));
  const fs = fakeStore();
  s.HSXA.fb = { F: fs.F, db: {} };
  return { s: s, fs: fs };
}

/* نفس ترتيب الرفع الحقيقي: أجزاء → تحقق → ميتا → ملخص → مؤشر. أي فشل = مفيش نشر. */
async function upload(T, store, uploadId, chunks, opts) {
  opts = opts || {};
  for (let i = 0; i < chunks; i++) {
    if (opts.failAt === i) return false;                 /* الرفع اتقطع */
    store[T.pathFor('chunk', uploadId, i).join('/')] = { i: i, n: chunks, u: uploadId };
  }
  const okVerify = opts.verify === false ? false : true;
  if (!okVerify) return false;
  store[T.pathFor('meta', uploadId).join('/')] = { uploadId: uploadId, chunks: chunks, at: opts.at || 1, sha256: 'sha-' + uploadId };
  store[T.pathFor('summary', uploadId).join('/')] = { uploadId: uploadId, chunks: chunks, at: opts.at || 1 };
  await T.publishPointer({ uploadId: uploadId, chunks: chunks });
  return true;
}

/* قراءة كاملة من المؤشر — زي ما جهاز المندوب بيعمل. */
async function readSnapshot(T, store) {
  const ptr = await T.readPointer();
  if (!ptr || !ptr.uploadId) return null;
  const meta = store[T.pathFor('meta', ptr.uploadId).join('/')] || null;
  const sum = store[T.pathFor('summary', ptr.uploadId).join('/')] || null;
  if (!meta) return { broken: true, uploadId: ptr.uploadId };
  const chunks = [];
  for (let i = 0; i < Number(meta.chunks) || 0; i++) chunks.push(store[T.pathFor('chunk', ptr.uploadId, i).join('/')] || null);
  return { uploadId: ptr.uploadId, meta: meta, sum: sum, chunks: chunks };
}

test('v655 (fast-check): أي سيناريو رفع — القراءة دايمًا من رفعة واحدة كاملة', { skip: fcAvailable ? false : 'fast-check مش مركّب' }, async () => {
  const scenario = fc.record({
    ids: fc.array(fc.stringMatching(/^[A-Z0-9]{3,6}$/), { minLength: 1, maxLength: 4 }),
    sizes: fc.array(fc.integer({ min: 1, max: 6 }), { minLength: 1, maxLength: 4 }),
    failAt: fc.array(fc.integer({ min: -1, max: 5 }), { minLength: 1, maxLength: 4 })
  });
  await fc.assert(fc.asyncProperty(scenario, async (sc) => {
    const { s, fs } = makeSb();
    const T = s.HSX_SNAP_UPLOAD_TEST;
    let lastOk = null;
    for (let k = 0; k < sc.ids.length; k++) {
      const id = sc.ids[k] + k;                       /* معرّفات مختلفة مضمونة */
      const n = sc.sizes[k % sc.sizes.length];
      const failAt = sc.failAt[k % sc.failAt.length];
      const ok = await upload(T, fs.store, id, n, { failAt: failAt, at: k + 1 });
      if (ok) lastOk = { id: id, n: n };
    }
    const snap = await readSnapshot(T, fs.store);
    if (!snap) { assert.equal(lastOk, null, 'المؤشر ضاع بعد رفعة ناجحة'); return; }
    assert.ok(!snap.broken, 'المؤشر بيشاور على رفعة مقطوعة: ' + snap.uploadId);
    /* كل حاجة من نفس الرفعة */
    assert.equal(snap.meta.uploadId, snap.uploadId, 'الميتا من رفعة تانية');
    assert.equal(snap.sum.uploadId, snap.uploadId, 'الملخص من رفعة تانية');
    /* وكل الأجزاء موجودة بنفس العدد */
    assert.equal(snap.chunks.length, Number(snap.meta.chunks), 'عدد الأجزاء مختلف');
    snap.chunks.forEach(function (c, i) {
      assert.ok(c, 'جزء ناقص: ' + i);
      assert.equal(c.u, snap.uploadId, 'جزء من رفعة تانية في الموضع ' + i);
      assert.equal(Number(c.n), Number(snap.meta.chunks), 'عدد الأجزاء داخل الجزء مختلف');
    });
  }), { numRuns: 40 });
});

test('v655 (fast-check): رفعة مقطوعة ما بتغيّرش النسخة الشغالة', { skip: fcAvailable ? false : 'fast-check مش مركّب' }, async () => {
  await fc.assert(fc.asyncProperty(
    fc.integer({ min: 1, max: 5 }), fc.integer({ min: 0, max: 4 }), fc.integer({ min: 2, max: 6 }),
    async (n1, failAt, n2) => {
      const { s, fs } = makeSb();
      const T = s.HSX_SNAP_UPLOAD_TEST;
      await upload(T, fs.store, 'GOOD', n1, { at: 1 });
      const before = await readSnapshot(T, fs.store);
      const cut = failAt < n2;
      const ok = await upload(T, fs.store, 'CUT', n2, { failAt: cut ? failAt : -1, at: 2 });
      const after = await readSnapshot(T, fs.store);
      if (!ok) {
        assert.equal(after.uploadId, before.uploadId, 'الرفعة المقطوعة غيّرت النسخة الشغالة');
        assert.equal(after.meta.chunks, before.meta.chunks, 'عدد الأجزاء اتغيّر برفعة مقطوعة');
      } else {
        assert.equal(after.uploadId, 'CUT', 'الرفعة الكاملة ماانتشرتش');
      }
    }), { numRuns: 30 });
});
