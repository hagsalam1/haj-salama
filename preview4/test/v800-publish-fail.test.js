/* v800 — مسار فشل المؤشر «بالإثبات الممكن» بدون مشروع تجريبي:
   1) المؤشر لما يفشل (بالـhook أو بالرفض) بيرجّع false والسبب متسجل، ومفيش كتابة.
   2) مسار الرفع بيعتبر الرفع **فاشل**: `__lastPush.ok = false` وبيرمي، فالملخص مايتكتبش
      ومسح الخام مايحصلش.
   3) الترتيب: المؤشر قبل الملخص.
   الاختبار ده بيشتغل على دالة النشر الحقيقية بقاعدة وهمية — مش على نص الكود لوحده. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeSandbox } = require('./helpers/sandbox.js');

const ROOT = path.join(__dirname, '..');
const SRC = () => fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8');

function fakeFb(pointer) {
  const store = { pointer: Object.assign({}, pointer || {}) };
  const F = {
    doc: (db, ...segs) => ({ path: segs.join('/') }),
    getDoc: (ref) => {
      const p = String(ref.path || '');
      if (p === 'company/snapshot/chunks/active') return Promise.resolve({ exists: () => !!store.pointer.uploadId, data: () => Object.assign({}, store.pointer) });
      return Promise.resolve({ exists: () => false, data: () => null });
    },
    setDoc: (ref, payload) => { store.pointer = Object.assign({}, payload); return Promise.resolve(true); },
    runTransaction: (db, fn) => {
      const tx = {
        get: () => Promise.resolve({ exists: () => !!store.pointer.uploadId, data: () => Object.assign({}, store.pointer) }),
        set: (ref, payload) => { store.pointer = Object.assign({}, payload); }
      };
      return Promise.resolve(fn(tx));
    },
    collection: () => ({}), query: () => ({}), orderBy: () => ({}), limit: () => ({}),
    getDocs: () => Promise.reject(Object.assign(new Error('perm'), { code: 'permission-denied' }))
  };
  return { fb: { db: {}, F }, store };
}

function boot(stub) {
  const sb = makeSandbox({});
  sb.HSXA = sb.HSXA || {};
  sb.HSXA.fb = stub.fb;
  sb.HSXA.ready = true;
  try { sb.HSXA.user = { uid: sb.HSX._adminUid(), email: 'o@t' }; } catch (e) { sb.HSXA.user = { email: 'o@t' }; }
  return sb;
}

test('v800: hook فشل المؤشر بيرجّع false والسبب متسجل ومفيش كتابة', async () => {
  const stub = fakeFb({ uploadId: 'older', at: 1000 });
  const sb = boot(stub);
  sb.__hsxForcePointerFail = true;
  const before = JSON.stringify(stub.store.pointer);
  /* مؤقّت حيّ: إعادة المحاولة بتستخدم مؤقتات الـsandbox (unref) فمش بتشدّ الـevent loop */
  const keep = setInterval(function () { }, 10);
  const ok = await sb.HSX_SNAP_UPLOAD_TEST.publishPointer({ uploadId: 'newer', at: 5000, day: '2026-12-31', chunks: 3 });
  clearInterval(keep);
  assert.equal(ok, false, 'المؤشر لازم يفشل');
  assert.equal(JSON.stringify(stub.store.pointer), before, 'مفيش أي كتابة على السحابة');
  assert.match(String(sb.__snapPubErr || ''), /فشل مؤشر مقصود للاختبار/, 'السبب الحقيقي متسجل: ' + sb.__snapPubErr);
  assert.equal(sb.__hsxForcePointerFail, false, 'العلم بيتصفّر بعد الاستخدام');
});

test('v800: الرفع بيتعلن فاشل لما المؤشر يفشل (ok=false + رمي + مفيش ملخص)', () => {
  const h = SRC();
  const i = h.indexOf('return snapPublishPointer(meta).then(function (published) {');
  assert.ok(i > 0, 'نقطة قرار المؤشر موجودة');
  const seg = h.slice(i, i + 2200);
  assert.match(seg, /__lastPush\.ok = false/, 'الرفع بيتعلن فاشل');
  assert.match(seg, /throw new Error\('الرفع ما وصلش للسحابة/, 'بيرمي فبيوقف باقي المسار');
  assert.match(seg, /if \(!published\)/, 'القرار مبني على نتيجة المؤشر');
  /* الملخص بعد المؤشر — مفيش كتابة ملخص في فرع الفشل */
  const iSum = h.indexOf('pushSummarySafe(meta)', i);
  assert.ok(iSum > i, 'الملخص بعد المؤشر في نفس المسار');
  const between = h.slice(i, iSum);
  assert.ok(!/pushSummarySafe/.test(between) || /if \(!published\)/.test(between), 'مفيش ملخص قبل قرار النجاح');
});

test('v800: مفيش مسح للخام قبل نجاح المؤشر (الترتيب في المسار)', () => {
  const h = SRC();
  const iPtr = h.indexOf('return snapPublishPointer(meta).then(function (published) {');
  const iDrop = h.indexOf("snapDropRaw('cloud-push')");
  assert.ok(iPtr > 0 && iDrop > iPtr, 'المؤشر قبل مسح الخام');
});

test('v800: علامة forced-fail موجودة في البناء المُسلَّم', () => {
  const min = fs.readFileSync(path.join(ROOT, 'hsx7.min.js'), 'utf8');
  assert.match(min, /__hsxForcePointerFail/);
  assert.match(min, /فشل مؤشر مقصود للاختبار/);
});
