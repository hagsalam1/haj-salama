/* v398 — «الباقي» في تقرير المبيعات لازم ياخد من نفس إجماليات الشاشة، مش من جمع صفوف. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');
const ROOT = path.join(__dirname, '..');

function env() {
  const sb = makeSandbox();
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hs-tools.js'), 'utf8'), sb, { filename: 'hs-tools.js' });
  loadData(sb, rawData({
    customers: [{ code: '1', name: 'عميل أول' }],
    invoices: [
      { kind: 'sale', number: 'S1', customer_code: '1', date: '2026-02-10', total: 100000, debtor: 100000, creditor: 40000, lines: [] },
      { kind: 'sale', number: 'سداد نقدي', customer_code: '1', date: '2026-02-11', total: 0, debtor: 0, creditor: 5000, statement: 'سداد نقدي', lines: [] }
    ],
    suppliers: []
  }));
  sb.HSX._force();
  return sb;
}

test('v398: الباقي = مبيعات الشاشة − مدفوع الشاشة (مصدر واحد)', () => {
  const sb = env();
  const cc = sb.HSX_COMPUTE.last().totals;
  const rep = sb.HSTOOLS.getReports('sales', {});
  assert.ok(rep && rep.ok, 'التقرير فشل');
  assert.equal(rep.value.sales, Math.round(cc.sales * 100) / 100, 'المبيعات مش من الشاشة');
  assert.equal(rep.value.remaining, Math.round((cc.sales - cc.paidInvoices) * 100) / 100, 'الباقي مش من الشاشة');
  assert.equal(rep.value.source, 'screen');
});

test('v398: التحصيل الكلي لسه زي ما هو (مش اتغيّر)', () => {
  const sb = env();
  const rep = sb.HSTOOLS.getReports('sales', {});
  assert.equal(rep.value.collected, 45000, 'التحصيل اتغيّر: ' + rep.value.collected);
});
