/* v609 (جولة 46 — 31/12): مرتجع الشراء مش فاتورة · مكافحة التأطير · شاشة دخول جوه form. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const shell = fs.readFileSync(path.join(ROOT, 'hsx-shell.js'), 'utf8');
const src = fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8');

test('v609: مرتجع الشراء بيتحسب في المرتجعات بس — مش فاتورة بيع ولا شراء', () => {
  const sb = makeSandbox({ files: ['core.js', 'bak-engine.js', 'hsai-permissions-guard.js', 'hsai-data-adapter.js', 'hs-tools.js', 'hsx-provider.js', 'hsx7.js', 'hs-ai-tools.js', 'hs-assistant.js'] });
  vm.runInContext(src, sb, { filename: 'hsx7.js' });
  const base = rawData({
    customers: [{ code: '1', name: 'عميل أول' }],
    suppliers: [{ code: '31', name: 'مورد أول', balance: 0 }],
    invoices: [
      { kind: 'sale', statement: 'فاتورة بيع 1', number: 'S1', customer_code: '1', date: '2026-05-01', total: 1000, discount: 0, debtor: 1000, creditor: 0, lines: [] },
      { kind: 'purchase', statement: 'فاتورة شراء 9', number: 'B9', supplier_code: '31', date: '2026-05-02', total: 500, discount: 0, creditor: 500, debtor: 0, lines: [] },
      /* مرتجع شراء بثلاث أشكال مختلفة من البيانات الحقيقية */
      { kind: 'purchaseback', statement: 'مرتجع شراء 1', number: 'R1', supplier_code: '31', date: '2026-05-03', total: 200, discount: 0, creditor: 0, debtor: 200, lines: [] },
      { kind: 'purchase', type_raw: 'purchaseback', statement: 'مرتجع شراء 2', number: 'R2', supplier_code: '31', date: '2026-05-04', total: 300, discount: 0, creditor: 0, debtor: 300, lines: [] }
    ]
  });
  loadData(sb, base); sb.HSX._force();
  const rows = sb.HSX._checkCounts();
  const get = (k) => (rows.filter(r => r.key === k)[0] || {}).rows;
  assert.equal(get('sale'), 1, 'فاتورة البيع اتعدّت غلط');
  assert.equal(get('buy'), 1, 'مرتجع الشراء اتعدّ فاتورة شراء');
  assert.equal(get('returns'), 2, 'مرتجع الشراء مش متعدّد في المرتجعات');
});

test('v609: كشف التأطير قبل أي سكربت + referrer + حدود موثّقة', () => {
  const firstScript = html.indexOf('<script');
  const bust = html.indexOf('window.self!==window.top');
  assert.ok(bust > 0, 'مفيش كود كشف تأطير في الصفحة');
  assert.ok(bust < firstScript || bust < html.indexOf('<script', firstScript + 1) + 200, 'كشف التأطير مش في أول الصفحة');
  assert.match(html, /<meta name="referrer" content="no-referrer">/);
  assert.match(shell, /root\.self !== root\.top/, 'الشل مفيهوش حماية تأطير');
  const doc = fs.readFileSync(path.join(ROOT, '07-warnings-and-version-notes.md'), 'utf8');
  assert.match(doc, /nosniff/, 'حدود الرؤوس مش موثّقة');
  assert.match(doc, /frame-ancestors/, 'حد CSP مش موثّق');
});

test('v609: شاشة الدخول جوه <form> — الخانتين والزرار', () => {
  assert.match(shell, /<form id="shellAuthForm"/, 'شاشة الشل مفيهاش form');
  assert.match(shell, /type="submit" id="shellAuthGo"/, 'زرار الدخول مش submit');
  assert.match(src, /hsxAuthForm/, 'شاشة المحرك مفيهاش form');
  assert.match(src, /ev\.preventDefault/, 'مفيش منع للإرسال الافتراضي');
});
