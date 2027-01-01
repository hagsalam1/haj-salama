/* v787 — hook اختبار فشل المؤشر: بيسمح للمختبر يثبت مسار الفشل كامل من غير
   ما يلمس البيانات. الاختبار بيتأكد إن الـhook موجود في السورس وفي البناء المُسلَّم،
   وإن العلم بيتصفّر (فشل مرة واحدة بس). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('v787: hook فشل المؤشر موجود وبينمسح بعد أول استخدام', () => {
  const h = R('hsx7.js');
  const i = h.indexOf('function snapPublishPointer');
  assert.ok(i > 0, 'snapPublishPointer موجودة');
  const seg = h.slice(i, i + 4000);
  assert.match(seg, /root\.__hsxForcePointerFail/, 'العلم موجود جوه snapPublishPointer');
  assert.match(seg, /root\.__hsxForcePointerFail = false;/, 'العلم بيتصفّر قبل الاستخدام');
  assert.match(seg, /if \(__forcePtrFail\) \{/, 'الفشل المقصود بيغطي كل محاولات النداء');
  assert.match(seg, /فشل مؤشر مقصود للاختبار/, 'السبب مكتوب بالعربي وبيتعرض');
});

test('v787: الـhook في البناء المُسلَّم كمان', () => {
  const min = R('hsx7.min.js');
  assert.match(min, /__hsxForcePointerFail/, 'العلم موجود في hsx7.min.js');
  assert.match(min, /فشل مؤشر مقصود للاختبار/, 'نص السبب موجود في hsx7.min.js');
});

test('v787: المؤشر بيفشل كل محاولاته في وضع الاختبار (3 محاولات)', () => {
  const h = R('hsx7.js');
  const i = h.indexOf('function snapPublishPointer');
  const seg = h.slice(i, i + 5000);
  /* 3 محاولات: الشرط attempt >= 3 موجود، والفشل المقصود بيتكرر في كل محاولة */
  assert.match(seg, /if \(attempt >= 3\) return false;/, 'حد المحاولات 3');
  const once = seg.slice(seg.indexOf('var __pubOnce'), seg.indexOf('var __pubTry'));
  assert.ok(once.indexOf('__forcePtrFail') < once.indexOf('runTransaction'), 'الفشل المقصود قبل أي كتابة');
});
