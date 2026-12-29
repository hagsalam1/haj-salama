/* v266 — قوائم الأسعار: أسعار الشراء والبيع لازم تاخد آخر سعر حقيقي مؤرخ،
   ومتاخدش صف بلا تاريخ أو بسعر صفر أو من مرتجع/حركة مستبعدة.
   الأرقام وهمية: صنف 9 · مورد 7 · أسعار 150 و165. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

function env(over) {
  const sb = makeSandbox();
  const D = loadData(sb, rawData(over || {}));
  return { sb, D };
}

const buyLines = (rows) => ({
  ext: {
    item_prices: [{ code: '9', name: 'صنف أ', unit1: 'قطعه', unit2: 'كرتونه', pack: 40, buy_piece: 75, sell_piece: 100, sell_carton: 4000, buy_carton: 3000 }],
    invoice_lines: { sale: [], buy: rows, returns: [], opening: [] },
    buy_invoices: [
      { kind: 'purchase', number: '500', supplier_code: '7', date: '2026-06-01', total: 150, discount: 0, debtor: 150, creditor: 0 },
      { kind: 'purchase', number: '501', supplier_code: '7', date: '2026-06-10', total: 165, discount: 0, debtor: 165, creditor: 0 },
      { kind: 'purchase', number: '502', supplier_code: '7', date: '2026-06-12', total: 0, discount: 0, debtor: 0, creditor: 0 }
    ]
  },
  suppliers: [{ code: '7', name: 'مورد أ', balance: 0 }],
  invoices: [
    { kind: 'purchase', number: '500', supplier_code: '7', date: '2026-06-01', total: 150, discount: 0, debtor: 150, creditor: 0, lines: [] },
    { kind: 'purchase', number: '501', supplier_code: '7', date: '2026-06-10', total: 165, discount: 0, debtor: 165, creditor: 0, lines: [] }
  ]
});

test('سعر الشراء = آخر سعر مؤرخ حقيقي (165 بتاريخ 2026-06-10) مش الصف اللي بلا تاريخ', () => {
  const { sb } = env(buyLines([
    { item_code: '9', number: '502', unit: 'كرتونه', price: 0, qty: 1, total: 0, date: '' },
    { item_code: '9', number: '500', unit: 'كرتونة', price: 150, qty: 1, total: 150, date: '2026-06-01' },
    { item_code: '9', number: '501', unit: 'كرتونه', price: 165, qty: 1, total: 165, date: '2026-06-10' }
  ]));
  const rows = sb.HSX._buyPrices();
  const hit = rows.filter(r => String(r.code) === '9');
  assert.equal(hit.length, 1, 'لازم يطلع سطر واحد للصنف بعد توحيد رسم الوحدة');
  assert.equal(Math.round(hit[0].price * 100) / 100, 165);
  assert.equal(hit[0].date, '2026-06-10');
  assert.equal(hit[0].unit, 'كرتونه');
});

test('سطر مرتجع أو حركة مستبعدة مش سعر شراء', () => {
  const { sb } = env(buyLines([
    { item_code: '9', number: '500', unit: 'كرتونه', price: 150, qty: 1, total: 150, date: '2026-06-01' },
    { item_code: '9', number: '501', unit: 'كرتونه', price: 900, qty: 1, total: 900, date: '2026-06-20', is_return: true }
  ]));
  const rows = sb.HSX._buyPrices();
  const hit = rows.filter(r => String(r.code) === '9');
  assert.equal(hit.length, 1);
  assert.equal(Math.round(hit[0].price * 100) / 100, 150, 'سطر المرتجع بيسرق السعر');
});

test('سعر بيع صفر أو وحدة رقمية مش سعر', () => {
  const { sb } = env({
    ext: { item_prices: [{ code: '9', name: 'صنف أ', unit1: 'قطعه', unit2: 'كرتونه', pack: 40 }], invoice_lines: { sale: [], buy: [], returns: [], opening: [] } },
    invoices: [
      { kind: 'sale', number: '100', customer_code: '1', date: '2026-02-01', total: 0, discount: 0, debtor: 0, creditor: 0, lines: [{ item_code: '9', qty: 1, price: 0, unit: 'قطعه', total: 0 }] },
      { kind: 'sale', number: '101', customer_code: '1', date: '2026-02-02', total: 50, discount: 0, debtor: 50, creditor: 0, lines: [{ item_code: '9', qty: 1, price: 50, unit: '1', total: 50 }] }
    ]
  });
  const rows = sb.HSX._salePrices();
  assert.equal(rows.filter(r => String(r.code) === '9').length, 0, 'سطر السعر الصفر والوحدة الرقمية دخلوا القائمة');
});
