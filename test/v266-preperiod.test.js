/* v266 (قرار المالك 27/12): كاشف «مستندات قبل بداية الفترة» — قراءة ومقارنة بس.
   القواعد اللي الاختبار بيحرسها:
   - الكاشف مابيغيّرش أي رقم معروض ولا بيعمل أي استبعاد.
   - الفرق = صافي المستندات اللي قبل 31/01/2026 للطرف ده.
   - كل صف فيه: كود · اسم · رصيد كل التواريخ · رصيد من 31/01/2026 · الفرق · عدد المستندات · أقدم تاريخ. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

function env(over) {
  const sb = makeSandbox();
  loadData(sb, rawData(over || {}));
  return sb;
}

test('بيحصي مستندات ما قبل 31/01/2026 للموردين والعملاء', () => {
  const sb = env();
  const pp = sb.HSX._prePeriod();
  assert.equal(pp.from, '2026-01-31');
  /* بيانات الاختبار: فاتورة شراء 3,000 (20/01) ومرتجع شراء 300 (25/01) للمورد 7. */
  const s7 = pp.suppliers.filter(x => String(x.code) === '7')[0];
  assert.ok(s7, 'المورد 7 مش في الكاشف');
  assert.equal(s7.docs, 2);
  /* نفس إشارة المنصة (دائن − مدين): في بيانات الاختبار الفاتورة مسجّلة مدين، فالفرق سالب. */
  assert.equal(s7.diff, -2700);
  assert.equal(s7.first, '2026-01-20');
  /* مفيش مستندات عملاء قبل التاريخ في بيانات الاختبار (المبيعات كلها في فبراير). */
  assert.equal(pp.custCount, 0);
});

test('الكاشف ما بيغيّرش أي رقم معروض', () => {
  const sb = env();
  const before = sb.HSX._totals();
  const cardBefore = (sb.HSBUI_SUPPLIERS || sb.HSBI_SUPPLIERS).list().map(x => x.balance);
  sb.HSX._prePeriod();
  const after = sb.HSX._totals();
  const cardAfter = (sb.HSBUI_SUPPLIERS || sb.HSBI_SUPPLIERS).list().map(x => x.balance);
  assert.deepEqual(after, before, 'إجماليات اتغيّرت بعد الكاشف');
  assert.deepEqual(cardAfter, cardBefore, 'أرصدة كروت اتغيّرت بعد الكاشف');
});

test('كل صف فيه الأعمدة المطلوبة للعرض', () => {
  const sb = env();
  const pp = sb.HSX._prePeriod();
  const row = pp.suppliers[0];
  ['code', 'name', 'all', 'from', 'diff', 'docs', 'first'].forEach(k => assert.ok(k in row, 'عمود ناقص: ' + k));
  assert.equal(typeof pp.supDiff, 'number');
  assert.equal(typeof pp.custDiff, 'number');
});
