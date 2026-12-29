/* v491 — مفيش كلام تقني على شاشة المستخدم: «حزمة» و«سحابة» و«رفع» و«quota»
   مكانهم الكونسول/التشخيص، مش الرسالة اللي بيشوفها. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'hsx7.js'), 'utf8');

test('v491: رسائل الفتح (snapBoot) مفيهاش كلام تقني', () => {
  const i = src.indexOf('function snapBoot()');
  assert.ok(i > 0);
  const body = src.slice(i, i + 2600);
  const bad = body.match(/snapProblem\(\s*'[^']*(حزمة|السحابة|سحابة|رفع|quota|permission)/g) || [];
  assert.equal(bad.length, 0, 'رسالة تقنية على شاشة المستخدم: ' + bad[0]);
  assert.match(body, /snapUserText\(__snapErr\)/, 'شريط المشكلة لازم يستخدم النص الهادي');
  assert.match(body, /snapAutoRetry\(\)/, 'لازم إعادة محاولة تلقائية');
});

test('v491: فيه نص مستخدم هادي لكل الأسباب', () => {
  const i = src.indexOf('function snapUserText');
  assert.ok(i > 0, 'snapUserText مش موجودة');
  const body = src.slice(i, i + 900);
  ['quota', 'permission-denied', 'unauthenticated', 'unavailable', 'جزء ناقص'].forEach(k => {
    assert.ok(body.indexOf(k) > 0, 'نوع السبب ' + k + ' مش متغطي');
  });
  assert.doesNotMatch(body, /السحابة|حزمة/);
});

test('v491: إعادة محاولة تلقائية بدل ما المستخدم يعمل حاجة', () => {
  assert.match(src, /function snapAutoRetry\(\)/);
  assert.match(src, /__autoRetryN/);
});
