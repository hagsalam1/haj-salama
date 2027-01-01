/* v788 — المؤشر اتجاه واحد: جهاز قديم ممنوع يرجّع السحابة لورا.
   الاختبار بيشغّل snapPublishPointer الحقيقية على قاعدة وهمية (stub) ويتأكد:
   1) رفعة أقدم من المؤشر الحالي = مرفوضة، والمؤشر على السحابة ما اتغيّرش.
   2) رفعة أحدث = مقبولة والمؤشر بيتقدّم.
   3) زرار الرجوع (allowOlder) لسه شغال — قرار مدير صريح.
   4) جهاز عنده حزمة قديمة بيتبنّى مؤشر السحابة الأحدث (snapAdoptPointerBg). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeSandbox } = require('./helpers/sandbox.js');

const ROOT = path.join(__dirname, '..');

/* قاعدة وهمية: مستند المؤشر فقط. */
function fakeFb(initial) {
  const store = { pointer: Object.assign({}, initial || {}) };
  const doc = function (db, ...segs) { return { path: segs.join('/') }; };
  const F = {
    doc: doc,
    getDoc: function (ref) {
      const d = store.pointer;
      return Promise.resolve({ exists: function () { return !!d; }, data: function () { return d ? Object.assign({}, d) : null; } });
    },
    setDoc: function (ref, payload) { store.pointer = Object.assign({}, payload); return Promise.resolve(true); },
    runTransaction: function (db, fn) {
      const tx = {
        get: function (ref) {
          const d = store.pointer;
          return Promise.resolve({ exists: function () { return !!d; }, data: function () { return d ? Object.assign({}, d) : null; } });
        },
        set: function (ref, payload) { store.pointer = Object.assign({}, payload); }
      };
      return Promise.resolve(fn(tx)).then(function (v) { return v; });
    }
  };
  return { fb: { db: {}, F: F }, store: store };
}

function boot(stub) {
  const sb = makeSandbox({});
  sb.HSXA = sb.HSXA || {};
  sb.HSXA.fb = stub.fb;
  sb.HSXA.user = { email: 'owner@test' };
  return sb;
}

test('v788: رفعة أقدم من مؤشر السحابة مرفوضة والمؤشر ما بيتغيّرش', async () => {
  const stub = fakeFb({ uploadId: 'new-1130', at: 2000, day: '2026-12-31', invoices: 8617, chunks: 4 });
  const sb = boot(stub);
  const pub = sb.HSX_SNAP_UPLOAD_TEST.publishPointer;
  const before = JSON.stringify(stub.store.pointer);
  const ok = await pub({ uploadId: 'old-0650', at: 1000, day: '2026-12-30', invoices: 8592, chunks: 3 });
  assert.equal(ok, false, 'النشر لازم يرفض رفعة أقدم');
  assert.equal(JSON.stringify(stub.store.pointer), before, 'مؤشر السحابة ما اتغيّرش بالحرف');
  assert.match(String(sb.__snapPubErr || ''), /أحدث/, 'السبب مكتوب: المؤشر على السحابة أحدث');
});

test('v788: رفعة أحدث بتتقدّم المؤشر', async () => {
  const stub = fakeFb({ uploadId: 'old-0650', at: 1000, day: '2026-12-30', invoices: 8592, chunks: 3 });
  const sb = boot(stub);
  const ok = await sb.HSX_SNAP_UPLOAD_TEST.publishPointer({ uploadId: 'new-1130', at: 2000, day: '2026-12-31', invoices: 8617, chunks: 4 });
  assert.equal(ok, true, 'الرفعة الأحدث لازم تنتشر');
  assert.equal(stub.store.pointer.uploadId, 'new-1130');
  assert.equal(Number(stub.store.pointer.at), 2000);
});

test('v788: زرار الرجوع (allowOlder) لسه بيرجّع المؤشر', async () => {
  const stub = fakeFb({ uploadId: 'new-1130', at: 2000, day: '2026-12-31', invoices: 8617, chunks: 4 });
  const sb = boot(stub);
  const ok = await sb.HSX_SNAP_UPLOAD_TEST.publishPointer({ uploadId: 'old-0650', at: 1000, day: '2026-12-30', chunks: 3 }, { allowOlder: true });
  assert.equal(ok, true, 'الرجوع الصريح لازم يعدّي');
  assert.equal(stub.store.pointer.uploadId, 'old-0650');
});

test('v788: جهاز بحزمة قديمة بيتبنّى مؤشر السحابة الأحدث', async () => {
  const stub = fakeFb({ uploadId: 'new-1130', at: 2000, day: '2026-12-31', invoices: 8617, chunks: 4, bytes: 1200000 });
  const sb = boot(stub);
  sb.HSX._setSnapMeta({ uploadId: 'old-0650', at: 1000, day: '2026-12-30', invoices: 8592, chunks: 3 });
  sb.HSX_SNAP_UPLOAD_TEST.adoptPointer();
  await new Promise(r => setTimeout(r, 50));
  const m = sb.HSX_SNAP_UPLOAD_TEST.meta();
  assert.ok(m, 'مقبض قراءة الميتا موجود');
  assert.equal(String(m.uploadId), 'new-1130', 'الجهاز تبنّى مؤشر السحابة');
  assert.equal(Number(m.at), 2000);
});
