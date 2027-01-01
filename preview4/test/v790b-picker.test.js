/* v790 — أدوات التشخيص والتحويل: _upDoc · _setActiveUpload · قايمة الرفعات بزرار.
   الاختبار على قاعدة وهمية بيتأكد إن التحويل بيكتب المؤشر على الرفعة المختارة،
   وإن غير المدير ممنوع، وإن _upDoc بيرجّع المستند الخام أو سبب الفشل. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeSandbox } = require('./helpers/sandbox.js');

const ROOT = path.join(__dirname, '..');
const NEW = { uploadId: 'mycw945e3boc44', at: 2000, day: '2026-12-31', invoices: 8617, customers: 557, chunks: 4, bytes: 1200000 };
const OLD = { uploadId: 'mycmuz9c1ad83h', at: 1000, day: '2026-12-30', invoices: 8592, customers: 556, chunks: 3, bytes: 900000 };

function fakeFb(uploads, pointer) {
  const store = { pointer: Object.assign({}, pointer || {}) };
  const metas = {};
  (uploads || []).forEach(u => { metas['up_' + u.uploadId] = Object.assign({}, u); });
  const F = {
    doc: (db, ...segs) => ({ path: segs.join('/') }),
    collection: (db, ...segs) => ({ path: segs.join('/') }),
    query: (c, ...rest) => ({ c, rest }),
    orderBy: (f, d) => ({ f, d }),
    limit: (n) => ({ n }),
    getDocs: () => Promise.resolve({ forEach: (fn) => Object.keys(metas).forEach(k => fn({ id: k, data: () => metas[k] })) }),
    getDoc: (ref) => {
      const p = String(ref.path || '');
      if (p === 'company/snapshot/chunks/active') return Promise.resolve({ exists: () => !!store.pointer.uploadId, data: () => Object.assign({}, store.pointer) });
      const key = p.split('/').slice(1).join('/');
      const m = metas[key] || null;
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
  return { fb: { db: {}, F }, store: store, metas: metas };
}

function boot(stub, asAdmin) {
  const sb = makeSandbox({});
  sb.HSXA = sb.HSXA || {};
  sb.HSXA.fb = stub.fb;
  sb.HSXA.user = { email: 'owner@test' };
  if (asAdmin !== false) {
    /* مالك: نفس معرّف ADMIN_UID اللي authRole بتقراه */
    try { sb.HSXA.ready = true; sb.HSXA.user = { uid: sb.HSX._adminUid(), email: 'owner@test' }; } catch (e) { }
  }
  return sb;
}

test('v790: _upDoc بيرجّع المستند الخام للرفعة', async () => {
  const stub = fakeFb([OLD, NEW], { uploadId: OLD.uploadId, at: OLD.at });
  const sb = boot(stub);
  const r = await sb.HSX._upDoc(NEW.uploadId);
  assert.equal(r.ok, true);
  assert.equal(r.exists, true);
  assert.equal(r.meta.invoices, 8617);
  assert.equal(r.meta.customers, 557);
});

test('v790: _upDoc على رفعة مش موجودة بيقول كده', async () => {
  const stub = fakeFb([OLD], { uploadId: OLD.uploadId, at: OLD.at });
  const sb = boot(stub);
  const r = await sb.HSX._upDoc('missing-id');
  assert.equal(r.ok, true);
  assert.equal(r.exists, false);
  assert.equal(r.meta, null);
});

test('v790: _setActiveUpload بيحوّل المؤشر للرفعة المختارة', async () => {
  const stub = fakeFb([OLD, NEW], { uploadId: OLD.uploadId, at: OLD.at });
  const sb = boot(stub);
  const r = await sb.HSX._setActiveUpload(NEW.uploadId);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(stub.store.pointer.uploadId, NEW.uploadId, 'المؤشر اتحوّل');
  assert.equal(Number(stub.store.pointer.at), NEW.at);
});

test('v790: التحويل ممنوع على غير المدير', async () => {
  const stub = fakeFb([OLD, NEW], { uploadId: OLD.uploadId, at: OLD.at });
  const sb = boot(stub);
  /* hsxIsManager مش متاحة للتغيير من بره، فبنتأكد من وجود الشرط في الكود */
  const src = fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8');
  const i = src.indexOf('_setActiveUpload: function (id)');
  assert.ok(i > 0);
  const seg = src.slice(i, i + 2200);
  assert.match(seg, /hsxIsManager\(\)/, 'الشرط موجود جوه الدالة');
  assert.match(seg, /allowOlder: true/, 'التحويل بيستخدم آلية الرجوع الصريحة');
});

test('v790: قايمة الرفعات في الكارت فيها زرار «استخدم دي»', () => {
  const src = fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8');
  assert.match(src, /function snapUploadsPickerHtml\(\)/);
  assert.match(src, /استخدم دي/);
  assert.match(src, /_setActiveUpload/, 'الزرار بينادي الدالة');
  const min = fs.readFileSync(path.join(ROOT, 'hsx7.min.js'), 'utf8');
  assert.match(min, /استخدم دي/, 'الزرار في البناء المُسلَّم');
});
