/* v266 — عملاء برّه ملف المديونات (قرار المالك 27/12):
   رصيدهم = رصيد مصدرهم (الباك)، وأول مدتهم = الرصيد − (مبيعات الملف − دفعات الملف).
   نفس قاعدة الـ421 بالظبط — سطر أول مدة موجود، والكشف من الملفات، والشاشة = الـAPI. */
const test = require('node:test');
const assert = require('node:assert');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

function setup() {
  const sb = makeSandbox();
  loadData(sb, rawData({
    customers: [
      { code: '900', name: 'عميل داخل', balance: 0 },
      { code: '910', name: 'عميل بره أ', balance: 0 },
      { code: '911', name: 'عميل بره ب', balance: 0 }
    ],
    invoices: [], openings: [], payments: []
  }));
  return sb;
}

test('عميل بره المديونات: أول مدته = رصيد الباك − (مبيعات الملف − دفعات الملف) وسطر أول المدة موجود', async () => {
  const sb = setup();
  const dRows = [['كود العميل', 'اسم العميل', 'الرصيد'], ['900', 'عميل داخل', 0]];
  const sRows = [['اسم العميل', 'المندوب', 'الإجمالي', 'المدفوع', 'المتبقي', 'التاريخ', 'رقم الفاتورة'],
    ['عميل بره أ', 'مندوب أ', 300, 0, 300, '2026/01/05', '31']];
  const pRows = [['اسم العميل', 'المبلغ', 'التاريخ'], ['عميل بره أ', 500, '2026/02/05']];
  try {
    await sb.HSX._srcApplyRows('debts', { name: 'd.xlsx' }, dRows);
    await sb.HSX._srcApplyRows('sales', { name: 's.xlsx' }, sRows);
    await sb.HSX._srcApplyRows('pay', { name: 'p.xlsx' }, pRows);
  } catch (e) { }
  try { sb.HSX_DEBTS.apply(); } catch (e) { }
  const st = sb.HSBI_CUSTOMERS.statement('910') || [];
  assert.ok(st.length >= 2, 'كشف العميل برّه المديونات لازم يطلع من الملفات');
  assert.equal(st[0].opening, true, 'سطر رصيد أول المدة لازم يكون موجود');
  /* أول مدة = 0 − (300 − 500) = 200 · آخر رصيد = 0 (رصيد الباك) */
  assert.equal(Number(st[0].balance), 200, 'أول مدة غلط');
  const last = st[st.length - 1];
  assert.equal(Number(last.balance), 0, 'آخر رصيد لازم يساوي رصيد المصدر (الباك)');
});

test('مجموع أرصدة أول المدة للعملاء اللي برّه المديونات = مجموع الدائن (دفعوا أكتر مما اشتروا)', async () => {
  const sb = setup();
  const dRows = [['كود العميل', 'اسم العميل', 'الرصيد'], ['900', 'عميل داخل', 0]];
  const sRows = [['اسم العميل', 'المندوب', 'الإجمالي', 'المدفوع', 'المتبقي', 'التاريخ', 'رقم الفاتورة'],
    ['عميل بره أ', 'مندوب أ', 300, 0, 300, '2026/01/05', '31']];
  const pRows = [['اسم العميل', 'المبلغ', 'التاريخ'], ['عميل بره أ', 500, '2026/02/05']];
  try {
    await sb.HSX._srcApplyRows('debts', { name: 'd.xlsx' }, dRows);
    await sb.HSX._srcApplyRows('sales', { name: 's.xlsx' }, sRows);
    await sb.HSX._srcApplyRows('pay', { name: 'p.xlsx' }, pRows);
  } catch (e) { }
  try { sb.HSX_DEBTS.apply(); } catch (e) { }
  const rep = sb.HSBI_CUSTOMERS.openingReport();
  assert.equal(rep.creditCount, 1, 'عدد الدائنين غلط');
  assert.equal(Number(rep.creditTotal), 200, 'إجمالي الدائن غلط');
  assert.equal(String(rep.creditRows[0].code), '910');
  assert.ok(/دفع أكتر/.test(rep.creditRows[0].reason), 'سبب العلامة مش مكتوب');
});

test('الشاشة = الـAPI للعميل اللي برّه المديونات (نفس عدد السطور ونفس الإجمالي)', async () => {
  const sb = setup();
  const dRows = [['كود العميل', 'اسم العميل', 'الرصيد'], ['900', 'عميل داخل', 0]];
  const sRows = [['اسم العميل', 'المندوب', 'الإجمالي', 'المدفوع', 'المتبقي', 'التاريخ', 'رقم الفاتورة'],
    ['عميل بره ب', 'مندوب أ', 700, 0, 700, '2026/01/05', '41'],
    ['عميل بره ب', 'مندوب أ', 250, 0, 250, '2026/01/09', '42']];
  const pRows = [['اسم العميل', 'المبلغ', 'التاريخ'], ['عميل بره ب', 400, '2026/02/05']];
  try {
    await sb.HSX._srcApplyRows('debts', { name: 'd.xlsx' }, dRows);
    await sb.HSX._srcApplyRows('sales', { name: 's.xlsx' }, sRows);
    await sb.HSX._srcApplyRows('pay', { name: 'p.xlsx' }, pRows);
  } catch (e) { }
  try { sb.HSX_DEBTS.apply(); } catch (e) { }
  const api = sb.HSBI_CUSTOMERS.statement('911') || [];
  const scr = sb.HSX._stRows('cust', '911', '', '') || [];
  assert.equal(scr.length, api.length, 'عدد سطور الشاشة ≠ الـAPI');
  const r2 = (x) => Math.round((Number(x) || 0) * 100) / 100;
  const sa = r2(api.reduce((a, x) => a + (Number(x.debit) || 0) - (Number(x.credit) || 0), 0));
  const ss = r2(scr.reduce((a, x) => a + (Number(x.debit) || 0) - (Number(x.credit) || 0), 0));
  assert.equal(ss, sa, 'إجمالي الشاشة ≠ إجمالي الـAPI');
});

test('إجمالي مديونات العملاء = ملف المديونات بس (اللي برّه مايدخلش في الإجمالي)', async () => {
  const sb = setup();
  const dRows = [['كود العميل', 'اسم العميل', 'الرصيد'], ['900', 'عميل داخل', 1200]];
  const sRows = [['اسم العميل', 'المندوب', 'الإجمالي', 'المدفوع', 'المتبقي', 'التاريخ', 'رقم الفاتورة'],
    ['عميل بره أ', 'مندوب أ', 300, 0, 300, '2026/01/05', '31']];
  const pRows = [['اسم العميل', 'المبلغ', 'التاريخ'], ['عميل بره أ', 500, '2026/02/05']];
  try {
    await sb.HSX._srcApplyRows('debts', { name: 'd.xlsx' }, dRows);
    await sb.HSX._srcApplyRows('sales', { name: 's.xlsx' }, sRows);
    await sb.HSX._srcApplyRows('pay', { name: 'p.xlsx' }, pRows);
  } catch (e) { }
  try { sb.HSX_DEBTS.apply(); } catch (e) { }
  const rep = sb.HSBI_CUSTOMERS.openingReport();
  assert.equal(rep.count, 1, 'عدد العملاء المطابقين لازم يكون 1');
  assert.equal(Number(rep.openingSum), 1200, 'إجمالي أول المدة لازم يكون رصيد ملف المديونات بس');
  const ct = sb.HSX._custTotals();
  assert.equal(Number(ct.net), 1200, 'إجمالي المديونات اتغيّر — لازم يفضل ملف المديونات بس');
});

/* ===== جولة الحَكَم 27/12: الترويسة · الإجمالي · التبويبات ===== */

test('ترويسة الكشف المطبوع = آخر رصيد في الكشف = رقم المصدر (10 عملاء)', async () => {
  const sb = setup();
  const dRows = [['كود العميل', 'اسم العميل', 'الرصيد'], ['900', 'عميل داخل', 1200]];
  const sRows = [['اسم العميل', 'المندوب', 'الإجمالي', 'المدفوع', 'المتبقي', 'التاريخ', 'رقم الفاتورة'],
    ['عميل بره أ', 'مندوب أ', 300, 0, 300, '2026/01/05', '31'],
    ['عميل داخل', 'مندوب أ', 500, 0, 500, '2026/02/05', '32']];
  const pRows = [['اسم العميل', 'المبلغ', 'التاريخ'], ['عميل بره أ', 500, '2026/02/05'], ['عميل داخل', 100, '2026/03/05']];
  try {
    await sb.HSX._srcApplyRows('debts', { name: 'd.xlsx' }, dRows);
    await sb.HSX._srcApplyRows('sales', { name: 's.xlsx' }, sRows);
    await sb.HSX._srcApplyRows('pay', { name: 'p.xlsx' }, pRows);
  } catch (e) { }
  try { sb.HSX_DEBTS.apply(); } catch (e) { }
  const cs = (sb.HSBI_GET_DATA() || {}).customers || [];
  let checked = 0;
  cs.forEach(function (c) {
    const st = sb.HSBI_CUSTOMERS.statement(String(c.code)) || [];
    if (!st.length) return;
    const open = st[0].opening ? Number(st[0].balance) || 0 : 0;
    let debit = 0, credit = 0;
    st.forEach(function (r) { if (r.opening) return; debit += Number(r.debit) || 0; credit += Number(r.credit) || 0; });
    const rest = Math.round((open + debit - credit) * 100) / 100;
    assert.equal(rest, Math.round((Number(c.balance) || 0) * 100) / 100, 'ترويسة الكشف ≠ رصيد المصدر للكود ' + c.code);
    checked++;
  });
  assert.ok(checked >= 2, 'مفيش كشوف اتفحصت');
});

test('العميل اللي رصيده كله افتتاحي: الكارت مايقولش «الرصيد صفر»', async () => {
  const sb = setup();
  const dRows = [['كود العميل', 'اسم العميل', 'الرصيد'], ['900', 'عميل داخل', 2848]];
  try { await sb.HSX._srcApplyRows('debts', { name: 'd.xlsx' }, dRows); } catch (e) { }
  try { sb.HSX_DEBTS.apply(); } catch (e) { }
  const st = sb.HSBI_CUSTOMERS.statement('900') || [];
  assert.ok(st.length >= 1, 'لازم يبقى فيه سطر واحد على الأقل');
  const open = st[0].opening ? Number(st[0].balance) : 0;
  let debit = 0, credit = 0;
  st.forEach(function (r) { if (r.opening) return; debit += Number(r.debit) || 0; credit += Number(r.credit) || 0; });
  assert.equal(Math.round((open + debit - credit) * 100) / 100, 2848, 'الكشف لازم يقفل على رصيد المصدر');
});

test('تبويبات الكارت: عدد الفواتير والدفعات = الـAPI', async () => {
  const sb = setup();
  const dRows = [['كود العميل', 'اسم العميل', 'الرصيد'], ['910', 'عميل بره أ', 0]];
  const sRows = [['اسم العميل', 'المندوب', 'الإجمالي', 'المدفوع', 'المتبقي', 'التاريخ', 'رقم الفاتورة'],
    ['عميل بره أ', 'مندوب أ', 300, 0, 300, '2026/01/05', '31'],
    ['عميل بره أ', 'مندوب أ', 400, 0, 400, '2026/01/09', '32']];
  const pRows = [['اسم العميل', 'المبلغ', 'التاريخ'], ['عميل بره أ', 500, '2026/02/05']];
  try {
    await sb.HSX._srcApplyRows('debts', { name: 'd.xlsx' }, dRows);
    await sb.HSX._srcApplyRows('sales', { name: 's.xlsx' }, sRows);
    await sb.HSX._srcApplyRows('pay', { name: 'p.xlsx' }, pRows);
  } catch (e) { }
  try { sb.HSX_DEBTS.apply(); } catch (e) { }
  const api = sb.HSBI_CUSTOMERS.statement('910') || [];
  const inv = api.filter(function (r) { return !r.opening && r.type !== 'payment' && r.type !== 'return'; }).length;
  const pay = api.filter(function (r) { return r.type === 'payment'; }).length;
  assert.equal(inv, 2, 'عدد الفواتير في الـAPI غلط');
  assert.equal(pay, 1, 'عدد الدفعات في الـAPI غلط');
});

/* الورقة المطبوعة = الـAPI = رقم المصدر — بأي فلتر تاريخ (من المراجع 27/12). */
test('كشف الشاشة = الـAPI = رصيد المصدر لكل عميل، بفلتر وبدون فلتر', async () => {
  const sb = setup();
  const dRows = [['كود العميل', 'اسم العميل', 'الرصيد'], ['900', 'عميل داخل', 1200], ['910', 'عميل بره أ', 0]];
  const sRows = [['اسم العميل', 'المندوب', 'الإجمالي', 'المدفوع', 'المتبقي', 'التاريخ', 'رقم الفاتورة'],
    ['عميل داخل', 'مندوب أ', 500, 0, 500, '2026/02/05', '32'],
    ['عميل بره أ', 'مندوب أ', 300, 0, 300, '2026/01/05', '31']];
  const pRows = [['اسم العميل', 'المبلغ', 'التاريخ'], ['عميل بره أ', 500, '2026/02/05'], ['عميل داخل', 100, '2026/03/05']];
  try {
    await sb.HSX._srcApplyRows('debts', { name: 'd.xlsx' }, dRows);
    await sb.HSX._srcApplyRows('sales', { name: 's.xlsx' }, sRows);
    await sb.HSX._srcApplyRows('pay', { name: 'p.xlsx' }, pRows);
  } catch (e) { }
  try { sb.HSX_DEBTS.apply(); } catch (e) { }
  const cs = (sb.HSBI_GET_DATA() || {}).customers || [];
  const r2 = (x) => Math.round((Number(x) || 0) * 100) / 100;
  const filters = [['', ''], ['2026-01-01', '2026-01-31'], ['2026-02-01', '2026-02-28'], ['2026-06-01', '2026-12-31']];
  let checked = 0;
  cs.forEach(function (c) {
    const api = sb.HSBI_CUSTOMERS.statement(String(c.code)) || [];
    if (!api.length) return;
    const apiLast = r2(api[api.length - 1].balance);
    filters.forEach(function (f) {
      const scr = sb.HSX._stRows('cust', String(c.code), f[0], f[1]) || [];
      const openBefore = Number(scr.openBefore) || 0;
      const sum = r2(openBefore + scr.reduce(function (a, r) { return a + (Number(r.debit) || 0) - (Number(r.credit) || 0); }, 0));
      assert.equal(sum, apiLast, 'كشف ' + c.code + ' بفلتر ' + (f[0] || 'بدون') + ': الشاشة ' + sum + ' ≠ الـAPI ' + apiLast);
      checked++;
    });
  });
  assert.ok(checked >= 4, 'مفيش كشوف اتفحصت');
});
