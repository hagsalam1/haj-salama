import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const hsx7 = fs.readFileSync(path.join(root, 'hsx7.js'), 'utf8');
const asst = fs.readFileSync(path.join(root, 'hs-assistant.js'), 'utf8');

/* v559 (قاعدة المستخدم 31/12): قيمة ناقصة ممنوع تتحول لصفر أو تقدير —
   تتكتب «غير متاح» ومعاها السبب. الاختبار بيثبّت القاعدة في ردود المساعد. */
test('v559: مقارنة الفترتين ما تقولش 0.00 مكان قيمة ناقصة', () => {
  assert.ok(!/money\(ra\.v \|\| 0\)/.test(hsx7), 'ممنوع || 0 على قيمة فترة');
  assert.ok(!/money\(rb\.v \|\| 0\)/.test(hsx7), 'ممنوع || 0 على قيمة فترة');
  assert.match(hsx7, /var __aOk = ra\.v != null && isFinite\(Number\(ra\.v\)\) && Number\(ra\.c\) > 0;/);
  assert.match(hsx7, /الفرق \*\*غير متاح\*\* — /);
});

test('v559: كروت المساعد (مخزون صنف · فواتير مورد) ما تعرضش صفر مكان غير متاح', () => {
  assert.ok(!/money\(v\.qty \|\| 0\)/.test(asst), 'ممنوع || 0 على كمية ناقصة');
  assert.ok(!/money\(v\.value \|\| 0\)/.test(asst), 'ممنوع || 0 على قيمة ناقصة');
  assert.ok(!/money\(v\.total \|\| 0\)/.test(asst), 'ممنوع || 0 على إجمالي ناقص');
});
