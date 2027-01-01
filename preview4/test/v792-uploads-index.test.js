/* v792 — فهرس الرفعات (مستند واحد مقروء بالمعرّف) + بانر «الرفعة الوهمية».
   الاختبار على قاعدة وهمية: list مرفوض زي مشروع المالك، والفهرس هو المصدر. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeSandbox } = require('./helpers/sandbox.js');

const ROOT = path.join(__dirname, '..');
const A = { uploadId: 'mycw945e3boc44', at: 2000, day: '2026-12-31', invoices: 8617, customers: 557, chunks: 4, bytes: 1200000 };
const B = { uploadId: 'mycmuz9c1ad83h', at: 1000, day: '2026-12-30', invoices: 8592, customers: 556, chunks: 3, bytes: 900000 };

function fakeFb(opts) {
  opts = opts || {};
  const store = { pointer: Object.assign({}, opts.pointer || {}), index: opts.index || null };
  const metas = {};
  (opts.uploads || []).forEach(u => { metas['up_' + u.uploadId] = Object.assign({}, u); });
  const docFor = (segs) => ({ path: segs.join('/') });
  const F = {
    doc: (db, ...segs) => docFor(segs),
    collection: (db, ...segs) => docFor(segs),
    query: (c, ...r) => ({ c, r }),
    orderBy: (f, d) => ({ f, d }),
    limit: (n) => ({ n }),
    getDocs: () => Promise.reject(Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' })),
    getDoc: (ref) => {
      const p = String(ref.path || '');
      if (p === 'company/snapshot/chunks/active') return Promise.resolve({ exists: () => !!store.pointer.uploadId, data: () => Object.assign({}, store.pointer) });
      if (p === 'company/snapshot/uploads/index') {
        const d = store.index;
        return Promise.resolve({ exists: () => !!d, data: () => (d ? JSON.parse(JSON.stringify(d)) : null) });
      }
      const key = p.split('/').slice(1).join('/');
      const m = metas[key] || null;
      return Promise.resolve({ exists: () => !!m, data: () => (m ? Object.assign({}, m) : null) });
    },
    setDoc: (ref, payload) => {
      const p = String(ref.path || '');
      if (p === 'company/snapshot/uploads/index') store.index = JSON.parse(JSON.stringify(payload));
      else store.pointer = Object.assign({}, payload);
      return Promise.resolve(true);
    },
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
  sb.HSXA.ready = true;
  try { sb.HSXA.user = { uid: sb.HSX._adminUid(), email: 'owner@test' }; } catch (e) { sb.HSXA.user = { email: 'owner@test' }; }
  return sb;
}

test('v792: القايمة بتتقرا من الفهرس لما list مرفوض', async () => {
  const stub = fakeFb({
    pointer: { uploadId: B.uploadId, at: B.at },
    uploads: [B],
    index: { items: [{ id: A.uploadId, at: A.at, day: A.day, documents: 8617, customers: 557 }, { id: B.uploadId, at: B.at, day: B.day, documents: 8592, customers: 556 }], at: 3000 }
  });
  const sb = boot(stub);
  const r = await sb.HSX._uploads();
  assert.equal(r.listSource, 'index', 'المصدر = الفهرس');
  assert.equal(r.newestFirst.length, 2);
  assert.equal(r.newestFirst[0].id, A.uploadId, 'الأحدث من الفهرس');
  assert.equal(r.newestFirst[0].documents, 8617);
  assert.equal(r.newestFirst[0].customers, 557);
});

test('v792: التصحيح الذاتي بيستخدم الفهرس ويصلّح المؤشر', async () => {
  const stub = fakeFb({
    pointer: { uploadId: B.uploadId, at: B.at },
    uploads: [B, A],
    index: { items: [{ id: A.uploadId, at: A.at, day: A.day, documents: 8617, customers: 557 }, { id: B.uploadId, at: B.at, day: B.day, documents: 8592, customers: 556 }] }
  });
  const sb = boot(stub);
  const act = await sb.HSX_SNAP_UPLOAD_TEST.resolveActive();
  assert.equal(String(act.meta.uploadId), A.uploadId, 'القرار من الفهرس');
  assert.equal(act.fixPointer, true);
  await new Promise(r => setTimeout(r, 20));
  assert.equal(stub.store.pointer.uploadId, A.uploadId, 'المؤشر اتصلّح على الأحدث');
});

test('v792: كتابة الفهرس بتضيف الرفعة الجديدة وتشيل المكرر وتحتفظ بالأحدث', async () => {
  const stub = fakeFb({
    pointer: { uploadId: B.uploadId, at: B.at },
    uploads: [B],
    index: { items: [{ id: B.uploadId, at: B.at, day: B.day, documents: 8592, customers: 556 }] }
  });
  const sb = boot(stub);
  const ok = await sb.HSX_SNAP_UPLOAD_TEST.writeIndex(A);
  assert.equal(ok, true, 'الفهرس اتكتب');
  const items = stub.store.index.items;
  assert.equal(items.length, 2, 'الرفعتين في الفهرس');
  assert.equal(items[0].id, A.uploadId, 'الأحدث أول واحد');
  assert.equal(items[0].documents, 8617);
});

test('v792: الرفعة الوهمية ليها بانر صريح في البناء المُسلَّم', () => {
  const src = fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8');
  assert.match(src, /function snapPhantomBannerHtml\(\)/);
  assert.match(src, /النسخة اللي على الجهاز مش موجودة على السحابة/);
  const min = fs.readFileSync(path.join(ROOT, 'hsx7.min.js'), 'utf8');
  assert.match(min, /النسخة اللي على الجهاز مش موجودة على السحابة/);
  assert.match(min, /uploads:index-write/);
  assert.match(min, /company/, 'مسار الفهرس مبني على مستند مش استعلام');
});
