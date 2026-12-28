/* v266 — حماية قائمة المستبعدين من ضياع تعديل (lost update) + حدود الحجم + المسح.
   مفيش Firebase في الاختبار، فبنتحقق من منطق الدمج النقي ومن سلوك المسح والحدود. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

function env(over) {
  const sb = makeSandbox();
  const D = loadData(sb, rawData(over || {}));
  return { sb, D };
}
const CFG = (v, n) => ({ version: v, purchases: [{ number: String(n || 1), code: '52', date: '2026-10-28', amount: 100 }], payments: [] });

test('جهازين بنفس النسخة: الأول بيعدّي والتاني بيترفض بسبب تعارض', () => {
  const { sb } = env();
  const body = sb.HSX_PURCH_EXCL.sanitize(CFG(1));
  const first = sb.HSX_PURCH_EXCL.merge({ version: 1 }, body, 1);
  assert.equal(first.ok, true);
  assert.equal(first.body.version, 2);
  /* الجهاز التاني لسه فاكر النسخة 1، والسحابة بقت 2 */
  const second = sb.HSX_PURCH_EXCL.merge({ version: 2 }, body, 1);
  assert.equal(second.ok, false);
  assert.equal(second.reason, 'conflict');
  assert.match(second.message, /حد تاني عدّل/);
});

test('الكتابة بترفع النسخة دايمًا (version = الأحدث + 1)', () => {
  const { sb } = env();
  const body = sb.HSX_PURCH_EXCL.sanitize(CFG(0));
  const m = sb.HSX_PURCH_EXCL.merge({ version: 7 }, body, 0);
  assert.equal(m.ok, true);
  assert.equal(m.body.version, 8);
});

test('حدود الحجم: أكتر من 500 بند بيترفض برسالة عربية', () => {
  const { sb } = env();
  const many = { purchases: [], payments: [] };
  for (let i = 0; i < 501; i++) many.purchases.push({ number: String(1000 + i), code: '52', amount: 1 });
  const lim = sb.HSX_PURCH_EXCL.limits(sb.HSX_PURCH_EXCL.sanitize(many));
  assert.equal(lim.ok, false);
  assert.equal(lim.reason, 'too-many');
  assert.match(lim.message, /500/);
});

test('المسح (cleared) بيغلب القائمة المبدئية حتى لو localStorage فاضي', () => {
  const { sb } = env();
  /* القائمة المبدئية شغالة قبل أي مسح */
  assert.ok(sb.HSX_PURCH_EXCL.load().purchases.length >= 1);
  sb.HSX_PURCH_EXCL.clear();
  const after = sb.HSX_PURCH_EXCL.load();
  assert.equal(after.cleared, true);
  assert.equal(after.purchases.length, 0);
  /* المفتاح المحفوظ نفسه بيقول cleared — أي جهاز يقراه بيلاقي القائمة فاضية */
  const raw = JSON.parse(sb.localStorage.getItem('hsx-excl-purch-v1'));
  assert.equal(raw.cleared, true);
  const fresh = sb.HSX_PURCH_EXCL.load();
  assert.equal(fresh.purchases.length, 0, 'الـseed رجع بعد المسح');
  assert.equal(fresh.cleared, true);
});

test('مطابقة الاستبعاد بالمبلغ المطلق: مستند بمبلغ سالب بيتطابق', () => {
  const { sb } = env();
  sb.HSX_PURCH_EXCL.save({ purchases: [{ number: '', code: '31', date: '2026-12-31', amount: 42800 }], payments: [] });
  const row = { number: 'سداد نقدي', type: 'سداد نقدي', supplier_code: '31', date: '31/12/2026', creditor: -42800, debtor: 0, total: -42800 };
  const hit = sb.HSX_PURCH_EXCL.hit(row);
  assert.ok(hit, 'المبلغ السالب مااتطابقش');
});

test('من غير رقم مستند: مرتجع بنفس المبلغ والتاريخ مايتستبعدش مع فاتورة شراء', () => {
  const { sb } = env();
  /* بند استبعاد بلا رقم، بنوع «فاتورة شراء» */
  sb.HSX_PURCH_EXCL.save({ purchases: [{ code: '52', date: '2026-10-28', amount: 1000, type: 'فاتورة شراء' }], payments: [] });
  const purchaseRow = { number: '1264', supplier_code: '52', date: '28/10/2026', creditor: 1000, debtor: 0, total: 1000 };
  const returnRow = { number: 'مرتجع', supplier_code: '52', date: '28/10/2026', creditor: 0, debtor: 1000, total: 1000, kind: 'purchaseback' };
  assert.ok(sb.HSX_PURCH_EXCL.hit(purchaseRow), 'فاتورة الشراء مااتستبعدتش');
  assert.equal(sb.HSX_PURCH_EXCL.hit(returnRow), null, 'المرتجع اتستبعد غلط مع فاتورة الشراء');
});

test('بند برقم مستند بيتطابق بالرقم مهما كان النوع', () => {
  const { sb } = env();
  sb.HSX_PURCH_EXCL.save({ purchases: [{ number: '1264', code: '52', date: '2026-10-28', amount: 1000 }], payments: [] });
  const row = { number: '1264', supplier_code: '52', date: '28/10/2026', creditor: 1000, debtor: 0 };
  assert.ok(sb.HSX_PURCH_EXCL.hit(row));
});
