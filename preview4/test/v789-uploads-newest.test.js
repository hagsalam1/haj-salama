/* v789 — مصدر الحقيقة بقى أحدث رفعة على السحابة، والمؤشر كاش.
   الاختبار على قاعدة وهمية: رفعة قديمة (1000) ورفعة جديدة (2000). */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { makeSandbox } = require('./helpers/sandbox.js');

function fakeFb(uploads, pointer) {
  const store = { pointer: Object.assign({}, pointer || {}) };
  const docs = (uploads || []).map(u => ({ id: 'up_' + u.uploadId, data: () => Object.assign({}, u) }));
  const F = {
    doc: (db, ...segs) => ({ path: segs.join('/') }),
    collection: (db, ...segs) => ({ path: segs.join('/') }),
    query: (c, ...rest) => ({ c, rest }),
    orderBy: (f, d) => ({ f, d }),
    limit: (n) => ({ n }),
    getDocs: () => Promise.resolve({ forEach: (fn) => docs.forEach(fn), docs: docs, size: docs.length }),
    getDoc: () => Promise.resolve({ exists: () => !!store.pointer.uploadId, data: () => Object.assign({}, store.pointer) }),
    setDoc: (ref, payload) => { store.pointer = Object.assign({}, payload); return Promise.resolve(true); },
    runTransaction: (db, fn) => {
      const tx = {
        get: () => Promise.resolve({ exists: () => !!store.pointer.uploadId, data: () => Object.assign({}, store.pointer) }),
        set: (ref, payload) => { store.pointer = Object.assign({}, payload); }
      };
      return Promise.resolve(fn(tx));
    }
  };
  return { fb: { db: {}, F }, store };
}

const OLD = { uploadId: 'myc-old-0650', at: 1000, day: '2026-12-30', invoices: 8592, customers: 556, chunks: 3, bytes: 900000 };
const NEW = { uploadId: 'mycw945e3boc44', at: 2000, day: '2026-12-31', invoices: 8617, customers: 557, chunks: 4, bytes: 1200000 };

function boot(stub) {
  const sb = makeSandbox({});
  sb.HSXA = sb.HSXA || {};
  sb.HSXA.fb = stub.fb;
  sb.HSXA.user = { email: 'owner@test' };
  return sb;
}

test('v789: القرار من أحدث رفعة، مش من المؤشر القديم', async () => {
  const stub = fakeFb([OLD, NEW], { uploadId: OLD.uploadId, at: OLD.at });
  const sb = boot(stub);
  const act = await sb.HSX_SNAP_UPLOAD_TEST.resolveActive();
  assert.equal(act.source, 'newest', 'المصدر = أحدث رفعة');
  assert.equal(String(act.meta.uploadId), NEW.uploadId, 'اختار الرفعة الأحدث');
  assert.equal(act.fixPointer, true, 'المؤشر أقدم → لازم يتصلّح');
});

test('v789: قايمة الرفعات مرتبة الأحدث أولًا وفيها العدّادات', async () => {
  const stub = fakeFb([OLD, NEW], { uploadId: NEW.uploadId, at: NEW.at });
  const sb = boot(stub);
  const r = await sb.HSX._uploads();
  assert.equal(r.newestFirst.length, 2);
  assert.equal(r.newestFirst[0].id, NEW.uploadId, 'الأحدث أول واحد');
  assert.equal(r.newestFirst[0].documents, 8617);
  assert.equal(r.newestFirst[0].customers, 557);
  assert.equal(r.newestFirst[1].id, OLD.uploadId);
});

test('v789: ممنوع كتابة مؤشر أقدم من أحدث رفعة (لأي دور)', async () => {
  const stub = fakeFb([OLD, NEW], { uploadId: NEW.uploadId, at: NEW.at });
  const sb = boot(stub);
  sb.__snapNewestAt = NEW.at;
  const before = JSON.stringify(stub.store.pointer);
  const ok = await sb.HSX_SNAP_UPLOAD_TEST.publishPointer({ uploadId: OLD.uploadId, at: OLD.at, day: OLD.day, chunks: 3 });
  assert.equal(ok, false, 'المؤشر الأقدم مرفوض');
  assert.equal(JSON.stringify(stub.store.pointer), before, 'المؤشر ما اتغيّرش');
  assert.match(String(sb.__snapPubErr || ''), /أحدث/, 'السبب واضح');
});

test('v789: تصليح المؤشر لسه مسموح لما الرفعة هي الأحدث', async () => {
  const stub = fakeFb([OLD, NEW], { uploadId: OLD.uploadId, at: OLD.at });
  const sb = boot(stub);
  sb.__snapNewestAt = NEW.at;
  const ok = await sb.HSX_SNAP_UPLOAD_TEST.publishPointer({ uploadId: NEW.uploadId, at: NEW.at, day: NEW.day, chunks: 4 });
  assert.equal(ok, true, 'الأحدث بيتنشر');
  assert.equal(stub.store.pointer.uploadId, NEW.uploadId);
});
