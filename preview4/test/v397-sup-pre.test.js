/* v397 — سطر «قبل · مستبعد · بعد» في الموردين لازم يكون متسق: قبل − مستبعد = بعد. */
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
    customers: [{ code: '1', name: 'عميل' }],
    invoices: [
      { kind: 'purchase', number: 'P1', supplier_code: '11', date: '2026-02-10', total: 500000, creditor: 500000, debtor: 0, lines: [] },
      { kind: 'purchase', number: 'P2', supplier_code: '12', date: '2026-02-10', total: 300000, creditor: 300000, debtor: 0, lines: [] },
      { kind: 'purchase', number: 'P3', supplier_code: '11', date: '2026-03-01', total: 150588, creditor: 150588, debtor: 0, lines: [] }
    ],
    suppliers: [{ code: '11', name: 'مورد أ', opening: 0 }, { code: '12', name: 'مورد ب', opening: 0 }]
  }));
  try { sb.HSX._exclDocs.save([{ number: 'P3', code: '11', kind: 'buy' }]); } catch (e) { }
  sb.HSX._force();
  return sb;
}

test('v397: قبل − مستبعد = بعد (بالقرش)', () => {
  const sb = env();
  const st = sb.HSX._supTotals();
  assert.ok(st.excl > 0, 'الاستبعاد مش محسوب في الاختبار');
  assert.ok(st.pre >= st.after - 0.005, 'قبل أقل من بعد: ' + st.pre + ' < ' + st.after);
  assert.equal(Math.round((st.pre - st.excl) * 100) / 100, Math.round(st.after * 100) / 100, 'المعادلة مش متسقة');
});

test('v397: نص المساعد بيحط الأرقام في مكانها الصح', async () => {
  const sb = env();
  const st = sb.HSX._supTotals();
  const a = await sb.HSAI_ASSIST.ask('إجمالي اللي عند الموردين كام؟');
  const nums = (String(a.text).replace(/,/g, '').match(/\d+\.\d{2}/g) || []).map(Number);
  assert.equal(nums[0], Math.round(st.after * 100) / 100, 'أول رقم مش «بعد»');
  assert.equal(nums[1], Math.round(st.pre * 100) / 100, 'تاني رقم مش «قبل»');
  assert.equal(nums[2], Math.round(st.excl * 100) / 100, 'تالت رقم مش «مستبعد»');
});
