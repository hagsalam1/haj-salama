/* v790 — قايمة الرفعات لازم تشتغل حتى لو قراءة المجموعة (list) مرفوضة.
   الاختبار بيحاكي الحالة اللي حصلت على مشروع المالك: list بيرجع permission-denied
   → لازم نرجع لقراءة المستندات بالمعرّف (get) ونطلّع الرفعة الحالية واللي قبلها،
   والأهم: الخطأ يتسجّل ويتعرض مش يتخفي. */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { makeSandbox } = require('./helpers/sandbox.js');

const NEW = { uploadId: 'mycw945e3boc44', at: 2000, day: '2026-12-31', invoices: 8617, customers: 557, chunks: 4, bytes: 1200000 };
const OLD = { uploadId: 'mycmuz9c1ad83h', at: 1000, day: '2026-12-30', invoices: 8592, customers: 556, chunks: 3, bytes: 900000 };

function fakeFb(opts) {
  opts = opts || {};
  const store = { pointer: Object.assign({}, opts.pointer || {}) };
  const metas = {};
  (opts.uploads || []).forEach(u => { metas['up_' + u.uploadId] = Object.assign({}, u); });
  const F = {
    doc: (db, ...segs) => ({ path: segs.join('/') }),
    collection: (db, ...segs) => ({ path: segs.join('/') }),
    query: (c, ...rest) => ({ c, rest }),
    orderBy: (f, d) => ({ f, d }),
    limit: (n) => ({ n }),
    getDocs: () => opts.listDenied
      ? Promise.reject(Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' }))
      : Promise.resolve({ forEach: (fn) => Object.keys(metas).forEach(k => fn({ id: k, data: () => metas[k] })) }),
    getDoc: (ref) => {
      const p = String(ref.path || '');
      const id = p.split('/').pop();
      if (p === 'company/snapshot/chunks/active') return Promise.resolve({ exists: () => !!store.pointer.uploadId, data: () => Object.assign({}, store.pointer) });
      const m = metas[p.split('/').slice(1).join('/')] || null;
      return Promise.resolve({ exists: () => !!m, data: () => (m ? Object.assign({}, m) : null) });
    },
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

function boot(stub) {
  const sb = makeSandbox({});
  sb.HSXA = sb.HSXA || {};
  sb.HSXA.fb = stub.fb;
  sb.HSXA.user = { email: 'owner@test' };
  return sb;
}

test('v790: list مرفوض → القايمة بترجع من قراءة المعرّفات، والخطأ متسجّل', async () => {
  const stub = fakeFb({ listDenied: true, pointer: { uploadId: OLD.uploadId, at: OLD.at }, uploads: [OLD, NEW] });
  const sb = boot(stub);
  sb.HSX._setSnapMeta({ uploadId: OLD.uploadId, at: OLD.at, keepPrev: { id: 'mycw945e3boc44', at: NEW.at } });
  const r = await sb.HSX._uploads();
  assert.ok(r.newestFirst.length >= 2, 'القايمة فيها الرفعتين مش فاضية: ' + JSON.stringify(r));
  assert.equal(r.newestFirst[0].id, NEW.uploadId, 'الأحدث أول واحد');
  assert.equal(r.newestFirst[0].documents, 8617);
  assert.equal(r.listSource, 'pointer-chain', 'المصدر اتعرف: سلسلة المعرّفات');
  assert.ok(r.errors && r.errors.length, 'الخطأ متسجّل مش متخفي');
  assert.match(String(r.errors.join(' | ')), /permission-denied|A:/, 'سبب رفض القراءة موجود في errors');
});

test('v790: list شغال → المصدر collection-ordered', async () => {
  const stub = fakeFb({ pointer: { uploadId: OLD.uploadId, at: OLD.at }, uploads: [OLD, NEW] });
  const sb = boot(stub);
  const r = await sb.HSX._uploads();
  assert.equal(r.listSource, 'collection-ordered');
  assert.equal(r.newestFirst.length, 2);
  assert.equal(r.newestFirst[0].id, NEW.uploadId);
});

test('v790: لما القايمة تبان، التصحيح الذاتي بيشتغل ويستخدم الأحدث', async () => {
  const stub = fakeFb({ listDenied: true, pointer: { uploadId: OLD.uploadId, at: OLD.at }, uploads: [OLD, NEW] });
  const sb = boot(stub);
  sb.HSX._setSnapMeta({ uploadId: OLD.uploadId, at: OLD.at, keepPrev: { id: NEW.uploadId, at: NEW.at } });
  const act = await sb.HSX_SNAP_UPLOAD_TEST.resolveActive();
  assert.equal(String(act.meta.uploadId), NEW.uploadId, 'اختار الأحدث من السلسلة');
  assert.equal(act.fixPointer, true, 'المؤشر أقدم → يتصلّح');
  await new Promise(r => setTimeout(r, 20));
  assert.equal(stub.store.pointer.uploadId, NEW.uploadId, 'المؤشر اتصلّح على السحابة');
});
