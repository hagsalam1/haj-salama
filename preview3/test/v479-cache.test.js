/* v479 — شاشات ثابتة (المخزون + العملاء) بكاش مربوط بنسخة البيانات + تحقق ذاتي. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('v479 cachedScreen: إعادة استخدام + تحقق + CACHE MISMATCH + إبطال', () => {
  const h = R('hsx7.js');
  assert.match(h, /function cachedScreen\(key, build, refFn\)/);
  assert.match(h, /if \(rec && rec\.v === v && host && host\.children && host\.children\.length\)/);
  assert.match(h, /CACHE MISMATCH /);
  assert.match(h, /__screenCache = Object\.create\(null\); __memo\.clear\(\);/);
});

test('v479 الشاشتين مربوطين بالكاش', () => {
  const h = R('hsx7.js');
  assert.match(h, /stock: function \(\) \{ try \{ cachedScreen\('stock', renderStockFile, refSales\); \}/);
  assert.match(h, /function showCustomers\(\) \{ cachedScreen\('customers', renderCustomers, refSales\); \}/);
});

test('v479 bumpDataVersion بيفضّي كاش الشاشات', () => {
  const h = R('hsx7.js');
  const i = h.indexOf('function bumpDataVersion');
  const seg = h.slice(i, i + 400);
  assert.match(seg, /__screenCache = Object\.create\(null\)/);
  assert.match(h, /\['hsbi-refresh', 'hsbi-local-data', 'hsbi-core-ready'\]\.forEach/);
});

test('v479 الرقم المرجعي = إجمالي المبيعات', () => {
  assert.match(R('hsx7.js'), /function refSales\(\) \{ try \{ var t = root\.HSX && root\.HSX\._totals/);
});

test('v479 زر التثبيت بيطلع رسالة في كل المسارات', () => {
  const h = R('hsx7.js');
  const i = h.indexOf('function hsxInstall()');
  const seg = h.slice(i, i + 1800);
  assert.match(seg, /say\('اتثبتت — هتلاقيها على شاشتك'\)/, 'رسالة نجاح');
  assert.match(seg, /التثبيت ماتمّش/, 'رسالة إلغاء');
  assert.match(seg, /catch \(eP\)/, 'مسار الخطأ');
  assert.match(seg, /من قائمة المتصفح اختَر «إضافة إلى الشاشة الرئيسية»/, 'تعليمات بديلة');
});

test('v479 شريط الأوفلاين بتاريخ البيانات', () => {
  const idx = R('index.html');
  assert.match(idx, /بتشوف آخر نسخة محفوظة — بيانات حتى <span id="offlineDay">/);
  assert.ok(!/لا يوجد اتصال بالإنترنت — العرض من الجهاز/.test(idx), 'النص القديم اتشال');
  const a = R('app.js');
  assert.match(a, /getElementById\('offlineDay'\)/);
  assert.match(a, /تاريخ البيانات غير معروف/);
});
