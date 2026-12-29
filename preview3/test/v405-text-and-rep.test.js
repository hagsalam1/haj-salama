/* v405 — وسم «جزئي» للمندوب + نصوص عربية نظيفة. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const HSX = fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8');
const CORE = fs.readFileSync(path.join(ROOT, 'core.js'), 'utf8');
const APP = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');

test('v405: المندوب بيدوّر «مش معروف» بدل ما يحوّله صفر', () => {
  assert.match(HSX, /function saleAmtKnown\(v\)/);
  assert.match(HSX, /if \(!__knownSale\) repSlot\.unknown = \(Number\(repSlot\.unknown\) \|\| 0\) \+ 1;/);
  assert.match(HSX, /جزئي · /);
});

test('v405: مفيش نصوص تقنية في الواجهة', () => {
  for (const bad of ['مفيش بيانات (null)', 'مفيش وصف للنسخة (meta)', 'meta.ok مش سليم', 'شراء u2×pack', 'شراء qty_base', 'جدول العملاء (customers)', 'البصمة (Fingerprint)']) {
    assert.ok(!HSX.includes(bad) && !CORE.includes(bad) && !APP.includes(bad), 'لسه موجود: ' + bad);
  }
});

/* v491 (قاعدة صاحب المنصة 29/12): رقم واحد، اسم واحد — مفيش «بعد الخصم» على رقم
   المبيعات، ومفيش كلمتين مختلفتين لنفس الرقم. الاختبار ده بيحرس القاعدة. */
test('v491: أسماء المبيعات مطابقة للأرقام (مفيش «بعد الخصم»)', () => {
  assert.ok(!HSX.includes('إجمالي المبيعات قبل المرتجعات'));
  assert.ok(!APP.includes('إجمالي المبيعات قبل المرتجعات'));
  assert.ok(!HSX.includes('إجمالي المبيعات بعد الخصم'), 'لسه فيه «بعد الخصم» على رقم المبيعات');
  assert.ok(HSX.includes('إجمالي المبيعات (قبل المرتجعات)'), 'اسم رقم الفواتير مش واضح');
  assert.ok(HSX.includes('صافي المبيعات بعد المرتجعات'), 'اسم الصافي مش موجود');
});
