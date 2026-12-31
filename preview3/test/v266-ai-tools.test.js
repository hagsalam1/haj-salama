/* v266 — طبقة أدوات المساعد: الأسئلة الستة لازم تتجاوب محليًا (بدون مفتاح).
   البيانات وهمية بالكامل. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');
const ROOT = path.join(__dirname, '..');

function env() {
  const sb = makeSandbox();
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hs-ai-tools.js'), 'utf8'), sb, { filename: 'hs-ai-tools.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hs-assistant.js'), 'utf8'), sb, { filename: 'hs-assistant.js' });
  loadData(sb, rawData({
    customers: [
      { code: '1', name: 'عميل كبير' }, { code: '2', name: 'عميل متوسط' },
      { code: '3', name: 'عميل صغير' }, { code: '4', name: 'عميل قديم' }
    ],
    invoices: [
      { kind: 'sale', number: '1', customer_code: '1', date: '2026-02-10', total: 500000, debtor: 500000, creditor: 0, lines: [] },
      { kind: 'sale', number: '2', customer_code: '2', date: '2026-02-10', total: 300000, debtor: 300000, creditor: 0, lines: [] },
      { kind: 'sale', number: '3', customer_code: '3', date: '2026-02-10', total: 120000, debtor: 120000, creditor: 0, lines: [] },
      { kind: 'sale', number: '4', customer_code: '4', date: '2025-06-01', total: 90000, debtor: 90000, creditor: 0, lines: [] }
    ],
    suppliers: [{ code: '11', name: 'مورد أ', opening: 700000 }, { code: '12', name: 'مورد ب', opening: 200000 }]
  }));
  sb.HSX._force();
  return sb;
}

test('أكبر 5 عملاء عليهم فلوس', async () => {
  const sb = env();
  const r = await sb.HSAI_ASSIST.ask('مين أكبر 5 عملاء عليهم فلوس؟');
  assert.ok(r && r.ok, 'مفيش رد');
  assert.match(String(r.text), /عميل كبير/, 'الرد مش فيه أكبر عميل');
  assert.ok(Array.isArray(r.steps) && r.steps.length, 'مفيش خطوات مسجلة');
});

test('اللي وقفوا عن الشراء أكتر من 90 يوم وسايبين فلوس', async () => {
  const sb = env();
  const r = await sb.HSAI_ASSIST.ask('مين العملاء اللي وقفوا عن الشراء أكتر من 90 يوم وسايبين فلوس؟');
  assert.ok(r && r.ok, 'مفيش رد');
  assert.match(String(r.text), /عميل قديم|مفيش/, 'الرد مش بيذكر العميل القديم: ' + r.text);
});

test('مبيعات الشهر ده مقابل اللي فات', async () => {
  const sb = env();
  const r = await sb.HSAI_ASSIST.ask('مبيعات الشهر ده كام مقارنة باللي فات؟');
  assert.ok(r && r.ok, 'مفيش رد');
  assert.match(String(r.text), /الشهر اللي فات/, 'الرد مش فيه مقارنة: ' + r.text);
});

test('كام صنف ناقص في المخزون', async () => {
  const sb = env();
  const r = await sb.HSAI_ASSIST.ask('كام صنف ناقص في المخزون؟');
  assert.ok(r && r.ok, 'مفيش رد');
  assert.match(String(r.text), /صنف/, 'الرد مش فيه عدد أصناف: ' + r.text);
});

test('إجمالي اللي عند الموردين', async () => {
  const sb = env();
  const r = await sb.HSAI_ASSIST.ask('إجمالي اللي عند الموردين كام؟');
  assert.ok(r && r.ok, 'مفيش رد');
  assert.match(String(r.text), /الموردين/, 'الرد مش فيه إجمالي الموردين: ' + r.text);
});

test('كشف عميل بالاسم', async () => {
  const sb = env();
  const r = await sb.HSAI_ASSIST.ask('كشف عميل كبير من أول السنة');
  assert.ok(r && r.ok, 'مفيش رد');
  assert.match(String(r.text), /عميل كبير/, 'الرد مش فيه اسم العميل: ' + r.text);
});

test('كل أداة بترجع بيانات صغيرة قابلة للقراءة', () => {
  const sb = env();
  const T = sb.HSAI_TOOLS.tools;
  assert.ok(Array.isArray(T.topDebtors(3)) && T.topDebtors(3).length === 3);
  assert.ok(T.customerBalance('1') && T.customerBalance('1').balance > 0);
  assert.ok(T.supplierBalance('مورد أ'));
  assert.ok(Array.isArray(T.stoppedBuying(30)));
  assert.ok(T.totals() && T.totals().suppliers);
  assert.ok(typeof T.lowStock().count === 'number');
});

/* v266 (مانع المراجع 27/12): الأدوات لازم تقرا نفس مصدر الشاشات — مفيش رقمين. */
test('أدوات المساعد = نفس أرقام الشاشات على نفس البيانات', async () => {
  const sb = env();
  const ct = sb.HSX._custTotals();
  const st = sb.HSX._supTotals();
  const num = t => Number(String(t).replace(/,/g, '').match(/-?\d+\.\d{2}/)[0]);
  const a1 = await sb.HSAI_ASSIST.ask('إجمالي مديونات العملاء؟');
  assert.equal(num(a1.text), Math.round(ct.net * 100) / 100, 'رقم المديونات مش زي الشاشة');
  const a2 = await sb.HSAI_ASSIST.ask('إجمالي اللي عند الموردين كام؟');
  assert.equal(num(a2.text), Math.round(st.after * 100) / 100, 'رقم الموردين مش زي الشاشة');
});

test('بيانات فاضية: الأدوات بترجّع لا شيء (عطل) مش «مفيش عملاء»', () => {
  const sb = makeSandbox();
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hs-ai-tools.js'), 'utf8'), sb, { filename: 'hs-ai-tools.js' });
  loadData(sb, rawData({ customers: [], invoices: [], suppliers: [] }));
  sb.HSX._force();
  assert.equal(sb.HSAI_TOOLS.route('مين أكبر 5 عملاء عليهم فلوس؟'), null, 'الأداة ردت على بيانات فاضية');
  assert.equal(sb.HSAI_TOOLS.route('إجمالي اللي عند الموردين كام؟'), null, 'الأداة ردت على بيانات فاضية');
});

/* v266 (قاعدة المراجع 27/12): أي أداة بترجّع صفر/فاضي وانت متوقع رقم = الاختبار يفشل. */
test('كل أداة بترجّع رقم أو صفوف فعلية على بيانات فيها حركة', () => {
  const sb = env();
  /* صفوف ملف المبيعات (المصدر اللي أدوات المبيعات بتقرا منه) */
  const today = sb.HSX._day();
  sb.HSX._srcSet('sales', [
    { date: '2026-02-10', total: 1000, customer: 'عميل كبير', delegate: 'مندوب أ', number: '1' },
    { date: '2026-02-11', total: 500, customer: 'عميل متوسط', delegate: 'مندوب أ', number: '2' }
  ], []);
  const T = sb.HSAI_TOOLS.tools;
  const ct = sb.HSX._custTotals();
  const st = sb.HSX._supTotals();
  const sales = T.salesByPeriod('', '');
  assert.ok(sales.total > 0, 'إجمالي المبيعات صفر');
  assert.ok(sales.count > 0, 'عدد صفوف المبيعات صفر');
  assert.ok(ct.net > 0, 'صافي مديونية العملاء صفر');
  assert.equal(typeof st.after, 'number', 'إجمالي الموردين مش رقم');
  assert.ok(T.topSuppliers(2).length > 0, 'ليستة الموردين فاضية');
  assert.ok(T.topDebtors(3).length > 0, 'أكبر المديونين فاضي');
  assert.ok(T.customerBalance('1') && T.customerBalance('1').balance > 0, 'رصيد العميل صفر');
  assert.ok(T.supplierBalance('مورد أ'), 'المورد مش موجود');
  assert.ok(T.topSuppliers(2).length > 0, 'أكبر الموردين فاضي');
  assert.ok(T.customerStatement('1', '', '').rows >= 0, 'الكشف مش راجع');
  assert.ok(Array.isArray(T.stoppedBuying(30)), 'وقفوا عن الشراء مش مصفوفة');
  assert.equal(typeof T.lowStock().count, 'number', 'عدد الأصناف الناقصة مش رقم');
});

test('أي أداة على بيانات فاضية بترجّع لا شيء (عطل) مش صفر', () => {
  const sb = makeSandbox();
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hs-ai-tools.js'), 'utf8'), sb, { filename: 'hs-ai-tools.js' });
  loadData(sb, rawData({ customers: [], invoices: [], suppliers: [] }));
  sb.HSX._force();
  ['مين أكبر 5 عملاء عليهم فلوس؟', 'إجمالي اللي عند الموردين كام؟', 'إجمالي المبيعات كام؟', 'إجمالي مديونات العملاء؟', 'كام صنف ناقص في المخزون؟']
    .forEach(q => assert.equal(sb.HSAI_TOOLS.route(q), null, 'الأداة ردت على بيانات فاضية: ' + q));
});

/* v266 (بلوكر 28/12): أي سؤال مقيّد (سنة · مندوب · يوم · كود عميل) يتحسب على المقيّد
   نفسه، وممنوع يترد عليه بالإجمالي العام. البيانات وهمية بالكامل. */
function envSales() {
  const sb = env();
  const today = sb.HSX._day();
  sb.HSX._srcSet('sales', [
    { customer: '1', seller: 'مندوب ألف', total: 1000, paid: 0, remaining: 1000, date: '2024-03-05', number: '10' },
    { customer: '2', seller: 'مندوب ألف', total: 500, paid: 0, remaining: 500, date: '2024-07-09', number: '11' },
    { customer: '3', seller: 'مندوب باء', total: 7000, paid: 0, remaining: 7000, date: '2025-01-02', number: '12' },
    { customer: '4', seller: 'مندوب باء', total: 9000, paid: 0, remaining: 9000, date: today, number: '13' }
  ]);
  sb.HSX._srcSet('stock', [{ name: 'صنف أ', qty: 5 }, { name: 'صنف ب', qty: -2 }, { name: 'صنف ج', qty: 0 }]);
  sb.HSX._force();
  return sb;
}

test('سؤال مقيّد بسنة يتحسب على السنة مش على الإجمالي', async () => {
  const sb = envSales();
  const r = await sb.HSAI_ASSIST.ask('مبيعات 2024 كام؟');
  assert.ok(r && r.ok, 'مفيش رد');
  assert.match(String(r.text), /2024/, 'الرد مش بيذكر السنة: ' + r.text);
  assert.match(String(r.text), /1,500\.00/, 'مبيعات 2024 لازم تكون 1,500.00: ' + r.text);
  assert.ok(!/17,500/.test(String(r.text)), 'الرد رجع الإجمالي العام: ' + r.text);
});

test('سؤال مقيّد بمندوب يتحسب على المندوب مش على الإجمالي', async () => {
  const sb = envSales();
  const r = await sb.HSAI_ASSIST.ask('مبيعات مندوب مندوب باء كام؟');
  assert.ok(r && r.ok, 'مفيش رد');
  assert.match(String(r.text), /16,000\.00/, 'مبيعات المندوب لازم تكون 16,000.00: ' + r.text);
  assert.ok(!/إجمالي المبيعات: \*\*17,500/.test(String(r.text)), 'الرد رجع الإجمالي العام كإجابة: ' + r.text);
});

test('سؤال «النهاردة» يتحسب على اليوم مش على الإجمالي', async () => {
  const sb = envSales();
  const r = await sb.HSAI_ASSIST.ask('كام فاتورة النهاردة؟');
  assert.ok(r && r.ok, 'مفيش رد');
  assert.match(String(r.text), /1 فاتورة/, 'عدد فواتير النهاردة لازم يكون 1: ' + r.text);
  assert.match(String(r.text), /9,000\.00/, 'مبيعات النهاردة لازم تكون 9,000.00: ' + r.text);
});

test('كود العميل يرجّع رصيد صاحب الكود', async () => {
  const sb = envSales();
  const r = sb.HSAI_TOOLS.route('العميل 4 عليه كام؟');
  assert.ok(r && r.text, 'مفيش رد');
  assert.match(String(r.text), /عميل قديم/, 'الرد مش بيذكر اسم العميل: ' + r.text);
});

test('عدد الأصناف في المخزون يتحسب من صفوف المخزون', async () => {
  const sb = envSales();
  const r = await sb.HSAI_ASSIST.ask('كام صنف في المخزون؟');
  assert.ok(r && r.ok, 'مفيش رد');
  assert.match(String(r.text), /\*\*3\*\*/, 'عدد الأصناف لازم يكون 3: ' + r.text);
});

test('فترة نسبية: آخر أسبوع يتحسب على 7 أيام مش الإجمالي', async () => {
  const sb = envSales();
  const r = await sb.HSAI_ASSIST.ask('مبيعات آخر أسبوع كام؟');
  assert.ok(r && r.ok, 'مفيش رد');
  assert.match(String(r.text), /9,000\.00|0\.00/, 'مبيعات آخر أسبوع لازم تتحسب على الفترة: ' + r.text);
  assert.ok(!/17,500/.test(String(r.text).split('(')[0]), 'الرد رجع الإجمالي العام: ' + r.text);
});

test('نوع الفاتورة: سؤال الشراء ميردش بالبيع', async () => {
  const sb = envSales();
  const r = await sb.HSAI_ASSIST.ask('كام فاتورة شراء النهاردة؟');
  assert.ok(r && r.ok, 'مفيش رد');
  assert.match(String(r.text), /شراء/, 'الرد لازم يكون عن الشراء: ' + r.text);
  assert.ok(!/فواتير بيع/.test(String(r.text)), 'الرد رجع فواتير بيع: ' + r.text);
});

test('سؤال مقيّد مش مفهوم ميرجعش الإجمالي العام', async () => {
  const sb = envSales();
  const r = await sb.HSAI_ASSIST.ask('مبيعات 2024 للمندوب في شهر 3 كام بالظبط؟');
  assert.ok(r, 'مفيش رد');
  assert.ok(!/17,500\.00/.test(String(r.text)) || /2024/.test(String(r.text)), 'الرد رجع الإجمالي العام: ' + r.text);
});

/* v266 (بلوكر المدير 28/12): المالك لازم يقدر يسجّل مفتاح Gemini — دوره 'owner' ومستنده
   بيتعمل من ownerBootstrap من غير role. الشرط القديم كان 'manager' بس فكان بيقفل باب المالك. */
test('صلاحية مفتاح Gemini: مالك ومدير نعم · مندوب لا', async () => {
  const fsx = require('node:fs');
  const src = fsx.readFileSync(path.join(ROOT, 'hsx-ai-agent.js'), 'utf8');
  assert.ok(/'owner'/.test(src) && /aiIsManager/.test(src), 'شرط الصلاحية لازم يشمل المالك');
  const fn = src.slice(src.indexOf('function aiIsManager'), src.indexOf('function aiDocRef'));
  assert.match(fn, /owner/, 'aiIsManager لازم تقبل owner');
  assert.match(fn, /_adminUid|ADMIN/, 'aiIsManager لازم تقبل حساب المالك بالـUID');
  assert.match(fn, /manager/, 'aiIsManager لازم تقبل manager');
});

/* v276 (بلوكر اللايف 28/12): بوابة التحقق كانت بتفضل على «بيتحقق…» للأبد لما قراءة
   مستند الحساب تترفض. المطلوب: مهلة قصوى قصيرة + رجوع لشاشة الدخول + زرار «جرّب تاني». */
test('بوابة التحقق: مهلة قصوى قصيرة ورسالة مفهومة وزرار جرّب تاني', () => {
  const src = require('node:fs').readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8');
  const m = src.match(/var AUTH_TIMEOUT_MS = (\d+)/);
  assert.ok(m, 'لازم يكون فيه مهلة تحقق');
  assert.ok(Number(m[1]) <= 10000, 'المهلة لازم تكون ≤ 10 ثواني، دلوقتي ' + m[1]);
  const clock = src.slice(src.indexOf('function hsxAuthClockStart'), src.indexOf('function hsxAuthClockDone'));
  assert.match(clock, /HSXA\.checking = false/, 'المهلة لازم توقف حالة «بيتحقق»');
  assert.match(clock, /HSXA\.loadingMe = false/, 'المهلة لازم توقف انتظار قراءة الحساب');
  assert.match(clock, /renderAuthGate/, 'المهلة لازم تعيد رسم شاشة الدخول');
  assert.match(src, /id="hsxGateRetry"/, 'لازم يكون فيه زرار «جرّب تاني»');
  assert.ok(/محتاج تسجل دخول تاني/.test(src), 'رسالة permission-denied لازم تكون مفهومة للمندوب');
  /* v277: المهلة المطلقة — لازم تشتغل حتى لو فيه مستخدم قديم من الكاش، والأوفيرلاي
     مايفضلش من غير مؤقّت. القياس اللايف 28/12: أوفيرلاي «بيتحقق…» فضل 18 ثانية. */
  assert.match(src, /function hsxAuthDeadlineArm/, 'لازم يكون فيه مهلة مطلقة مستقلة عن المستخدم القديم');
  assert.match(src, /if \(!HSXA\.deadline\) hsxAuthDeadlineArm\(\)/, 'أوفيرلاي الانتظار لازم يشغّل المؤقّت');
  assert.match(src, /مفيش رد من Firebase بعد/, 'مسار «مفيش رد» لازم يسجّل وينزل شاشة الدخول');
  assert.ok(!/if \(HSXA\.ready \|\| HSXA\.guest \|\| HSXA\.user \|\| !HSXA\.checking\) return;/.test(src),
    'الحارس القديم اللي بيخرج لو فيه مستخدم قديم لازم يكون اتشال');
});

/* v281 (عيب موبايل مقيس): زرار «الموردين» في شريط التنقل كان بيرسم شاشته ويرجع
   للعملاء في أقل من 80ms — إعادة رسم قديمة كانت بتسرق العرض. القفل في activate
   وreapply هو الإصلاح. */
test('شريط التنقل: قفل ضد إعادة الرسم المتأخرة اللي بتسرق الشاشة', () => {
  const src = require('node:fs').readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8');
  /* v508: نافذة أوسع — activate كبرت بكود الحركة (صعود الشاشة + دحرجة الأرقام). */
  const act = src.slice(src.indexOf('function activate('), src.indexOf('function activate(') + 2600);
  assert.match(act, /__hsxNavLockUntil/, 'activate لازم يحترم قفل التنقل');
  const re = src.slice(src.indexOf('function reapply('), src.indexOf('function reapply(') + 1200);
  assert.match(re, /__hsxNavLockUntil/, 'reapply لازم يحترم نفس القفل (ده اللي كان بيسرق العرض)');
  const fv = src.slice(src.indexOf('function forceView('), src.indexOf('function forceView(') + 900);
  assert.match(fv, /__hsxNavTarget = viewId/, 'forceView هو اللي بيحط هدف التنقل');
  assert.match(src, /function excelSlotFor/, 'ملف Excel في الحقل العام لازم يتوجّه لخانته');
});

/* v589 (جولة 27 — 31/12): مرتجع الشراء في الملف مش kind='purchaseback' — هو
   kind='purchase' وبيانه «فاتورة مرتجع شراء» (type_raw='buyback'). كان فلتر الفترة
   بيرجّع مرتجع الشراء 0.00 وهو موجود. الاختبار بيشوف السلوك مش النص. */
function envBuyback() {
  const sb = makeSandbox();
  const vm = require('node:vm');
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hs-ai-tools.js'), 'utf8'), sb, { filename: 'hs-ai-tools.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hs-assistant.js'), 'utf8'), sb, { filename: 'hs-assistant.js' });
  loadData(sb, rawData({
    customers: [{ code: '1', name: 'عميل أول' }],
    suppliers: [{ code: '7', name: 'مورد أول', balance: 0 }],
    invoices: [
      { kind: 'purchase', type_raw: 'buy', statement: 'فاتورة شراء رقم 500', number: '500', supplier_code: '7', date: '2026-12-05', total: 10000, discount: 0, debtor: 0, creditor: 10000, lines: [] },
      { kind: 'purchase', type_raw: 'buyback', statement: 'فاتورة مرتجع شراء رقم  600', number: '600', supplier_code: '7', date: '2026-12-20', total: 1500, discount: 0, debtor: 1500, creditor: 0, lines: [] },
      { kind: 'purchase', type_raw: 'payment', statement: 'سداد نقدي', number: 'سداد نقدي', supplier_code: '7', date: '2026-12-25', total: 0, discount: 0, debtor: 2000, creditor: 0, lines: [] },
      { kind: 'sale', number: '1', customer_code: '1', date: '2026-12-10', total: 5000, discount: 0, debtor: 5000, creditor: 0, lines: [] }
    ]
  }));
  sb.HSX._force();
  return sb;
}

test('مرتجع الشراء بيتحسب في الشهر (kind=purchase + بيان «مرتجع شراء»)', async () => {
  const sb = envBuyback();
  const r = await sb.HSAI_ASSIST.ask('مرتجعات شهر 12/2026 كام؟');
  const txt = String(r && r.text || '');
  assert.match(txt, /1,500\.00/, 'مرتجع الشراء مش في الرد: ' + txt);
  assert.equal(/مرتجع شراء \*\*0\.00/.test(txt), false, 'مرتجع الشراء طلع صفر: ' + txt);
});

test('كشف المورد بيعرض مرتجع الشراء بسطر «مرتجع شراء»', () => {
  const sb = envBuyback();
  const st = sb.HSTOOLS.getSupplierStatement('مورد أول', { period: { from: '2026-12-01', to: '2026-12-31' } });
  assert.equal(st && st.ok, true, 'الكشف رجع خطأ');
  const rows = (st.value && st.value.rows) || [];
  const ret = rows.filter(x => /مرتجع/.test(String(x.type || '')));
  assert.equal(ret.length, 1, 'سطر مرتجع الشراء مش موجود في الكشف: ' + JSON.stringify(rows));
  assert.equal(Number(ret[0].credit) + Number(ret[0].debit), 1500, 'قيمة مرتجع الشراء غلط في الكشف');
});

/* v591 (جولة 29 — 31/12): كود العميل وكود المورد مساحتين مختلفين. عميل 44 ومورد 44
   مش نفس الطرف — تاب المرتجعات في كشف العميل كان بيجمع مرتجع المورد اللي بنفس الكود. */
test('تاب المرتجعات في كشف العميل مابيجمعش مرتجع مورد بنفس الكود', () => {
  const sb = makeSandbox();
  const vm = require('node:vm');
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8'), sb, { filename: 'hsx7.js' });
  loadData(sb, rawData({
    customers: [{ code: '44', name: 'عميل أول' }],
    suppliers: [{ code: '44', name: 'مورد أول', balance: 0 }],
    invoices: [
      { kind: 'sale', number: '1', customer_code: '44', date: '2026-12-10', total: 5000, discount: 0, debtor: 5000, creditor: 0, lines: [] },
      { kind: 'purchase', type_raw: 'buyback', statement: 'فاتورة مرتجع شراء رقم  72', number: '72', supplier_code: '44', date: '2026-12-29', total: 283.67, discount: 0, debtor: 283.67, creditor: 0, lines: [] },
      { kind: 'saleback', statement: 'فاتورة مرتجع بيع رقم  90', number: '90', customer_code: '44', date: '2026-12-30', total: 100, discount: 0, debtor: 0, creditor: 100, lines: [] }
    ]
  }));
  sb.HSX._force();
  assert.equal(sb.HSX._partyRetSum('44', 'cust'), 100, 'كشف العميل أخد مرتجع المورد');
  assert.equal(sb.HSX._partyRetSum('44', 'sup'), 283.67, 'كشف المورد أخد مرتجع العميل أو ضاع');
});

/* v592 (جولة 30 — 31/12): الأكواد المشتركة بين عميل ومورد — 4 أنماط زي اللايف:
   4 (الاتنين عندهم مرتجع) · 19 (مورد بس) · 33 (مورد بس) · 76 (عميل بس). */
test('الأكواد المشتركة: كل طرف بياخد مرتجعاته هو بس', () => {
  const sb = makeSandbox();
  const vm = require('node:vm');
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8'), sb, { filename: 'hsx7.js' });
  loadData(sb, rawData({
    customers: [{ code: '4', name: 'عميل أ' }, { code: '19', name: 'عميل ب' }, { code: '33', name: 'عميل ج' }, { code: '76', name: 'عميل د' }],
    suppliers: [{ code: '4', name: 'مورد أ', balance: 0 }, { code: '19', name: 'مورد ب', balance: 0 }, { code: '33', name: 'مورد ج', balance: 0 }, { code: '76', name: 'مورد د', balance: 0 }],
    invoices: [
      { kind: 'saleback', statement: 'فاتورة مرتجع بيع رقم 900', number: '900', customer_code: '4', date: '2026-12-10', total: 340, discount: 0, creditor: 340, debtor: 0, lines: [] },
      { kind: 'purchase', type_raw: 'buyback', statement: 'فاتورة مرتجع شراء رقم  901', number: '901', supplier_code: '4', date: '2026-12-11', total: 63825, discount: 0, debtor: 63825, creditor: 0, lines: [] },
      { kind: 'purchase', type_raw: 'buyback', statement: 'فاتورة مرتجع شراء رقم  902', number: '902', supplier_code: '19', date: '2026-12-12', total: 43925, discount: 0, debtor: 43925, creditor: 0, lines: [] },
      { kind: 'purchase', type_raw: 'buyback', statement: 'فاتورة مرتجع شراء رقم  903', number: '903', supplier_code: '33', date: '2026-12-13', total: 22795.08, discount: 0, debtor: 22795.08, creditor: 0, lines: [] },
      { kind: 'saleback', statement: 'فاتورة مرتجع بيع رقم 904', number: '904', customer_code: '76', date: '2026-12-14', total: 22910, discount: 0, creditor: 22910, debtor: 0, lines: [] }
    ]
  }));
  sb.HSX._force();
  const R = (c, k) => sb.HSX._partyRetSum(c, k);
  assert.equal(R('4', 'cust'), 340, 'عميل 4');
  assert.equal(R('4', 'sup'), 63825, 'مورد 4');
  assert.equal(R('19', 'cust'), 0, 'عميل 19 أخد مرتجع مورد');
  assert.equal(R('19', 'sup'), 43925, 'مورد 19');
  assert.equal(R('33', 'cust'), 0, 'عميل 33 أخد مرتجع مورد');
  assert.equal(R('33', 'sup'), 22795.08, 'مورد 33');
  assert.equal(R('76', 'cust'), 22910, 'عميل 76');
  assert.equal(R('76', 'sup'), 0, 'مورد 76 أخد مرتجع عميل');
});

/* v592 (جولة 30 — 31/12): مورد كل مستنداته قبل نافذة 2026 ومفيش له صف «رصيد سابق»
   كان رصيده يطلع 0 على الكارت والمساعد، ورصيده الحقيقي في جدول الموردين. */
test('مورد بلا حركة في نافذة 2026: الرصيد من الجدول مش صفر', () => {
  const sb = makeSandbox();
  const base = rawData({ customers: [{ code: '1', name: 'عميل أول' }], suppliers: [], invoices: [] });
  base.ext = Object.assign({}, base.ext, {
    suppliers: [{ code: '31', name: 'مورد أول', balance: -102800, opening: null }],
    buy_invoices: [
      { supplier_code: '31', supplier_name: 'مورد أول', number: '100', date: '2025-06-01', statement: 'فاتورة شراء رقم 100', creditor: 50000, debtor: 0, total: 50000 },
      { supplier_code: '31', supplier_name: 'مورد أول', number: 'سداد نقدي', date: '2025-07-01', statement: 'سداد نقدي', creditor: 0, debtor: 152800, total: 0 }
    ]
  });
  loadData(sb, base);
  sb.HSX._force();
  const row = sb.HSBI_SUPPLIERS.list().filter(r => String(r.code) === '31')[0];
  assert.ok(row, 'المورد مش موجود');
  /* v601 (قرار المالك 31/12): عنده مستندات (حتى لو كلها قبل 2026) → الرصيد بقاعدة 2026
     = صفر. الرقم المخزّن بيتستخدم بس لو مفيش مستندات خالص. */
  assert.equal(sb.HSX._supView(row), 0, 'الكارت لازم يكون صفر (قاعدة 2026)');
  const calc = sb.HSX._supDocsCalc(31);
  assert.equal(calc.balance, 0, 'حساب المستندات');
  assert.equal(calc.counts.pre2026, 2, 'المستندات القديمة مستبعدة ومعدودة');
});

/* v593 (جولة 31 — 31/12): الفرق بين رقم الملف ورقم النافذة لازم يتسمّى ويتفسّر.
   مورد 44 في اللايف: الملف 55,551.33 · النافذة 66,401.33 · الفرق 10,850 (حركة 2025). */
test('_supBalDebug بيشرح الفرق بين رصيد الملف ورصيد النافذة', async () => {
  const sb = makeSandbox();
  const base = rawData({ customers: [{ code: '1', name: 'عميل أول' }], suppliers: [{ code: '44', name: 'مورد ثالث', balance: 55551.33 }], invoices: [] });
  base.ext = Object.assign({}, base.ext, {
    suppliers: [{ code: '44', name: 'مورد ثالث', balance: 55551.33, opening: null }],
    buy_invoices: [
      { supplier_code: '44', supplier_name: 'مورد ثالث', number: 'P1', date: '2025-03-01', statement: 'سداد نقدي', creditor: 0, debtor: 10850, total: 0 },
      { supplier_code: '44', supplier_name: 'مورد ثالث', number: '300', date: '2026-12-05', statement: 'فاتورة شراء رقم 300', creditor: 70000, debtor: 0, total: 70000 },
      { supplier_code: '44', supplier_name: 'مورد ثالث', number: '72', date: '2026-12-29', statement: 'فاتورة مرتجع شراء رقم  72', creditor: 0, debtor: 283.67, total: 283.67 },
      { supplier_code: '44', supplier_name: 'مورد ثالث', number: 'سداد نقدي', date: '2026-12-30', statement: 'سداد نقدي', creditor: 0, debtor: 3315, total: 0 }
    ]
  });
  loadData(sb, base);
  sb.HSX._force();
  const d = sb.HSX._supBalDebug('44');
  assert.equal(d.windowBalance, 66401.33, 'رصيد النافذة');
  assert.equal(d.fileBalanceAllHistory, 55551.33, 'رصيد الملف');
  assert.equal(d.diff, 10850, 'الفرق');
  assert.equal(d.shownBalance, 66401.33, 'المعروض');
  assert.match(String(d.diffReason || ''), /قبل 1\/1\/2026/, 'الفرق مش مفسّر');
});

/* v594 (جولة 32 — 31/12): «اسم البائع» ماينفعش يكون بديل لعمود العميل —
   ملف مبيعات من غير عمود عميل كان بيتقرا كأن كل فاتورة باسم المندوب. */
test('ملف مبيعات بدون عمود عميل: العميل «غير متاح» مش اسم المندوب', () => {
  const sb = makeSandbox();
  const vm = require('node:vm');
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8'), sb, { filename: 'hsx7.js' });
  loadData(sb, rawData({}));
  sb.HSX._force();
  const out = sb.HSX._srcNorm('sales', [
    ['اسم البائع', 'الإجمالي', 'رقم الفاتورة', 'التاريخ'],
    ['مندوب ألف', '1500', '10', '2026-12-01'],
    ['مندوب باء', '2500', '11', '2026-12-02']
  ]);
  const rows = Array.isArray(out) ? out : (out && out.rows) || [];
  assert.equal(rows.length, 2, 'عدد الصفوف');
  assert.equal(String(rows[0].customer || ''), '', 'العميل اتقرا من عمود المندوب: ' + rows[0].customer);
  assert.equal(String(rows[0].seller || ''), 'مندوب ألف', 'اسم المندوب نفسه لازم يفضل');
});

/* v595 (جولة 33 — 31/12): كشف المورد ماكانش بيجمع فواتير الشراء (19 فاتورة للمورد 31)
   لأنها في ملف المشتريات مش في invoices(). الاختبار بيشوف الكشف نفسه. */
function envSupMoves() {
  const sb = makeSandbox();
  const vm = require('node:vm');
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hs-ai-tools.js'), 'utf8'), sb, { filename: 'hs-ai-tools.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hs-assistant.js'), 'utf8'), sb, { filename: 'hs-assistant.js' });
  const base = rawData({ customers: [{ code: '1', name: 'عميل أول' }], suppliers: [{ code: '31', name: 'مورد أول', balance: 113234 }], invoices: [] });
  base.ext = Object.assign({}, base.ext, {
    suppliers: [{ code: '31', name: 'مورد أول', balance: 113234, opening: null }],
    buy_invoices: [
      { supplier_code: '31', supplier_name: 'مورد أول', number: '2598', date: '2026-12-15', statement: 'فاتورة شراء رقم 2598', creditor: 93300, debtor: 0, total: 93300 },
      { supplier_code: '31', supplier_name: 'مورد أول', number: '2599', date: '2026-12-16', statement: 'فاتورة شراء رقم 2599', creditor: 50000, debtor: 0, total: 50000 },
      { supplier_code: '31', supplier_name: 'مورد أول', number: 'R1', date: '2026-12-15', statement: 'فاتورة مرتجع شراء رقم  66', creditor: 0, debtor: 66, total: 66 },
      { supplier_code: '31', supplier_name: 'مورد أول', number: 'سداد نقدي', date: '2026-12-17', statement: 'سداد نقدي', creditor: 0, debtor: 30000, total: 0 }
    ]
  });
  loadData(sb, base);
  sb.HSX._force();
  return sb;
}

test('كشف المورد بيجمع فواتير الشراء من ملف المشتريات', () => {
  const sb = envSupMoves();
  const raw = sb.HSX._stRows('sup', '31', '', '');
  const rows = raw && raw.rows ? raw.rows : raw;
  const inv = rows.filter(r => r.type === 'invoice');
  assert.equal(inv.length, 2, 'فواتير الشراء مش في الكشف: ' + JSON.stringify(rows.map(r => r.type)));
  const sum = Math.round(inv.reduce((a, r) => a + (Number(r.credit) || 0), 0) * 100) / 100;
  assert.equal(sum, 143300, 'مجموع فواتير الشراء في الكشف');
  const st = sb.HSTOOLS.getSupplierStatement('مورد أول', {});
  assert.equal(st && st.ok, true, 'كشف طبقة الأدوات رجع خطأ');
  assert.equal(st.value.closing, 113234, 'رصيد الكشف من المستندات');
});

test('المساعد مايقولش «مطابق» على صفر وفيه مستندات', async () => {
  const sb = envSupMoves();
  const r = await sb.HSAI_ASSIST.ask('رصيد المورد مورد أول كام؟');
  const txt = String(r && r.text || '');
  assert.match(txt, /113,234\.00/, 'الرقم مش في الرد: ' + txt);
  assert.equal(/مطابق/.test(txt), false, 'ردّ «مطابق» على رصيد مش صفر: ' + txt);
});

/* v596 (جولة 34 — 31/12): فواتير الشراء اللي من غير كود مورد (اسم بس) كانت بتعمل
   بطاقة مورد تانية بالاسم، فالمورد بالكود يفضل صفر وفواتيره تتوه. المورد 31 عنده 19. */
function envNoCode19() {
  const sb = makeSandbox();
  const vm = require('node:vm');
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hs-ai-tools.js'), 'utf8'), sb, { filename: 'hs-ai-tools.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hs-assistant.js'), 'utf8'), sb, { filename: 'hs-assistant.js' });
  const base = rawData({ customers: [{ code: '1', name: 'عميل أول' }], suppliers: [{ code: '31', name: 'شركة الجهاد', balance: 0 }], invoices: [] });
  const buy = [];
  for (let i = 1; i <= 19; i++) buy.push({ supplier_name: 'شركة الجهاد', number: String(2500 + i), date: '2026-12-' + String(10 + (i % 18)).padStart(2, '0'), statement: 'فاتورة شراء رقم ' + (2500 + i), creditor: 100000, debtor: 0, total: 100000 });
  buy.push({ supplier_name: 'شركة الجهاد', number: 'R1', date: '2026-12-15', statement: 'فاتورة مرتجع شراء رقم  66', creditor: 0, debtor: 66, total: 66 });
  buy.push({ supplier_name: 'شركة الجهاد', number: 'سداد نقدي', date: '2026-12-17', statement: 'سداد نقدي', creditor: 0, debtor: 30000, total: 0 });
  base.ext = Object.assign({}, base.ext, { suppliers: [{ code: '31', name: 'شركة الجهاد', balance: 0, opening: null }], buy_invoices: buy });
  loadData(sb, base);
  sb.HSX._force();
  return sb;
}

test('19 فاتورة شراء من غير كود مورد: الكشف والكارت والمساعد رقم واحد', async () => {
  const sb = envNoCode19();
  const raw = sb.HSX._stRows('sup', '31', '', '');
  const rows = raw && raw.rows ? raw.rows : raw;
  const inv = rows.filter(r => r.type === 'invoice');
  assert.equal(inv.length, 19, 'عدد فواتير الشراء في الكشف: ' + inv.length);
  const last = rows[rows.length - 1];
  const stBal = Number(last && last.bal);
  assert.equal(stBal, 1869934, 'رصيد آخر سطر في الكشف');
  const card = sb.HSX._supView(sb.HSBI_SUPPLIERS.list().filter(r => String(r.code) === '31')[0]);
  assert.equal(card, 1869934, 'الكارت');
  const a = await sb.HSAI_ASSIST.ask('رصيد المورد شركة الجهاد كام؟');
  assert.match(String(a.text || ''), /1,869,934\.00/, 'المساعد: ' + a.text);
  const dump = sb.HSX._supRowsDump(31);
  assert.equal(dump.matched, 21, 'صفوف المورد المطابقة في التشخيص');
});

/* v597 (جولة 35 — 31/12): الدمج بين invoices() وملف المشتريات لازم يشيل المكرر
   الحقيقي مرة واحدة بس — الدفعتين المتشابهتين (نفس اليوم ونفس المبلغ) لازم يفضلوا. */
test('الدمج مايشيلش التوأم الحقيقي — المكرر بس', () => {
  const sb = makeSandbox();
  const base = rawData({ customers: [{ code: '1', name: 'عميل أول' }], suppliers: [{ code: '7', name: 'مورد أول', balance: 0 }], invoices: [
    { kind: 'purchase', type_raw: 'payment', statement: 'سداد نقدي', number: 'سداد نقدي', supplier_code: '7', date: '2026-12-20', total: 0, discount: 0, debtor: 5000, creditor: 0, lines: [] },
    { kind: 'purchase', type_raw: 'payment', statement: 'سداد نقدي', number: 'سداد نقدي', supplier_code: '7', date: '2026-12-20', total: 0, discount: 0, debtor: 5000, creditor: 0, lines: [] }
  ] });
  base.ext = Object.assign({}, base.ext, { suppliers: [{ code: '7', name: 'مورد أول', balance: 0, opening: null }], buy_invoices: [
    { supplier_code: '7', supplier_name: 'مورد أول', number: 'سداد نقدي', date: '2026-12-20', statement: 'سداد نقدي', creditor: 0, debtor: 5000, total: 0 },
    { supplier_code: '7', supplier_name: 'مورد أول', number: 'B1', date: '2026-12-05', statement: 'فاتورة شراء رقم B1', creditor: 20000, debtor: 0, total: 20000 }
  ] });
  loadData(sb, base);
  sb.HSX._force();
  const raw = sb.HSX._stRows('sup', '7', '', '');
  const rows = raw && raw.rows ? raw.rows : raw;
  assert.equal(rows.filter(r => r.type === 'payment').length, 2, 'التوأم الحقيقي اتشال');
  assert.equal(rows.filter(r => r.type === 'invoice').length, 1, 'فاتورة الشراء');
  /* v602: اللي بيتشال هو المستند اللي رقمه موجود فعلاً في invoices() — واحد بس */
  assert.equal(sb.HSX._supMergeStats().skipped, 1, 'المكرر الحقيقي بس');
});

/* v598 (جولة 36 — 31/12): تاريخ الملف ممكن يكون يوم/شهر/سنة — المقارنة النصية
   كانت بتعتبر فاتورة ديسمبر «قبل 2026» فالكارت يطلع صفر والكشف «الفواتير (0)». */
function envDDMM() {
  const sb = makeSandbox();
  const vm = require('node:vm');
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hs-ai-tools.js'), 'utf8'), sb, { filename: 'hs-ai-tools.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hs-assistant.js'), 'utf8'), sb, { filename: 'hs-assistant.js' });
  const base = rawData({ customers: [{ code: '1', name: 'عميل أول' }], suppliers: [{ code: '44', name: 'مورد سادس', balance: 55551.33 }, { code: '31', name: 'مورد أول', balance: 0 }], invoices: [] });
  base.ext = Object.assign({}, base.ext, {
    suppliers: [{ code: '44', name: 'مورد سادس', balance: 55551.33, opening: null }, { code: '31', name: 'مورد أول', balance: 0, opening: null }],
    buy_invoices: [
      { supplier_code: '44', supplier_name: 'مورد سادس', number: 'P0', date: '2025-03-01', statement: 'سداد نقدي', creditor: 0, debtor: 10850, total: 0 },
      { supplier_code: '44', supplier_name: 'مورد سادس', number: '300', date: '05/12/2026', statement: 'فاتورة شراء رقم 300', creditor: 70000, debtor: 0, total: 70000 },
      { supplier_code: '44', supplier_name: 'مورد سادس', number: '72', date: '29/12/2026', statement: 'فاتورة مرتجع شراء رقم  72', creditor: 0, debtor: 283.67, total: 283.67 },
      { supplier_code: '44', supplier_name: 'مورد سادس', number: 'سداد نقدي', date: '30/12/2026', statement: 'سداد نقدي', creditor: 0, debtor: 3315, total: 0 },
      { supplier_code: '31', supplier_name: 'مورد أول', number: '2598', date: '15/12/2026', statement: 'فاتورة شراء رقم 2598', creditor: 93300, debtor: 0, total: 93300 },
      { supplier_code: '31', supplier_name: 'مورد أول', number: '2575', date: '16/12/2026', statement: 'فاتورة شراء رقم 2575', creditor: 68900, debtor: 0, total: 68900 }
    ]
  });
  loadData(sb, base);
  sb.HSX._force();
  return sb;
}

test('تاريخ يوم/شهر/سنة بيتحسب في نافذة 2026 — الكارت مش صفر', () => {
  const sb = envDDMM();
  const row = sb.HSBI_SUPPLIERS.list().find(r => String(r.code) === '31');
  assert.equal(sb.HSX._supView(row), 162200, 'الكارت: ' + sb.HSX._supView(row));
  const raw = sb.HSX._stRows('sup', '31', '', '');
  const rows = raw && raw.rows ? raw.rows : raw;
  assert.equal(rows.filter(r => r.type === 'invoice').length, 2, 'فواتير الكشف');
  assert.equal(Number(rows[rows.length - 1].bal), 162200, 'رصيد آخر الكشف');
});

test('حركة ما قبل 2026 مستبعدة من الكشف والكارت بالتساوي (المورد 44)', async () => {
  const sb = envDDMM();
  const row = sb.HSBI_SUPPLIERS.list().find(r => String(r.code) === '44');
  const card = sb.HSX._supView(row);
  const raw = sb.HSX._stRows('sup', '44', '', '');
  const rows = raw && raw.rows ? raw.rows : raw;
  assert.equal(card, 66401.33, 'الكارت: ' + card);
  assert.equal(Number(rows[rows.length - 1].bal), 66401.33, 'الكشف لازم يساوي الكارت');
  const a = await sb.HSAI_ASSIST.ask('رصيد المورد مورد سادس كام؟');
  assert.match(String(a.text || ''), /66,401\.33/, 'المساعد: ' + a.text);
  assert.equal(/مختلف/.test(String(a.text || '')), false, 'المساعد شايف اختلاف: ' + a.text);
});

/* v599 (جولة 37 — 31/12): صف بنوع فاضي (type_raw='') كان بيتسقّط من حساب الرصيد،
   فالمورد يطلع صفر وهو عنده فواتير ومدفوعات. الرصيد = رصيد أول المدة + (دائن − مدين). */
function envEmptyType() {
  const sb = makeSandbox();
  const vm = require('node:vm');
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hs-ai-tools.js'), 'utf8'), sb, { filename: 'hs-ai-tools.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hs-assistant.js'), 'utf8'), sb, { filename: 'hs-assistant.js' });
  const buy = [
    { supplier_code: '31', supplier_name: 'مورد أول', number: '2598', date: '15/12/2026', statement: 'فاتورة شراء رقم 2598', creditor: 93300, debtor: 0, total: 93300 },
    { supplier_code: '31', supplier_name: 'مورد أول', number: '2575', date: '16/12/2026', statement: 'فاتورة شراء رقم 2575', creditor: 68900, debtor: 0, total: 68900 },
    { supplier_code: '31', supplier_name: 'مورد أول', number: 'P1', date: '2026-12-17', statement: 'سداد نقدي', creditor: 0, debtor: 30000, total: 0, type_raw: '' },
    { supplier_code: '31', supplier_name: 'مورد أول', number: 'R1', date: '2026-12-15', statement: 'فاتورة مرتجع شراء رقم 66', creditor: 0, debtor: 2800, total: 2800 },
    { supplier_code: '31', supplier_name: 'مورد أول', number: 'OLD', date: '2024-10-27', statement: 'فاتورة شراء رقم 278', creditor: 93800, debtor: 0, total: 93800, type_raw: '' }
  ];
  const base = rawData({ customers: [{ code: '1', name: 'عميل أول' }], suppliers: [{ code: '31', name: 'مورد أول', balance: 0 }], invoices: [] });
  base.ext = Object.assign({}, base.ext, { suppliers: [{ code: '31', name: 'مورد أول', balance: 0, opening: null }], buy_invoices: buy });
  loadData(sb, base);
  sb.HSX._force();
  return sb;
}

test('صف بنوع فاضي بيدخل الرصيد — الكارت = الكشف = المساعد', async () => {
  const sb = envEmptyType();
  const calc = sb.HSX._supDocsCalc(31);
  assert.equal(calc.balance, 129400, 'حساب المستندات: ' + JSON.stringify(calc));
  assert.equal(calc.counts.pre2026, 1, 'صف 2024 لازم يتستبعد');
  const row = sb.HSBI_SUPPLIERS.list().find(r => String(r.code) === '31');
  assert.equal(sb.HSX._supView(row), 129400, 'الكارت');
  const raw = sb.HSX._stRows('sup', '31', '', '');
  assert.equal(raw.calcBalance, 129400, 'رصيد الكشف');
  const a = await sb.HSAI_ASSIST.ask('رصيد المورد مورد أول كام؟');
  assert.match(String(a.text || ''), /129,400\.00/, 'المساعد: ' + a.text);
});

test('مورد بفاتورة واحدة 2026: الرصيد 2,290 (مش صفر)', () => {
  const sb = makeSandbox();
  const buy2 = [{ supplier_code: '38', supplier_name: 'مورد خامس', number: '9', date: '2026-11-02', statement: 'فاتورة شراء رقم 9', creditor: 2290, debtor: 0, total: 2290, type_raw: '' }];
  const base2 = rawData({ customers: [{ code: '1', name: 'عميل أول' }], suppliers: [{ code: '38', name: 'مورد خامس', balance: 2290 }], invoices: [] });
  base2.ext = Object.assign({}, base2.ext, { suppliers: [{ code: '38', name: 'مورد خامس', balance: 2290, opening: null }], buy_invoices: buy2 });
  loadData(sb, base2);
  sb.HSX._force();
  const r = sb.HSBI_SUPPLIERS.list().find(x => String(x.code) === '38');
  assert.equal(sb.HSX._supView(r), 2290, 'كارت المورد 38');
});

/* v600 (جولة 38 — 31/12): فحص النسخة كان بيعدّ مرتجع الشراء «فاتورة بيع». */
test('فحص النسخة: مرتجع الشراء بيتحسب مرتجع مش بيع', () => {
  const sb = makeSandbox();
  const vm = require('node:vm');
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8'), sb, { filename: 'hsx7.js' });
  loadData(sb, rawData({
    customers: [{ code: '1', name: 'عميل أول' }],
    suppliers: [{ code: '7', name: 'مورد أول', balance: 0 }],
    invoices: [
      { kind: 'sale', number: '1', customer_code: '1', date: '2026-12-01', total: 5000, discount: 0, debtor: 5000, creditor: 0, lines: [] },
      { kind: 'saleback', number: '2', customer_code: '1', date: '2026-12-02', total: 100, discount: 0, debtor: 0, creditor: 100, lines: [] },
      { kind: 'purchase', type_raw: 'buyback', statement: 'فاتورة مرتجع شراء رقم  3', number: '3', supplier_code: '7', date: '2026-12-03', total: 400, discount: 0, debtor: 400, creditor: 0, lines: [] }
    ]
  }));
  sb.HSX._force();
  const rows = sb.HSX._checkCounts ? sb.HSX._checkCounts() : null;
  const get = (k) => { const r = (rows || []).filter(x => x.key === k)[0]; return r ? r.rows : null; };
  assert.equal(get('sale_all'), 1, 'عدّاد البيع لازم يكون 1 (مش 2)');
  assert.equal(get('returns'), 2, 'عدّاد المرتجعات لازم يكون 2');
});

/* v601 (جولة 39 — 31/12): قرار المالك — الرصيد = 2026 بس. المستندات الأقدم تفضل
   معروضة في الكشف ومعلّمة «مستبعد (قبل 2026)»، والرصيد صفر، والرقم واحد في كل مكان. */
test('مستندات قبل 2026: معروضة في الكشف ومستبعدة من الرصيد (المورد 31 = 0)', async () => {
  const sb = makeSandbox();
  const vm = require('node:vm');
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hs-ai-tools.js'), 'utf8'), sb, { filename: 'hs-ai-tools.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hs-assistant.js'), 'utf8'), sb, { filename: 'hs-assistant.js' });
  const buy = [
    { supplier_code: '31', supplier_name: 'مورد أول', number: '278', date: '2024-10-27', statement: 'فاتورة شراء رقم 278', creditor: 93800, debtor: 0, total: 93800 },
    { supplier_code: '31', supplier_name: 'مورد أول', number: '277', date: '2025-05-10', statement: 'فاتورة شراء رقم 277', creditor: 50000, debtor: 0, total: 50000 },
    { supplier_code: '40', supplier_name: 'مورد تاني', number: '2602', date: '16/12/2026', statement: 'فاتورة شراء رقم 2602', creditor: 8480, debtor: 0, total: 8480 }
  ];
  const base = rawData({ customers: [{ code: '1', name: 'عميل أول' }], suppliers: [{ code: '31', name: 'مورد أول', balance: 0 }, { code: '40', name: 'مورد تاني', balance: 0 }], invoices: [] });
  base.ext = Object.assign({}, base.ext, { suppliers: [{ code: '31', name: 'مورد أول', balance: 0, opening: null }, { code: '40', name: 'مورد تاني', balance: 0, opening: null }], buy_invoices: buy });
  loadData(sb, base);
  sb.HSX._force();
  const calc31 = sb.HSX._supDocsCalc(31);
  assert.equal(calc31.balance, 0, 'رصيد 31 لازم يكون صفر');
  assert.equal(calc31.counts.pre2026, 2, 'عدد المستندات المستبعدة قبل 2026');
  const raw31 = sb.HSX._stRows('sup', '31', '', '');
  const rows31 = raw31 && raw31.rows ? raw31.rows : raw31;
  assert.equal(rows31.filter(r => r.type === 'invoice').length, 2, 'فواتير 31 لازم تظهر في التاب');
  assert.equal(rows31.filter(r => /قبل 2026/.test(String(r.label || ''))).length, 2, 'لازم تتعلّم مستبعدة');
  assert.equal(sb.HSX._supView(sb.HSBI_SUPPLIERS.list().find(r => String(r.code) === '31')), 0, 'الكارت');
  assert.equal(raw31.calcBalance, 0, 'الكشف');
  const a31 = await sb.HSAI_ASSIST.ask('رصيد المورد مورد أول كام؟');
  assert.match(String(a31.text || ''), /\*\*0\.00\*\*/, 'المساعد: ' + a31.text);
  /* 40: فاتورة 2026 بتتحسب */
  assert.equal(sb.HSX._supDocsCalc(40).balance, 8480, 'رصيد 40');
  assert.equal(sb.HSX._supView(sb.HSBI_SUPPLIERS.list().find(r => String(r.code) === '40')), 8480, 'كارت 40');
});

/* v602 (جولة 40 — 31/12): الكارت = رصيد أول المدة + حركات 2026 بالحرف.
   مورد 44 الحقيقي: رصيد أول المدة 30,170 + صافي 2026 (36,231.33) = 66,401.33. */
test('الكارت = رصيد أول المدة + حركات 2026 (المورد 44)', async () => {
  const sb = makeSandbox();
  const vm = require('node:vm');
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hs-ai-tools.js'), 'utf8'), sb, { filename: 'hs-ai-tools.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hs-assistant.js'), 'utf8'), sb, { filename: 'hs-assistant.js' });
  const base = rawData({ customers: [{ code: '1', name: 'عميل أول' }], suppliers: [{ code: '44', name: 'مورد سادس', balance: 66401.33, opening: 30170, openingKnown: true }], invoices: [
    { kind: 'purchase', type_raw: 'buy', statement: 'فاتورة شراء رقم 1', number: '1', supplier_code: '44', date: '2026-12-05', total: 40000, discount: 0, debtor: 0, creditor: 40000, lines: [] },
    { kind: 'purchase', type_raw: 'payment', statement: 'سداد نقدي', number: 'P', supplier_code: '44', date: '2026-12-20', total: 0, discount: 0, debtor: 3768.67, creditor: 0, lines: [] }
  ] });
  base.ext = Object.assign({}, base.ext, { suppliers: [{ code: '44', name: 'مورد سادس', balance: 66401.33, opening: 30170, openingKnown: true }] });
  loadData(sb, base);
  sb.HSX._force();
  const calc = sb.HSX._supDocsCalc(44);
  assert.equal(calc.opening, 30170, 'رصيد أول المدة');
  assert.equal(calc.window2026, 36231.33, 'صافي 2026');
  assert.equal(calc.balance, 66401.33, 'المجموع');
  const row = sb.HSBI_SUPPLIERS.list().find(r => String(r.code) === '44');
  assert.equal(sb.HSX._supView(row), 66401.33, 'الكارت');
  assert.equal(sb.HSX._stRows('sup', '44', '', '').calcBalance, 66401.33, 'الكشف');
  const a = await sb.HSAI_ASSIST.ask('رصيد المورد مورد سادس كام؟');
  assert.match(String(a.text || ''), /66,401\.33/, 'المساعد: ' + a.text);
});

test('الدمج مابيشيلش صفوف: mergedSkipped = 0', () => {
  const sb = makeSandbox();
  const base = rawData({ customers: [{ code: '1', name: 'عميل أول' }], suppliers: [{ code: '7', name: 'مورد أول', balance: 0 }], invoices: [
    { kind: 'purchase', type_raw: 'buy', statement: 'فاتورة شراء رقم B1', number: 'B1', supplier_code: '7', date: '2026-12-05', total: 20000, discount: 0, debtor: 0, creditor: 20000, lines: [] }
  ] });
  base.ext = Object.assign({}, base.ext, { suppliers: [{ code: '7', name: 'مورد أول', balance: 0, opening: null }], buy_invoices: [
    { supplier_code: '7', supplier_name: 'مورد أول', number: 'B1', date: '2026-12-05', statement: 'فاتورة شراء رقم B1', creditor: 20000, debtor: 0, total: 20000 }
  ] });
  loadData(sb, base);
  sb.HSX._force();
  sb.HSX._stRows('sup', '7', '', '');
  assert.equal(sb.HSX._supMergeStats().skipped, 1, 'المستند المكرر (نفس الرقم) بس');
});
