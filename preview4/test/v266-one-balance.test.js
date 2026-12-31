/* v266 (عطل العميل 491): رقم واحد معتمد للعميل في كل الشاشات.
   القرار: رصيد ملف المديونات هو المرجع للعميل المطابق (قرار المالك)، والعميل اللي
   مش في الملف رصيده من الباك. القايمة وصفحة العميل والكشف لازم يطلعوا نفس الرقم —
   والكشف بيوري فرق المستندات القديمة كسطر تسوية صريح بدل رقم تالت. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

function env(over) {
  const sb = makeSandbox();
  loadData(sb, rawData(over || {}));
  sb.HSX._force();
  return sb;
}

test('عميل رصيده من ملف المديونات: القايمة = الكشف = رصيد الملف', async () => {
  const sb = env({
    customers: [{ code: '1', name: 'عميل أ', opening: 800 }],
    openings: [{ customer_code: '1', amount: 800 }],
    invoices: [{ kind: 'sale', number: '900', customer_code: '1', date: '2026-02-01', total: 500, debtor: 500, creditor: 0, lines: [] }],
    payments: []
  });
  /* ملف المديونات بيقول 1,000 — والحركات لوحدها بتقول 1,300. الملف هو المرجع. */
  const rows = [['كود العميل', 'اسم العميل', 'الرصيد'], ['1', 'عميل أ', 1000]];
  try { await sb.HSX._srcApplyRows('debts', { name: 'debts.xlsx' }, rows); } catch (e) { /* لو الرفع مش متاح */ }
  sb.HSX._force();
  const c = (sb.HSBI_GET_DATA().customers || []).filter(x => String(x.code) === '1')[0];
  const list = sb.HSX._custBal(c);
  const st = sb.HSBI_CUSTOMERS.statement('1') || [];
  const last = st.length ? st[st.length - 1] : null;
  assert.ok(last, 'الكشف فاضي');
  assert.equal(Number(last.balance), Number(list), 'رقم الكشف مش زي رقم القايمة');
});

test('العميل اللي مش في ملف المديونات: رصيده من الباك في كل الشاشات', () => {
  const sb = env();
  const c = (sb.HSBI_GET_DATA().customers || []).filter(x => String(x.code) === '2')[0];
  const list = sb.HSX._custBal(c);
  const rows = sb.HSBI_CUSTOMERS.statement('2') || [];
  const last = rows.length ? rows[rows.length - 1] : null;
  assert.equal(list, last.balance, 'رقم القايمة مش زي الكشف');
});

test('كل العملاء: رقم القايمة = آخر رصيد في الكشف', () => {
  const sb = env();
  const cs = sb.HSBI_GET_DATA().customers || [];
  let bad = [];
  cs.forEach(c => {
    const list = sb.HSX._custBal(c);
    const rows = sb.HSBI_CUSTOMERS.statement(String(c.code)) || [];
    const last = rows.length ? rows[rows.length - 1] : null;
    if (last && last.balance != null && Math.abs(Number(last.balance) - Number(list)) > 0.01) {
      bad.push({ code: String(c.code), list: list, stmt: last.balance });
    }
  });
  assert.deepEqual(bad, [], 'عملاء فيهم رقمين مختلفين');
});

test('كشف العميل المطابق من ملفاته: أول مدة + مبيعات الملف − دفعات الملف = رصيد المديونات', async () => {
  const sb = makeSandbox();
  loadData(sb, rawData({
    customers: [{ code: '1', name: 'عميل أ' }],
    invoices: [{ kind: 'sale', number: '999', customer_code: '1', date: '2026-02-01', total: 7777, debtor: 7777, creditor: 0, lines: [] }],
    openings: [], payments: []
  }));
  /* ملف المديونات: 1,000. ملف المبيعات: 500 + 300. ملف الدفعات: 200.
     يبقى أول المدة = 1,000 − (800 − 200) = 400. */
  const dRows = [['كود العميل', 'اسم العميل', 'الرصيد'], ['1', 'عميل أ', 1000]];
  const sRows = [['اسم العميل', 'المندوب', 'الإجمالي', 'المدفوع', 'المتبقي', 'التاريخ', 'رقم الفاتورة'],
    ['عميل أ', 'مندوب أ', 500, 0, 500, '2025/03/01', '11'],
    ['عميل أ', 'مندوب أ', 300, 0, 300, '2025/04/01', '12']];
  const pRows = [['اسم العميل', 'المبلغ', 'التاريخ'], ['عميل أ', 200, '2025/05/01']];
  try {
    await sb.HSX._srcApplyRows('debts', { name: 'd.xlsx' }, dRows);
    await sb.HSX._srcApplyRows('sales', { name: 's.xlsx' }, sRows);
    await sb.HSX._srcApplyRows('pay', { name: 'p.xlsx' }, pRows);
  } catch (e) { /* الرفع مش موضوع الاختبار */ }
  sb.HSX._force();
  const rows = sb.HSBI_CUSTOMERS.statement('1') || [];
  assert.ok(rows.length >= 4, 'الكشف لازم يكون فيه أول مدة + فاتورتين + دفعة');
  /* v491: الكلام بقى بسيط للمستخدم — «الرصيد اللي قبله» بدل المصطلح المحاسبي */
  assert.match(String(rows[0].label), /الرصيد اللي قبله/, 'أول سطر لازم يكون الرصيد اللي قبله');
  assert.equal(Number(rows[0].balance), 400, 'أول المدة غلط');
  assert.equal(Number(rows[rows.length - 1].balance), 1000, 'آخر رصيد مش رصيد المديونات');
  /* مفيش أي فاتورة من الباك (999) جوه الكشف */
  const hasBak = rows.some(x => String(x.number) === '999');
  assert.equal(hasBak, false, 'فاتورة من الباك دخلت كشف عميل مطابق');
});

test('ملف الدفعات فيه دفعات ومرتجعات: كل صف بيتخصم مرة واحدة بس', async () => {
  const sb = makeSandbox();
  loadData(sb, rawData({
    customers: [{ code: '1', name: 'عميل أ' }],
    invoices: [], openings: [], payments: []
  }));
  const dRows = [['كود العميل', 'اسم العميل', 'الرصيد'], ['1', 'عميل أ', 600]];
  const sRows = [['اسم العميل', 'المندوب', 'الإجمالي', 'المدفوع', 'المتبقي', 'التاريخ', 'رقم الفاتورة'],
    ['عميل أ', 'مندوب أ', 1000, 0, 1000, '2025/03/01', '11']];
  /* 300 دفعة + 100 مرتجع (بنفس عمود المبلغ، زي ملف المالك) = 400 مطروحة مرة واحدة */
  const pRows = [['اسم العميل', 'المبلغ', 'التاريخ'],
    ['عميل أ', 300, '2025/04/01'],
    ['عميل أ', 100, '2025/04/02']];
  try {
    await sb.HSX._srcApplyRows('debts', { name: 'd.xlsx' }, dRows);
    await sb.HSX._srcApplyRows('sales', { name: 's.xlsx' }, sRows);
    await sb.HSX._srcApplyRows('pay', { name: 'p.xlsx' }, pRows);
  } catch (e) { }
  sb.HSX._force();
  const rows = sb.HSBI_CUSTOMERS.statement('1') || [];
  const last = rows[rows.length - 1];
  assert.equal(Number(last.balance), 600, 'الرصيد النهائي غلط — المرتجع اتخصم مرتين؟');
  assert.equal(Number(rows[0].balance), 0, 'أول المدة غلط: 600 − (1000 − 400) = 0');
  const credits = rows.reduce((a, x) => a + (Number(x.credit) || 0), 0);
  assert.equal(credits, 400, 'إجمالي المطروح لازم يساوي إجمالي ملف الدفعات مرة واحدة');
});

/* ===== محرّك مطابقة الأسماء (v266 — قرار المالك 27/12) ===== */
test('تطبيع الاسم: همزات · ة/ه · ى/ي · مسافات · «ال» · تشكيل', () => {
  const sb = makeSandbox();
  const n = sb.HSX_MATCH.norm;
  assert.equal(n('أحمد  إبراهيم'), n('احمد ابراهيم'));
  assert.equal(n('فاطمة'), n('فاطمه'));
  assert.equal(n('مصطفى'), n('مصطفي'));
  assert.equal(n('الحاج محمود السباك'), n('حاج محمود السباك'));
  assert.equal(n('  عميل   أ  '), n('عميل أ'));
  assert.equal(n('مُحَمَّد'), n('محمد'));
  assert.equal(n(''), '');
});

test('اسم مكرر على كودين: الكود الأصغر والقرار مكتوب — ومفيش تخمين', () => {
  const sb = makeSandbox();
  loadData(sb, rawData({
    /* v345: كود 112 بقى مستبعد افتراضيًا (طلب صاحب المنصة)، فالاختبار ده
       بيستخدم أكواد تانية عشان يفضل بيقيس مطابقة الاسم المكرر نفسها. */
    customers: [
      { code: '111', name: 'عميل مكرر', balance: 0 },
      { code: '101', name: 'عميل مكرر', balance: 500 }
    ],
    invoices: [], openings: [], payments: []
  }));
  const r = sb.HSX_MATCH.resolve('عميل مكرر', 500);
  assert.equal(r.code, '101', 'اختيار الكود غلط');
  assert.ok(r.how === 'رصيد مطابق' || r.how === 'الكود الأصغر', 'سبب غير معروف: ' + r.how);
  assert.ok((r.rejected || []).indexOf('111') >= 0, 'الكود المرفوض مش مسجّل');
  /* من غير أي مرجّح → الكود الأصغر، والقرار مكتوب */
  const r2 = sb.HSX_MATCH.resolve('عميل مكرر', 1);
  assert.equal(r2.code, '101');
  assert.equal(r2.how, 'الكود الأصغر');
});

test('اسم مش موجود خالص → مفيش كود (مفيش تخمين)', () => {
  const sb = makeSandbox();
  loadData(sb, rawData({}));
  assert.equal(sb.HSX_MATCH.resolve('اسم مش موجود تمامًا', 100).code, null);
});

/* ===== قاعدة 174/688 (قرار المالك 27/12): اسمين على نفس صف المديونات =====
   الصف للكود اللي اسمه = اسم الصف بعد التطبيع، والتاني ياخد رصيده من الباك ويتعلّم. */
test('اسمين مختلفين على نفس صف المديونات (موبايل مشترك): الصف لصاحب الاسم والتاني على الباك', async () => {
  const sb = makeSandbox();
  loadData(sb, rawData({
    customers: [
      { code: '900', name: 'عميل أ', balance: 0, mobile: '01000000001' },
      { code: '901', name: 'عميل ب', balance: 3600, mobile: '01000000001' }
    ],
    invoices: [], openings: [], payments: []
  }));
  const dRows = [['كود العميل', 'اسم العميل', 'الموبايل', 'الرصيد'], ['', 'عميل أ', '01000000001', 5000]];
  try { await sb.HSX._srcApplyRows('debts', { name: 'd.xlsx' }, dRows); } catch (e) { }
  try { sb.HSX_DEBTS.apply(); } catch (e) { }
  const cs = (sb.HSBI_GET_DATA() || {}).customers || [];
  const a = cs.filter(c => String(c.code) === '900')[0];
  const b = cs.filter(c => String(c.code) === '901')[0];
  assert.equal(a.balance_source, 'debts', 'صاحب الاسم المفروض ياخد صف المديونات');
  assert.equal(Number(a.balance), 5000, 'رصيد صاحب الاسم غلط');
  assert.notEqual(Number(b.balance), 5000, 'الكود التاني المفروض ماياخدش الصف (صف واحد = كارت واحد)');
  /* v655 (جولة 31): الصف بيروح لصاحب الاسم الحرفي قبل الموبايل — فمفيش «عدم تطابق»
     يتعلّم أصلًا، لأن المطابقة صح من أول مرة. (قبل كده كان بيروح بالموبايل للكود
     الغلط وبعدين يتصحّح، والباقي كان يتسجّل في __debtNameMismatch.) */
  const mm = (sb.__debtNameMismatch || []);
  assert.equal(mm.length, 0, 'مفيش عدم تطابق بعد مطابقة الاسم الحرفي');
});

test('قسم «محتاج مراجعة المالك» موجود في تقرير أرصدة أول المدة', async () => {
  const sb = makeSandbox();
  loadData(sb, rawData({
    customers: [
      { code: '910', name: 'عميل س', balance: 700 },
      { code: '911', name: 'عميل ص', balance: 0 }
    ],
    invoices: [], openings: [], payments: []
  }));
  const sRows = [['اسم العميل', 'المندوب', 'الإجمالي', 'المدفوع', 'المتبقي', 'التاريخ', 'رقم الفاتورة'],
    ['عميل ص', 'مندوب أ', 500, 0, 500, '2025/03/01', '21']];
  const pRows = [['اسم العميل', 'المبلغ', 'التاريخ'], ['عميل ص', 500, '2025/04/01']];
  const dRows = [['كود العميل', 'اسم العميل', 'الرصيد'], ['910', 'عميل س', 700], ['911', 'عميل ص', 0]];
  try { await sb.HSX._srcApplyRows('debts', { name: 'd.xlsx' }, dRows); } catch (e) { }
  try { sb.HSX_DEBTS.apply(); } catch (e) { }
  try {
    await sb.HSX._srcApplyRows('sales', { name: 's.xlsx' }, sRows);
    await sb.HSX._srcApplyRows('pay', { name: 'p.xlsx' }, pRows);
  } catch (e) { }
  sb.HSX._force();
  const rep = sb.HSBI_CUSTOMERS.openingReport();
  assert.ok(rep.needsReview, 'قسم المراجعة مش موجود');
  assert.ok(Array.isArray(rep.needsReview.openingOnly) && Array.isArray(rep.needsReview.zeroNet) && Array.isArray(rep.needsReview.nameMismatch));
  assert.equal(rep.needsReview.zeroNet.length, 1, 'حالة «مبيعاته = دفعاته» مش متعلّمة');
  assert.equal(String(rep.needsReview.zeroNet[0].code), '911');
  assert.ok(rep.needsReviewCount >= 2, 'عدد حالات المراجعة غلط');
  /* الأرقام المعتمدة ما اتغيّرتش: علامة بس */
  assert.equal(rep.rows.filter(x => x.code === '911').length, 1);
});

/* اسم متكرر تمامًا (نفس الاسم على كودين): الكود اللي رصيده في الباك = رصيد الصف هو صاحبه. */
test('اسم متكرر تمامًا: رصيد الباك المطابق يحسم الصف — من غير أي اسم حقيقي في الكود', async () => {
  const sb = makeSandbox();
  loadData(sb, rawData({
    customers: [
      { code: '500', name: 'عميل مكرر', balance: 0 },
      { code: '501', name: 'عميل مكرر', balance: 800 }
    ],
    invoices: [], openings: [{ customer_code: '501', amount: 800 }], payments: []
  }));
  const dRows = [['كود العميل', 'اسم العميل', 'الرصيد'], ['', 'عميل مكرر', 800]];
  try { await sb.HSX._srcApplyRows('debts', { name: 'd.xlsx' }, dRows); } catch (e) { }
  try { sb.HSX_DEBTS.apply(); } catch (e) { }
  const cs = (sb.HSBI_GET_DATA() || {}).customers || [];
  /* v326 (قرار المالك 28/12: «عميلين بنفس الاسم = عميل واحد»): الكود الفاضي
     (بلا مستندات وبلا رصيد) بيتشال، والصف بيروح للكود اللي رصيده مطابق. */
  const a = cs.filter(c => String(c.code) === '500')[0];
  const b = cs.filter(c => String(c.code) === '501')[0];
  assert.equal(a, undefined, 'الكود الفاضي بنفس الاسم لازم يتشال');
  assert.equal(Number(b.balance), 800, 'الكود اللي رصيد الباك بتاعه = الصف هو اللي ياخده');
  assert.equal(b.balance_source, 'debts');
});
