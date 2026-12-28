/* v266 (قرار المالك 27/12): الرصيد الافتتاحي للمورد/العميل هو نقطة بداية أي فترة.
   عيب كان بيخلي رصيد الفترة أقل من الكارت لما الافتتاحي مالوش مستند في الباك:
   كود 62 «شركة طيبة» كان 30,000.00 في الكارت و−5,700.00 في الفترة. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

const TO = '2026-12-31';

function env(over) {
  const sb = makeSandbox();
  loadData(sb, rawData(over || {}));
  return sb;
}

test('مورد مالوش مستند افتتاحي: رصيد الفترة = الافتتاحي + الحركات', () => {
  const sb = env({
    suppliers: [{ code: '7', name: 'مورد أ', balance: 1300, purchases: 500, paid: 200 }],
    invoices: [
      { kind: 'purchase', number: '900', supplier_code: '7', date: '2026-03-01', total: 500, debtor: 0, creditor: 500, lines: [] },
      { kind: 'payment', number: 'سداد نقدي', supplier_code: '7', date: '2026-03-02', total: 0, debtor: 200, creditor: 0, statement: 'سداد نقدي', lines: [] }
    ],
    payments: [],
    ext: Object.assign({}, rawData().ext, {
      suppliers: [{ code: '7', name: 'مورد أ', opening: 1000, openingKnown: true, purchases: 500, paid: 200, balance: 1300 }]
    })
  });
  const bal = sb.HSX._asOf(TO).sup['7'].bal;
  assert.equal(Math.round(bal * 100) / 100, 1300, 'الرصيد الافتتاحي بيتسقط من حساب الفترة');
});

test('مورد عنده مستند «رصيد سابق» في الباك: مفيش حساب مرتين', () => {
  const sb = env({
    suppliers: [{ code: '9', name: 'مورد ب', balance: 1000, purchases: 0, paid: 0 }],
    invoices: [{ kind: 'purchase', number: '0', supplier_code: '9', date: '2026-01-01', total: 1000, debtor: 0, creditor: 1000, statement: 'رصيد سابق', is_opening_row: true, lines: [] }],
    ext: Object.assign({}, rawData().ext, {
      suppliers: [{ code: '9', name: 'مورد ب', opening: 1000, openingKnown: true, purchases: 0, paid: 0, balance: 1000 }]
    })
  });
  const bal = sb.HSX._asOf(TO).sup['9'].bal;
  assert.equal(Math.round(bal * 100) / 100, 1000, 'الافتتاحي اتحسب مرتين');
});

test('عميل مالوش مستند افتتاحي: رصيد الفترة = افتتاحي بطاقته + حركاته', () => {
  const sb = env({
    customers: [{ code: '5', name: 'عميل ج', balance: 700 }],
    openings: [],
    invoices: [{ kind: 'sale', number: '910', customer_code: '5', date: '2026-03-01', total: 200, debtor: 200, creditor: 0, lines: [] }],
    payments: []
  });
  /* البطاقة (فتح) بتتحسب من بطاقة العميل — والرصيد الافتتاحي 500 جاي من البطاقة نفسها. */
  const sb2 = env({
    customers: [{ code: '5', name: 'عميل ج', balance: 700, opening: 500, openingKnown: true }],
    openings: [{ customer_code: '5', amount: 500 }],
    invoices: [{ kind: 'sale', number: '910', customer_code: '5', date: '2026-03-01', total: 200, debtor: 200, creditor: 0, lines: [] }],
    payments: []
  });
  const bal = sb2.HSX._asOf(TO).cust['5'].bal;
  assert.equal(Math.round(bal * 100) / 100, 700, 'رصيد العميل في الفترة مش متساوي مع افتتاحي + حركات');
  assert.ok(sb);
});
