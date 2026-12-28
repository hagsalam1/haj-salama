/* v265 — حارس الاستيراد: الأعمدة الأساسية · صف الترويسة · صف التذييل ·
   والضمانة الأهم: ملف مرفوض مبيلمسش النسخة السابقة. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox } = require('./helpers/sandbox.js');

function env() {
  const sb = makeSandbox();
  return { sb, HSX: sb.HSX };
}
/* ترويسة بمواضع متباعدة زي تقارير حساباتي، وصف بيانات تحتها. */
function table(headerCells, dataCells) {
  const rows = [[], [], [], [], []];
  rows.push(headerCells);
  rows.push(dataCells);
  return rows;
}
const SALES_HEADER = (() => { const h = []; h[6] = 'المدفوع'; h[9] = 'الاجمالي'; h[17] = 'اسم البائع'; h[21] = 'اسم العميل'; h[26] = 'التاريخ'; h[29] = 'رقم الفاتورة'; return h; })();
const SALES_ROW = (() => { const r = []; r[6] = 2000; r[9] = 5000; r[17] = 'مندوب أ'; r[21] = 'عميل أ'; r[26] = '1/5/2026 12:00:00 AM'; r[29] = '19'; return r; })();
const PAY_HEADER = (() => { const h = []; h[3] = 'التاريخ'; h[9] = 'المبلغ'; h[14] = 'اسم العميل'; return h; })();
const PAY_ROW = (() => { const r = []; r[3] = '2026/04/07'; r[9] = 2600; r[14] = 'عميل أ'; return r; })();
const DEBTS_HEADER = ['الرصيد', 'الموبايل', '', 'الهاتف', '', 'اسم العميل'];
const DEBTS_ROW = [500, '01000000000', '', '0233333333', '', 'عميل أ'];
const STOCK_HEADER = (() => { const h = []; h[0] = 'اجمالي السعر'; h[1] = 'الباقي'; h[2] = 'صادر'; h[4] = 'وارد'; h[12] = 'اسم الصنف'; h[13] = 'كود الصنف'; return h; })();
const STOCK_ROW = (() => { const r = []; r[0] = '4000'; r[1] = '10'; r[2] = '5'; r[4] = '15'; r[12] = 'صنف أ'; r[13] = '9001'; return r; })();

test('ملف مبيعات قياسي: مقبول، والترويسة بتتلقى في صفها الصح (6)', () => {
  const { HSX } = env();
  const rows = table(SALES_HEADER, SALES_ROW);
  assert.equal(HSX._headerRow('sales', rows), 5);
  assert.deepEqual(Array.from(HSX._blockingMissing('sales', rows)), []);
  const norm = Array.from(HSX._srcNorm('sales', rows));
  assert.equal(norm.length, 1);
  assert.equal(norm[0].customer, 'عميل أ');
  assert.equal(norm[0].seller, 'مندوب أ');
  assert.equal(norm[0].total, 5000);
  assert.equal(norm[0].paid, 2000);
  assert.equal(norm[0].number, '19');
});

test('ملف مبيعات ناقص عمود البائع: مرفوض وبيسمّي العمود', () => {
  const { HSX } = env();
  const h = SALES_HEADER.slice(); h[17] = '';
  const rows = table(h, SALES_ROW);
  assert.deepEqual(Array.from(HSX._blockingMissing('sales', rows)), ['عمود «اسم البائع»']);
});

test('ملف مبيعات ناقص رقم الفاتورة: مرفوض وبيسمّي العمود', () => {
  const { HSX } = env();
  const h = SALES_HEADER.slice(); h[29] = '';
  assert.deepEqual(Array.from(HSX._blockingMissing('sales', table(h, SALES_ROW))), ['عمود «رقم الفاتورة»']);
});

test('ملف مبيعات ناقص الاجمالي: مرفوض وبيسمّي العمود', () => {
  const { HSX } = env();
  const h = SALES_HEADER.slice(); h[9] = '';
  assert.deepEqual(Array.from(HSX._blockingMissing('sales', table(h, SALES_ROW))), ['عمود «الاجمالي»']);
});

test('ملف مبيعات ناقص اسم العميل: مرفوض وبيسمّي العمود', () => {
  const { HSX } = env();
  const h = SALES_HEADER.slice(); h[21] = '';
  assert.deepEqual(Array.from(HSX._blockingMissing('sales', table(h, SALES_ROW))), ['عمود «اسم العميل»']);
});

test('ملف مبيعات من غير سطور أصناف: مقبول مع تحذير واحد', () => {
  const { HSX } = env();
  const rows = table(SALES_HEADER, SALES_ROW);
  assert.deepEqual(Array.from(HSX._missing('sales', rows)), ['سطور أصناف (اسم الصنف + سعر الوحدة)']);
});

test('ملف مبيعات فيه سطور أصناف: السطور بتتقرا وتتحفظ', () => {
  const { HSX } = env();
  const h = SALES_HEADER.slice(); h[1] = 'اسم الصنف'; h[2] = 'الكمية'; h[3] = 'سعر الوحدة';
  const r = SALES_ROW.slice(); r[1] = 'صنف أ'; r[2] = 2; r[3] = 2500;
  const rows = table(h, r);
  const lines = Array.from(HSX._salesItemLines(rows));
  assert.equal(lines.length, 1);
  assert.equal(lines[0].item, 'صنف أ');
  assert.equal(lines[0].qty, 2);
  assert.equal(lines[0].price, 2500);
});

test('ملف دفعات قياسي: مقبول والعميل والمبلغ والتاريخ في الأعمدة المتباعدة', () => {
  const { HSX } = env();
  const rows = table(PAY_HEADER, PAY_ROW);
  assert.equal(HSX._headerRow('pay', rows), 5);
  assert.deepEqual(Array.from(HSX._blockingMissing('pay', rows)), []);
  const norm = Array.from(HSX._srcNorm('pay', rows));
  assert.equal(norm.length, 1);
  assert.equal(norm[0].customer, 'عميل أ');
  assert.equal(norm[0].amount, 2600);
  /* v266 (قرار المالك، بند Gemini 3): تاريخ الدفعة بيتخزن ISO موحّد — قبل كده كان خام. */
  assert.equal(norm[0].date, '2026-04-07');
  assert.equal(norm[0].date_raw, '2026/04/07');
});

test('ملف دفعات ناقص عمود التاريخ: مرفوض والرسالة بتسمّي التاريخ', () => {
  const { HSX } = env();
  const h = PAY_HEADER.slice(); h[3] = '';
  assert.deepEqual(Array.from(HSX._blockingMissing('pay', table(h, PAY_ROW))), ['عمود «التاريخ»']);
});

test('ملف دفعات ناقص عمود المبلغ: مرفوض وبيسمّي المبلغ', () => {
  const { HSX } = env();
  const h = PAY_HEADER.slice(); h[9] = '';
  assert.deepEqual(Array.from(HSX._blockingMissing('pay', table(h, PAY_ROW))), ['عمود «المبلغ»']);
});

test('ملف دفعات ناقص اسم العميل: مرفوض وبيسمّي العميل', () => {
  const { HSX } = env();
  const h = PAY_HEADER.slice(); h[14] = '';
  assert.deepEqual(Array.from(HSX._blockingMissing('pay', table(h, PAY_ROW))), ['عمود «اسم العميل»']);
});

test('صف إجمالي التقرير في آخر ملف الدفعات مش سند ومش بيتحسب', () => {
  const { HSX } = env();
  const footer = []; footer[9] = 999999.99;
  const rows = table(PAY_HEADER, PAY_ROW);
  rows.push(footer);
  const norm = Array.from(HSX._srcNorm('pay', rows));
  assert.equal(norm.length, 1, 'الصف الوحيد هو الدفعة الحقيقية');
  assert.equal(norm[0].customer, 'عميل أ');
  assert.equal(norm[0].amount, 2600, 'إجمالي التذييل مش داخل');
});

test('ملف مديونيات قياسي: مقبول والرصيد والموبايل والهاتف بيتفصلوا', () => {
  const { HSX } = env();
  const rows = table(DEBTS_HEADER, DEBTS_ROW);
  assert.deepEqual(Array.from(HSX._blockingMissing('debts', rows)), []);
  const norm = Array.from(HSX._srcNorm('debts', rows));
  assert.equal(norm.length, 1);
  assert.equal(norm[0].customer, 'عميل أ');
  assert.equal(norm[0].balance, 500);
  assert.equal(norm[0].mobile, '01000000000');
  assert.equal(norm[0].phone, '0233333333');
});

test('ملف مديونيات بلا عمود الرصيد: مرفوض وبيسمّي الرصيد', () => {
  const { HSX } = env();
  const h = DEBTS_HEADER.slice(); h[0] = '';
  assert.deepEqual(Array.from(HSX._blockingMissing('debts', table(h, DEBTS_ROW))), ['عمود «الرصيد»']);
});

test('ملف مديونيات بلا اسم العميل: مرفوض', () => {
  const { HSX } = env();
  const h = DEBTS_HEADER.slice(); h[5] = '';
  assert.deepEqual(Array.from(HSX._blockingMissing('debts', table(h, DEBTS_ROW))), ['عمود «اسم العميل»']);
});

test('ملف مخزون قياسي بترويسة متأخرة: مقبول والباقي بيتقرا', () => {
  const { HSX } = env();
  const rows = table(STOCK_HEADER, STOCK_ROW);
  assert.deepEqual(Array.from(HSX._blockingMissing('stock', rows)), []);
  const norm = Array.from(HSX._stockNormalize(rows));
  assert.equal(norm.length, 1);
  assert.equal(norm[0].item, 'صنف أ');
  assert.equal(norm[0].bal, 10);
  assert.equal(norm[0].value, 4000);
});

test('ملف مخزون بلا عمود الباقي: مرفوض وبيسمّي الباقي', () => {
  const { HSX } = env();
  const h = STOCK_HEADER.slice(); h[1] = '';
  assert.deepEqual(Array.from(HSX._blockingMissing('stock', table(h, STOCK_ROW))), ['عمود «الباقي»']);
});

test('ملف مخزون بلا اسم الصنف: مرفوض', () => {
  const { HSX } = env();
  const h = STOCK_HEADER.slice(); h[12] = '';
  assert.deepEqual(Array.from(HSX._blockingMissing('stock', table(h, STOCK_ROW))), ['عمود «اسم الصنف»']);
});

test('ملف مخزون: الرصيد السالب والصفر بيتحفظوا زي ما هم (مفيش قص عند صفر)', () => {
  const { HSX } = env();
  const rows = table(STOCK_HEADER, STOCK_ROW);
  const neg = STOCK_ROW.slice(); neg[1] = '-3'; neg[12] = 'صنف سالب'; neg[13] = '9002';
  const zero = STOCK_ROW.slice(); zero[1] = '0'; zero[12] = 'صنف صفر'; zero[13] = '9003';
  rows.push(neg); rows.push(zero);
  const norm = Array.from(HSX._stockNormalize(rows));
  assert.equal(norm.length, 3);
  assert.equal(norm[1].bal, -3);
  assert.equal(norm[2].bal, 0);
});

test('ملف فاضي: بيترفض برسالة مفهومة', async () => {
  const { HSX } = env();
  await assert.rejects(HSX._srcApplyRows('pay', { name: 'فاضي.xlsx' }, []), /فاضي/);
});

test('ملف فيه ترويسة بس من غير صفوف: بيترفض', async () => {
  const { HSX } = env();
  await assert.rejects(HSX._srcApplyRows('pay', { name: 'ترويسة.xlsx' }, [PAY_HEADER]), /فاضي/);
});

test('ملف دفعات ناقص عمود: مرفوض والنسخة السابقة لم تتغير (رسالة صريحة)', async () => {
  const { HSX } = env();
  HSX._srcSet('pay', [{ customer: 'السجل القديم', amount: 500, date: '2026-01-01' }]);
  const h = PAY_HEADER.slice(); h[3] = '';
  await assert.rejects(HSX._srcApplyRows('pay', { name: 'دفعات-ناقصة.xlsx' }, table(h, PAY_ROW)),
    /ناقص أعمدة أساسية.*التاريخ.*النسخة السابقة لم تتغير/);
  assert.equal(HSX._srcGet().rows.pay[0].customer, 'السجل القديم');
});

test('ملف مبيعات ناقص عمود: مرفوض ومبيستبدلش مبيعات قديمة', async () => {
  const { HSX } = env();
  HSX._srcSet('sales', [{ customer: 'قديم', total: 100, number: '1', seller: 'مندوب أ' }]);
  const h = SALES_HEADER.slice(); h[9] = '';
  await assert.rejects(HSX._srcApplyRows('sales', { name: 'مبيعات-ناقصة.xlsx' }, table(h, SALES_ROW)), /ناقص أعمدة أساسية/);
  assert.equal(HSX._srcGet().rows.sales.length, 1);
  assert.equal(HSX._srcGet().rows.sales[0].customer, 'قديم');
});

test('ملف مديونيات بلا رصيد: مرفوض ومبيستبدلش الأرصدة القديمة', async () => {
  const { HSX } = env();
  HSX._srcSet('debts', [{ customer: 'قديم', balance: 900 }]);
  const h = DEBTS_HEADER.slice(); h[0] = '';
  await assert.rejects(HSX._srcApplyRows('debts', { name: 'مديونيات-ناقصة.xlsx' }, table(h, DEBTS_ROW)), /الرصيد/);
  assert.equal(HSX._srcGet().rows.debts[0].balance, 900);
});

test('ملف مخزون بلا الباقي: مرفوض ومبيستبدلش الجرد القديم', async () => {
  const { HSX } = env();
  HSX._srcSet('stock', [{ item: 'قديم', bal: 7 }]);
  const h = STOCK_HEADER.slice(); h[1] = '';
  await assert.rejects(HSX._srcApplyRows('stock', { name: 'جرد-ناقص.xlsx' }, table(h, STOCK_ROW)), /الباقي/);
  assert.equal(HSX._srcGet().rows.stock[0].bal, 7);
});

test('ملف في الخانة الغلط (أعمدة دفعات في خانة المبيعات): مرفوض بأسماء الأعمدة', () => {
  const { HSX } = env();
  const miss = Array.from(HSX._blockingMissing('sales', table(PAY_HEADER, PAY_ROW)));
  assert.ok(miss.includes('عمود «رقم الفاتورة»'), 'لازم يسمّي رقم الفاتورة: ' + miss.join(' · '));
  assert.ok(miss.includes('عمود «اسم البائع»'), 'لازم يسمّي اسم البائع');
});

test('رفع سليم بيمشي فعلًا وبيسجّل حالة الملف (اسم · عدد صفوف)', async () => {
  const { HSX } = env();
  const res = await HSX._srcApplyRows('pay', { name: 'دفعات.xlsx' }, table(PAY_HEADER, PAY_ROW));
  assert.equal(res.rows, 1);
  const st = HSX._srcState();
  assert.equal(st.pay.file, 'دفعات.xlsx');
  assert.equal(st.pay.rows, 1);
  assert.deepEqual(Array.from(st.pay.missing || []), []);
});

test('رفع سليم بيخزّن التاريخ ISO ويحفظ النص الأصلي في date_raw', async () => {
  const { HSX } = env();
  await HSX._srcApplyRows('pay', { name: 'دفعات.xlsx' }, table(PAY_HEADER, PAY_ROW));
  const row = HSX._srcGet().rows.pay[0];
  /* v266 (بند Gemini 3): التخزين بقى ISO عشان المقارنات النصية ما تتكسرش،
     والنص الأصلي بيتحفظ في date_raw — الاختبار القديم كان بيتوقع النص الخام في date. */
  assert.equal(row.date, '2026-04-07');
  assert.equal(row.date_raw, '2026/04/07', 'النص الأصلي محفوظ في date_raw');
});

test('فاتورة مكررة الرقم في النسخة مابتضاعفش صافي المبيعات', () => {
  const { HSX } = env();
  const dup = {
    customers: [{ code: '1', name: 'عميل أ' }], openings: [], payments: [],
    invoices: [
      { kind: 'sale', number: '777', customer_code: '1', date: '2026-01-05', total: 400, debtor: 400, creditor: 0, lines: [] },
      { kind: 'sale', number: '777', customer_code: '1', date: '2026-01-05', total: 400, debtor: 400, creditor: 0, lines: [] }
    ]
  };
  const sb2 = require('./helpers/sandbox.js').makeSandbox();
  require('./helpers/sandbox.js').loadData(sb2, Object.assign(require('./helpers/sandbox.js').rawData(), dup));
  assert.equal(sb2.HSX._salesNet(), 400, 'الرقم المكرر بيتحسب مرة واحدة');
});

test('حارس الاستيراد بيشتغل قبل أي كتابة: مفيش استبدال جزئي', async () => {
  const { HSX } = env();
  HSX._srcSet('sales', [{ customer: 'قديم', total: 100, number: '1', seller: 'مندوب أ' }]);
  HSX._srcSet('pay', [{ customer: 'قديم', amount: 50, date: '2026-01-01' }]);
  const before = JSON.stringify(HSX._srcGet().rows);
  const h = SALES_HEADER.slice(); h[29] = '';
  await assert.rejects(HSX._srcApplyRows('sales', { name: 'ناقص.xlsx' }, table(h, SALES_ROW)));
  assert.equal(JSON.stringify(HSX._srcGet().rows), before, 'مفيش أي تغيير في أي ملف تاني');
});
