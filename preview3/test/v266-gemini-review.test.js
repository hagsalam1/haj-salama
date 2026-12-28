/* v266 — انحدار على نقاط مراجعة Gemini اللي اتأكدت في الكود.
   كل اختبار بيثبت إن الإصلاح شغال وإن الأرقام المنطقية ما اتغيّرتش. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

const r2 = n => Math.round(Number(n) * 100) / 100;

test('قائمة المستبعدين بتتطبق على مسار الباك الخام (ext)', () => {
  /* الحركة 1264 مسجّلة كمدفوع 30,748.10 وقائمة المستبعدين فيها — قبل الإصلاح
     كانت بتتخصم من الرصيد في مسار الباك الخام (فرع ext) لأن الفحص كان في فرع
     d.invoices بس. بعد الإصلاح الرصيد = المشتريات 5,000 بس. */
  const ext = {
    suppliers: [{ code: '52', name: 'مورد أ' }],
    buy_invoices: [
      { number: '1264', supplier_code: '52', supplier_name: 'مورد أ', date: '2026-10-28', total: 30748.10, creditor: 0, debtor: 30748.10 },
      { number: '1270', supplier_code: '52', supplier_name: 'مورد أ', date: '2026-11-01', total: 5000, creditor: 5000, debtor: 0 }
    ]
  };
  const sb = makeSandbox();
  loadData(sb, rawData({ ext }));
  /* v373: القائمة المبدئية بقت بنود 2026 بس، فالتست بيحط بنده بنفسه. */
  try {
    sb.HSX_PURCH_EXCL.save({ at: '2026-01-02T00:00:00.000Z', seed: false, seedVer: 4,
      purchases: [{ number: '1264', code: '52', date: '2026-10-28', amount: 30748.1, reason: 'اختبار' }], payments: [] });
  } catch (e) { }
  sb.HSX._force();
  const sup = Array.from(sb.HSBI_SUPPLIERS.list())[0];
  assert.equal(r2(sup.balance), 5000, 'الفاتورة المستبعدة مش داخلة');
  assert.equal(r2(sup.purchases), 5000, 'المشتريات بعد الاستبعاد');
  assert.equal(r2(sup.paid), 0, 'المدفوع بعد الاستبعاد');
});

test('كود الافتتاحي بأرقام عربي بيتطابق مع كود العميل', () => {
  const sb = makeSandbox();
  const D = loadData(sb, rawData({
    customers: [{ code: '12', name: 'عميل أ' }],
    openings: [{ customer_code: '١٢', amount: 750 }],
    invoices: [], payments: []
  }));
  const st = sb.HSBI_ACCOUNTS.statement(D, '12', '', '');
  assert.equal(r2(st.opening), 750, 'الافتتاحي اتقرا من الكود العربي');
  assert.equal(r2(st.closing), 750);
});

test('بند استبعاد محدد بكود مايتطابقش مع حركة بلا كود', () => {
  const sb = makeSandbox();
  loadData(sb, rawData({}));
  /* v318: سطور السداد مابقتش تتحمّل افتراضيًا — الاختبار بيثبّت البذرة بنفسه. */
  try {
    sb.HSX_PURCH_EXCL.save({ at: '2026-01-02T00:00:00.000Z', seed: false, seedVer: 4,
      purchases: [], payments: [{ code: '51', date: '2026-11-25', amount: 19260, reason: 'اختبار' }] });
  } catch (e) { }
  const noCode = { number: 'سداد نقدي', type: 'سداد نقدي', date: '25/11/2026', creditor: 0, debtor: 19260, total: 19260 };
  assert.equal(sb.HSX_PURCH_EXCL.hit(noCode), null, 'حركة بلا كود اتطابقت غلط');
  const withCode = Object.assign({ supplier_code: '51' }, noCode);
  const hit = sb.HSX_PURCH_EXCL.hit(withCode);
  assert.ok(hit, 'الحركة بكودها الصح لازم تتطابق');
  assert.equal(hit.code, '51');
});

test('خط الأساس لسه زي ما هو بعد الإصلاحات (أرصدة العملاء بالقرش)', () => {
  const sb = makeSandbox();
  const D = loadData(sb, rawData({}));
  const got = ['1', '2'].map(c => r2(sb.HSBI_ACCOUNTS.statement(D, c, '', '').closing));
  assert.deepEqual(got, [3600, 700]);
});
