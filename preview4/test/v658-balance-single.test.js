/* v658 (أمر صاحب المنصة 31/12): رقم رصيد واحد بس في كل شاشة — `balance`.
   `balance_current` ممنوع يظهر في أي عرض (كارت العميل · رأس الفاتورة · الكشف · المساعد). */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');

test('v658: مفيش أي عرض لـbalance_current في شاشات المنصة', () => {
  ['app.js', 'hsx7.js', 'hs-tools.js'].forEach(function (f) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    const hits = src.split('\n').filter(function (l) {
      if (l.indexOf('balance_current') < 0) return false;
      const t = l.trim();
      return !(t.startsWith('/*') || t.startsWith('*') || t.startsWith('//'));
    });
    assert.equal(hits.length, 0, f + ' لسه بيعرض balance_current: ' + hits.slice(0, 2).join(' | ').slice(0, 200));
  });
});

test('v658: الفاتورة بتعرض رصيد واحد بس (قبل/بعد المعاملة)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8');
  assert.equal(src.indexOf('balCardsHtml(invBalancePair('), -1, 'كروت الرصيد المزدوجة لسه في الدرج');
  assert.ok(src.indexOf('الرصيد قبل المعاملة') > 0, 'سطر الرصيد قبل المعاملة موجود');
  assert.ok(src.indexOf('الرصيد بعد المعاملة') > 0, 'سطر الرصيد بعد المعاملة موجود');
});

test('v658: نص الأصناف مش بيقول «مش موجودة في البيانات»', () => {
  const src = fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8');
  assert.equal(src.indexOf('أصناف الفاتورة مش موجودة في البيانات'), -1, 'النص القديم لسه موجود');
  assert.ok(src.indexOf('أصناف الفاتورة مش متاحة في النسخة') > 0, 'النص الجديد موجود');
});
