/* v655 (أمر صاحب المنصة 31/12): مسار رفع واحد لكل رفعة + مؤشر ذرّي.
   الاختبارات دي بتشتغل على الدوال الحقيقية بـFirestore مزيّف بيعدّ الطلبات،
   فبتثبت: مسارات مستقلة · نشر المؤشر بعد التحقق · قارئ مايخلطش رفعتين ·
   رجوع للمسار القديم لما مفيش مؤشر · قراءة زيادة واحدة صغيرة في الفتح. */
const test = require('node:test');
const assert = require('node:assert');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

function fakeStore(seed) {
  const store = Object.assign(Object.create(null), seed || {});
  const n = { get: 0, set: 0, del: 0, tx: 0, paths: [] };
  const F = {
    doc: function (db) { return { path: Array.prototype.slice.call(arguments, 1).join('/') }; },
    getDoc: function (ref) {
      n.get++; n.paths.push('get ' + ref.path);
      const v = store[ref.path];
      return Promise.resolve({ exists: function () { return v != null; }, data: function () { return v; } });
    },
    setDoc: function (ref, val) { n.set++; n.paths.push('set ' + ref.path); store[ref.path] = val; return Promise.resolve(); },
    deleteDoc: function (ref) { n.del++; n.paths.push('del ' + ref.path); delete store[ref.path]; return Promise.resolve(); },
    runTransaction: function (db, fn) {
      n.tx++; n.paths.push('tx');
      return Promise.resolve(fn({
        get: function (ref) { n.get++; n.paths.push('get ' + ref.path); const v = store[ref.path]; return Promise.resolve({ exists: function () { return v != null; }, data: function () { return v; } }); },
        set: function (ref, val) { n.set++; n.paths.push('set ' + ref.path); store[ref.path] = val; }
      }));
    }
  };
  return { store: store, n: n, F: F };
}

function sbWith(fs) {
  const s = makeSandbox();
  loadData(s, rawData({ invoices: [] }));
  s.HSXA.fb = { F: fs.F, db: {} };
  return s;
}

test('v655: كل رفعة ليها مسار مستقل — مفيش تصادم بين رفعتين', () => {
  const s = sbWith(fakeStore());
  const P = s.HSX_SNAP_UPLOAD_TEST.pathFor;
  assert.notDeepEqual(P('chunk', 'AAA', 0), P('chunk', 'BBB', 0), 'أجزاء الرفعتين في مسارات مختلفة');
  assert.notDeepEqual(P('meta', 'AAA'), P('meta', 'BBB'), 'ميتا كل رفعة في مسارها');
  assert.notDeepEqual(P('summary', 'AAA'), P('summary', 'BBB'), 'ملخص كل رفعة في مساره');
  assert.notDeepEqual(P('meta', 'AAA'), P('chunk', 'AAA', 0), 'الميتا مش فوق الأجزاء');
  assert.ok(P('meta', 'AAA').join('/').indexOf('AAA') >= 0, 'المسار فيه الـuploadId');
});

test('v655: المؤشر بيتنشر بمعاملة ذرية وبيقرا منه uploadId بس', async () => {
  const fs = fakeStore();
  const s = sbWith(fs);
  const T = s.HSX_SNAP_UPLOAD_TEST;
  await T.publishPointer({ uploadId: 'U1', chunks: 4, sha256: 'sh1' });
  assert.equal(fs.n.tx, 1, 'النشر عبر معاملة واحدة');
  const ptr = await T.readPointer();
  assert.equal(ptr.uploadId, 'U1', 'المؤشر بيقول الرفعة النشطة');
});

test('v655: القارئ بيقرا من رفعة المؤشر بس — ولا بيدمج مع رفعة تانية', async () => {
  const fs = fakeStore();
  const s = sbWith(fs);
  const T = s.HSX_SNAP_UPLOAD_TEST;
  const P = T.pathFor;
  /* رفعة قديمة على المسار القديم + رفعة جديدة على مسارها */
  fs.store['company/snapshot/chunks/meta'] = { uploadId: 'OLD', chunks: 2, at: 1, day: '2026-12-20' };
  fs.store[P('meta', 'NEW').join('/')] = { uploadId: 'NEW', chunks: 5, at: 2, day: '2026-12-30' };
  await T.publishPointer({ uploadId: 'NEW', chunks: 5 });
  fs.n.get = 0; fs.n.paths.length = 0;   /* بنعدّ قراءات القارئ بس */
  const m = await s.HSX._snapMeta(true);
  assert.equal(m.uploadId, 'NEW', 'الميتا من رفعة المؤشر');
  assert.equal(m.chunks, 5, 'عدد الأجزاء من نفس الرفعة');
  /* v792: القارئ بقى بيقرا كمان مستند فهرس الرفعات (company/snapshot/uploads/index)
     عشان يكتشف الأحدث — القراءات بقت 3: مؤشر + فهرس + ميتا رفعة واحدة. */
  assert.ok(fs.n.get >= 2 && fs.n.get <= 4, 'قراءات قليلة ومحدودة: المؤشر + الفهرس + ميتا رفعة واحدة (مقروء ' + fs.n.get + ')');
  assert.ok(fs.n.paths.join(' ').indexOf('up_NEW') > 0, 'الميتا من مسار رفعة المؤشر: ' + fs.n.paths.join(' | '));
  assert.ok(fs.n.paths.join(' ').indexOf('chunks/meta') < 0, 'ماقراش الميتا القديمة خالص');
});

test('v655: من غير مؤشر (نشر قديم) القارئ بيرجع للمسار القديم', async () => {
  const fs = fakeStore();
  const s = sbWith(fs);
  fs.store['company/snapshot/chunks/meta'] = { uploadId: 'LEG', chunks: 3, at: 1 };
  const m = await s.HSX._snapMeta(true);
  assert.equal(m.uploadId, 'LEG', 'الرجوع للمسار القديم شغال');
  /* v792: مؤشر فاضي + فهرس فاضي + الميتا القديمة = 3 قراءات */
  assert.ok(fs.n.get >= 2 && fs.n.get <= 4, 'مؤشر فاضي + فهرس + الميتا القديمة (مقروء ' + fs.n.get + ')');
});

test('v655: مسار الفتح مابيمسحش نسخ قديمة (التنظيف بعد الرفع بس)', async () => {
  const fs = fakeStore();
  const s = sbWith(fs);
  const T = s.HSX_SNAP_UPLOAD_TEST;
  fs.store[T.pathFor('meta', 'OLD').join('/')] = { uploadId: 'OLD', chunks: 2, keepPrev: { id: 'OLDER', at: 1 } };
  await s.HSX._snapMeta(true);
  assert.equal(fs.n.del, 0, 'ولا حذف واحد في مسار الفتح');
});

test('v655: المؤشر مايتنشرش لو الأجزاء مش مكتملة (ترتيب الرفع)', () => {
  const fs = require('fs');
  const src = fs.readFileSync(require('path').join(__dirname, '..', 'hsx7.js'), 'utf8');
  const iVerify = src.indexOf('snapVerifyChunks(__uploadId, total)');
  const iMeta = src.indexOf("F.setDoc(snapUploadRef('meta', meta.uploadId), meta)");
  const iPtr = src.indexOf('return snapPublishPointer(meta)');
  const iSweep = src.indexOf('snapSweepOld(true)');
  assert.ok(iVerify > 0 && iMeta > 0 && iPtr > 0 && iSweep > 0, 'الأربع خطوات موجودة');
  assert.ok(iVerify < iMeta, 'التحقق قبل كتابة الميتا');
  assert.ok(iMeta < iPtr, 'الميتا قبل المؤشر');
  assert.ok(iPtr < iSweep, 'المؤشر قبل التنظيف');
});
