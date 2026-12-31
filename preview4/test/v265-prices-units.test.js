/* v265 — قائمة الأسعار والوحدات: قاعدة «أعلى سعر في الفواتير» (v287: الكارت مش بديل) ·
   سعر آخر فاتورة شراء · وتحويل الوحدة بمعامل البطاقة. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

function env(over) {
  const sb = makeSandbox();
  const D = loadData(sb, rawData(over));
  return { sb, D, HSX: sb.HSX, UNITS: sb.HSX_UNITS };
}
const sale = (number, price, unit, date, extra) => Object.assign({
  kind: 'sale', number: number, customer_code: '1', date: date, total: price, debtor: price, creditor: 0,
  lines: [{ item_code: '9', item_name: 'صنف أ', qty: 1, price: price, total: price, unit: unit }]
}, extra || {});

test('سعر البيع = أعلى سعر في أي فاتورة (120 أعلى من 100)', () => {
  const { HSX } = env({ invoices: [sale('1', 100, 'قطعه', '2026-01-01'), sale('2', 120, 'قطعه', '2026-02-01')] });
  const row = Array.from(HSX._salePrices()).filter(x => x.code === '9')[0];
  assert.equal(row.price, 120);
  assert.equal(row.distinct, 2);
});

test('سطر بالكرتونة بيتقسم على معامل التعبئة ويبقى على الوحدة الصغرى', () => {
  const { HSX } = env({ invoices: [sale('1', 4000, 'كرتونه', '2026-01-01')] });
  const row = Array.from(HSX._salePrices()).filter(x => x.code === '9')[0];
  assert.equal(row.unit, 'قطعه', 'الوحدة المعروضة هي الصغرى');
  assert.equal(row.price, 100, '4,000 ÷ 40 = 100');
});

/* v287 (قرار المستخدم 28/12، بدل قاعدة v265): سعر البيع = أعلى سعر في أي فاتورة بيع،
   وممنوع سعر كارت الصنف يغلب الفواتير. الكارت بيتعرض كسطر منفصل (cardPrice) مش بديل.
   السبب: المراجع قاس 8 أصناف ولقى القائمة بتعرض سعر الكارت بدل سعر الفاتورة. */
test('v287: سعر البطاقة مبيغلبش الفواتير — الفاتورة هي السعر', () => {
  const { HSX } = env({ invoices: [sale('1', 80, 'قطعه', '2026-01-01')] });
  const row = Array.from(HSX._salePrices()).filter(x => x.code === '9')[0];
  assert.equal(row.price, 80, 'أعلى سعر فاتورة = 80');
  assert.equal(row.fromCard, false, 'مفيش سعر من الكارت');
  assert.equal(row.cardPrice, 100, 'سعر الكارت متاح للعرض المنفصل');
});

test('سعر صفر أو سالب مش سعر ومبيتنشرش في القائمة', () => {
  const { HSX } = env({ invoices: [sale('1', 0, 'قطعه', '2026-01-01'), sale('2', -5, 'قطعه', '2026-01-02')] });
  assert.equal(Array.from(HSX._salePrices()).length, 0);
});

test('سطر تسوية (فرق حساب) مش صنف بيع ومبيظهرش في القائمة', () => {
  const inv = sale('1', 500, 'قطعه', '2026-01-01');
  inv.lines[0].item_name = 'فرق حساب';
  const { HSX } = env({ invoices: [inv] });
  assert.equal(Array.from(HSX._salePrices()).length, 0);
});

test('آخر تاريخ ورقم فاتورة بيتسجلوا مع سعر البيع', () => {
  const { HSX } = env({ invoices: [sale('1', 110, 'قطعه', '2026-01-01'), sale('2', 130, 'قطعه', '2026-03-01')] });
  const row = Array.from(HSX._salePrices()).filter(x => x.code === '9')[0];
  assert.equal(row.last, '2026-03-01');
  assert.equal(row.number, '2');
});

test('صنف من غير فواتير بيع: مفيش سطر سعر بيع ليه', () => {
  const { HSX } = env({ invoices: [] });
  assert.equal(Array.from(HSX._salePrices()).length, 0);
});

test('قائمة الأسعار بتطلع صف بالصنف وسعر البيع وسعر الكرتونة', () => {
  const { HSX } = env();
  const rows = Array.from(HSX._priceListRows());
  const r = rows.filter(x => x.code === '9')[0];
  assert.ok(r, 'الصنف موجود في القائمة');
  assert.equal(r.unitPrice, 100, 'سعر الوحدة الصغرى');
  assert.equal(r.packQty, 40);
  assert.equal(r.cartonUnit, 'كرتونه');
});

test('قائمة الأسعار: سعر الشراء بيفضل «غير متاح» لو مفيش فاتورة شراء مربوطة بنفس الوحدة', () => {
  /* القاعدة: مفيش رقم مخترع. سعر الشراء في القائمة بييجي من فاتورة شراء مربوطة
     على نفس أساس الوحدة؛ ولو مش موجودة بيفضل فاضي (والمالك يشوفه «غير متاح»)،
     وسعر البيع بيتحسب عادي. */
  const { HSX } = env();
  const r = Array.from(HSX._priceListRows()).filter(x => x.code === '9')[0];
  assert.equal(r.buyNumber, '', 'مفيش فاتورة شراء بنفس الوحدة');
  assert.equal(r.buyDate, '');
  assert.equal(r.unitPrice, 100, 'سعر البيع متأثرش');
  assert.equal(r.packQty, 40);
});

test('تحويل الوحدة: 3 كراتين = 120 قطعة', () => {
  const { UNITS } = env();
  const r = UNITS.convert(3, 'كرتونه', 'قطعه', '9');
  assert.equal(r.ok, true);
  assert.equal(r.qty, 120);
});

test('تحويل الوحدة: 120 قطعة = 3 كراتين', () => {
  const { UNITS } = env();
  const r = UNITS.convert(120, 'قطعه', 'كرتونه', '9');
  assert.equal(r.ok, true);
  assert.equal(r.qty, 3);
});

test('تحويل الوحدة: وحدة مش من وحدات الصنف مرفوضة بسبب واضح', () => {
  const { UNITS } = env();
  const r = UNITS.convert(1, 'كيلو', 'قطعه', '9');
  assert.equal(r.ok, false);
  assert.match(r.reason, /مش من وحدات الصنف/);
});

test('تحويل الوحدة: صنف مش في بطاقة الأصناف مرفوض', () => {
  const { UNITS } = env();
  const r = UNITS.convert(1, 'كرتونه', 'قطعه', 'NOPE');
  assert.equal(r.ok, false);
  assert.match(r.reason, /مش في بطاقة الأصناف/);
});

test('تحويل الوحدة: صنف بلا معامل تعبئة موثّق مبيتحولش (مفيش تخمين)', () => {
  const { UNITS } = env({ ext: { item_prices: [{ code: '9', name: 'صنف أ', unit1: 'قطعه', unit2: 'كرتونه', pack: null, sell_piece: 100 }], invoice_lines: { sale: [], buy: [], returns: [], opening: [] } } });
  const r = UNITS.convert(1, 'كرتونه', 'قطعه', '9');
  assert.equal(r.ok, false);
  assert.match(r.reason, /غير موثّق/);
});

test('تحويل الوحدة: أسماء الوحدات المختلفة بتتوحّد (كرتونة = كرتونه)', () => {
  const { UNITS } = env();
  const r = UNITS.convert(2, 'كرتونة', 'قطعة', '9');
  assert.equal(r.ok, true);
  assert.equal(r.qty, 80);
});

test('ملخص الوحدات: صنف موثّق واحد وقابل للتحويل', () => {
  const { UNITS } = env();
  const s = UNITS.summary();
  assert.equal(s.total, 1);
  assert.equal(s.documented, 1);
  assert.equal(s.undocumented, 0);
  assert.equal(s.convertible, 1);
});

test('بطاقة الصنف: سعر الكرتونة المحسوب = سعر القطعة × المعامل', () => {
  const { UNITS } = env();
  const row = Array.from(UNITS.table()).filter(x => x.code === '9')[0];
  assert.equal(row.sellBigCalc, 4000);
  assert.equal(row.sellDiff, 0, 'مفيش فرق بين سعر الكرتونة في البطاقة والمحسوب');
});

test('صنف بمعامل تعبئة = 1 (نفس الوحدة) بيتحسب «نفس الوحدة» مش تحويل', () => {
  const { UNITS } = env({ ext: { item_prices: [{ code: '9', name: 'صنف أ', unit1: 'قطعه', unit2: 'قطعه', pack: 1, sell_piece: 100 }], invoice_lines: { sale: [], buy: [], returns: [], opening: [] } } });
  const row = Array.from(UNITS.table()).filter(x => x.code === '9')[0];
  assert.equal(row.documented, false, 'معامل 1 مش معامل تعبئة موثّق');
});

/* ===== v265: سعر الشراء بوحدة الشراء (قرار المالك — «زي شك تايواني») ===== */
function buyEnv(items) {
  return env({ invoices: [], payments: [], openings: [],
    ext: { item_prices: items, invoice_lines: { sale: [], buy: [], returns: [], opening: [] } } });
}
const BUY_CASES = [
  { code: 'A', name: 'صنف بمعامل', unit1: 'قطعه', unit2: 'كرتونه', pack: 40, buy_piece: null, buy_carton: 1070, sell_piece: 30 },
  { code: 'B', name: 'صنف بلا وحدات', unit1: 'كرتونه', unit2: 'كرتونه', pack: null, buy_piece: 2230, buy_carton: 0, sell_piece: 2500 },
  { code: 'C', name: 'صنف كيلو', unit1: 'الكيلو', unit2: 'كرتونه', pack: 20, buy_piece: null, buy_carton: 400, sell_piece: 25 },
  { code: 'D', name: 'صنف ناقص', unit1: 'قطعه', unit2: 'كرتونه', pack: 12, buy_piece: null, buy_carton: 0, sell_piece: 9 }
];
function buyRow(code) {
  const { HSX } = buyEnv(BUY_CASES);
  return Array.from(HSX._priceListRows('buy')).filter(r => r.code === code)[0];
}

test('سعر الشراء بوحدة الشراء: صنف اشتُري كرتونة → «سعر الشراء (كرتونة)» من غير تحويل', () => {
  const r = buyRow('A');
  assert.equal(r.unitPrice, 1070, 'سعر الكرتونة زي ما هو في البطاقة');
  assert.equal(r.unit, 'كرتونه', 'الوحدة مكتوبة جنب السعر');
  assert.equal(r.priceSrc, 'card');
});

test('صنف بلا وحدات (كرتونة بس) → سعر الشراء بالكرتونة زي ما هو', () => {
  const r = buyRow('B');
  assert.equal(r.unitPrice, 2230);
  assert.equal(r.unit, 'كرتونه');
  assert.equal(r.priceSrc, 'card');
  assert.equal(r.priceWarn, false, 'مفيش تحذير — الوحدة واحدة');
});

test('صنف بالكيلو والكرتونة: سعر الشراء يظهر بالكرتونة (وحدة البطاقة) من غير تحويل', () => {
  const r = buyRow('C');
  assert.equal(r.unitPrice, 400);
  assert.equal(r.unit, 'كرتونه');
  assert.equal(r.packQty, 20, 'معامل التعبئة 20 كيلو في الكرتونة');
});

test('بطاقة فيها وحدات ومفيش أي سعر شراء → «غير متاح» بسبب مسمّى', () => {
  const r = buyRow('D');
  assert.equal(r.unitPrice, null);
  assert.equal(r.priceSrc, 'unavailable');
  assert.match(String(r.priceWarnWhy || ''), /غير مسجل في بطاقة الصنف/);
});

test('سعر الشراء من فاتورة الشراء بيفضل أولوية على البطاقة', () => {
  const base = rawData();
  const purchase = base.invoices[3];
  purchase.lines[0].unit = 'كرتونه';
  purchase.lines[0].price = 1200;
  const { HSX } = env({ invoices: [purchase], payments: [], openings: [],
    ext: Object.assign({}, base.ext, { buy_invoices: [{ number: '500', supplier_name: 'مورد أ', date: '2026-01-20', total: 3000, creditor: 3000, debtor: 0 }] }) });
  const r = Array.from(HSX._priceListRows('buy')).filter(x => x.code === '9')[0];
  assert.equal(r.unitPrice, 1200, 'سعر الفاتورة مش سعر البطاقة');
  assert.equal(r.priceSrc, 'buyInvoice');
});

test('كل صف سعر شراء ليه وحدة مكتوبة (مفيش سعر بدون وحدة)', () => {
  const { HSX } = buyEnv(BUY_CASES);
  const rows = Array.from(HSX._priceListRows('buy')).filter(r => r.unitPrice != null);
  assert.ok(rows.length >= 3);
  for (const r of rows) assert.ok(String(r.unit || '').trim(), 'الصف ' + r.code + ' سعره بلا وحدة');
});

test('عدّاد التشخيص: كام صنف سعر شرائه «غير متاح» وليه', () => {
  const { HSX } = buyEnv(BUY_CASES);
  const st = HSX._priceUnavail('buy');
  assert.equal(st.total, 4);
  assert.equal(st.unavailable, 1, 'صنف واحد بس ناقص السعر');
  const reasons = Object.keys(st.byReason);
  assert.equal(reasons.length, 1);
  assert.match(reasons[0], /غير مسجل في بطاقة الصنف/);
  assert.equal(st.items[0].code, 'D');
});
