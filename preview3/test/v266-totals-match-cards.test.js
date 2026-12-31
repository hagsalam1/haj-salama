/* v266 (قرار المالك 27/12): رقم واحد في الشاشة — العنوان = مجموع الكروت.
   الموردين: العنوان بعد الاستبعاد، وتحته سطر «قبل الاستبعاد … استُبعد …».
   العملاء: إجمالي الشاشة = مجموع أرصدة العملاء بنفس دالة الكارت.
   البيانات هنا وهمية بس بنفس شكل حالات المالك (فاتورة شراء · سداد نقدي). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

const EXT = {
  suppliers: [{ code: '52', name: 'مورد أ' }, { code: '51', name: 'مورد ب' }, { code: '31', name: 'مورد ج' }],
  buy_invoices: [
    { number: '1264', supplier_code: '52', supplier_name: 'مورد أ', date: '2026-10-28', total: 30748.10, creditor: 0, debtor: 30748.10 },
    { number: '1270', supplier_code: '52', supplier_name: 'مورد أ', date: '2026-11-01', total: 5000, creditor: 5000, debtor: 0 },
    { number: '1280', supplier_code: '52', supplier_name: 'مورد أ', date: '2026-11-02', total: 20000, creditor: 20000, debtor: 0 },
    { number: '1290', supplier_code: '52', supplier_name: 'مورد أ', date: '2026-11-03', total: 207.79, creditor: 0, debtor: 207.79 },
    { number: 'سداد نقدي', supplier_code: '51', supplier_name: 'مورد ب', date: '2026-11-25', total: 19260, creditor: 0, debtor: 19260, type: 'سداد نقدي' },
    { number: 'سداد نقدي', supplier_code: '31', supplier_name: 'مورد ج', date: '2026-10-27', total: 60000, creditor: 0, debtor: 60000, type: 'سداد نقدي' },
    { number: 'سداد نقدي', supplier_code: '31', supplier_name: 'مورد ج', date: '2026-12-31', total: 42800, creditor: 0, debtor: 42800, type: 'سداد نقدي' }
  ]
};

function env() {
  const sb = makeSandbox();
  loadData(sb, rawData({ ext: EXT }));
  sb.HSX._force();
  return sb;
}
const round2 = n => Math.round(Number(n) * 100) / 100;

/* مجموع الكروت زي ما الشاشة بترسمها: نفس دالة رصيد الكارت على نفس ليستة الموردين. */
function cardsSum(sb) {
  /* v377: الكروت والعنوان بيتحسبوا من نفس القايمة المحسوبة (HSBI_SUPPLIERS.list)
     اللي بتطبق نافذة 1/1/2026 — مصدر واحد للرقمين. */
  const list = sb.HSBI_SUPPLIERS.list() || [];
  /* v372: «مستحق للموردين» = مجموع الكروت الموجبة بس (السالب بيتعرض «لينا عنده»). */
  /* v602: المقارنة بالرقم المعروض على الكارت (_supView) — نفس دالة العنوان */
  return round2(list.reduce((a, s) => { const b = Number(sb.HSX._supView(s)); return a + (isFinite(b) && b > 0 ? b : 0); }, 0));
}

test('عنوان الموردين = مجموع الكروت بعد الاستبعاد', () => {
  const sb = env();
  const t = sb.HSX._supTotals();
  assert.ok(t, 'مفيش إجماليات موردين');
  assert.equal(t.after, cardsSum(sb), 'العنوان مش زي مجموع الكروت');
  assert.equal(round2(t.pre - t.excl), t.after, 'قبل − المستبعد ≠ بعد');
  assert.ok(t.pre >= t.after, 'قبل الاستبعاد لازم يبقى أكبر أو يساوي');
});

test('من غير قائمة استبعاد: العنوان = قبل الاستبعاد = مجموع الكروت', () => {
  const sb = env();
  sb.HSX_PURCH_EXCL.clear();
  const t = sb.HSX._supTotals();
  assert.equal(t.excl, 0);
  assert.equal(t.after, t.pre);
  assert.equal(t.after, cardsSum(sb));
});

test('الاستبعاد بيأثر على العنوان والكروت بنفس المقدار', () => {
  const sb = env();
  const withList = sb.HSX._supTotals();
  const cardsWith = cardsSum(sb);
  sb.HSX_PURCH_EXCL.clear();
  const without = sb.HSX._supTotals();
  const cardsWithout = cardsSum(sb);
  assert.equal(round2(without.after - withList.after), withList.excl, 'الفرق مش قد المستبعد');
  assert.equal(round2(cardsWithout - cardsWith), withList.excl, 'فرق الكروت مش قد المستبعد');
});

test('العملاء: إجمالي الشاشة = مجموع أرصدة الكروت', () => {
  const sb = env();
  const d = sb.HSBI_GET_DATA();
  const cards = round2((d.customers || []).reduce((a, c) => a + (Number(sb.HSX._custBal(c)) || 0), 0));
  const ct = sb.HSX._custTotals();
  assert.ok(ct, 'مفيش إجماليات عملاء');
  assert.equal(round2(ct.net), cards, 'إجمالي العملاء مش مجموع الكروت');
});
