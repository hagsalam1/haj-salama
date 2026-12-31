/* v266 (جولة 28/12): إدخال غلط ومحتوى غريب — أي ملف غلط لازم يترفض برسالة،
   والأرقام الشغالة ما تتلمسش. الاختبارات دي بتقيس سلوك الرفع نفسه مش الواجهة. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeSandbox } = require('./helpers/sandbox');

const P = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(P, 'hsx7.js'), 'utf8');

function salesRows() {
  return [
    ['التاريخ', 'رقم الفاتورة', 'اسم العميل', 'اسم البائع', 'الاجمالي', 'المدفوع'],
    ['2026-12-01', 'D1', 'عميل تجربة', 'مندوب تجربة', 1000, 0]
  ];
}

test('ملف مش إكسل (بايتات غريبة) مايتقبلش والنسخة القديمة تفضل', async () => {
  const HSX = makeSandbox().HSX;
  HSX._srcSet('sales', [{ number: 'OLD', customer: 'سابق', total: 500 }]);
  await assert.rejects(HSX._srcApplyRows('sales', { name: 'صورة.png' }, 'binary-garbage'));
  assert.equal(HSX._srcGet().rows.sales[0].number, 'OLD', 'البيانات القديمة ما اتلمستش');
});

test('ملف مبيعات بـ3 أعمدة يترفض برسالة الأعمدة الناقصة', async () => {
  const HSX = makeSandbox().HSX;
  const rows = [['اسم العميل', 'الاجمالي', 'ملاحظة'], ['عميل', 100, 'x']];
  await assert.rejects(HSX._srcApplyRows('sales', { name: 'ناقص.xlsx' }, rows), /ناقص أعمدة أساسية/);
});

test('ملف فاضي (هيدر بس) يترفض', async () => {
  const HSX = makeSandbox().HSX;
  await assert.rejects(HSX._srcApplyRows('sales', { name: 'فاضي.xlsx' }, [salesRows()[0]]));
});

test('نفس الملف مرتين مايضاعفش الصفوف', async () => {
  const HSX = makeSandbox().HSX;
  HSX._srcSet('sales', []);
  await HSX._srcApplyRows('sales', { name: 'a.xlsx' }, salesRows());
  const first = HSX._srcGet().rows.sales.length;
  await HSX._srcApplyRows('sales', { name: 'a.xlsx' }, salesRows());
  const second = HSX._srcGet().rows.sales.length;
  assert.equal(first, 1);
  assert.equal(second, 1, 'الرفع التاني بيستبدل مش بيضيف');
});

test('صفوف مكررة جوه نفس الملف: الأرقام بتتعد مرتين (سلوك مقصود) لكن مفيش انفجار', () => {
  const HSX = makeSandbox().HSX;
  const rows = [salesRows()[0], salesRows()[1], salesRows()[1]];
  const norm = HSX._srcNorm('sales', rows);
  assert.equal(norm.length, 2, 'الصفين المكررين بيتحفظوا زي ما هما');
});

test('تاريخ 1900 و2099 مايكسرش التطبيع', () => {
  const HSX = makeSandbox().HSX;
  const rows = [salesRows()[0],
    ['1900-01-01', 'B1', 'عميل', 'مندوب', 500, 0],
    ['2099-12-31', 'B2', 'عميل', 'مندوب', 700, 0]];
  const norm = HSX._srcNorm('sales', rows);
  assert.equal(norm.length, 2);
  norm.forEach(r => {
    assert.ok(!/NaN/.test(String(r.total)), 'مفيش NaN في الإجمالي');
    assert.ok(String(r.date || '').length > 0, 'التاريخ متطبع مش فاضي');
  });
});

test('اسم عميل فيه إيموجي وأرقام عربية يتحفظ زي ما هو', () => {
  const HSX = makeSandbox().HSX;
  const name = 'أحمد 🧾 ٢٠٢٦ · #12 "اختبار"';
  const rows = [salesRows()[0], ['2026-12-01', 'E1', name, 'مندوب', 100, 0]];
  const norm = HSX._srcNorm('sales', rows);
  assert.equal(norm[0].customer, name);
});

test('مبلغ صفر أو سالب مايعملش NaN', () => {
  const HSX = makeSandbox().HSX;
  const rows = [salesRows()[0],
    ['2026-12-01', 'Z1', 'عميل', 'مندوب', 0, 0],
    ['2026-12-02', 'Z2', 'عميل', 'مندوب', -250, 0]];
  const norm = HSX._srcNorm('sales', rows);
  assert.equal(norm.length, 2);
  norm.forEach(r => assert.ok(isFinite(Number(r.total)), 'الإجمالي رقم'));
});

test('الاسترجاع من نسخة تالفة بيقول للمستخدم ومبيمسحش', () => {
  assert.match(SRC, /النسخة مش مقروءة/, 'رسالة واضحة للنسخة التالفة');
  const at = SRC.indexOf('function unpackSources');
  assert.ok(at > 0, 'دالة الاسترجاع موجودة');
  const block = SRC.slice(at, at + 2500);
  assert.match(block, /throw/, 'النسخة التالفة بترمي خطأ مش بتكمل بصمت');
});

test('رسالة واضحة لملف مش إكسل قبل أي محاولة قراءة', () => {
  assert.match(SRC, /مش ملف إكسل — لازم \.xlsx أو \.csv/, 'رسالة النوع الغلط موجودة');
  const at = SRC.indexOf('function parseRowsFromFile');
  const block = SRC.slice(at, at + 600);
  assert.match(block, /if \(!\/\\\.\(xlsx\|xls\|csv\|txt\)\$\/\.test\(name\)\)/, 'الفحص قبل القارئ');
});

test('ملف نصّه ناقص مايتحفظش من غير تأكيد صريح (حارس الانكماش)', async () => {
  const HSX = makeSandbox().HSX;
  HSX._srcSet('sales', []);
  const big = [salesRows()[0]];
  for (let i = 0; i < 60; i++) big.push(['2026-12-01', 'N' + i, 'عميل ' + i, 'مندوب', 100, 0]);
  await HSX._srcApplyRows('sales', { name: 'كبير.xlsx' }, big);
  assert.equal(HSX._srcGet().rows.sales.length, 60);
  const small = [salesRows()[0], ['2026-12-01', 'S1', 'عميل', 'مندوب', 50, 0]];
  await assert.rejects(HSX._srcApplyRows('sales', { name: 'صغير.xlsx' }, small), (e) => e && e.code === 'SHRINK');
  assert.equal(HSX._srcGet().rows.sales.length, 60, 'النسخة القديمة ما اتلمستش');
  const ok = await HSX._srcApplyRows('sales', { name: 'صغير.xlsx', force: true }, small);
  assert.equal(ok.rows, 1, 'بالتأكيد الصريح بيتحفظ');
});

test('صافي مبيعات سالب على الرئيسية يبان «بيانات متناقضة» مش رقم سالب', () => {
  assert.match(SRC, /بيانات متناقضة/, 'بانر التناقض موجود');
  assert.match(SRC, /__contradiction/, 'شرط السالب موجود');
  const at = SRC.indexOf('var __contradiction');
  assert.match(SRC.slice(at, at + 400), /netSales < 0/, 'الشرط على صافي المبيعات');
});

test('باك ناقص/مبتور مايتطبّقش: حارس انخفاض جذري على العملاء والمستندات', () => {
  const at = SRC.indexOf('function bakIngestAndApply');
  assert.ok(at > 0);
  const block = SRC.slice(at, at + 6000);
  assert.match(block, /__shrunk/, 'حارس الانخفاض مش موجود في مسار الباك');
  assert.match(block, /__newC < __curC \* 0\.5/, 'شرط نص العملاء مش موجود');
  assert.match(block, /__newD < __curD \* 0\.5/, 'شرط نص المستندات مش موجود');
  assert.match(block, /code = 'SHRINK'/, 'الرفض بكود SHRINK');
  assert.match(block, /النسخة القديمة زي ما هي/, 'رسالة واضحة للمستخدم');
});
