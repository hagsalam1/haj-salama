/* v481 — أسعار البيع من الباك (مش من ملف المبيعات) + شاشات أكتر على الكاش. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('v481 salePrices بتقرا من فواتير الباك مش من lines.sales', () => {
  const h = R('hsx7.js');
  const i = h.indexOf('function salePrices()');
  const seg = h.slice(i, i + 3000);
  assert.match(seg, /invoices\(\)\.forEach/, 'المصدر = invoices() (الباك)');
  assert.ok(seg.indexOf('__srcLines') < 0, 'مش بيعتمد على بنود ملف المبيعات');
});

test('v481 تسع شاشات على الكاش', () => {
  const h = R('hsx7.js');
  ['stock', 'customers', 'suppliers', 'sales', 'prices', 'reports', 'reps', 'late', 'debts'].forEach(function (k) {
    assert.ok(h.indexOf("cachedScreen('" + k + "'") >= 0, 'الشاشة ' + k + ' على الكاش');
  });
});

test('v481 سعر غير معروف بيبقى «غير متاح» مش صفر', () => {
  const h = R('hsx7.js');
  assert.ok(/priceUnavailableStats/.test(h));
  assert.ok(/priceSrc: 'none'/.test(h) || /priceSrc = 'none'/.test(h), 'مصدر السعر none موجود');
});
