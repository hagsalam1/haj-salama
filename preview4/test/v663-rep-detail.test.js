/* v663 (طلب صاحب المنصة 31/12): شاشة يوميات المندوب — من/إلى جوه الشاشة،
   يوميات + فواتير + آجل + رجوع، وكلها من ملف المبيعات. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'hsx7.js'), 'utf8');

test('v663: شاشة المندوب فيها اختيار تاريخ جوه الشاشة', () => {
  assert.ok(src.indexOf("id=\"hsxRepFrom\"") > 0, 'مفيش حقل «من»');
  assert.ok(src.indexOf("id=\"hsxRepTo\"") > 0, 'مفيش حقل «إلى»');
  assert.ok(src.indexOf("id=\"hsxRepApply\"") > 0, 'مفيش زرار تطبيق');
  assert.ok(src.indexOf('openRepDetail(nm, f0, t0)') > 0, 'التطبيق مش بيحدّث الشاشة');
  assert.ok(src.indexOf('function openRepDetail(name, fromArg, toArg)') > 0, 'الشاشة مش بتاخد فترة');
});

test('v663: اليوميات والفواتير من ملف المبيعات وفيها الآجل', () => {
  assert.ok(src.indexOf('<th>آجل</th>') > 0, 'عمود الآجل مش موجود');
  assert.ok(src.indexOf('<th>فاتورة</th>') > 0, 'عمود رقم الفاتورة مش موجود');
  assert.ok(src.indexOf("<th>الباقي</th>") > 0, 'عمود الباقي مش موجود');
  const i = src.indexOf('function openRepDetail');
  const body = src.slice(i, i + 4000);
  assert.ok(body.indexOf("srcFileRows('sales')") > 0, 'المصدر مش ملف المبيعات');
});

test('v663: كل كارت مندوب بيفتح شاشته', () => {
  assert.ok(src.indexOf("v.querySelectorAll('[data-rep]')") > 0);
  assert.ok(src.indexOf('openRepDetail(c.getAttribute(\'data-rep\'))') > 0);
});
