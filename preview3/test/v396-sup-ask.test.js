/* v396 — سؤال «رصيد المورد <اسم>» لازم يرد برصيد المورد نفسه، مطابق لرقم الشاشة بالقرش. */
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
    customers: [{ code: '1', name: 'عميل كبير' }],
    invoices: [
      { kind: 'sale', number: '1', customer_code: '1', date: '2026-02-10', total: 500000, debtor: 500000, creditor: 0, lines: [] },
      { kind: 'purchase', number: 'P1', supplier_code: '11', date: '2026-02-10', total: 300000, creditor: 300000, debtor: 0, lines: [] },
      { kind: 'purchase', number: 'P2', supplier_code: '12', date: '2026-02-10', total: 90000, creditor: 90000, debtor: 0, lines: [] }
    ],
    suppliers: [{ code: '11', name: 'شركة مورد أول', opening: 175872 }, { code: '12', name: 'مورد ب', opening: 90000 }]
  }));
  sb.HSX._force();
  return sb;
}

const num = (t) => { const m = String(t).replace(/,/g, '').match(/-?\d+\.\d{2}/); return m ? Number(m[0]) : null; };

test('v396: سؤال رصيد مورد بالاسم يرد برصيد المورد مش بإجمالي الموردين', async () => {
  const sb = env();
  const list = sb.HSBI_SUPPLIERS.list();
  const sup = list.filter(s => String(s.name).indexOf('مورد أول') >= 0)[0];
  assert.ok(sup, 'المورد مش في ليستة الشاشة');
  /* v599: المقارنة مع الرقم اللي الشاشة بتعرضه فعلًا (supBalView) مش الحقل الداخلي */
  const screen = Math.round(Number(sb.HSX._supView(sup)) * 100) / 100;
  const a = await sb.HSAI_ASSIST.ask('رصيد المورد شركة مورد أول كام؟');
  assert.equal(num(a.text), screen, 'رد المساعد مش زي رقم الشاشة: ' + a.text);
});

test('v396: سؤال الإجمالي لسه بيرد بالإجمالي لما مفيش اسم مورد', async () => {
  const sb = env();
  const st = sb.HSX._supTotals();
  const a = await sb.HSAI_ASSIST.ask('إجمالي اللي عند الموردين كام؟');
  assert.equal(num(a.text), Math.round(st.after * 100) / 100);
});

test('v396: supplierBalance بتقرا من مصدر الشاشة', () => {
  const src = fs.readFileSync(path.join(ROOT, 'hs-ai-tools.js'), 'utf8');
  assert.match(src, /function supSourceList\(\)/);
  assert.match(src, /HSBI_SUPPLIERS\.list/);
});
