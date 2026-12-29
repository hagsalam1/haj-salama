/* v266 — خط أساس للأرقام (قبل أي إعادة كتابة للحساب).
   كل رقم هنا متسجل من الحساب القديم قبل تحسين الأداء، والاختبار بيفشل لو أي رقم
   اتغيّر ولو بقرش. ده الحارس اللي بيسمح بتسريع الشاشات من غير ما نكسر رقم. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox, loadData } = require('./helpers/sandbox.js');

const RAW = {
  meta: { source: 'golden.bak', period_from: '2026-01-01', period_to: '2026-06-30' },
  customers: [{ code: '1', name: 'عميل أ' }, { code: '2', name: 'عميل ب' }, { code: '3', name: 'عميل ج' }, { code: '4', name: 'عميل د' }, { code: '10', name: 'عميل هـ' }],
  openings: [{ customer_code: '1', amount: 1000 }, { customer_code: '2', amount: 500 }, { customer_code: '10', amount: 250.75 }],
  invoices: [
    { kind: 'sale', number: '100', customer_code: '1', date: '2026-02-01', total: 5000, discount: 0, debtor: 5000, creditor: 2000, lines: [{ item_code: '9', qty: 2, price: 2500, total: 5000, unit: 'كرتونه' }] },
    { kind: 'saleback', number: '200', customer_code: '1', date: '2026-02-05', total: 400, discount: 0, debtor: 0, creditor: 400, lines: [] },
    { kind: 'sale', number: '101', customer_code: '2', date: '2026-02-06', total: 700, discount: 0, debtor: 700, creditor: 0, lines: [] },
    { kind: 'sale', number: '102', customer_code: '2', date: '2026-03-01', total: 300, discount: 0, debtor: 300, creditor: 0, lines: [] },
    { kind: 'sale', number: '103', customer_code: '3', date: '2026-03-02', total: 1200, discount: 0, debtor: 1200, creditor: 0, lines: [] },
    { kind: 'sale', number: '104', customer_code: '3', date: '2026-03-02', total: 800, discount: 0, debtor: 800, creditor: 0, lines: [] },
    { kind: 'saleback', number: '201', customer_code: '3', date: '2026-04-01', total: 250, discount: 0, debtor: 0, creditor: 250, lines: [] },
    { kind: 'sale', number: '105', customer_code: '4', date: '2026-04-02', total: 0, discount: 0, debtor: 0, creditor: 0, lines: [] },
    { kind: 'purchase', number: '500', supplier_code: '7', date: '2026-01-20', total: 3000, discount: 0, debtor: 0, creditor: 3000, lines: [{ item_code: '9', qty: 10, price: 300, total: 3000, unit: 'كرتونه' }] },
    { kind: 'purchase', number: '501', supplier_code: '8', date: '2026-02-20', total: 1500, discount: 0, debtor: 0, creditor: 1500, lines: [{ item_code: '10', qty: 5, price: 300, total: 1500, unit: 'كرتونه' }] },
    { kind: 'purchaseback', number: '502', supplier_code: '7', date: '2026-03-20', total: 200, discount: 0, debtor: 200, creditor: 0, lines: [] }
  ],
  payments: [
    { voucher_no: 'p1', customer_code: '1', date: '2026-02-01', amount: 2000, source: 'invoice_creditor', invoice_number: '100' },
    { voucher_no: 'p2', customer_code: '2', date: '2026-03-05', amount: 400, source: 'manual' },
    { voucher_no: 'p3', customer_code: '10', date: '2026-03-06', amount: 100, source: 'manual' }
  ],
  suppliers: [{ code: '7', name: 'مورد أ', balance: 3000 }, { code: '8', name: 'مورد ب', balance: 1500 }, { code: '9', name: 'مورد ج', balance: 0 }],
  items: [{ code: '9', name: 'صنف أ', cost: 300, price: 2500 }, { code: '10', name: 'صنف ب', cost: 300, price: 900 }],
  ext: {
    item_prices: [{ code: '9', name: 'صنف أ', unit1: 'قطعه', unit2: 'كرتونه', pack: 40, buy_piece: 75, buy_carton: 3000, sell_piece: 100, sell_carton: 4000 },
      { code: '10', name: 'صنف ب', unit1: 'قطعه', unit2: 'كرتونه', pack: 12, buy_piece: 25, buy_carton: 300, sell_piece: 60, sell_carton: 720 }],
    invoice_lines: {
      sale: [{ item_code: '9', qty: 2, unit: 'كرتونه', price: 2500, total: 5000, date: '2026-02-01', number: '100', customer_code: '1' }],
      buy: [{ item_code: '9', qty: 10, unit: 'كرتونه', price: 300, total: 3000, date: '2026-01-20', number: '500' }], returns: [], opening: []
    },
    employees: [{ id: 'E1', name: 'مندوب أ' }]
  }
};

function env() {
  const sb = makeSandbox();
  const D = loadData(sb, RAW);
  return { sb, D, A: sb.HSBI_ACCOUNTS };
}

test('خط الأساس: أرصدة العملاء بالقرش (5 عملاء)', () => {
  const { D, A } = env();
  const got = {};
  ['1', '2', '3', '4', '10'].forEach(c => { const st = A.statement(D, c, '', ''); got[c] = { closing: st.closing, opening: st.opening, debit: st.debit, credit: st.credit, count: st.count }; });
  assert.deepEqual(JSON.parse(JSON.stringify(got)), {
    '1': { closing: 3600, opening: 1000, debit: 5000, credit: 2400, count: 2 },
    '2': { closing: 1100, opening: 500, debit: 1000, credit: 400, count: 3 },
    '3': { closing: 1750, opening: 0, debit: 2000, credit: 250, count: 3 },
    '4': { closing: 0, opening: 0, debit: 0, credit: 0, count: 1 },
    '10': { closing: 150.75, opening: 250.75, debit: null, credit: 100, count: 1 }
  });
});

test('خط الأساس: كشف الحساب بيسرد نفس الحركات بنفس الترتيب', () => {
  const { D, A } = env();
  const st = A.statement(D, '1', '', '');
  const rows = Array.from(st.lines || []).map(r => ({ type: r.type, debit: r.debit, credit: r.credit, balance: r.balance }));
  assert.deepEqual(JSON.parse(JSON.stringify(rows)), [
    { type: 'opening', debit: null, credit: null, balance: 1000 },
    { type: 'sale', debit: 5000, credit: 2000, balance: 4000 },
    { type: 'saleback', debit: 0, credit: 400, balance: 3600 }
  ]);
});

test('خط الأساس: الحساب بيتكرر بنفس النتيجة 3 مرات (مفيش حالة بتتسرّب من الكاش)', () => {
  const { D, A } = env();
  const run = () => ['1', '2', '3', '4', '10'].map(c => A.statement(D, c, '', '').closing).join('|');
  const a = run(), b = run(), c = run();
  assert.equal(a, '3600|1100|1750|0|150.75');
  assert.equal(a, b);
  assert.equal(b, c);
});

test('خط الأساس: كشف الفترة بيحترم التاريخ (يناير–فبراير)', () => {
  const { D, A } = env();
  const st = A.statement(D, '2', '2026-01-01', '2026-02-28');
  assert.equal(st.closing, 1200, 'افتتاحي 500 + فاتورة 700');
});
