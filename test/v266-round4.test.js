/* v266 — دفعة Gemini الرابعة: الأرقام العربي-هندية وحالات الحدود.
   كل الأسماء والأرقام وهمية. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');
const round2 = n => Math.round(Number(n) * 100) / 100;

function env(over) {
  const sb = makeSandbox();
  const D = loadData(sb, rawData(over || {}));
  return { sb, D };
}

test('الأرقام العربي-هندية بتتقرا صح بدل ما تطلع صفر', () => {
  const { sb } = env();
  assert.equal(sb.HSX._num2('١٬٢٥٠٫٥٠'), 1250.5);
  assert.equal(sb.HSX._num2('۱۲۳'), 123);
  assert.equal(sb.HSX._num2('1,250.50'), 1250.5);
  assert.equal(sb.HSX._num2(''), 0);
});

test('رقم فاتورة مكرر في ملف المبيعات بيتسجل في سجل الفروق', async () => {
  const { sb } = env();
  const rows = [['اسم العميل', 'اسم البائع', 'رقم الفاتورة', 'الإجمالي', 'المدفوع', 'التاريخ'],
    ['عميل أ', 'مندوب أ', '1001', 500, 0, '2026/02/01'],
    ['عميل ب', 'مندوب أ', '1001', 500, 0, '2026/02/02']];
  await sb.HSX._srcApplyRows('sales', { name: 'مبيعات.xlsx' }, rows);
  const log = sb.HSX._srcDiffLog();
  assert.equal(log.length, 1);
  assert.equal(log[0].dupSalesNumbers, 1, 'التكرار مااتسجلش');
  assert.equal(log[0].multiCustomerInvoices, 1, 'فاتورة برقم واحد لعميلين مااتسجلتش');
});

test('نفس كود الصنف في مخزنين بيتجمع في صف واحد', () => {
  const { sb } = env();
  sb.HSX._srcSet('stock', [
    { item: 'صنف أ', code: '888', category: 'عام', unit: 'قطعه', bal: 5, value: 500 },
    { item: 'صنف أ', code: '888', category: 'عام', unit: 'قطعه', bal: 3, value: 300 }
  ]);
  const rows = sb.HSX._stockRows().filter(r => String(r.code) === '888');
  assert.equal(rows.length, 1, 'الصفوف مااتجمعتش');
  assert.equal(rows[0].bal, 8);
  assert.equal(round2(rows[0].value), 800);
});

test('صنفين بلا كود: الاتنين يعدّوا من غير دمج ولا إسقاط', () => {
  const { sb } = env();
  sb.HSX._srcSet('stock', [
    { item: 'صنف بلا كود أ', code: '', category: 'عام', unit: 'قطعه', bal: 5, value: 500 },
    { item: 'صنف بلا كود ب', code: '', category: 'عام', unit: 'قطعه', bal: 10, value: 900 }
  ]);
  const rows = sb.HSX._stockRows().filter(r => !String(r.code || '').trim());
  assert.equal(rows.length, 2, 'صفوف بلا كود اتدمجت أو اتسقطت');
  const t = sb.HSX._stockFileTotals();
  assert.equal(round2(t.positiveValue), 1400);
});

test('dateOf: الصالح يتحول ISO والتالف يرجع فاضي بلا انهيار', () => {
  const { sb } = env();
  assert.equal(sb.HSX._normDate('9-9-2026 9:15:00'), '2026-09-09');
  assert.equal(sb.HSX._normDate('12/01/2026'), '2026-12-01');
  assert.equal(sb.HSX._normDate('تاريخ غلط'), '');
  assert.equal(sb.HSX._normDate(''), '');
});

test('وحدة رقمية في سطر شراء: السطر بيتشال والوحدة بتتوحّد', () => {
  const { sb } = env({
    ext: {
      item_prices: [{ code: '777', name: 'صنف أ', unit1: 'قطعه', unit2: 'كرتونه', pack: 40 }],
      invoice_lines: { sale: [], buy: [
        { item_code: '777', number: '500', unit: 'كرتونة', price: 150, qty: 1, total: 150, date: '2026-06-01' },
        { item_code: '777', number: '501', unit: 'كرتونه', price: 165, qty: 1, total: 165, date: '2026-06-10' },
        { item_code: '777', number: '502', unit: '150', price: 999, qty: 1, total: 999, date: '2026-06-20' }
      ], returns: [], opening: [] },
      buy_invoices: [
        { kind: 'purchase', number: '500', date: '2026-06-01', total: 150 },
        { kind: 'purchase', number: '501', date: '2026-06-10', total: 165 },
        { kind: 'purchase', number: '502', date: '2026-06-20', total: 999 }
      ]
    },
    suppliers: [{ code: '7', name: 'مورد أ', balance: 0 }]
  });
  const rows = sb.HSX._buyPrices().filter(r => String(r.code) === '777');
  assert.equal(rows.length, 1, 'الوحدة الرقمية مااتشالتش أو الوحدتين مااتوحدوش');
  assert.equal(round2(rows[0].price), 165);
  assert.equal(rows[0].unit, 'كرتونه');
});
