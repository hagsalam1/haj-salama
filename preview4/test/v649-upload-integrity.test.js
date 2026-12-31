/* v649 (اكتشاف 31/12): رفعة كتبت الملخص والميتا بيوم 30/12 والأجزاء فضلت بيوم 28/12.
   الرفع بقى ما ينجحش غير لما كل الأجزاء تتحقق، والملخص يحمل نفس uploadId. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const H = fs.readFileSync(path.join(__dirname, '..', 'hsx7.js'), 'utf8');

test('v649: صفر أجزاء = فشل الرفع (مفيش ميتا من غير أجزاء)', () => {
  assert.ok(/if \(!total \|\| total < 1\) throw new Error\('الرفع اتوقف: الحزمة فاضية/.test(H));
});

test('v649: الأجزاء بتتحقق قبل كتابة الميتا', () => {
  assert.ok(/snapVerifyChunks\(__uploadId, total\)/.test(H), 'التحقق موجود');
  const vIdx = H.indexOf('snapVerifyChunks(__uploadId, total)');
  const mIdx = H.indexOf("F.setDoc(snapUploadRef('meta', meta.uploadId), meta)");
  assert.ok(vIdx > 0 && mIdx > vIdx, 'التحقق قبل كتابة الميتا');
});

test('v649: التحقق بيقارن uploadId والعدد لأول وآخر جزء', () => {
  const i = H.indexOf('function snapVerifyChunks');
  const chunk = H.slice(i, i + 1400);
  assert.ok(/String\(d\.u \|\| ''\) === String\(uploadId\)/.test(chunk), 'نفس الرفعة');
  assert.ok(/Number\(d\.n\) === Number\(total\)/.test(chunk), 'نفس عدد الأجزاء');
  assert.ok(/readOne\(0\)/.test(chunk) && /readOne\(last\)/.test(chunk), 'أول وآخر جزء');
});

test('v649: الملخص بيحمل uploadId ومقارنته مع الميتا', () => {
  assert.ok(/uploadId: String\(\(meta && meta\.uploadId\) \|\| ''\)/.test(H), 'الملخص بيحمل الرفعة');
  assert.ok(/meta && meta\.uploadId && dd\.uploadId && String\(dd\.uploadId\) !== String\(meta\.uploadId\)/.test(H), 'التحقق بيقارن');
  assert.ok(/mixed: !!\(__su && __mu && __su !== __mu\)/.test(H), 'علامة التخلط');
});

test('v649: بانر «البيانات مش مكتملة» موجود ومربوط بالشاشة', () => {
  assert.ok(/البيانات مش مكتملة/.test(H));
  assert.ok(/snapMixedBannerHtml\(__cl\)/.test(H), 'البانر معروض في شاشة الرفع');
});

test('v649: فشل الأجزاء بيمنع الميتا والملخص (النسخة القديمة تفضل)', () => {
  /* الترتيب: chunks → تحقق → ميتا → ملخص. لو التحقق رمى، السلسلة بتقف. */
  const c = H.indexOf('snapVerifyChunks(__uploadId, total)');
  const m = H.indexOf("F.setDoc(snapUploadRef('meta', meta.uploadId), meta)");
  const sm = H.indexOf('return pushSummarySafe(meta)');
  assert.ok(c > 0 && m > c && sm > m, 'الترتيب صح: تحقق → ميتا → ملخص');
});

test('v650: سطر «البيانات المعروضة من رفعة» + بديل «آخر رفعة كاملة»', () => {
  assert.ok(/function snapDataLineHtml/.test(H), 'الدالة موجودة');
  assert.ok(/آخر رفعة كاملة: /.test(H), 'نص الرفعة الناقصة');
  assert.ok(/البيانات المعروضة من رفعة: /.test(H), 'نص الرفعة الكاملة');
  assert.ok(/snapDataLineHtml\(__cl\)/.test(H), 'معروض في شاشة الرفع');
  assert.ok(/root\.HSX_SNAP_DATALINE = snapDataLineHtml/.test(H), 'متاح للرئيسية (المندوب)');
});

test('v650: كاش الجهاز مربوط بالرفعة — أي uploadId/بصمة جديدة تبطل القديم', () => {
  const i = H.indexOf('function snapSignature(m)');
  const chunk = H.slice(i, i + 400);
  assert.ok(/m\.sha256 \|\| m\.payloadSha \|\| m\.uploadId/.test(chunk), 'البصمة بتشمل الرفعة/المحتوى');
  assert.ok(/content \+ '\|' \+ \(Number\(m\.chunks\) \|\| 0\)/.test(chunk), 'وعدد الأجزاء كمان');
});

test('v651: مسح بقايا الرفعة القديمة فورًا بعد نجاح الرفعة الجديدة', () => {
  assert.ok(/function snapSweepOld\(force\)/.test(H), 'المسح بياخد وضع فوري');
  assert.ok(/if \(!force && Date\.now\(\) - \(Number\(keep\.at\) \|\| 0\) < SWEEP_GRACE_MS\)/.test(H), 'الرفع بيمسح فورًا');
  const sm = H.indexOf('return pushSummarySafe(meta)');
  const sw = H.indexOf('return snapSweepOld(true)');
  assert.ok(sm > 0 && sw > sm, 'المسح بعد نجاح الملخص');
});

test('v651: الجهاز بيمسح نسخته القديمة لما uploadId يتغير', () => {
  assert.ok(/function snapDropStaleLocal/.test(H));
  assert.ok(/String\(prev\) === String\(newUploadId\)/.test(H), 'بيوقف لو نفس الرفعة');
  assert.ok(/root\.caches\['delete'\]/.test(H), 'بيمسح كاش الشل');
  assert.ok(/HSX_STORE_TEST && root\.HSX_STORE_TEST\.forget/.test(H), 'بيمسح كاش التخزين');
  assert.ok(/hsx-src-v1/.test(H), 'بيمسح الملخص المحلي');
  const dl = H.indexOf('function snapDownload(opts)');
  const call = H.indexOf('snapDropStaleLocal(__snapMeta && __snapMeta.uploadId)', dl);
  const run = H.indexOf('snapDownloadRun(opts)', dl);
  assert.ok(call > 0 && run > call, 'المسح قبل التنزيل');
});
