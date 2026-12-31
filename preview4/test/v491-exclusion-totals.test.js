/* v491 — قاعدة المستخدم: «أي فاتورة مستبعدة تتشال من كل رقم».
   الاختبار ده بيقفل المسارات اللي كانت بتتخطى الاستبعاد: إجمالي المشتريات وإجمالي
   المبيعات (لما المبيعات جاية من ملف المستخدم). */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'hsx7.js'), 'utf8');

test('v491: إجمالي المشتريات بيستبعد المستندات المستبعَدة', () => {
  assert.match(src, /buyDocs = buyDocs\.filter\(function \(b\) \{ try \{ return !docExcluded\('buy'/);
  assert.match(src, /docExcluded\('buy', v && v\.number/);
});

test('v491: إجمالي المبيعات من الملف بيستبعد المستندات المستبعَدة', () => {
  assert.match(src, /__sfmExcl/);
  assert.match(src, /docExcluded\('sale', e\.number/);
  assert.match(src, /out\.salesExcluded = \{ n: __exclSaleN/);
});

test('v491: المطابقة بالرقم مسموحة لما المستدعي مش معاه كود', () => {
  assert.match(src, /if \(x\.code != null && String\(x\.code\) !== '' && c\) \{/);
});
