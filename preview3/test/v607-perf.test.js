/* v607 (جولة 44 — 31/12): فصل شل الدخول عن المحرك + تاب الفواتير قبل 2026
   + الفحص الشامل بيعلن مصادره. الاختبارات بتقيس السلوك مش نص الكود. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const shell = fs.readFileSync(path.join(ROOT, 'hsx-shell.js'), 'utf8');

test('v607: المحرك والحزمة الأساسية مابيتحمّلوش قبل شاشة الدخول', () => {
  /* مفيش وسم ثابت بيحمّل الحزمة قبل الدخول — التحميل بقى بشرط */
  assert.ok(!/<script[^>]+src="app-bundle\.js[^"]*"[^>]*defer/.test(html), 'الحزمة لسه بتتحمّل قبل الدخول');
  assert.ok(/__hsxNeedEngine/.test(html), 'مفيش دالة طلب المحرك');
  assert.ok(/__hsxLoadCore/.test(html), 'مفيش محمّل للحزمة الأساسية');
  /* الشل بيدوس الفورم = يطلب المحرك */
  assert.ok(/__hsxNeedEngine/.test(shell), 'الشل مابيطلبش المحرك عند اللمس');
});

test('v607: تاب الفواتير بيعرض مستندات قبل 2026 معلّمة وتأثيرها صفر على الرصيد', () => {
  const sb = makeSandbox({ files: ['core.js', 'bak-engine.js', 'hsai-permissions-guard.js', 'hsai-data-adapter.js', 'hs-tools.js', 'hsx-provider.js', 'hsx7.js', 'hs-ai-tools.js', 'hs-assistant.js'] });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8'), sb, { filename: 'hsx7.js' });
  const base = rawData({ customers: [{ code: '1', name: 'عميل أول' }], suppliers: [{ code: '31', name: 'مورد أول', balance: 0 }], invoices: [] });
  base.ext = Object.assign({}, base.ext, {
    suppliers: [{ code: '31', name: 'مورد أول', balance: 0, opening: null }],
    buy_invoices: [
      { supplier_code: '31', supplier_name: 'مورد أول', number: '278', date: '2024-10-27', statement: 'فاتورة شراء رقم 278', creditor: 93800, debtor: 0, total: 93800 },
      { supplier_code: '31', supplier_name: 'مورد أول', number: '277', date: '2025-05-10', statement: 'فاتورة شراء رقم 277', creditor: 50000, debtor: 0, total: 50000 }
    ]
  });
  loadData(sb, base); sb.HSX._force();
  const raw = sb.HSX._stRows('sup', '31', '2026-01-01', '');
  const rows = raw && raw.rows ? raw.rows : raw;
  assert.equal(rows.length, 2, 'مستندات قبل 2026 اختفت من الكشف');
  rows.forEach(r => assert.match(String(r.label), /قبل 2026/, 'المستند مش معلّم'));
  rows.forEach(r => { assert.equal(r.debit, 0); assert.equal(r.credit, 0); });
  const card = sb.HSBI_SUPPLIERS.list().find(r => String(r.code) === '31');
  assert.equal(sb.HSX._supView(card), 0, 'الرصيد اتأثر بالمستندات القديمة');
});

test('v607: الفحص الشامل بيعلن مصادره وقايمة المستندات المشالة', () => {
  const sb = makeSandbox({ files: ['core.js', 'bak-engine.js', 'hsai-permissions-guard.js', 'hsai-data-adapter.js', 'hs-tools.js', 'hsx-provider.js', 'hsx7.js', 'hs-ai-tools.js', 'hs-assistant.js'] });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8'), sb, { filename: 'hsx7.js' });
  const base = rawData({ customers: [{ code: '1', name: 'عميل أول' }], suppliers: [{ code: '44', name: 'مورد سادس', balance: 0 }], invoices: [
    { kind: 'purchase', type_raw: 'buy', statement: 'فاتورة شراء رقم 1', number: '1', supplier_code: '44', date: '2026-12-05', total: 40000, discount: 0, creditor: 40000, debtor: 0, lines: [] }
  ] });
  base.ext = Object.assign({}, base.ext, {
    suppliers: [{ code: '44', name: 'مورد سادس', balance: 0 }],
    buy_invoices: [{ supplier_code: '44', supplier_name: 'مورد سادس', number: '1', date: '2026/12/05', statement: 'فاتورة شراء رقم 1', creditor: 40000, debtor: 0, total: 40000 }]
  });
  loadData(sb, base); sb.HSX._force();
  const a = sb.HSX._auditAll();
  assert.ok(a && a.sources, 'الفحص مابيعلنش مصادره');
  assert.equal(typeof a.sources.invoices, 'number');
  assert.equal(typeof a.sources.buyFile, 'number');
  assert.equal(typeof a.sources.mergedSkipped, 'number');
  assert.equal(typeof a.sources.finalDocs, 'number');
  assert.ok(Array.isArray(a.mergedDocs), 'قايمة المستندات المشالة مش موجودة');
  assert.ok(a.mergedSkipped >= 1, 'الدمج ماسجّلش الصف المكرر');
  assert.equal(a.mergedDocs.length >= 1, true);
});

test('v608: مستندات المورد 31 قبل 2026 (278 · 367 · 401) بتظهر معلّمة من أي اسم مصدر للمشتريات', () => {
  /* أرقام المراجع على الحي: المورد 31 كارت = 0 · رصيد سابق = 0 · 3 مستندات شراء
     قبل 2026 (278 · 367 · 401) + 28 حركة 2026. المستندات القديمة مش في
     buy_invoices (الاستبعاد شالها)، فبنقراها من أصلها: __exclOrig.buy و
     ext.buy / ext.purchases بأي اسم. */
  const sb = makeSandbox({ files: ['core.js', 'bak-engine.js', 'hsai-permissions-guard.js', 'hsai-data-adapter.js', 'hs-tools.js', 'hsx-provider.js', 'hsx7.js', 'hs-ai-tools.js', 'hs-assistant.js'] });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8'), sb, { filename: 'hsx7.js' });
  const base = rawData({ customers: [{ code: '1', name: 'عميل أول' }], suppliers: [{ code: '31', name: 'مورد أول', balance: 0 }], invoices: [] });
  base.ext = Object.assign({}, base.ext, {
    suppliers: [{ code: '31', name: 'مورد أول', balance: 0, opening: null }],
    buy_invoices: [],
    buy: [
      { supplier_code: '31', supplier_name: 'مورد أول', number: '278', date: '2024/10/27', statement: 'فاتورة شراء رقم 278', creditor: 100000, debtor: 93800, total: 100000 },
      { supplier_code: '31', supplier_name: 'مورد أول', number: '367', date: '2024/12/11', statement: 'فاتورة شراء رقم 367', creditor: 88350, debtor: 88350, total: 88350 },
      { supplier_code: '31', supplier_name: 'مورد أول', number: '401', date: '2024/12/31', statement: 'فاتورة شراء رقم 401', creditor: 100000, debtor: 3400, total: 100000 }
    ]
  });
  loadData(sb, base); sb.HSX._force();
  const raw = sb.HSX._stRows('sup', '31', '2026-01-01', '');
  const rows = raw && raw.rows ? raw.rows : raw;
  assert.equal(rows.length, 3, 'مستندات قبل 2026 مش ظاهرة (التاب بيقول «الفواتير (0)»)');
  rows.forEach(r => assert.match(String(r.label), /قبل 2026/, 'مش معلّم «قبل 2026 — مستبعد من الرصيد»'));
  rows.forEach(r => { assert.equal(r.debit, 0); assert.equal(r.credit, 0); });
  assert.equal(rows.filter(r => r.type === 'invoice').length, 3, 'تاب الفواتير مش هيعدّهم');
  const card = sb.HSBI_SUPPLIERS.list().find(r => String(r.code) === '31');
  assert.equal(sb.HSX._supView(card), 0, 'الرصيد اتأثر بالمستندات القديمة');
});
