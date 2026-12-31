/* v400 — تقوية مسار Firebase: بصمة الحمولة، تنظيف الأجزاء القديمة، كاش مستند الحساب. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const HSX = fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8');

test('v400: بصمة الحمولة بتتحسب وقت الرفع وبتتحقق قبل التطبيق', () => {
  assert.match(HSX, /__packPayloadSha/);
  assert.match(HSX, /meta\.payloadSha = __packPayloadSha/);
  assert.match(HSX, /بصمة محتوى الحزمة مش مطابقة/);
});

test('v491: أجزاء الرفعة القديمة بتفضل فترة سماح 24 ساعة قبل المسح', () => {
  /* v491: المسح الفوري كان بيكسر الأجهزة اللي بتعرض المانييفست القديم.
     بقى: الرفعة السابقة تتسجل في الميتا (keepPrev) والمسح بعد 24 ساعة. */
  /* v655: ميتا كل رفعة في مسارها (snapUploadRef) بدل المسار الواحد القديم. */
  const i = HSX.indexOf("return F.setDoc(snapUploadRef('meta', meta.uploadId), meta).then(function () {");
  assert.ok(i > 0);
  /* v491 (عيب 30/12): keepPrev كان بيتحسب **بعد** كتابة الميتا فبيضيع. الصح إنه
     يتحسب قبل الكتابة — الاختبار بقى بيتحقق من الترتيب مش من الجوار. */
  const keepAt = HSX.indexOf('meta.keepPrev = { id:');
  assert.ok(keepAt > 0, 'keepPrev مش موجود');
  assert.ok(keepAt < i, 'keepPrev لازم يتحسب قبل كتابة الميتا');
  const body = HSX.slice(i, i + 400);
  assert.ok(!/__k >= __old/.test(body), 'لسه بيمسح فورًا');
  /* v655 (أمر صاحب المنصة 31/12): التنظيف ممنوع في مسار الفتح خالص —
     بيتنادى بعد الرفع بس (snapSweepOld(true)). */
  const iDl = HSX.indexOf('function snapDownload(opts)');
  const dlBody = HSX.slice(iDl, iDl + 2200);
  assert.ok(iDl > 0, 'snapDownload مش موجود');
  assert.ok(!/snapSweepOld\(/.test(dlBody), 'مسار الفتح لسه بينضّف نسخ قديمة');
  assert.match(HSX, /SWEEP_GRACE_MS = 24 \* 60 \* 60 \* 1000/);
  assert.match(HSX, /function snapSweepOld\(force\)/);
});

test('v400: كاش مستند الحساب في الجلسة', () => {
  assert.match(HSX, /HSX_USER_DOC_TTL = 5 \* 60 \* 1000/);
  assert.match(HSX, /__userDocCache/);
  assert.match(HSX, /hsxUserDocCacheClear\(\)/);
});

test('v400: سقف حجم الجزء أقل من حد المستند', () => {
  const m = /SNAP_CHUNK_BYTES = (\d+)/.exec(HSX);
  assert.ok(m, 'مفيش SNAP_CHUNK_BYTES');
  assert.ok(Number(m[1]) <= 600000, 'حجم الجزء أكبر من السقف: ' + m[1]);
});
