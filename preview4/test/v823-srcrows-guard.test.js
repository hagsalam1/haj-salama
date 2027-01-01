/* v823: العيب اللي ضرب v819 — جهاز بصمته مطابقة وصفوف ملفاته فاضية كان بيتخطى
   التنزيل، فالشاشات بتقرا من لا شيء وتطلع صفر. القاعدة: البصمة المطابقة لوحدها
   مش دليل إن الصفوف في الذاكرة. الاختبار ده بيقفل الباب ده. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'hsx7.js'), 'utf8');

test('v823: شرط التخطي لازم يتطلب صفوف ملفات في الذاكرة مش بصمة بس', () => {
  const i = SRC.indexOf('if (!__hasD && __savedSig');
  assert.notEqual(i, -1, 'سطر رفع __hasD مش موجود');
  const line = SRC.slice(i, SRC.indexOf('\n', i));
  assert.ok(/!srcRowsEmpty\(\)/.test(line), 'الشرط بيقبل بصمة من غير صفوف: ' + line.trim());
});

test('v823: تخطي التنزيل مش بيحصل والصفوف فاضية (سلوك srcRowsEmpty)', () => {
  const i = SRC.indexOf('function srcRowsEmpty()');
  assert.notEqual(i, -1, 'srcRowsEmpty مش موجودة');
  const body = SRC.slice(i, SRC.indexOf('function srcRowsGuard', i));
  const fn = new Function('__srcRows', body.replace('function srcRowsEmpty()', 'return (function ()') + ')();');
  assert.equal(fn({}), true, 'كائن فاضي لازم يتحسب فاضي');
  assert.equal(fn({ debts: [] }), true, 'مصفوفة فاضية لازم تتحسب فاضي');
  assert.equal(fn({ debts: [{ code: 1 }] }), false, 'صف واحد كفاية');
});

test('v823: صفوف فاضية مع عملاء محمّلين بترفع «قراءة ناقصة»', () => {
  assert.ok(/function srcRowsGuard\(where\)/.test(SRC), 'srcRowsGuard مش موجودة');
  const i = SRC.indexOf('function srcRowsGuard(where)');
  const body = SRC.slice(i, i + 900);
  assert.ok(/hsxFail\(/.test(body), 'الحاجز مش بيرفع فشل');
  assert.ok(/customers/.test(body), 'الحاجز مش بيبص على عدد العملاء');
  assert.ok(SRC.indexOf("srcRowsGuard('cloud-summary')") !== -1, 'مسار ملخص السحابة مش محمي');
  assert.ok(SRC.indexOf("srcRowsGuard('local')") !== -1, 'مسار النسخة المحلية مش محمي');
});
