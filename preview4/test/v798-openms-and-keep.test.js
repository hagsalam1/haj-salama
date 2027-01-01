/* v798 — open:total بقى فيه رقم مقيس، ومستند مانيفست غايب مايصفّرش الميتا. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeSandbox } = require('./helpers/sandbox.js');
const ROOT = path.join(__dirname, '..');
const R = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('v798: open:total بيتسجل برقم مللي في نفس السطر', () => {
  const h = R('hsx7.js');
  const i = h.indexOf("hsxTrace('open:total'");
  assert.ok(i > 0);
  const seg = h.slice(i, i + 400);
  assert.match(seg, /__(openMs|oms)/, 'بيحسب الزمن');
  assert.match(seg, /hsxTrace\('open:total', Date\.now\(\), __(openMs|oms)\)/, 'وبيبعته كرقم');
  assert.match(h, /row\.ms = Math\.round\(extra\)/, 'التتبع بيسجل حقل ms');
});

test('v798: hsxTrace بيسجل ms للأرقام', () => {
  const sb = makeSandbox({});
  sb.hsxTraceTest = null;
  const h = R('hsx7.js');
  assert.match(h, /typeof extra === 'number' && isFinite\(extra\)/);
});

test('v798: مستند غايب مايصفّرش الميتا المعروفة', () => {
  const sb = makeSandbox({});
  sb.HSX._setSnapMeta({ uploadId: 'keep-me', at: 5, chunks: 3, day: '2026-12-31' });
  const fake = { db: {}, F: {
    doc: (db, ...segs) => ({ path: segs.join('/') }),
    getDoc: () => Promise.resolve({ exists: () => false, data: () => null }),
    collection: () => ({}), query: () => ({}), orderBy: () => ({}), limit: () => ({}),
    getDocs: () => Promise.reject(Object.assign(new Error('perm'), { code: 'permission-denied' })),
    runTransaction: () => Promise.resolve(false),
    setDoc: () => Promise.resolve(true)
  } };
  sb.HSXA = sb.HSXA || {};
  sb.HSXA.fb = fake;
  sb.HSXA.ready = true;
  sb.HSXA.user = { uid: sb.HSX._adminUid(), email: 'o@t' };
  return sb.HSX._snapMeta(true).then(function (m) {
    assert.ok(m, 'الميتا فضلت موجودة');
    assert.equal(String(m.uploadId), 'keep-me', 'مش اتصفّرت: ' + JSON.stringify(m));
  });
});
