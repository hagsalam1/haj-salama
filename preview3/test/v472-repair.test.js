/* v472 — مسار الإصلاح: ممنوع reload قبل ما التنزيل يخلص، وممنوع «بيانات ناقصة» على جهاز لسه بينزّل. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('v472 wireRepair: بيستنى وعد _snapRepair قبل reload (مفيش setTimeout 1500)', () => {
  const a = R('app.js');
  const i = a.indexOf('function wireRepair()');
  /* v628: النافذة الثابتة (6000 حرف) كانت بتكسر بأي إضافة قبل الدالة — بنقصّ
     لحد بداية الدالة اللي بعدها بدل رقم ثابت. */
  const __end = a.indexOf('\n  function ', i + 10);
  const seg = a.slice(i, __end > i ? __end : i + 6000);
  assert.ok(seg.indexOf('_snapRepair') > 0, 'بينادي _snapRepair');
  assert.match(seg, /typeof p\.then !== 'function'/, 'بيتحقق إنه وعد');
  assert.match(seg, /p\.then\(function \(\) \{/, 'النجاح في then');
  assert.match(seg, /function \(eX\)/, 'مسار الفشل موجود');
  assert.ok(seg.indexOf('setTimeout(function () { try { location.reload(); } catch (e3) { } }, 800)') > 0, 'reload بعد النجاح بس');
  assert.ok(!/}, 1500\)/.test(seg), 'مفيش reload بمؤقت 1500');
  assert.match(seg, /data-busy/, 'الزرار مابيتداسش مرتين');
  assert.match(seg, /hsxRepairMsg/, 'فيه مكان لرسالة الحالة');
  assert.match(seg, /}, 120000\);/, 'مهلة قصوى');
  /* v628: قراءة نسبة التقدّم بتحصل في مستمع hsx-boot-progress اللي بيرسم سطر
     التقدّم (ملف app.js) — مش جوّه wireRepair نفسه. الفحص بقى على الملف. */
  assert.match(a, /hsx-boot-progress/, 'بيقرا نسبة التقدّم');
  assert.match(seg, /resource-exhausted/, 'بيفرّق سبب الكوتة');
  assert.match(seg, /permission\|unauthenticated/, 'بيفرّق سبب الجلسة');
});

test('v472 hsxRepairNow في hsx7: نفس السلوك', () => {
  const h = R('hsx7.js');
  const i = h.indexOf('function hsxRepairNow()');
  const seg = h.slice(i, i + 4000);
  assert.match(seg, /p\.then\(function \(\) \{/, 'بيستنى الوعد');
  assert.ok(!/}, 1500\)/.test(seg), 'مفيش مؤقت 1500');
  /* v491: النص كان مقلوب («مافشلش») — بقى «التنزيل فشل». */
  assert.match(seg, /التنزيل فشل — /, 'رسالة فشل واضحة');
  assert.ok(!/مافشلش/.test(seg), 'النص المقلوب رجع');
});

test('v472 missingSrcList: مش «ناقص» وهو بينزّل، ومش ناقص على جهاز لسه ماجرّبش', () => {
  const h = R('hsx7.js');
  const i = h.indexOf('function missingSrcList()');
  const seg = h.slice(i, i + 1400);
  assert.match(seg, /if \(snapBusy\(\)\) return \[\];/, 'حارس التنزيل');
  assert.match(seg, /declaredAny \|\| __snapAttempted/, 'bak بيتقال ناقص بعد محاولة أو إعلان بس');
  assert.match(R('hsx7.js'), /__snapAttempted = true/, 'العلم بيتحط');
});

test('v472 الرسالة في البانر فيها مكان للحالة', () => {
  assert.match(R('app.js'), /id="hsxRepairMsg"/);
});
