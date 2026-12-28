/* v266 (سؤال المالك 27/12): الاستبعاد مربوط بالمستند نفسه مش بالرصيد.
   الاختبارات دي بتحرس السلوك لما الباك يتغير:
   1) شراء جديد داخل الفترة → الرصيد يزيد بقيمته بالظبط.
   2) سداد جديد داخل الفترة → الرصيد ينقص بمقداره.
   3) مستند شبه المستند المستبعد (نفس التاريخ والمبلغ، رقم مختلف) → **مايتستبعدش**.
   4) باك جديد من غير المستندات القديمة → الاستبعاد بلا أثر، مفيش خطأ، والفحص بيقول
      إن البنود دي بقت «بلا أثر».
   5) المطابقة: رقم المستند الأول لما يكون موجود، وبعده التاريخ + المبلغ + الجهة. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

const PRE = [
  { number: '420', supplier_code: '40', date: '2025/01/14', creditor: 6325, debtor: 0, total: 6325, statement: 'فاتورة شراء رقم 420' },
  { number: '454', supplier_code: '40', date: '2025/01/23', creditor: 9225, debtor: 10160, total: 9225, statement: 'فاتورة شراء رقم 454' },
  { number: '817', supplier_code: '40', date: '2025/06/01', creditor: 20250, debtor: 20250, total: 20250, statement: 'فاتورة شراء رقم 817' },
  { number: '1480', supplier_code: '40', date: '2026/01/06', creditor: 6750, debtor: 2750, total: 6750, statement: 'فاتورة شراء رقم 1480' },
  { number: 'سداد نقدي', supplier_code: '40', date: '2026/01/27', creditor: 0, debtor: 4000, total: 0, statement: 'سداد نقدي', type: 'payment' }
];
const AFTER = { number: '2602', supplier_code: '40', date: '2026/12/16', creditor: 8480, debtor: 0, total: 8480, statement: 'فاتورة شراء رقم 2602' };

function env(docs) {
  const sb = makeSandbox();
  loadData(sb, rawData({
    suppliers: [{ code: '40', name: 'مورد أ' }],
    invoices: [],
    ext: Object.assign({}, rawData().ext, {
      suppliers: [{ code: '40', name: 'مورد أ', opening: 0, openingKnown: true }],
      buy_invoices: docs
    })
  }));
  /* v318: سطور السداد مابقتش تتحمّل افتراضيًا — الاختبار بيثبّت البذرة بنفسه
     عشان يتأكد إن ميكانيزم الاستبعاد لسه شغال على كل البنود. */
  try { sb.HSX_PURCH_EXCL.save(JSON.parse(JSON.stringify(sb.HSX_PURCH_EXCL.seed))); } catch (e) { }
  sb.HSX._force();
  return sb;
}
const card40 = sb => (sb.HSBI_SUPPLIERS.list() || []).filter(x => String(x.code) === '40')[0];

test('الأساس: البنود الخمسة مستبعدة والرصيد 8,480.00', () => {
  const sb = env(PRE.concat([AFTER]));
  assert.equal(card40(sb).balance, 8480);
  /* v316 (قرار المالك 28/12): قائمة الاستبعاد بقت شغالة افتراضيًا، فالمستندين
     420 و454 بيتشالوا من المستندات نفسها قبل التجميع، والرصيد بيتعاد بناؤه من
     المستندات المفلترة — فمفيش «تعديل استبعاد» على رصيد الجدول خلاص. */
  assert.equal(card40(sb).rebuiltFromDocs, true);
  assert.equal(card40(sb).exclAdjust, 0);
});

test('1) شراء جديد داخل الفترة → الرصيد يزيد بقيمته بالظبط', () => {
  const sb = env(PRE.concat([AFTER, { number: '3001', supplier_code: '40', date: '2026/05/04', creditor: 1000, debtor: 0, total: 1000, statement: 'فاتورة شراء رقم 3001' }]));
  assert.equal(card40(sb).balance, 9480, 'الرصيد بعد الشراء الجديد');
  /* v316: الرصيد مبني من المستندات المفلترة، فالشراء الجديد بيدخل من نفسه. */
  assert.equal(card40(sb).rebuiltFromDocs, true, 'الرصيد لازم يتبني من المستندات المفلترة');
});

test('2) سداد جديد داخل الفترة → الرصيد ينقص بمقداره', () => {
  const sb = env(PRE.concat([AFTER, { number: 'سداد نقدي', supplier_code: '40', date: '2026/06/01', creditor: 0, debtor: 500, total: 0, statement: 'سداد نقدي', type: 'payment' }]));
  assert.equal(card40(sb).balance, 7980, 'الرصيد بعد السداد الجديد');
});

test('3) مستند شبه المستبعد (نفس التاريخ والمبلغ، رقم مختلف) مايتستبعدش', () => {
  const sb = env(PRE.concat([AFTER, { number: '9999', supplier_code: '40', date: '2025/01/14', creditor: 6325, debtor: 0, total: 6325, statement: 'فاتورة شراء رقم 9999' }]));
  assert.equal(card40(sb).balance, 14805, 'مستند جديد بنفس التاريخ والمبلغ اتستبعد بالغلط');
  const ig = sb.HSX_PURCH_EXCL.integrity();
  /* القائمة المبدئية فيها 10 بنود: 5 للمورد 40 و5 لموردين تانيين مالهمش مستندات
     في بيانات الاختبار دي — المهم إن الخمسة بتوع 40 لسه بيمسكوا مستنداتهم. */
  assert.equal(ig.total, 10);
  /* v316: بندي 420 و454 بقوا بيتنفذوا من قائمة المستندات (الافتراضية)، فبقوا
     «بلا أثر» في قائمة PURCH_EXCL — وده مقصود، مش عيب. الباقي (817 · 1480 · السداد) لسه شغال. */
  assert.equal(ig.dead.filter(x => x.code === '40').length, 2, 'المتوقع بندين اتنقلوا لقائمة المستندات');
});

test('4) باك جديد من غير المستندات القديمة → الاستبعاد بلا أثر ومفيش خطأ', () => {
  const sb = env([AFTER]);
  assert.equal(card40(sb).balance, 8480, 'الرصيد في باك نضيف');
  assert.equal(card40(sb).exclAdjust, 0, 'تعديل استبعاد في باك مافيهوش المستندات');
  const ig = sb.HSX_PURCH_EXCL.integrity();
  assert.equal(ig.dead.filter(x => x.code === '40').length, 5, 'الفحص لازم يقول إن بنود 40 بقيت بلا أثر');
});

test('5) المطابقة: الرقم الأول، وبعده التاريخ + المبلغ + الجهة', () => {
  const sb = env(PRE.concat([AFTER]));
  /* بند برقم: نفس الرقم لمورد تاني مايتطابقش */
  assert.equal(sb.HSX_PURCH_EXCL.hitBal({ supplier_code: '77', number: '420', creditor: 6325, debtor: 0 }), null);
  assert.ok(sb.HSX_PURCH_EXCL.hitBal({ supplier_code: '40', number: '420', creditor: 6325, debtor: 0 }));
  /* بند من غير رقم (المورد 44): التاريخ + المبلغ + الجهة + النوع */
  const cash44 = { number: 'سداد نقدي', supplier_code: '44', date: '28/09/2025', creditor: 0, debtor: 10850, statement: 'سداد نقدي', type: 'payment' };
  assert.ok(sb.HSX_PURCH_EXCL.hit(cash44), 'بند 44 مااتمسكش');
  assert.equal(sb.HSX_PURCH_EXCL.hit({ number: 'سداد نقدي', supplier_code: '44', date: '28/09/2025', creditor: 10850, debtor: 0, statement: 'فاتورة شراء' }), null, 'بند السداد مسك حركة شراء');
});
