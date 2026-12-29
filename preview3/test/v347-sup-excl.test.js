/* v347 — إجمالي الموردين: المستند المستبعد من قائمة المستندات لازم ينزل من الرصيد
   المُعاد بناؤه. قبل كده كان بيتجاهل، فالإجمالي كان بيرجع لرقم «قبل الاستبعاد». */
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

const DOCS = [
  { number: '900', supplier_code: '40', date: '2026/01/05', creditor: 100000, debtor: 0, total: 100000, statement: 'فاتورة شراء رقم 900' },
  { number: '901', supplier_code: '40', date: '2026/02/05', creditor: 58268.10, debtor: 0, total: 58268.10, statement: 'فاتورة شراء رقم 901' },
  { number: '902', supplier_code: '40', date: '2026/03/05', creditor: 20000, debtor: 0, total: 20000, statement: 'فاتورة شراء رقم 902' }
];

function env(docs, excl) {
  const sb = makeSandbox();
  loadData(sb, rawData({
    suppliers: [{ code: '40', name: 'البركة' }],
    invoices: [],
    ext: Object.assign({}, rawData().ext, {
      suppliers: [{ code: '40', name: 'البركة', opening: 0, openingKnown: true }],
      buy_invoices: docs
    })
  }));
  try { sb.HSX_PURCH_EXCL.save([]); } catch (e) { }
  try { sb.HSX._exclDocs.save(excl || []); } catch (e) { }
  sb.HSX._force();
  return sb;
}

test('مورد عليه مستندات مستبعدة: الرصيد = المجموع ناقص المستبعد بالظبط', () => {
  const sb = env(DOCS, [{ kind: 'buy', number: '901', code: '40' }]);
  const card = (sb.HSBI_SUPPLIERS.list() || []).filter(x => String(x.code) === '40')[0];
  assert.equal(card.balance, 120000, 'الرصيد بعد الاستبعاد: 178,268.10 − 58,268.10');
});

test('من غير استبعاد: الرصيد كامل', () => {
  const sb = env(DOCS, []);
  const card = (sb.HSBI_SUPPLIERS.list() || []).filter(x => String(x.code) === '40')[0];
  assert.equal(card.balance, 178268.10);
});

test('استبعاد مستندين: الرصيد ينزل بمجموعهم', () => {
  const sb = env(DOCS, [{ kind: 'buy', number: '900', code: '40' }, { kind: 'buy', number: '902', code: '40' }]);
  const card = (sb.HSBI_SUPPLIERS.list() || []).filter(x => String(x.code) === '40')[0];
  assert.equal(card.balance, 58268.10);
});

test('رصيد جاي من جدول الموردين: المستند المستبعد ينزل منه (حالة الجهاز الحقيقي)', () => {
  /* ده الحال اللي بيحصل على بيانات صاحب المنصة: رصيد المورد جاي من جدول
     الموردين محسوب على كل المستندات، فالمستبعد لازم ينزل من الرصيد نفسه. */
  const sb = makeSandbox();
  loadData(sb, rawData({
    suppliers: [{ code: '40', name: 'البركة', balance: 178268.10 }],
    invoices: [],
    ext: Object.assign({}, rawData().ext, {
      suppliers: [{ code: '40', name: 'البركة', opening: 0, openingKnown: true, balance: 178268.10 }],
      buy_invoices: DOCS
    })
  }));
  try { sb.HSX_PURCH_EXCL.save([]); } catch (e) { }
  try { sb.HSX._exclDocs.save([{ kind: 'buy', number: '901', code: '40' }]); } catch (e) { }
  sb.HSX._force();
  const card = (sb.HSBI_SUPPLIERS.list() || []).filter(x => String(x.code) === '40')[0];
  assert.ok(card, 'المورد لازم يظهر');
  assert.equal(card.balance, 120000, 'الرصيد بعد الاستبعاد = 178,268.10 − 58,268.10');
});
