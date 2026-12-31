/* v266 — قرار المالك 25/12: ملف الجرد هو مرجع قيمة المخزون، وملف المديونات هو مرجع
   أرصدة العملاء. الأرقام هنا وهمية بالكامل (صنف أ/ب · عميل أ/ب · مورد 900). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');
const round2 = n => Math.round(Number(n) * 100) / 100;

function env(over) {
  const sb = makeSandbox();
  const D = loadData(sb, rawData(over || {}));
  return { sb, D };
}

/* ---------- المخزون: الملف هو المرجع ---------- */
const STOCK_ROWS = [
  { item: 'صنف أ', code: '9', category: 'عام', unit: 'قطعه', inQty: 20, outQty: 10, bal: 10, value: 3000 },
  { item: 'صنف ب', code: '8', category: 'عام', unit: 'قطعه', inQty: 1, outQty: 3, bal: -2, value: -600 },
  { item: 'صنف ج', code: '7', category: 'عام', unit: 'قطعه', inQty: 5, outQty: 0, bal: 5, value: 750 }
];

test('من غير ملف جرد: مفيش قيمة من الملف', () => {
  const { sb } = env();
  const t = sb.HSX._stockFileTotals();
  assert.equal(t.ok, false);
});

test('قيمة المخزون = موجب الملف بس، والسالب لوحده بره القيمة', () => {
  const { sb } = env();
  sb.HSX._srcSet('stock', STOCK_ROWS);
  const t = sb.HSX._stockFileTotals();
  assert.equal(t.ok, true);
  assert.equal(t.count, 3);
  assert.equal(round2(t.positiveValue), 3750);      /* 3000 + 750 */
  assert.equal(t.valuedItems, 2);
  assert.equal(round2(t.negativeValue), -600);
  assert.equal(t.negativeItems, 1);
});

test('المخزون بيتجاهل صفوف الباك اللي مش في الجرد في القيمة', () => {
  const { sb } = env();
  sb.HSX._srcSet('stock', STOCK_ROWS);
  const t = sb.HSX._stockFileTotals();
  /* الصنف 9 في الباك (حركة 2026-01-20) — موجود في الجرد، والـ900 مش في الجرد */
  assert.ok(t.codes['9']);
  assert.ok(!t.codes['900']);
});

test('قيمة غير متاحة لو صف في الجرد بلا قيمة', () => {
  const { sb } = env();
  sb.HSX._srcSet('stock', STOCK_ROWS.concat([{ item: 'صنف د', code: '6', bal: 1, value: null }]));
  const t = sb.HSX._stockFileTotals();
  assert.equal(t.valueKnown, false);
  assert.equal(t.noValueItems, 1);
});

/* ---------- المديونات: الملف هو المرجع ---------- */
test('من غير ملف مديونات: الإجمالي من الباك زي ما هو', () => {
  const { sb } = env();
  const ct = sb.HSX._custTotals();
  assert.equal(ct.fileRef, false);
  assert.ok(ct.net !== 0);
});

test('بملف مديونات: الإجمالي من الملف، والعميل اللي في الباك لوحده بره الإجمالي', () => {
  const { sb } = env();
  sb.HSX._srcSet('debts', [{ customer: 'عميل أ', balance: 500 }]);
  const ct = sb.HSX._custTotals();
  assert.equal(ct.fileRef, true);
  assert.equal(round2(ct.net), 500);
  assert.equal(round2(ct.positive), 500);
  assert.equal(ct.count, 1);
  assert.ok(ct.bakOnlyCount >= 1, 'العميل التاني لازم يتعرض منفصل');
});

/* ---------- كاش الأرصدة حتى تاريخ ---------- */
test('استبعاد مورد: الرصيد بيتغيّر بعد إضافة الاستبعاد (كاش __asOf بيتبطّل)', () => {
  const { sb } = env({
    ext: {
      suppliers: [{ code: '900', name: 'مورد ٩٠٠' }],
      invoice_lines: { sale: [], buy: [], returns: [], opening: [] }
    },
    suppliers: [{ code: '900', name: 'مورد ٩٠٠', balance: 1000 }],
    invoices: [{ kind: 'purchase', number: '9001', supplier_code: '900', date: '2026-01-10', total: 1000, discount: 0, debtor: 0, creditor: 1000, lines: [] }]
  });
  const before = sb.HSX._asOf('2026-06-30');
  assert.equal(round2(before.sup['900'].bal), 1000);
  const sig1 = sb.HSX._asOfSig();
  /* نضيف الفاتورة لقائمة المستبعدين */
  sb.HSX_PURCH_EXCL.save({ purchases: [{ number: '9001', code: '900', date: '2026-01-10', amount: 1000 }], payments: [] });
  const sig2 = sb.HSX._asOfSig();
  assert.notEqual(sig1, sig2, 'مفتاح الكاش لازم يتغيّر بعد تعديل الاستبعاد');
  const after = sb.HSX._asOf('2026-06-30');
  assert.equal(round2((after.sup['900'] || { bal: 0 }).bal), 0);
});

test('استبعاد المورد بيطبّق في فرع الموردين جوه balancesAsOf مش في الإجمالي بس', () => {
  const { sb } = env({
    ext: {
      suppliers: [{ code: '900', name: 'مورد ٩٠٠' }],
      invoice_lines: { sale: [], buy: [], returns: [], opening: [] }
    },
    suppliers: [{ code: '900', name: 'مورد ٩٠٠', balance: 1000 }],
    invoices: [{ kind: 'purchase', number: '9001', supplier_code: '900', date: '2026-01-10', total: 1000, discount: 0, debtor: 0, creditor: 1000, lines: [] }]
  });
  sb.HSX_PURCH_EXCL.clear();
  assert.equal(round2(sb.HSX._asOf('2026-06-30').sup['900'].bal), 1000);
  sb.HSX_PURCH_EXCL.save({ purchases: [{ number: '9001', code: '900', date: '2026-01-10', amount: 1000 }], payments: [] });
  assert.equal(round2((sb.HSX._asOf('2026-06-30').sup['900'] || { bal: 0 }).bal), 0);
});

test('صف «رصيد سابق» بصفر: الأرصدة حتى تاريخ بتقرا أول المدة من البطاقة زي الكارت', () => {
  const sb = makeSandbox();
  loadData(sb, rawData({
    customers: [{ code: '1', name: 'عميل أ' }],
    openings: [{ customer_code: '1', amount: 1000 }],
    invoices: [
      { kind: 'sale', number: '100', customer_code: '1', date: '2026-02-01', total: 0, discount: 0, debtor: 0, creditor: 0, is_opening_row: true, statement: 'رصيد سابق', lines: [] },
      { kind: 'sale', number: '101', customer_code: '1', date: '2026-02-05', total: 300, discount: 0, debtor: 300, creditor: 0, lines: [] }
    ],
    payments: [], suppliers: [], items: []
  }));
  const m = sb.HSX._asOf('2026-06-30').cust['1'];
  assert.ok(m, 'مفيش رصيد للعميل');
  assert.equal(round2(m.bal), 1300);
});

test('سداد مورد (مستند على جهة المورد) مبيتشالش بقائمة دفعات العملاء', () => {
  const sb = makeSandbox();
  loadData(sb, rawData({
    customers: [{ code: '1', name: 'عميل أ' }],
    invoices: [
      { kind: 'purchase', number: '500', supplier_code: '7', date: '2026-01-20', total: 3000, discount: 0, debtor: 0, creditor: 3000, lines: [] },
      /* سداد مورد: رقمه ونوعه زي سداد العميل النقدي بالظبط — الفرق إنه على المورد */
      { kind: 'purchase', number: 'سداد نقدي', supplier_code: '7', date: '2026-01-25', total: null, discount: 0, debtor: 1000, creditor: 0, statement: 'سداد نقدي', type: 'payment', lines: [] }
    ],
    payments: [], suppliers: [{ code: '7', name: 'مورد أ', balance: 2000 }], items: []
  }));
  /* ملف دفعات العملاء مرفوع وفيه صف لعميل — مش المفروض يأثر على سداد المورد */
  sb.HSX._srcSet('pay', [{ customer: 'عميل أ', amount: 500, date: '2026-02-01' }]);
  try { sb.HSX._force(); } catch (e) {}
  const m = sb.HSX._asOf('2026-06-30').sup['7'];
  assert.ok(m, 'المورد اختفى من الأرصدة');
  assert.equal(round2(m.bal), 2000, 'السداد النقدي للمورد اتشال أو اتضاعف');
});
