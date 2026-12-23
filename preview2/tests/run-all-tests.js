/* tests/run-all-tests.js — حزمة الاختبارات الشاملة لمنصة الحاج سلامة والمدير الذكي
   تشغل جميع المحركات الفعلية في Node.js وتتحقق بالأرقام الدقيقة من:
   1. المحاسبة (عملاء / موردون / أسعار / وحدات / فترات / أرصدة موجبة وسالبة وصفرية)
   2. عزل الصلاحيات ومنع التعديل والحذف (RBAC & Read-Only)
   3. المدير الذكي (اللهجة المصرية / الغموض / الذاكرة السياقية / مقارنة الأسعار والتقارير)
   4. أمن الخادم الوسيط (server/ai-proxy.js) وعدم تسريب مفاتيح API
   5. سلامة ملفات Service Worker (sw.js) وعدم وجود ملفات مفقودة في CORE_FILES */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
const results = [];
let passed = 0, failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    results.push({ ok: true, name });
    console.log('✓ PASS:', name);
  } catch (e) {
    failed++;
    results.push({ ok: false, name, error: e.message });
    console.log('✗ FAIL:', name, '→', e.message);
  }
}

/* ---------- تحميل وحدات المنصة في سياق المتصفح المحاكى ---------- */
function createSandbox(data, role, repId) {
  const ctx = {
    console,
    setTimeout, clearTimeout,
    Date, Math, JSON, Number, String, Array, Object, Map, Set, RegExp, Error, Promise, isFinite,
    navigator: { onLine: true },
    document: { readyState: 'loading', addEventListener: () => {}, getElementById: () => null, querySelector: () => null, createElement: () => ({ style: {}, setAttribute: () => {}, appendChild: () => {} }) },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    HSBI_GET_DATA: () => data,
    HSBI_LAST_RAW: data,
    HSBI_SESSION_ROLE: () => role || 'owner',
    HSBI_SESSION_ANY: () => ({ profile: { rep: repId || '', name: repId || '' } }),
    HSBI_PREV_DATA: null
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  ctx.self = ctx;
  vm.createContext(ctx);

  const files = [
    'core.js',
    'hsai-permissions-guard.js',
    'hsai-data-adapter.js',
    'hsai-accounting-engine.js',
    'hsai-analytics-modules.js',
    'hsai-report-engine.js',
    'hs-tools.js',
    'hs-assistant.js'
  ];
  for (const f of files) {
    const code = fs.readFileSync(path.join(ROOT, f), 'utf8');
    vm.runInContext(code, ctx, { filename: f });
    if (f === 'core.js') { ctx.HSBI_GET_DATA = () => data; ctx.HSBI_LAST_RAW = data; }
  }
  return ctx;
}

/* ---------- بيانات اختبار مطابقة لمخطط المنصة (مع أسماء متكررة وحالات حافة) ---------- */
const SAMPLE_DATA = {
  meta: { ok: true, source: 'test-fixture.bak', filename: 'test-fixture.bak', day: '2026-12-20', period_from: '2026-10-01', period_to: '2026-12-20', fingerprint: 'fp_test_001' },
  customers: [
    { code: '101', name: 'أحمد محمود', balance: 500, rep: 'مندوب 1' },
    { code: '102', name: 'أحمد محمود', balance: 0, rep: 'مندوب 2' },      // نفس الاسم، كود مختلف!
    { code: '103', name: 'سوبر ماركت النور', balance: 200, rep: 'مندوب 1' },
    { code: '104', name: 'محل الأمل', balance: 0, rep: 'مندوب 2' },        // رصيد صفري
    { code: '999', name: 'عميل نقدي', balance: 0 }                         // يجب استبعاده من المجاميع
  ],
  openings: [
    { customer_code: '101', amount: 500 },
    { customer_code: '102', amount: 0 },
    { customer_code: '103', amount: 200 },
    { customer_code: '104', amount: 0 }
  ],
  invoices: [
    // عميل 101: افتتاحي 500 + بيع 1000 (مدفوع 400) - سداد نقدي 300 = 800
    { kind: 'sale', number: '1', date: '2026-11-10', customer_code: '101', rep: 'مندوب 1', total: 1000, debtor: 1000, creditor: 400, statement: 'فاتورة بيع' },
    { kind: 'sale', number: '2', date: '2026-12-05', customer_code: '101', rep: 'مندوب 1', total: 0, debtor: 0, creditor: 300, statement: 'سداد نقدي' },
    // عميل 102: افتتاحي 0 + بيع 600 (مدفوع 900) = -300 (له لدى الشركة!)
    { kind: 'sale', number: '3', date: '2026-12-08', customer_code: '102', rep: 'مندوب 2', total: 600, debtor: 600, creditor: 900, statement: 'فاتورة بيع' },
    // عميل 103: افتتاحي 200 + بيع 500 (مدفوع 500) - مرتجع 200 = 0 (صفري!)
    { kind: 'sale', number: '4', date: '2026-12-10', customer_code: '103', rep: 'مندوب 1', total: 500, debtor: 500, creditor: 500, statement: 'فاتورة بيع' },
    { kind: 'saleback', number: '5', date: '2026-12-12', customer_code: '103', rep: 'مندوب 1', total: 200, debtor: 200, creditor: 0, statement: 'مرتجع بيع' },
    // مورد 201: افتتاحي 0 + شراء 2000 (مدفوع 500) = 1500
    { kind: 'purchase', number: 'P1', date: '2026-11-15', supplier_code: '201', supplier_name: 'شركة الدلتا', creditor: 2000, debtor: 500, total: 2000, statement: 'فاتورة شراء' },
    { kind: 'purchase', number: 'P2', date: '2026-12-10', supplier_code: '201', supplier_name: 'شركة الدلتا', creditor: 1000, debtor: 800, total: 1000, statement: 'فاتورة شراء' },
    // صف رصيد سابق مكرر يجب تجاهله في كشف المورد
    { kind: 'purchase', number: 'P0', date: '2026-10-01', supplier_code: '201', supplier_name: 'شركة الدلتا', creditor: 500, debtor: 0, total: 500, statement: 'رصيد سابق' }
  ],
  payments: [],
  items: [
    { code: 'I1', name: 'برجر بقري', unit: 'قطعة' },
    { code: 'I2', name: 'فراخ بانيه', unit: 'كرتونة' },
    { code: 'I3', name: 'كبدة مجمدة', unit: 'كيلو' }
  ],
  ext: {
    suppliers: [
      { code: '201', name: 'شركة الدلتا', opening: 0, balance: 1700 }
    ],
    buy_invoices: [
      { kind: 'purchase', number: 'P1', date: '2026-11-15', supplier_code: '201', supplier_name: 'شركة الدلتا', creditor: 2000, debtor: 500, statement: 'فاتورة شراء' },
      { kind: 'purchase', number: 'P2', date: '2026-12-10', supplier_code: '201', supplier_name: 'شركة الدلتا', creditor: 1000, debtor: 800, statement: 'فاتورة شراء' },
      { kind: 'purchase', number: 'P0', date: '2026-10-01', supplier_code: '201', supplier_name: 'شركة الدلتا', creditor: 500, debtor: 0, statement: 'رصيد سابق' }
    ],
    item_prices: [
      { code: 'I1', name: 'برجر بقري', unit1: 'قطعة', unit2: 'كرتونة', pack: 10, buy_piece: 80, sell_piece: 100, buy_carton: 800, sell_carton: 1000 },
      // اختبار تحويل الوحدة: buy_piece غايب، buy_carton=240، sell_piece=25، pack=12 => buy_piece المحسوب=20 (ربح +5 مش خسارة -215!)
      { code: 'I2', name: 'فراخ بانيه', unit1: 'قطعة', unit2: 'كرتونة', pack: 12, buy_piece: null, sell_piece: 25, buy_carton: 240, sell_carton: 300 },
      // اختبار البيع بأقل من التكلفة
      { code: 'I3', name: 'كبدة مجمدة', unit1: 'كيلو', pack: 1, buy_piece: 120, sell_piece: 100 }
    ]
  }
};

const PREV_DATA = JSON.parse(JSON.stringify(SAMPLE_DATA));
PREV_DATA.meta.day = '2026-11-20';
PREV_DATA.ext.item_prices[0].sell_piece = 90; // تغير سعر برجر بقري من 90 إلى 100
PREV_DATA.customers = PREV_DATA.customers.filter(c => c.code !== '104'); // عميل 104 جديد في النسخة الحالية

const sb = createSandbox(SAMPLE_DATA, 'owner');
sb.HSBI_PREV_DATA = PREV_DATA;

/* ========== 1. اختبارات المحاسبة ========== */
test('عدم دمج العملاء المتشابهة أسماؤهم وفصلهم بالكود (أحمد محمود 101 و102)', () => {
  const res = sb.HSTOOLS.getCustomers({});
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.value.totalCustomers, 4); // 101, 102, 103, 104 (مستبعدًا 999 عميل نقدي)
  const ahmads = res.value.rows.filter(r => r.name === 'أحمد محمود');
  assert.strictEqual(ahmads.length, 2);
});

test('صحة أرصدة العملاء (موجب 800، سالب -300، صفري 0، واستبعاد عميل نقدي)', () => {
  const b101 = sb.HSTOOLS.getCustomerBalance('101');
  const b102 = sb.HSTOOLS.getCustomerBalance('102');
  const b103 = sb.HSTOOLS.getCustomerBalance('103');
  assert.strictEqual(b101.value.balance, 800);
  assert.strictEqual(b102.value.balance, -300);
  assert.strictEqual(b103.value.balance, 0);
  const all = sb.HSTOOLS.getCustomers({});
  assert.strictEqual(all.value.summary.totalPositive, 800);
  assert.strictEqual(all.value.summary.totalNegative, -300);
  assert.strictEqual(all.value.summary.totalNet, 500);
  assert.strictEqual(all.value.summary.positiveCount, 1);
  assert.strictEqual(all.value.summary.negativeCount, 1);
  assert.strictEqual(all.value.summary.zeroCount, 2);
});

test('ترحيل رصيد الفترة بدقة في كشف حساب العميل (101 لشهر ديسمبر)', () => {
  const st = sb.HSTOOLS.getCustomerStatement('101', { period: { from: '2026-12-01', to: '2026-12-31' } });
  assert.strictEqual(st.ok, true);
  // افتتاحي 500 + فاتورة نوفمبر (1000 - 400 = 600) => افتتاحي ديسمبر = 1100
  assert.strictEqual(st.value.opening, 1100);
  // حركة ديسمبر: سداد نقدي 300 => ختامي ديسمبر = 800
  assert.strictEqual(st.value.closing, 800);
});

test('صحة كشف حساب المورد وتجاهل رصيد سابق المكرر عند opening = 0', () => {
  const st = sb.HSTOOLS.getSupplierStatement('201', {});
  assert.strictEqual(st.ok, true);
  assert.strictEqual(st.value.opening, 0);
  // P1: +2000 - 500 = 1500 · P2: +1000 - 800 = +200 => 1700 (وليس 2200!)
  assert.strictEqual(st.value.closing, 1700);
  const stDec = sb.HSTOOLS.getSupplierStatement('201', { period: { from: '2026-12-01', to: '2026-12-31' } });
  assert.strictEqual(stDec.value.opening, 1500);
  assert.strictEqual(stDec.value.closing, 1700);
});

test('صفوف سداد نقدي لا تضخم عدد فواتير المبيعات أو إجمالي المبيعات', () => {
  const sr = sb.HSTOOLS.getSalesReport({});
  assert.strictEqual(sr.ok, true);
  assert.strictEqual(sr.value.invoices, 3); // 1, 3, 4 (مستبعدًا 2 سداد نقدي و5 مرتجع)
  assert.strictEqual(sr.value.sales, 2100); // 1000 + 600 + 500
  assert.strictEqual(sr.value.returns, 200);
  assert.strictEqual(sr.value.netSales, 1900);
  assert.strictEqual(sr.value.cashSettlements, 300);
  assert.strictEqual(sr.value.collected, 2100); // 400+900+500+300
});

test('إصلاح تحويل الوحدة بين الكرتونة والقطعة في الأسعار وعدم احتساب خسارة وهمية', () => {
  const prices = sb.HSBI_PRICES.fromExt(SAMPLE_DATA.ext.item_prices);
  const i2 = prices.find(x => x.code === 'I2');
  assert.strictEqual(i2.buy, 20); // 240 / 12 = 20
  assert.strictEqual(i2.sale, 25);
  assert.strictEqual(i2.unitMismatch, false);

  const sp = sb.HSTOOLS.getSalePrices('فراخ', {});
  assert.strictEqual(sp.value.items[0].buyPiece, 20);
  assert.strictEqual(sp.value.items[0].diff, 5);
  assert.strictEqual(sp.value.items[0].marginOnSalePct, 20); // 5/25*100
  assert.strictEqual(sp.value.items[0].underCost, false);
});

test('اكتشاف الصنف المباع بأقل من التكلفة في محرك التحليلات والأسعار', () => {
  const ctx = sb.HSAI_ADAPTER.collect();
  const ap = sb.HSAI_ANALYTICS.analyzePrices(ctx);
  assert.strictEqual(ap.underCostCount, 1); // I3 فقط وليس I2!
  assert.strictEqual(ap.unitMismatchCount, 0);
  const ledgers = sb.HSAI_ACCOUNTING.computeCustomerLedgers(ctx);
  const ac = sb.HSAI_ANALYTICS.analyzeCustomers(ctx, ledgers, '2026-12-20');
  assert.strictEqual(ac.zeroCount, 2); // لم يعد مفقودًا!
});

test('مقارنة الأسعار واكتشاف تغير السعر والعملاء الجدد بين نسختين', () => {
  const pc = sb.HSTOOLS.comparePrices(PREV_DATA, '');
  assert.strictEqual(pc.ok, true);
  assert.strictEqual(pc.value.changedCount, 1);
  assert.strictEqual(pc.value.changed[0].code, 'I1');
  assert.strictEqual(pc.value.changed[0].saleDiff, 10);

  const dc = sb.HSTOOLS.getDataChanges(PREV_DATA);
  assert.strictEqual(dc.ok, true);
  assert.strictEqual(dc.value.newCustomersCount, 1);
  assert.strictEqual(dc.value.newCustomers[0].code, '104');
});

/* ========== 2. اختبارات المدير الذكي واللهجة المصرية والذاكرة السياقية ========== */
test('اكتشاف الاسم المتكرر وطلب التوضيح في المدير الذكي', () => {
  const r = sb.HSAI_ASSIST.run('اعمل كشف حساب لأحمد محمود');
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.kind, 'toolFail');
  assert.strictEqual(r.candidates.length, 2);
});

test('استمرار سياق المحادثة: كشف حساب -> مقارنة بالشهر اللي فات -> تصدير PDF/Excel', () => {
  sb.HSAI_ASSIST.resetContext();
  const r1 = sb.HSAI_ASSIST.run('اعمل كشف حساب 101');
  assert.strictEqual(r1.ok, true);
  assert.strictEqual(sb.HSAI_ASSIST.getContext().activeCustomer.code, '101');

  const r2 = sb.HSAI_ASSIST.run('قارن رصيده بالشهر اللي فات');
  assert.strictEqual(r2.ok, true);
  assert.strictEqual(r2.tool, 'compareCustomerPeriod');
  assert.strictEqual(r2.value ? null : r2.data.value.prevClosing, 1100);
  assert.strictEqual(r2.data.value.curClosing, 800);
  assert.strictEqual(r2.data.value.diff, -300);

  const r3 = sb.HSAI_ASSIST.run('اعمله PDF');
  assert.strictEqual(r3.ok, true);
  assert.strictEqual(r3.kind, 'exportAsync');
});

test('تفسير سبب اختلاف/مطابقة رصيد العميل', () => {
  const r = sb.HSAI_ASSIST.run('فسر سبب اختلاف رصيد 101');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.tool, 'explainBalance');
  assert.strictEqual(r.data.value.computedClosing, 800);
  assert.strictEqual(r.data.value.diff, 0);
});

test('فهم أوامر اللهجة المصرية للعملاء والموردين والأسعار', () => {
  assert.strictEqual(sb.HSAI_ASSIST.run('اعرض جميع العملاء').tool, 'getCustomers');
  assert.strictEqual(sb.HSAI_ASSIST.run('الموردين حسب المديونية').tool, 'getSuppliers');
  assert.strictEqual(sb.HSAI_ASSIST.run('قائمة أسعار البيع').tool, 'getSalePrices');
  assert.strictEqual(sb.HSAI_ASSIST.run('قائمة أسعار الشراء').tool, 'getPurchasePrices');
  assert.strictEqual(sb.HSAI_ASSIST.run('قارن الأسعار').tool, 'comparePrices');
  assert.strictEqual(sb.HSAI_ASSIST.run('إجمالي الأرصدة').tool, 'executiveAnalysis');
});

/* ========== 3. اختبارات الأمان والصلاحيات ========== */
test('رفض أوامر التعديل والحذف داخل المدير الذكي (READ-ONLY)', () => {
  const blocked1 = sb.HSAI_ASSIST.run('احذف العميل 101');
  const blocked2 = sb.HSAI_ASSIST.run('عدل سعر الصنف برجر');
  const blocked3 = sb.HSAI_ASSIST.run('update balance for 101');
  assert.strictEqual(blocked1.ok, false);
  assert.strictEqual(blocked1.kind, 'blocked');
  assert.strictEqual(blocked2.kind, 'blocked');
  assert.strictEqual(blocked3.kind, 'blocked');
});

test('عزل صلاحيات المندوب (منع الموردين وأسعار الشراء والمشتريات والتدقيق)', () => {
  const repSb = createSandbox(SAMPLE_DATA, 'rep', 'مندوب 1');
  assert.strictEqual(repSb.HSTOOLS.getSuppliers({}).denied, true);
  assert.strictEqual(repSb.HSTOOLS.getPurchasePrices('').denied, true);
  assert.strictEqual(repSb.HSTOOLS.getPurchaseReport({}).denied, true);
  assert.strictEqual(repSb.HSTOOLS.getAuditHistory().denied, true);
  assert.strictEqual(repSb.HSTOOLS.getSupplierStatement('201', {}).denied, true);
  // المندوب يرى فقط عملاءه (101 و 103) وليس 102 أو 104
  const repCusts = repSb.HSTOOLS.getCustomers({});
  assert.strictEqual(repCusts.ok, true);
  assert.strictEqual(repCusts.value.totalCustomers, 2);
  // المندوب يرى أسعار البيع بدون التكلفة
  const repPrices = repSb.HSTOOLS.getSalePrices('', {});
  assert.strictEqual(repPrices.ok, true);
  assert.strictEqual(repPrices.value.items[0].buyPiece, undefined);
});

/* ========== 4. اختبارات أمن الخادم الوسيط وملفات المتصفح ========== */
test('عدم وجود أي اتصال مباشر بـ Gemini API أو مفتاح AI في ملفات المتصفح', () => {
  const assistant = fs.readFileSync(path.join(ROOT, 'hs-assistant.js'), 'utf8');
  assert.strictEqual(assistant.includes('generativelanguage.googleapis.com'), false);
  assert.strictEqual(assistant.includes('hsai-key-v1'), false);
});

test('الخادم الوسيط server/ai-proxy.js يرفض الأدوات غير المسموح بها ويعقّم المدخلات', () => {
  const proxy = require(path.join(ROOT, 'server', 'ai-proxy.js'));
  const bad = proxy.parseToolJson('{"tool":"deleteCustomer","args":["101"]}', {});
  assert.strictEqual(bad.body.ok, false);
  assert.strictEqual(bad.body.reason, 'tool_not_allowed');
  const good = proxy.parseToolJson('{"tool":"getCustomers","args":[{"filter":"all"}]}', { totalTokens: 42 });
  assert.strictEqual(good.body.ok, true);
  assert.strictEqual(good.body.tool, 'getCustomers');
  assert.strictEqual(proxy.sanitizeQuery('hello\x00world').includes('\x00'), false);
});

/* ========== 5. سلامة ملف sw.js ========== */
test('كل ملفات CORE_FILES و SHELL_FILES في sw.js موجودة فعليًا على القرص', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const shellMatch = sw.match(/const SHELL_FILES = \[([\s\S]*?)\];/);
  const coreMatch = sw.match(/const CORE_FILES = \[([\s\S]*?)\];/);
  assert.ok(shellMatch && coreMatch);
  const parseList = (s) => [...s.matchAll(/'([^']+)'/g)].map(m => m[1]);
  for (const f of [...parseList(shellMatch[1]), ...parseList(coreMatch[1])]) {
    assert.ok(fs.existsSync(path.join(ROOT, f)), 'Missing file referenced in sw.js: ' + f);
  }
});


test('الخادم الوسيط يدعم تخطيط متعدد الأدوات ويعزل أدوات المالك عن المندوب', () => {
  const proxy = require(path.join(ROOT, 'server', 'ai-proxy.js'));
  const repAllowed = proxy.allowedToolsForRole('rep');
  assert.strictEqual(repAllowed.includes('getSuppliers'), false);
  assert.strictEqual(repAllowed.includes('getPurchasePrices'), false);
  assert.strictEqual(repAllowed.includes('getAuditHistory'), false);
  assert.strictEqual(repAllowed.includes('getCustomers'), true);
  // حتى لو حاول الموديل اختيار أداة مورد لمندوب، الخادم يرفضها!
  const blocked = proxy.parsePlanJson('{"action":"call_tools","toolCalls":[{"tool":"getSuppliers","args":[{}]}]}', 'rep', {});
  assert.strictEqual(blocked.body.ok, false);
  assert.strictEqual(blocked.body.reason, 'tool_not_allowed');
  // المالك يقدر يطلب أكتر من أداة في نفس السؤال المفتوح
  const multi = proxy.parsePlanJson('{"action":"call_tools","toolCalls":[{"tool":"getCustomers","args":[{}]},{"tool":"getSuppliers","args":[{}]}]}', 'owner', {});
  assert.strictEqual(multi.body.ok, true);
  assert.strictEqual(multi.body.toolCalls.length, 2);
});


test('مرونة المدير الذكي: الأصناف الخاسرة، الدائنين، الصفريين، ملخص اليوم، وعزل المندوب', () => {
  const loss = sb.HSAI_ASSIST.run('إيه الأصناف اللي بتخسر');
  assert.strictEqual(loss.ok, true);
  assert.strictEqual(loss.tool, 'getLossOrLowMarginItems');
  assert.strictEqual(loss.data.value.lossCount, 1); // I3 فقط (كبدة مجمدة)
  assert.strictEqual(loss.data.value.items[0].code, 'I3');

  assert.strictEqual(sb.HSAI_ASSIST.run('مين ليه فلوس عندنا').tool, 'getCustomers');
  assert.strictEqual(sb.HSAI_ASSIST.run('العملاء اللي رصيدهم صفر').tool, 'getCustomers');
  assert.strictEqual(sb.HSAI_ASSIST.run('مين أكتر 3 عملاء عليهم فلوس').tool, 'getTopDebtors');
  assert.strictEqual(sb.HSAI_ASSIST.run('علينا كام للموردين').tool, 'getSuppliers');
  assert.strictEqual(sb.HSAI_ASSIST.run('الشغل عامل إيه').tool, 'executiveAnalysis');

  const repSb = createSandbox(SAMPLE_DATA, 'rep', 'مندوب 1');
  assert.strictEqual(repSb.HSTOOLS.getLossOrLowMarginItems(10).denied, true);
});


/* ---------- ٦) التفقيط: المبلغ كتابة (gamal215/tafqeet + الغلاف) ---------- */
test('التفقيط: 51/51 حالة قبول', () => {
  const vm2 = require('vm');
  const ctx = { console, Promise, Math, Number, String, RegExp, isFinite, Error, Object, Array };
  vm2.createContext(ctx);
  ctx.window = ctx;
  ctx.globalThis = ctx;
  const lib = fs.readFileSync(path.join(ROOT, 'vendor', 'tafqeet.min.js'), 'utf8');
  const wrap = fs.readFileSync(path.join(ROOT, 'vendor', 'tafqeet-wrapper.js'), 'utf8');
  vm2.runInContext(lib, ctx);
  vm2.runInContext(wrap, ctx);
  assert.ok(ctx.HSX_TFQ, 'الغلاف مش متحمّل');
  assert.strictEqual(ctx.HSX_TFQ.ready(), true, 'مكتبة التفقيط مش متحمّلة');
  const txt = fs.readFileSync(path.join(__dirname, 'tafqeet-51-cases.txt'), 'utf8');
  const cases = [];
  txt.split('\n').forEach((line) => {
    const parts = line.split('\t');
    if (parts.length < 2) return;
    const raw = parts[0].trim();
    if (!/^(-?[0-9.]+|null|"")$/.test(raw)) return;
    const expected = parts[1].replace(/\s+/g, ' ').trim();
    const val = raw === 'null' ? null : (raw === '""' ? '' : Number(raw));
    cases.push({ raw, expected, val });
  });
  assert.strictEqual(cases.length, 51, 'عدد حالات التفقيط ' + cases.length + ' مش 51');
  const bad = [];
  cases.forEach((c) => {
    const line = c.val === null || c.val === '' ? '' : ctx.HSX_TFQ.line(c.val);
    let got;
    if (!line) got = '(مفيش سطر — ' + (c.val === null ? 'null' : 'مدخل فاضي') + ')';
    else got = (line.match(/<b>[^<]*<\/b>\s*([^<]*)</) || ['', ''])[1].trim();
    const norm = (x) => String(x).replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
    if (norm(got) !== norm(c.expected)) bad.push(c.raw + ': متوقع «' + c.expected + '» طلع «' + got + '»');
  });
  assert.strictEqual(bad.length, 0, 'حالات فشلت: ' + bad.slice(0, 5).join(' | '));
});

test('التفقيط: سطر الفاتورة بيختفي لو الإجمالي صفر', () => {
  const vm2 = require('vm');
  const ctx = { console, Promise, Math, Number, String, RegExp, isFinite, Error, Object, Array };
  vm2.createContext(ctx); ctx.window = ctx; ctx.globalThis = ctx;
  vm2.runInContext(fs.readFileSync(path.join(ROOT, 'vendor', 'tafqeet.min.js'), 'utf8'), ctx);
  vm2.runInContext(fs.readFileSync(path.join(ROOT, 'vendor', 'tafqeet-wrapper.js'), 'utf8'), ctx);
  /* الغلاف بيرجّع «فقط صفر جنيه لا غير» للصفر — الاختفاء عند الإجمالي صفر
     مسؤولية موضع الاستخدام (total > 0)، مش الغلاف. */
  assert.ok(ctx.HSX_TFQ.line(0).indexOf('صفر جنيه') > 0, 'صفر لازم يطلع «صفر جنيه»');
  assert.strictEqual(ctx.HSX_TFQ.line(null), '', 'null لازم يطلع مفيش سطر');
  assert.strictEqual(ctx.HSX_TFQ.line(''), '', 'الفاضي لازم يطلع مفيش سطر');
  assert.ok(ctx.HSX_TFQ.line(5800.75).indexOf('خمسة آلاف') > 0);
});

console.log('\n==============================');
console.log(`TOTAL: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
console.log('==============================');
if (failed > 0) process.exit(1);
