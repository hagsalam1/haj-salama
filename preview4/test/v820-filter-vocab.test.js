/* v820: قاموس المناطق بقى بيتولّد من بيانات العملاء وقت التشغيل.
   الاختبار ده بيقفل الباب اللي اتفتح قبل كده: أسماء قرى/عائلات مكتوبة جوه ملف
   بيتنزّل على المتصفح. القاعدة: الملف مافيهوش ولا اسم منطقة، والمطابقة شغالة. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(ROOT, 'hsx-filter.js'), 'utf8');

function load(customers) {
  const sandbox = { HSBI_GET_DATA: customers ? function () { return { customers: customers }; } : null };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(SRC, sandbox, { filename: 'hsx-filter.js' });
  return sandbox.HSXFILTER;
}

test('v820: مفيش أسماء مناطق/عائلات مكتوبة في hsx-filter.js', () => {
  // الأسماء اللي كانت في الجدول القديم — لازم تختفي من الملف خالص.
  const old = ['عجزيه', 'طرفايه', 'حوامديه', 'مرازيق', 'شنباب', 'سقاره', 'ابوصير', 'رهينه', 'منشيه', 'بدرشين'];
  for (const w of old) {
    assert.equal(SRC.indexOf(w), -1, 'الاسم «' + w + '» لسه مكتوب في hsx-filter.js');
  }
});

test('v820: القاموس بيتولّد من عنوان العميل، والمنطقة بتتفك من السؤال', () => {
  const F = load([
    { code: '1', name: 'عميل اول', address: 'قرية تجريبية' },
    { code: '2', name: 'عميل تاني', address: 'قرية تجريبية' },
    { code: '3', name: 'عميل تالت', address: 'قرية تانية' },
    { code: '4', name: 'عميل رابع', address: 'قرية تانية' }
  ]);
  const f = F.parse('عملاء قرية تجريبية اللي عليهم اكتر من 20 الف ومشتروش الشهر ده');
  assert.equal(f.area, 'قريه تجريبيه');
  assert.equal(f.amount.op, 'gt');
  assert.equal(f.status, 'no_buy');
  assert.ok(f.fields >= 3);
});

test('v820: عنوان عند عميل واحد مش كلمة قاموس (حالة فردية مش منطقة)', () => {
  const F = load([
    { code: '1', name: 'عميل اول', address: 'شارع فريد 7' },
    { code: '2', name: 'عميل تاني', address: 'قرية تجريبية' },
    { code: '3', name: 'عميل تالت', address: 'قرية تجريبية' }
  ]);
  // «شارع» و«فريد» اتقالوا في عنوان واحد بس → مش قاموس
  assert.equal(F.parse('عملاء شارع فريد').area, null);
  assert.equal(F.parse('عملاء قرية تجريبية').area, 'قريه تجريبيه');
});

test('v820: اسم الشخص مابقاش يتحسب منطقة (مفيش عنوان في الملف)', () => {
  const F = load([
    { code: '1', name: 'محمد احمد القرية' },
    { code: '2', name: 'علي احمد القرية' },
    { code: '3', name: 'حسن سيد القرية' },
    { code: '4', name: 'محمد سيد التانية' },
    { code: '5', name: 'كريم سيد التانية' },
    { code: '6', name: 'طارق سيد التانية' }
  ]);
  assert.equal(F.parse('كشف حساب محمد').area, null, 'اسم شخص اتحسب منطقة');
  assert.equal(F.parse('كشف حساب كريم').area, null, 'اسم شخص اتحسب منطقة');
  assert.equal(F.parse('عملاء القرية اللي عليهم فلوس').area, 'القريه');
  assert.equal(F.parse('عملاء التانية اللي عليهم فلوس').area, 'التانيه');
});

test('v820: من غير بيانات خالص مفيش انهيار ومفيش منطقة', () => {
  const F = load(null);
  const f = F.parse('عملاء عليهم اكتر من 10 الاف');
  assert.equal(f.area, null);
  assert.equal(f.amount.op, 'gt');
  assert.equal(f.amount.value, 10000);
  assert.equal(F.areas().length, 0);
});

test('v820: الفلتر المحلي بيطابق العنوان كمان، مش الاسم بس', () => {
  const F = load([
    { code: '1', name: 'عميل اول', address: 'قرية تجريبية', balance: 5000 },
    { code: '2', name: 'عميل تاني', address: 'قرية تانية', balance: 5000 }
  ]);
  const rows = F.apply([{ code: '1', name: 'عميل اول', address: 'قرية تجريبية', balance: 5000 },
                        { code: '2', name: 'عميل تاني', address: 'قرية تانية', balance: 5000 }],
                       { area: 'قريه تجريبيه', amount: null, status: null });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].code, '1');
});