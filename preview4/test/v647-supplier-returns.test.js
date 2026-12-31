/* v647 (تدقيق المالك 31/12 على المورد 7): «فاتورة مرتجع شراء» بتتخزن في الباك بمبلغ
   في خانة المدين (creditor = 0 · debtor = 4,914.95). الكود كان بيحسبها 0 في
   «مرتجعات» وبيضيفها في «مدفوع». القاعدة بقت في دالة واحدة قابلة للاختبار. */
const test = require('node:test');
const assert = require('node:assert');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

function rule() {
  const sb = makeSandbox();
  loadData(sb, rawData({ invoices: [] }));
  assert.ok(sb.HSBI_SUP_ROW_RULE, 'قاعدة تصنيف سطر المورد متاحة');
  return sb.HSBI_SUP_ROW_RULE;
}

test('v647: مرتجع شراء بمبلغ في المدين = مرتجع، مش مدفوع', () => {
  const k = rule()({ kind: 'purchase', statement: 'فاتورة مرتجع شراء رقم  34', creditor: 0, debtor: 2816 });
  assert.equal(k.ret, true);
  assert.equal(k.amount, 2816, 'المبلغ اتقرا من المدين');
  assert.equal(k.fromDebit, true);
});

test('v647: مرتجع بدائن عادي لسه بيتقرا صح', () => {
  const k = rule()({ kind: 'buyback', creditor: 62.1, debtor: 0 });
  assert.equal(k.ret, true);
  assert.equal(Math.round(k.amount * 100) / 100, 62.1);
  assert.equal(k.fromDebit, false);
});

test('v647: صف فيه الاتنين — قيمة المرتجع من المدين والدفعة من الدائن', () => {
  const k = rule()({ kind: 'purchase', statement: 'فاتورة مرتجع شراء رقم  55', creditor: 62.1, debtor: 423.23 });
  assert.equal(k.ret, true);
  assert.equal(k.amount, 423.23, 'قيمة المرتجع = المدين');
  assert.equal(k.paidPart, 62.1, 'الدفعة على المرتجع = الدائن');
});

test('v647: فاتورة شراء عادية مالهاش علاقة بالمرتجعات', () => {
  const k = rule()({ kind: 'purchase', statement: 'فاتورة شراء رقم 10', creditor: 1000, debtor: 0 });
  assert.equal(k.ret, false);
  assert.equal(k.credit, 1000);
  assert.equal(k.debit, 0);
});

test('v647: سداد مورد (مدين) بيتقرا مدفوع مش مرتجع', () => {
  const k = rule()({ kind: 'payment', statement: 'سداد نقدي', creditor: 0, debtor: 500 });
  assert.equal(k.ret, false);
  assert.equal(k.debit, 500);
});

test('v647: نقل المبلغ بين العمودين مايغيّرش الرصيد', () => {
  /* الرصيد = أول المدة + مشتريات − مرتجعات − مدفوع. لو المبلغ X اتنقل من
     «مدفوع» لـ«مرتجعات»: −X في الأول و+X في التاني = صفر فرق. */
  const opening = 14237, purchases = 314268.60, paidOld = 328567.70, retOld = 62.10;
  const X = 4852.85;
  const balOld = opening + purchases - retOld - paidOld;
  const balNew = opening + purchases - (retOld + X) - (paidOld - X);
  assert.ok(Math.abs(balOld - balNew) < 0.005, 'الرصيد زي ما هو: ' + balOld.toFixed(2) + ' = ' + balNew.toFixed(2));
});
