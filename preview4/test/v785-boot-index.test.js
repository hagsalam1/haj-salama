/* v785 — فهرس partyMoves: بيقسّم فواتير النسخة مرة واحدة لكل عميل.
   الاختبار بيتأكد إن الفهرس مابيخدمش صفوف قديمة بعد ما البيانات تتغير، وإن
   كشف العميل مابيشيلش صفوف عميل تاني. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

const ROOT = path.join(__dirname, '..');

function rowsOf(sb, code) {
  const x = sb.HSX._stRows('cust', String(code), '', '');
  return (x && x.rows) ? x.rows : (Array.isArray(x) ? x : []);
}

test('v785: كشف العميل بياخد صفوفه هو بس من الفهرس', () => {
  const sb = makeSandbox({});
  const raw = rawData({});
  raw.invoices = raw.invoices.concat([
    { kind: 'sale', number: '900', customer_code: '1', date: '2026-03-01', total: 250, discount: 0, debtor: 250, creditor: 0, lines: [] },
    { kind: 'sale', number: '901', customer_code: '2', date: '2026-03-02', total: 175, discount: 0, debtor: 175, creditor: 0, lines: [] },
    { kind: 'sale', number: '902', customer_code: '1', date: '2026-03-03', total: 90, discount: 0, debtor: 90, creditor: 0, lines: [] }
  ]);
  loadData(sb, raw);
  sb.HSX._force();
  const c1 = rowsOf(sb, '1').map(r => String(r.number)).filter(Boolean);
  const c2 = rowsOf(sb, '2').map(r => String(r.number)).filter(Boolean);
  assert.ok(c1.includes('900') && c1.includes('902'), 'صفوف العميل 1 ظاهرة: ' + c1.join(','));
  assert.ok(!c1.includes('901'), 'صف العميل 2 مش في كشف العميل 1');
  assert.ok(c2.includes('901'), 'صف العميل 2 ظاهر: ' + c2.join(','));
  assert.ok(!c2.includes('900') && !c2.includes('902'), 'صفوف العميل 1 مش في كشف العميل 2');
});

test('v785: الفهرس بيتبني من جديد لما البيانات تتغير (مفيش صفوف قديمة)', () => {
  const sb = makeSandbox({});
  loadData(sb, rawData({}));
  sb.HSX._force();
  const before = rowsOf(sb, '1').length;
  /* نفس الجلسة، بيانات جديدة: فاتورة زيادة للعميل 1 */
  const raw2 = rawData({});
  raw2.invoices = raw2.invoices.concat([
    { kind: 'sale', number: '950', customer_code: '1', date: '2026-04-01', total: 60, discount: 0, debtor: 60, creditor: 0, lines: [] }
  ]);
  loadData(sb, raw2);
  sb.HSX._force();
  const after = rowsOf(sb, '1').length;
  assert.equal(after, before + 1, 'الفاتورة الجديدة ظهرت في الكشف (الفهرس اتبنى من جديد)');
  const nums = rowsOf(sb, '1').map(r => String(r.number));
  assert.ok(nums.includes('950'), 'الفاتورة الجديدة موجودة بالرقم');
});

test('v785: كل كشوف العملاء في نسخة واحدة بتطلع صحيحة بعد الفهرس', () => {
  const sb = makeSandbox({});
  const raw = rawData({});
  const inv = [];
  for (let i = 1; i <= 40; i++) {
    const c = String((i % 4) + 1);
    inv.push({ kind: 'sale', number: 'S' + i, customer_code: c, date: '2026-05-01', total: 100 + i, discount: 0, debtor: 100 + i, creditor: 0, lines: [] });
  }
  raw.invoices = raw.invoices.concat(inv);
  raw.customers = [{ code: '1', name: 'عميل أ' }, { code: '2', name: 'عميل ب' }, { code: '3', name: 'عميل ج' }, { code: '4', name: 'عميل د' }];
  loadData(sb, raw);
  sb.HSX._force();
  let total = 0;
  for (const c of ['1', '2', '3', '4']) total += rowsOf(sb, c).length;
  /* 40 فاتورة + صفوف rawData الأصلية (5 مستندات: 4 للعميل 1/2 + شراء للمورد 7) */
  const invAll = sb.HSX._srcState ? true : true;
  assert.ok(total >= 40, 'كل صفوف الفواتير ظهرت في الكشوف: ' + total);
  /* الفحص الحقيقي: كل صف في كشف عميل لازم يكون رقمه من صفوف نفس العميل */
  for (const c of ['1', '2', '3', '4']) {
    const rows = rowsOf(sb, c);
    for (const r of rows) {
      const num = String(r.number || '');
      if (!num) continue;
      const doc = (raw.invoices || []).find(v => String(v.number) === num);
      if (!doc || doc.customer_code == null) continue;
      assert.equal(String(doc.customer_code), c, 'الصف ' + num + ' جاي في كشف عميل غلط');
    }
  }
});

test('v785: شارة «جاري تجهيز الأرقام» موجودة في البناء المُسلَّم', () => {
  const min = fs.readFileSync(path.join(ROOT, 'hsx7.min.js'), 'utf8');
  assert.match(min, /hsxBootBusy/, 'دالة الشارة موجودة في البناء المصغّر');
  assert.match(min, /جاري تجهيز الأرقام/, 'نص الحالة موجود في البناء المصغّر');
  assert.match(min, /pm:idx/, 'علامة الفهرس موجودة في البناء المصغّر');
});
