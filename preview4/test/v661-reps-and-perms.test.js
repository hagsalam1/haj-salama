/* v661 (طلبات صاحب المنصة 31/12): عمودين المناديب (مرتجعات · صافي) + تقييد إعدادات المساعد. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'hsx7.js'), 'utf8');

test('v661: كارت المندوب فيه «مرتجعات» و«صافي المبيعات»', () => {
  assert.ok(src.indexOf('<span>مرتجعات</span>') > 0, 'عمود المرتجعات مش موجود');
  assert.ok(src.indexOf('<span>صافي المبيعات</span>') > 0, 'عمود صافي المبيعات مش موجود');
  /* v700: الحساب بقى بالفاصلة الكاملة والتقريب في العرض بس — عشان 128,453.13 مايبقاش 128,452 */
  assert.ok(src.indexOf('o.returns = Number(__repRet[o.name] || 0)') > 0, 'مرتجعات المندوب مش محسوبة');
  assert.ok(src.indexOf('o.net = (Number(o.sales) || 0) - o.returns') > 0, 'صافي المندوب مش محسوب');
});

test('v661: التسميات بقت مفهومة', () => {
  assert.ok(src.indexOf('متبقي على العملاء') > 0);
  assert.ok(src.indexOf('دفع زيادة عن المطلوب') > 0);
  assert.equal(src.indexOf("{ label: 'باع آجل'"), -1, 'التسمية القديمة لسه في الكارت');
});

test('v661: إعدادات المساعد للقراءة بس للمندوب', () => {
  assert.ok(src.indexOf('var __canWrite = false; try { __canWrite = !!hsxIsManager(); }') > 0, 'مفيش بوابة دور');
  assert.ok(src.indexOf('إعدادات المساعد للعرض بس') > 0, 'مفيش سطر توضيحي');
  ['hsxAiFetch', 'hsxAiSave'].forEach(function (id) {
    const i = src.indexOf("$('" + id + "').onclick = function () {");
    assert.ok(i > 0, 'معالج ' + id + ' مش موجود');
    const body = src.slice(i, i + 200);
    assert.ok(body.indexOf('if (!__canWrite)') > 0, 'معالج ' + id + ' مش محمي');
  });
  /* زرار «أضف المفتاح للقايمة» معالجه متغيّر (addBtn) — بنتحقق من حمايته كمان */
  const j = src.indexOf('if (addBtn) addBtn.onclick = function () {');
  assert.ok(j > 0, 'معالج إضافة المفتاح مش موجود');
  assert.ok(src.slice(j, j + 200).indexOf('if (!__canWrite)') > 0, 'معالج إضافة المفتاح مش محمي');
});

test('v661: زرار «مسح السجل» مايظهرش للمندوب', () => {
  const i = src.indexOf("id=\"hsxLogClear\"");
  assert.ok(i > 0);
  const around = src.slice(Math.max(0, i - 220), i + 40);
  assert.ok(around.indexOf('hsxIsManager() ?') > 0, 'الزرار مش مربوط بالدور');
});
