/* v397 — «قارن مبيعات <اسم> و<اسم>» لازم يرجع مقارنة فعلية مش ملخص عام. */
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
    customers: [{ code: '1', name: 'عميل أول' }, { code: '2', name: 'عميل تاني' }, { code: '3', name: 'عميل تالت' }],
    invoices: [
      { kind: 'sale', number: 'S1', customer_code: '1', date: '2026-02-10', total: 500000, debtor: 500000, creditor: 0, lines: [] },
      { kind: 'sale', number: 'S2', customer_code: '1', date: '2026-02-11', total: 100000, debtor: 100000, creditor: 0, lines: [] },
      { kind: 'sale', number: 'S3', customer_code: '2', date: '2026-02-10', total: 250000, debtor: 250000, creditor: 0, lines: [] },
      { kind: 'sale', number: 'S4', customer_code: '3', date: '2026-02-10', total: 90000, debtor: 90000, creditor: 0, lines: [] }
    ],
    suppliers: []
  }));
  sb.HSX._force();
  return sb;
}

test('v397: المقارنة بين عميلين بالاسم بترجع فرق فعلي', async () => {
  const sb = env();
  const a = await sb.HSAI_ASSIST.ask('قارن مبيعات عميل أول وعميل تاني');
  const t = String(a.text || '');
  assert.ok(/مقارنة/.test(t), 'مفيش مقارنة: ' + t.slice(0, 80));
  assert.ok(/عميل أول/.test(t) && /عميل تاني/.test(t), 'الأسماء مش في الرد');
  assert.ok(/الفرق في المبيعات/.test(t), 'مفيش فرق محسوب');
  const nums = (t.replace(/,/g, '').match(/\d+\.\d{2}/g) || []).map(Number);
  assert.ok(nums.includes(600000), 'مبيعات عميل أول غلط: ' + nums.join(','));
  assert.ok(nums.includes(250000), 'مبيعات عميل تاني غلط: ' + nums.join(','));
  assert.ok(nums.includes(350000), 'الفرق غلط: ' + nums.join(','));
});

test('v397: سؤال عن عميل واحد ما يتحولش لمقارنة', async () => {
  const sb = env();
  const a = await sb.HSAI_ASSIST.ask('مبيعات عميل أول كام؟');
  assert.ok(!/الفرق في المبيعات/.test(String(a.text || '')), 'رد بمقارنة على سؤال فردي');
});
