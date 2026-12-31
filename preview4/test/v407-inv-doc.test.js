/* v407 — الورقة/PDF بتحسب نفس حساب الشاشة: قديم + إجمالي − سداد، ومفيش باقي سالب. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');
const ROOT = path.join(__dirname, '..');

function env() {
  const sb = makeSandbox();
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'core.js'), 'utf8'), sb, { filename: 'core.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8'), sb, { filename: 'hsx7.js' });
  /* v625: أوراق الطباعة اتنقلت لـhsx-print.js — بنحمّلها وبنهيّئها زي المتصفح. */
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hsx-print.js'), 'utf8'), sb, { filename: 'hsx-print.js' });
  try { sb.HSX_PRINT.init(sb.HSX_PRINT_BAG()); } catch (eP) { }
  loadData(sb, rawData({
    customers: [{ code: '900', name: 'عميل تجريبي' }],
    invoices: [
      { kind: 'sale', number: 'S1', customer_code: '900', date: '2026-02-10', total: 2960, debtor: 2960, creditor: 3960, discount: 0, lines: [] },
      { kind: 'sale', number: 'S2', customer_code: '900', date: '2026-02-11', total: 150, debtor: 150, creditor: 4050, discount: 0, lines: [] }
    ],
    suppliers: []
  }));
  sb.HSX._force();
  return sb;
}

test('v407: الورقة فيها الخمسة أرقام (فاتورة · قديم · إجمالي · سداد · باقي)', () => {
  const sb = env();
  const inv = { kind: 'sale', number: 'S1', customer_code: '900', date: '2026-02-10', total: 2960, debtor: 2960, creditor: 3960, discount: 0, lines: [] };
  const html = sb.HSX._invDocHtml(inv) || '';
  const txt = html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  for (const label of ['فاتورة', 'قديم', 'الإجمالي', 'سداد', 'باقي']) assert.ok(txt.indexOf(label) >= 0, 'ناقص: ' + label);
});

test('v407: مفيش باقي سالب لما السداد أكبر من الفاتورة', () => {
  const sb = env();
  const inv = { kind: 'sale', number: 'S2', customer_code: '900', date: '2026-02-11', total: 150, debtor: 150, creditor: 4050, discount: 0, lines: [] };
  const html = sb.HSX._invDocHtml(inv) || '';
  const txt = html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const m = txt.match(/باقي\s+([\d,.]+)/);
  assert.ok(m, 'مفيش سطر باقي');
  assert.equal(Number(String(m[1]).replace(/,/g, '')), 0, 'الباقي مش صفر: ' + m[1]);
  assert.ok(!/-\d[\d,]*\.\d{2}/.test(txt), 'فيه رقم سالب في الورقة');
});

test('v407: الورقة بتستخدم نفس دالة الحساب (invMath) ومفيش total-paid', () => {
  /* v625: جسم الدالة بقى في hsx-print.js. */
  const SRC = fs.readFileSync(path.join(ROOT, 'hsx-print.js'), 'utf8');
  const i = SRC.indexOf('function invoiceDocHtml(v)');
  const body = SRC.slice(i, i + 6000);
  assert.match(body, /invMath\(total, paid, __prior\)/);
  assert.ok(!/total - paid/.test(body), 'لسه فيه total - paid');
});
