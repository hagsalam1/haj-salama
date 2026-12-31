/* v266 (عيب 28/12): المالك بيكتب بأرقام عربية-هندية (٠١٢٣٤٥٦٧٨٩) وفارسية (۱۲۳).
   Number('٥٨٠٠') = NaN، فكان أي إدخال يدوي بأرقام عربية (أرصدة أول المدة · أسعار)
   يطلع «غير متاح» أو صفر بصمت. و«السعر الوسيط» في قوائم الأسعار كان بياخد العنصر
   الأعلى في العدد الزوجي بدل متوسط العنصرين. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT, makeSandbox } = require('./helpers/sandbox.js');

const SRC = fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8');
const sb = makeSandbox();
const num = (v) => sb.HSX._num(v);

test('num بيقرا الأرقام العربية-الهندية', () => {
  assert.equal(num('٥٨٠٠'), 5800);
  assert.equal(num('٠'), 0);
  assert.equal(num('١٢٣٤٥٦٧٨٩٠'), 1234567890);
});

test('num بيقرا الأرقام الفارسية', () => {
  assert.equal(num('۵۸۰۰'), 5800);
  assert.equal(num('۱۲۳'), 123);
});

test('num بيتعامل مع الفواصل والمسافات والفاصلة العشرية العربية', () => {
  assert.equal(num('5,800'), 5800);
  assert.equal(num('1,234.50'), 1234.5);
  assert.equal(num('٥٨٠٠٫٥٠'), 5800.5);
  assert.equal(num(' ٥٨٠٠ '), 5800);
  assert.equal(num('‏٥٨٠٠'), 5800);
});

test('num محافظ على سلوكه القديم', () => {
  assert.equal(num(12.5), 12.5);
  assert.equal(num(''), null);
  assert.equal(num(null), null);
  assert.equal(num(undefined), null);
  assert.equal(num('abc'), null);
  assert.equal(num('-250'), -250);
});

test('الوسيط في العدد الزوجي = متوسط العنصرين الأوسطين', () => {
  const m = SRC.match(/function median\(a\) \{[\s\S]{0,320}?\n    \}/);
  assert.ok(m, 'دالة الوسيط موجودة');
  const body = m[0];
  assert.match(body, /b\.length % 2/, 'بيفرّق بين الفردي والزوجي');
  assert.match(body, /b\[m - 1\] \+ b\[m\]/, 'بيجمع العنصرين الأوسطين');
  assert.match(body, /\/ 2/, 'وبيقسم على 2');
  assert.equal(/return b\[Math\.floor\(b\.length \/ 2\)\];/.test(SRC), false, 'مفيش رجوع للعنصر الأعلى');
});

test('دالة الوسيط الصح في hs-units لسه بتعمل متوسط', () => {
  const u = fs.readFileSync(path.join(ROOT, 'hs-units.js'), 'utf8');
  assert.match(u, /b\.length % 2 \? b\[m\] : r2\(\(b\[m - 1\] \+ b\[m\]\) \/ 2\)/);
});
