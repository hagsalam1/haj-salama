/* v373 — قاعدة صاحب المنصة النهائية للموردين:
   رصيد أول المدة = صف «رصيد سابق» جوه فواتير الشراء بتاعة المورد نفسه
   (مش جدول أرصدة العملاء) + (دائن − مدين) من 1/1/2026 لآخر تاريخ. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

const r2 = n => Math.round(Number(n) * 100) / 100;

function env(docs, suppliers) {
  const sb = makeSandbox();
  loadData(sb, rawData({
    suppliers: suppliers || [],
    invoices: [],
    ext: Object.assign({}, rawData().ext, {
      suppliers: (suppliers || []).map(s => ({ code: s.code, name: s.name, opening: s.opening, openingKnown: true })),
      buy_invoices: docs
    })
  }));
  try { sb.HSX_PURCH_EXCL.clear(); } catch (e) { }
  try { sb.HSX._exclDocs && sb.HSX._exclDocs.save && sb.HSX._exclDocs.save([]); } catch (e) { }
  sb.HSX._force();
  return sb;
}
const card = (sb, code) => (sb.HSBI_SUPPLIERS.list() || []).filter(x => String(x.code) === String(code))[0];

test('الجهاد 31: افتتاحي صفر من صف الشراء + مفيش حركة 2026 = صفر', () => {
  const sb = env([
    { number: 'رصيد سابق', supplier_code: '31', supplier_name: 'الجهاد', date: '2026-01-01', creditor: 0, debtor: 0, total: 0, statement: 'رصيد سابق' },
    { number: 'سداد نقدي', supplier_code: '31', supplier_name: 'الجهاد', date: '2025-10-27', creditor: 0, debtor: 60000, total: 60000, statement: 'سداد نقدي', type: 'payment' }
  ], [{ code: '31', name: 'الجهاد' }]);
  const c = card(sb, '31');
  assert.equal(r2(c.balance), 0, 'رصيد الجهاد لازم يكون صفر');
  assert.equal(r2(c.openingUsed || 0), 0, 'الافتتاحي صفر');
});

test('حركة قبل 1/1/2026 ما بتتحسبش — وحركة 2026 بتتحسب', () => {
  const sb = env([
    { number: 'رصيد سابق', supplier_code: '31', supplier_name: 'الجهاد', date: '2026-01-01', creditor: 0, debtor: 0, total: 0, statement: 'رصيد سابق' },
    { number: '900', supplier_code: '31', supplier_name: 'الجهاد', date: '2025-12-31', creditor: 999999, debtor: 0, total: 999999, statement: 'فاتورة شراء رقم 900' },
    { number: '901', supplier_code: '31', supplier_name: 'الجهاد', date: '2026-02-10', creditor: 700, debtor: 0, total: 700, statement: 'فاتورة شراء رقم 901' },
    { number: 'سداد نقدي', supplier_code: '31', supplier_name: 'الجهاد', date: '2026-03-01', creditor: 0, debtor: 200, total: 0, statement: 'سداد نقدي', type: 'payment' }
  ], [{ code: '31', name: 'الجهاد' }]);
  assert.equal(r2(card(sb, '31').balance), 500, 'الرصيد = 700 − 200 بس');
});

test('رصيد أول المدة من صف «رصيد سابق» مش من جدول العملاء', () => {
  /* جدول الافتتاحيات فيه كود 31 بـ1,345 (عميل بنفس الكود) — ممنوع يظهر للمورد. */
  const sb = makeSandbox();
  loadData(sb, rawData({
    suppliers: [{ code: '31', name: 'الجهاد' }],
    customers: [{ code: '31', name: 'عميل بنفس الكود' }],
    openings: [{ customer_code: '31', amount: 1345 }],
    invoices: [],
    ext: Object.assign({}, rawData().ext, {
      suppliers: [{ code: '31', name: 'الجهاد' }],
      buy_invoices: [
        { number: 'رصيد سابق', supplier_code: '31', supplier_name: 'الجهاد', date: '2026-01-01', creditor: 0, debtor: 0, total: 0, statement: 'رصيد سابق' },
        { number: '901', supplier_code: '31', supplier_name: 'الجهاد', date: '2026-02-10', creditor: 700, debtor: 0, total: 700, statement: 'فاتورة شراء رقم 901' }
      ]
    })
  }));
  try { sb.HSX_PURCH_EXCL.clear(); } catch (e) { }
  sb.HSX._force();
  assert.equal(r2(card(sb, '31').balance), 700, 'الافتتاحي اتاخد من جدول العملاء بالغلط');
});

test('رصيد الجدول اللي فيه مستندات 2024 ما بيدخلش — الجهاد 0 مش −102,800', () => {
  /* نفس حالة الملف الحقيقي: رصيد بطاقة المورد في الجدول −102,800 (من مستندات 2024)،
     والقاعدة: أي مستند قبل 1/1/2026 ما بيدخلش في أي حساب. */
  const sb = makeSandbox();
  loadData(sb, rawData({
    suppliers: [{ code: '31', name: 'الجهاد', balance: -102800 }],
    invoices: [],
    ext: Object.assign({}, rawData().ext, {
      suppliers: [{ code: '31', name: 'الجهاد', balance: -102800 }],
      buy_invoices: [
        { number: 'رصيد سابق', supplier_code: '31', supplier_name: 'الجهاد', date: '2026-01-01', creditor: 0, debtor: 0, total: 0, statement: 'رصيد سابق' },
        { number: 'سداد نقدي', supplier_code: '31', supplier_name: 'الجهاد', date: '2024-10-27', creditor: 0, debtor: 60000, total: 60000, statement: 'سداد نقدي', type: 'payment' },
        { number: 'سداد نقدي', supplier_code: '31', supplier_name: 'الجهاد', date: '2024-12-31', creditor: 0, debtor: 42800, total: 42800, statement: 'سداد نقدي', type: 'payment' }
      ]
    })
  }));
  try { sb.HSX_PURCH_EXCL.clear(); } catch (e) { }
  sb.HSX._force();
  const c = card(sb, '31');
  assert.equal(r2(c.balance), 0, 'رصيد الجدول القديم دخل الحساب');
  assert.equal(r2(c.openingUsed || 0), 0);
  assert.equal(Number(c.preWindowRows || 0), 2, 'المستندين القديمين مااتعدّوش');
});
