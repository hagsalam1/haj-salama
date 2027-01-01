/* v403 — قفل الرفع بـuploadId، ترقيم المستخدمين، ورسالة المسح الشرطية. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const HSX = fs.readFileSync(path.join(__dirname, '..', 'hsx7.js'), 'utf8');

test('v403: اسم كل جزء فيه uploadId', () => {
  assert.match(HSX, /function snapChunkName\(m, i\)/);
  assert.match(HSX, /return 'u' \+ String\(m\.uploadId\) \+ '_' \+ i/);
  assert.match(HSX, /var __uploadId = snapNewUploadId\(\);/);
  assert.match(HSX, /uploadId: __uploadId/);
});

test('v403: الرفع بيقرا/يمسح بنفس معرّف الرفعة', () => {
  assert.match(HSX, /var __cn = snapChunkName\(m, idx\);/);
  /* v655: كل رفعة ليها مسار مستقل — الكتابة والقراءة من snapChunkRefV2(uploadId, i) */
  /* v786: الكتابة بقت في writePart(k, attempt) عشان إعادة المحاولة — نفس معرّف الرفعة */
  assert.match(HSX, /snapChunkRefV2\(__uploadId, k\)/);
  assert.match(HSX, /function snapChunkRefV2\(uploadId, i\) \{ return snapUploadRef\('chunk', uploadId, i\); \}/);
  /* v491: المسح بقى في snapSweepOld بعد فترة السماح، وبيستخدم معرّف الرفعة السابقة */
  /* v684: المسح بقى يمشي على مسارات الجزء (الجديد + القديم) بنفس معرّف الرفعة السابقة */
  assert.match(HSX, /var refs = snapChunkRefs\(\{ uploadId: keep\.id \}, ix\);/);
});

test('v403: توافق مع الحزم القديمة (c{i})', () => {
  assert.match(HSX, /return 'c' \+ i;\s*\/\* توافق مع الحزم القديمة \*\//);
});

test('v403: المستخدمين 300 + تنبيه لو اتقصّوا', () => {
  assert.match(HSX, /F\.limit\(300\)/);
  assert.match(HSX, /__hsxUsersTruncated/);
  assert.match(HSX, /__truncNote/);
});

test('v403: رسالة المسح ما تظهرش لو مفيش حاجة اتمسحت', () => {
  assert.match(HSX, /if \(!\(Number\(log\.keys\) > 0 \|\| Number\(log\.dbsDeleted\) > 0\)\) return;/);
});
