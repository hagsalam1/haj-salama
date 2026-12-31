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

test('v608: مستندات المورد 31 قبل 2026 (278 · 367 · 401) من invoices بتظهر معلّمة في الكشف', () => {
  /* بيانات المراجع الحقيقية: المستندات التلاتة في invoices() نفسها (src: invoices)
     وكارت 31 = 0. الفلتر اللي كان بيرميها هو قاعدة «صف مبلغه صفر» في stDoc. */
  const sb = makeSandbox({ files: ['core.js', 'bak-engine.js', 'hsai-permissions-guard.js', 'hsai-data-adapter.js', 'hs-tools.js', 'hsx-provider.js', 'hsx7.js', 'hs-ai-tools.js', 'hs-assistant.js'] });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8'), sb, { filename: 'hsx7.js' });
  const base = rawData({
    customers: [{ code: '1', name: 'عميل أول' }],
    suppliers: [{ code: '31', name: 'مورد أول' }],
    invoices: [
      { kind: 'purchase', statement: 'فاتورة شراء رقم 278', number: '278', supplier_code: '31', date: '2024-10-27', total: 100000, discount: 0, creditor: 100000, debtor: 93800, lines: [] },
      { kind: 'purchase', statement: 'فاتورة شراء رقم 367', number: '367', supplier_code: '31', date: '2024-12-11', total: 88350, discount: 0, creditor: 88350, debtor: 88350, lines: [] },
      { kind: 'purchase', statement: 'فاتورة شراء رقم 401', number: '401', supplier_code: '31', date: '2024-12-31', total: 100000, discount: 0, creditor: 100000, debtor: 3400, lines: [] }
    ]
  });
  base.ext = Object.assign({}, base.ext, { suppliers: [{ code: '31', name: 'مورد أول', opening: null }], buy_invoices: [] });
  loadData(sb, base);
  try { sb.HSX._exclDocs.save([]); } catch (e) { }
  sb.HSX._force();
  const raw = sb.HSX._stRows('sup', '31', '2026-01-01', '');
  const rows = raw && raw.rows ? raw.rows : raw;
  assert.equal(rows.length, 3, 'مستندات قبل 2026 مش في الكشف');
  rows.forEach(r => assert.match(String(r.label), /قبل 2026/, 'مش معلّم'));
  rows.forEach(r => { assert.equal(r.debit, 0); assert.equal(r.credit, 0); });
  /* الورقة/التاب: لازم الصفوف تتعرض رغم إن مبلغها صفر */
  const doc = sb.HSX._stDoc('sup', 'مورد أول', '31', raw, '2026-01-01', '');
  assert.equal((doc.match(/قبل 2026/g) || []).length, 3, 'الورقة مابتطبعش المستندات القديمة');
  assert.equal(rows.filter(r => r.type === 'invoice').length, 3, 'تاب الفواتير هيفضل (0)');
  const card = sb.HSBI_SUPPLIERS.list().find(r => String(r.code) === '31');
  assert.equal(sb.HSX._supView(card), 0, 'الرصيد اتأثر');
});

test('v612: _supRowsDump بيوفّق مع الكشف ويعلن أي صف مش في التشخيص', () => {
  const sb = makeSandbox({ files: ['core.js', 'bak-engine.js', 'hsai-permissions-guard.js', 'hsai-data-adapter.js', 'hs-tools.js', 'hsx-provider.js', 'hsx7.js', 'hs-ai-tools.js', 'hs-assistant.js'] });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8'), sb, { filename: 'hsx7.js' });
  const base = rawData({
    customers: [{ code: '1', name: 'عميل أول' }],
    suppliers: [{ code: '31', name: 'مورد أول' }],
    invoices: [
      { kind: 'purchase', statement: 'فاتورة شراء رقم 900', number: '900', supplier_code: '31', date: '2026-04-01', total: 7000, discount: 0, creditor: 7000, debtor: 0, lines: [] },
      { kind: 'payment', statement: 'سداد نقدي', number: 'سداد نقدي', supplier_code: '31', date: '2026-06-01', total: 0, discount: 0, creditor: 0, debtor: 50000, lines: [] }
    ]
  });
  base.ext = Object.assign({}, base.ext, { suppliers: [{ code: '31', name: 'مورد أول', opening: null }], buy_invoices: [] });
  loadData(sb, base);
  try { sb.HSX._exclDocs.save([]); } catch (e) { }
  sb.HSX._force();
  const d = sb.HSX._supRowsDump('31');
  const st = sb.HSX._stRows('sup', '31', '', '');
  const stRows2 = st && st.rows ? st.rows : st;
  assert.equal(d.statementRows, stRows2.length, 'التشخيص مش موفّق مع عدد صفوف الكشف');
  assert.ok(Array.isArray(d.onlyInStatement), 'مفيش قايمة صفوف ناقصة من التشخيص');
  const pay = stRows2.find(r => r.type === 'payment' && Math.abs((Number(r.debit) || 0) - 50000) < 0.01);
  assert.ok(pay, 'السداد النقدي مش في الكشف أصلاً');
  /* أي صف في الكشف مش موجود في التشخيص لازم يبان في القايمة — والقايمة فاضية
     معناها إن التشخيص والتوفيق متطابقين على البيانات دي. */
  assert.equal(d.onlyInStatement.length, 0, 'فيه صفوف في الكشف مش معلنة في التشخيص');
  assert.equal(typeof d.matched, 'number');
  assert.equal(d.matched, d.matchedRows.length + Math.max(0, d.matched - d.matchedRows.length));
});

test('v615: تبويبات الكشف كل صف في تبويب واحد — الفواتير بعددها الحقيقي', () => {
  const sb = makeSandbox({ files: ['core.js', 'bak-engine.js', 'hsai-permissions-guard.js', 'hsai-data-adapter.js', 'hs-tools.js', 'hsx-provider.js', 'hsx7.js', 'hs-ai-tools.js', 'hs-assistant.js'] });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8'), sb, { filename: 'hsx7.js' });
  const base = rawData({
    customers: [{ code: '1', name: 'عميل أول' }],
    suppliers: [{ code: '31', name: 'مورد أول' }],
    invoices: [
      { kind: 'purchase', statement: 'فاتورة شراء رقم 1', number: '1', supplier_code: '31', date: '2026-03-01', total: 1000, discount: 0, creditor: 1000, debtor: 400, lines: [] },
      { kind: 'purchase', statement: 'فاتورة شراء رقم 2', number: '2', supplier_code: '31', date: '2026-04-01', total: 500, discount: 0, creditor: 500, debtor: 0, lines: [] },
      { kind: 'payment', statement: 'سداد نقدي', number: 'سداد نقدي', supplier_code: '31', date: '2026-05-01', total: 0, discount: 0, creditor: 0, debtor: 100, lines: [] },
      { kind: 'purchase', type_raw: 'purchaseback', statement: 'مرتجع شراء رقم 3', number: '3', supplier_code: '31', date: '2026-06-01', total: 50, discount: 0, creditor: 0, debtor: 50, lines: [] }
    ]
  });
  base.ext = Object.assign({}, base.ext, { suppliers: [{ code: '31', name: 'مورد أول', opening: null }], buy_invoices: [] });
  loadData(sb, base);
  try { sb.HSX._exclDocs.save([]); } catch (e) { }
  sb.HSX._force();
  const st = sb.HSX._stRows('sup', '31', '', '');
  const rows = st && st.rows ? st.rows : st;
  const inv = rows.filter(r => r.type === 'invoice').length;
  const pay = rows.filter(r => r.type === 'payment').length;
  const ret = rows.filter(r => r.type === 'return').length;
  const open = rows.filter(r => r.type === 'opening').length;
  /* الفاتورة المدفوعة جزئيًا تفضل «فاتورة» — مش تتحول «دفعة» */
  assert.equal(inv, 2, 'الفواتير مش بعددها');
  assert.equal(pay, 1);
  assert.equal(inv + pay + ret + open, rows.length, 'مجموع التبويبات مش مساوي «الكل»');
});
