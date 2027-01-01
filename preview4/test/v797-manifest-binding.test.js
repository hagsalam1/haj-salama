/* v797 — المانيفست مربوط برفعته: مايتقراش لو معرّفه مش معرّف الرفعة النشطة،
   وأسماء الأجزاء بتتحسب من معرّف المانيفست نفسه. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeSandbox } = require('./helpers/sandbox.js');
const ROOT = path.join(__dirname, '..');
const R = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

function fakeFb(store) {
  const F = {
    doc: (db, ...segs) => ({ path: segs.join('/') }),
    getDoc: (ref) => {
      const p = String(ref.path || '');
      const v = store[p] || null;
      return Promise.resolve({ exists: () => !!v, data: () => (v ? Object.assign({}, v) : null) });
    },
    setDoc: (ref, payload) => { store[String(ref.path)] = Object.assign({}, payload); return Promise.resolve(true); },
    collection: () => ({}), query: () => ({}), orderBy: () => ({}), limit: () => ({}),
    getDocs: () => Promise.reject(Object.assign(new Error('perm'), { code: 'permission-denied' })),
    runTransaction: () => Promise.resolve(false)
  };
  return { db: {}, F };
}

test('v797: مانيفست من رفعة قديمة بيترمي وبيتسجل stale', async () => {
  const store = {
    'company/snapshot/chunks/active': { uploadId: 'mycz5sk8smlhsd', at: 2000 },
    'company/snapshot/chunks/meta': { uploadId: 'mycw945e3boc44', chunks: 3, at: 1000 }
  };
  const sb = makeSandbox({});
  sb.HSXA = sb.HSXA || {};
  sb.HSXA.fb = fakeFb(store);
  sb.HSXA.ready = true;
  sb.HSXA.user = { uid: sb.HSX._adminUid(), email: 'o@t' };
  const m = await sb.HSX._snapMeta(true);
  assert.ok(!m || String(m.uploadId) !== 'mycw945e3boc44', 'المانيفست القديم مااتقراش: ' + JSON.stringify(m));
});

test('v797: اسم الجزء بيتحسب من معرّف المانيفست نفسه', () => {
  const h = R('hsx7.js');
  const i = h.indexOf('__diagManifest || __snapMeta');
  assert.ok(i > 0, 'التشخيص بياخد المانيفست الأول');
  const seg = h.slice(i - 300, i + 300);
  assert.match(seg, /snapChunkName\(m, 0\)/, 'الاسم من m (المانيفست)');
});

test('v797: العلامات والتحذير موجودين في البناء المُسلَّم', () => {
  const min = R('hsx7.min.js');
  assert.match(min, /manifest:stale/);
  assert.match(min, /المانيفست بتاع رفعة تانية/);
});
