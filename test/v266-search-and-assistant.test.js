/* v266 (عيوب المراجع 27/12): البحث بالأرقام العربية + أسئلة المساعد اللي كانت
   بترمي مخرج أداة خام. البيانات كلها وهمية. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');
const ROOT = path.join(__dirname, '..');

function env(over) {
  const sb = makeSandbox();
  loadData(sb, rawData(over || {}));
  sb.HSX._force();
  return sb;
}

test('البحث بيفهم الأرقام العربية: «٤» = «4»', () => {
  const sb = env();
  assert.equal(sb.HSX._normSearch('٤'), '4');
  assert.equal(sb.HSX._normSearch('١٢٣'), '123');
  assert.equal(sb.HSX._normSearch('۴۵'), '45');       /* أرقام فارسية */
  assert.ok(sb.HSX._matchQ('٤', ['كود 4']), '«٤» مالاقاش «4»');
  assert.ok(sb.HSX._matchQ('4', ['كود ٤']), '«4» مالاقاش «٤»');
});

function assistEnv() {
  const sb = makeSandbox();
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hs-assistant.js'), 'utf8'), sb, { filename: 'hs-assistant.js' });
  loadData(sb, rawData({
    customers: [
      { code: '1', name: 'عميل أ' }, { code: '2', name: 'عميل ب' },
      { code: '3', name: 'عميل ج' }, { code: '4', name: 'عميل د' }
    ],
    /* مديونية كل عميل من فاتورة بيع — الرصيد اللي المساعد بيعدّه */
    invoices: [
      { kind: 'sale', number: '9001', customer_code: '1', date: '2026-02-01', total: 250000, debtor: 250000, creditor: 0, lines: [] },
      { kind: 'sale', number: '9002', customer_code: '2', date: '2026-02-01', total: 150000, debtor: 150000, creditor: 0, lines: [] },
      { kind: 'sale', number: '9003', customer_code: '3', date: '2026-02-01', total: 50000, debtor: 50000, creditor: 0, lines: [] },
      { kind: 'sale', number: '9004', customer_code: '4', date: '2026-02-01', total: 120000, debtor: 120000, creditor: 0, lines: [] }
    ],
    suppliers: [
      { code: '11', name: 'مورد أ', opening: 900000 },
      { code: '12', name: 'مورد ب', opening: 400000 }
    ]
  }));
  sb.HSX._force();
  return sb;
}

test('«كام عميل عليه أكتر من ١٠٠ ألف» بيرد بالعدد مش بمخرج خام', async () => {
  const sb = assistEnv();
  const r = await sb.HSAI_ASSIST.ask('كام عميل عليه أكتر من ١٠٠ ألف؟');
  assert.ok(r && r.ok, 'مفيش رد');
  assert.match(String(r.text), /3/, 'العدد مش في الرد: ' + r.text);
  assert.match(String(r.text), /عميل/, 'الرد مش بيقول عدد عملاء: ' + r.text);
});

test('«مين أكبر مورد عندنا» بيترد محليًا باسم أكبر مورد', async () => {
  const sb = assistEnv();
  const r = await sb.HSAI_ASSIST.ask('مين أكبر مورد عندنا؟');
  assert.ok(r && r.ok, 'مفيش رد');
  assert.match(String(r.text), /مورد أ/, 'الرد مش فيه أكبر مورد: ' + r.text);
});

test('ورقة قائمة الأسعار للعميل: الصنف وسعر الوحدة وسعر الكرتونة بس', () => {
  const sb = env();
  const rows = sb.HSX._plRowsRaw('sale') || [];
  const html = sb.HSX._plSheet(rows, 'قائمة أسعار البيع', { profit: false });
  assert.equal((html.match(/<th>/g) || []).length, 3, 'عدد أعمدة ورقة العميل مش 3');
  assert.ok(!/الشراء/.test(html), 'ورقة العميل فيها عمود الشراء');
  assert.ok(!/الربح/.test(html), 'ورقة العميل فيها عمود الربح');
  assert.ok(!/النسبة/.test(html), 'ورقة العميل فيها عمود النسبة');
  assert.ok(!/غير متاح/.test(html), 'ورقة العميل فيها «غير متاح»');
  const mgr = sb.HSX._plSheet(rows, 'قائمة أسعار البيع', { profit: true });
  assert.ok(/الشراء/.test(mgr) && /الربح/.test(mgr), 'نسخة المدير لازم تفضل فيها الأعمدة');
});

test('ملاحظة «بعد + رقم» من الباك بتتشال من البيان ومش بتتلزق فيه', () => {
  const sb = env();
  assert.equal(sb.HSX._stNoteClean('بعد   82760'), '');
  assert.equal(sb.HSX._stNoteClean('بعد: 1,250.50'), '');
  assert.equal(sb.HSX._stNoteClean('ملاحظة المالك عن الفاتورة'), 'ملاحظة المالك عن الفاتورة');
});
