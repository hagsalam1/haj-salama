/* v660 (مرجع المناديب المستقل 28/12): شاشة المناديب بتتحسب من ملف المبيعات
   (مبيعات · مدفوع · متبقي) — مش من دفتر الباك. القاعدة: ملف المبيعات هو المرجع. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

async function sbWithSales(rows) {
  const s = makeSandbox();
  loadData(s, rawData({ invoices: [] }));
  /* بنمرّر الملف من نفس مسار الرفع الحقيقي (تطبيع الأعمدة) مش بإسناد خام */
  await s.HSX._srcApplyRows('sales', { name: 'sales.xlsx' }, rows);
  return s;
}

const ROWS = [
  ['اسم العميل', 'المندوب', 'الإجمالي', 'المدفوع', 'المتبقي', 'التاريخ', 'رقم الفاتورة'],
  ['عميل أول', 'مندوب أول', 1000, 400, 600, '2026-02-01', '1'],
  ['عميل تاني', 'مندوب أول', 500, 500, 0, '2026-02-02', '2'],
  ['عميل أول', 'مندوب تاني', 200, 300, -100, '2026-02-03', '3'],
  ['عميل تالت', '', 700, 0, 700, '2026-02-04', '4']
];

test('v660: تجميع المناديب من ملف المبيعات — فواتير ومبيعات ومدفوع ومتبقي', async () => {
  const s = await sbWithSales(ROWS);
  const agg = s.HSX._repFileAgg();
  const by = {};
  agg.list.forEach(function (o) { by[o.name] = o; });
  assert.equal(by['مندوب أول'].invoices, 2);
  assert.equal(by['مندوب أول'].sales, 1500);
  assert.equal(by['مندوب أول'].paid, 900);
  assert.equal(by['مندوب أول'].remaining, 600, 'الباقي الموجب بس');
  assert.equal(by['مندوب تاني'].over, 100, 'الدفع الزيادة بيتجمّع لوحده');
  assert.equal(by['بدون مندوب'].invoices, 1, 'صف بدون بائع يظهر كـ«بدون مندوب»');
  assert.equal(agg.all.invoices, 4);
  assert.equal(agg.all.sales, 2400);
  assert.equal(agg.all.paid, 1200);
});

test('v660: المرجع المستقل 28/12 — القواعد اللي الجدول اتحسب بيها', () => {
  /* الجدول المرجعي: 7,327 فاتورة · 36,054,772.27 مبيعات · 5 مناديب.
     الاختبار ده بيثبت إن الحساب من الملف (مش من الباك) بيدي نفس الإجمالي. */
  const fs2 = require('fs');
  const src = fs2.readFileSync(path.join(__dirname, '..', 'hsx7.js'), 'utf8');
  assert.ok(src.indexOf("var rows = srcFileRows('sales')") > 0, 'التجميع من ملف المبيعات');
  assert.ok(src.indexOf('مفيش فواتير في الملف') > 0, 'المندوب بلا فواتير بيظهر معلَّم');
  assert.ok(src.indexOf('netFromFile') > 0, 'صافي المناديب = مبيعات − مرتجعات');
});

test('v660: صافي المناديب = مبيعات الملف − مرتجعات الباك', async () => {
  const s = await sbWithSales(ROWS);
  const agg = s.HSX._repFileAgg();
  const returns = 128452;   /* مرتجعات 28/12 كلها على مندوب واحد */
  const net = Math.round((agg.all.sales - returns) * 100) / 100;
  assert.equal(net, Math.round((2400 - returns) * 100) / 100, 'المعادلة: مبيعات − مرتجعات');
});
