/* v266 — قائمة المستبعدين المحفوظة (مشتريات ومدفوعات).
   القاعدة: القائمة بتتبني مرة وتتخزن مع إعدادات المنصة، والمحرك بيستبعدها من أرصدة
   الموردين وإجمالي المشتريات. الأرقام هنا وهمية بس بنفس شكل حالات المالك التلاتة:
   فاتورة شراء ممسوحة · سداد نقدي ممسوح · حركتين بتاريخين. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

const EXT = {
  suppliers: [{ code: '52', name: 'مورد أ' }, { code: '51', name: 'مورد ب' }, { code: '31', name: 'مورد ج' }],
  buy_invoices: [
    /* 52: فاتورة «ممسوحة» مسجّلة كمدفوع 30,748.10 + مشتريات 25,000 + دفعة 207.79 */
    { number: '1264', supplier_code: '52', supplier_name: 'مورد أ', date: '2025-10-28', total: 30748.10, creditor: 0, debtor: 30748.10 },
    { number: '1270', supplier_code: '52', supplier_name: 'مورد أ', date: '2025-11-01', total: 5000, creditor: 5000, debtor: 0 },
    { number: '1280', supplier_code: '52', supplier_name: 'مورد أ', date: '2025-11-02', total: 20000, creditor: 20000, debtor: 0 },
    { number: '1290', supplier_code: '52', supplier_name: 'مورد أ', date: '2025-11-03', total: 207.79, creditor: 0, debtor: 207.79 },
    /* 51: سداد نقدي 19,260 بس */
    { number: 'سداد نقدي', supplier_code: '51', supplier_name: 'مورد ب', date: '2025-11-25', total: 19260, creditor: 0, debtor: 19260, type: 'سداد نقدي' },
    /* 31: حركتين بتاريخين */
    { number: 'سداد نقدي', supplier_code: '31', supplier_name: 'مورد ج', date: '2024-10-27', total: 60000, creditor: 0, debtor: 60000, type: 'سداد نقدي' },
    { number: 'سداد نقدي', supplier_code: '31', supplier_name: 'مورد ج', date: '2024-12-31', total: 42800, creditor: 0, debtor: 42800, type: 'سداد نقدي' }
  ]
};

function env(over) {
  const sb = makeSandbox();
  const D = loadData(sb, rawData(Object.assign({ ext: EXT }, over || {})));
  return { sb, D };
}
const supOf = (sb, code) => Array.from(sb.HSBI_SUPPLIERS.list()).filter(s => String(s.code) === String(code))[0];
const round2 = n => Math.round(Number(n) * 100) / 100;

test('القائمة المبدئية موجودة افتراضيًا: 4 بنود (فاتورة + 3 حركات)', () => {
  const { sb } = env();
  const cfg = sb.HSX_PURCH_EXCL.load();
  assert.equal(cfg.purchases.length, 1);
  assert.equal(cfg.payments.length, 3);
  assert.equal(cfg.seed, true);
});

test('مورد فيه فاتورة مستبعدة → رصيده 24,792.21 بدل −5,955.89', () => {
  const { sb } = env();
  const s = supOf(sb, '52');
  assert.equal(round2(s.balance), 24792.21);
  /* المشتريات نفسها ناقصة الفاتورة المستبعدة */
  assert.equal(round2(s.purchases), 25000);
});

test('سداد نقدي مستبعد → رصيد المورد صفر بدل سالب', () => {
  const { sb } = env();
  assert.equal(round2(supOf(sb, '51').balance), 0);
});

test('حركتين بتاريخين مستبعدين → رصيد المورد صفر بدل −102,800', () => {
  const { sb } = env();
  assert.equal(round2(supOf(sb, '31').balance), 0);
});

test('من غير القائمة: الأرصدة ترجع لأرقام الباك زي ما هي', () => {
  const { sb } = env();
  sb.HSX_PURCH_EXCL.clear();
  assert.equal(round2(supOf(sb, '52').balance), -5955.89);
  assert.equal(round2(supOf(sb, '51').balance), -19260);
  assert.equal(round2(supOf(sb, '31').balance), -102800);
});

test('إجمالي المشتريات ناقص المستبعد', () => {
  const { sb } = env();
  const total = Array.from(sb.HSBI_SUPPLIERS.list()).reduce((a, s) => a + (Number(s.purchases) || 0), 0);
  /* مشتريات 52 = 25,000 بعد استبعاد الفاتورة (قبلها كانت 25,000 برضه لأن المستبعد مسجّل مدفوع) */
  assert.equal(round2(total), 25000);
  const st = sb.HSX_PURCH_EXCL.stats();
  assert.equal(st.count, 4);
  /* مفتاح الاستبعاد بيمسك السداد النقدي بالنوع + الكود + التاريخ + المبلغ (مش برقم مستند) */
  const cash = { number: 'سداد نقدي', type: 'سداد نقدي', supplier_code: '51', date: '25/11/2025', creditor: 0, debtor: 19260, total: 19260 };
  const hit = sb.HSX_PURCH_EXCL.hit(cash);
  assert.ok(hit, 'السداد النقدي المستبعد مااتمسكش');
  assert.equal(hit.code, '51');
  /* والاستبعاد بيتم قبل التجميع: الحركة مش داخلة في مدفوعات المورد */
  assert.equal(round2(supOf(sb, '51').paid), 0);
});

test('القائمة بتفضل بعد رفع ملف جديد (متخزنة مع الإعدادات مش مع صفوف الملفات)', async () => {
  const { sb } = env();
  const before = sb.HSX_PURCH_EXCL.load();
  assert.equal(before.payments.length, 3);
  const payRows = [[], [], [], [], [], ['', 'التاريخ', '', '', '', '', '', '', '', 'المبلغ', '', '', '', '', 'اسم العميل'],
    ['', '2026/04/07', '', '', '', '', '', '', '', 2600, '', '', '', '', 'عميل أ']];
  try { await sb.HSX._srcApplyRows('pay', { name: 'pay.xlsx' }, payRows); } catch (e) { /* الرفع مش موضوع الاختبار */ }
  const after = sb.HSX_PURCH_EXCL.load();
  assert.equal(after.payments.length, 3, 'القائمة اتمسحت مع الرفع');
  assert.equal(after.purchases.length, 1);
  assert.equal(round2(supOf(sb, '52').balance), 24792.21, 'الأرقام اتغيرت بعد الرفع');
});

test('ملف استبعاد غلط → رسالة واضحة والقائمة ما بتتغيّرش', () => {
  const { sb } = env();
  const bad = [['اسم', 'حاجة'], ['أ', 'ب']];
  const r = sb.HSX_PURCH_EXCL.fromRows(bad, 'bad.xlsx');
  assert.equal(r.ok, false);
  assert.match(r.error, /ترويسة|عمود/);
  assert.equal(sb.HSX_PURCH_EXCL.load().payments.length, 3);
});

test('ملف استبعاد صح → بيتقرا ويتطبق', () => {
  const { sb } = env();
  const rows = [['رقم الفاتورة', 'المورد', 'المبلغ', 'التاريخ', 'السبب'],
    ['1300', 'مورد أ', '1,500.50', '2025/12/01', 'ممسوحة في حساباتي']];
  const r = sb.HSX_PURCH_EXCL.fromRows(rows, 'excl.xlsx');
  assert.equal(r.ok, true, r.error || '');
  assert.equal(r.list.purchases.length, 1);
  assert.equal(r.list.purchases[0].number, '1300');
  assert.equal(r.list.purchases[0].amount, 1500.5);
  assert.equal(r.list.purchases[0].date, '2025-12-01');
  sb.HSX_PURCH_EXCL.save(r.list);
  assert.equal(sb.HSX_PURCH_EXCL.load().purchases.length, 1);
});
