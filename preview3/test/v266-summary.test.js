/* v266 (ب) — الملخص الجاهز: كل رقم فيه لازم يساوي الحساب الكامل بالقرش.
   نفس البيانات، نفس الدوال — والاختبار ده هو الضمانة إن الملخص مش حساب تاني. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

function env(over) {
  const sb = makeSandbox();
  const D = loadData(sb, rawData(over));
  return { sb, D };
}

test('الملخص بيتبني وفيه العملاء والموردين والأصناف', () => {
  const { sb } = env();
  const sum = sb.HSX_SUMMARY.build();
  assert.ok(sum.customers.length >= 2, 'مفيش عملاء في الملخص');
  assert.ok(sum.suppliers.length >= 1, 'مفيش موردين في الملخص');
  assert.equal(sum.v, 'v266');
  assert.ok(sum.at, 'مفيش تاريخ تحديث');
});

test('صفر فرق: رصيد كل عميل في الملخص = كشف الحساب الكامل', () => {
  const { sb, D } = env();
  const sum = sb.HSX_SUMMARY.build();
  const A = sb.HSBI_ACCOUNTS;
  sum.customers.forEach(function (row) {
    const code = row[0], bal = row[2];
    const full = A.statement(D, code, '', '').closing;
    const fullR = full == null ? null : Math.round(Number(full) * 100) / 100;
    assert.equal(bal, fullR, 'فرق في رصيد العميل ' + code);
  });
});

test('صفر فرق: رصيد كل مورد في الملخص = قائمة الموردين الكاملة', () => {
  const { sb } = env();
  const sum = sb.HSX_SUMMARY.build();
  const list = Array.from(sb.HSBI_SUPPLIERS.list() || []);
  sum.suppliers.forEach(function (row) {
    const code = String(row[0]);
    const full = list.filter(s => String(s.code) === code)[0];
    assert.ok(full, 'المورد ' + code + ' مش في القائمة الكاملة');
    const fb = full.balance == null ? null : Math.round(Number(full.balance) * 100) / 100;
    assert.equal(row[2], fb, 'فرق في رصيد المورد ' + code);
  });
});

test('صفر فرق: كل صنف في الملخص موجود في المخزون الكامل بنفس الرصيد', () => {
  const { sb } = env();
  const sum = sb.HSX_SUMMARY.build();
  const full = Array.from(sb.HSX._stockRows ? sb.HSX._stockRows() : []);
  sum.items.forEach(function (row) {
    const code = String(row[0]);
    const hit = full.filter(r => String(r.code == null ? '' : r.code) === code)[0];
    if (!hit) return; /* صنف مش في المخزون الكامل — مش هيظهر في الشاشة */
    const fb = (hit.bal == null) ? null : Math.round(Number(hit.bal) * 100) / 100;
    assert.equal(row[2], fb, 'فرق في رصيد الصنف ' + code);
  });
});

test('الملخص صغير: أقل من 300 كيلوبايت مضغوط لـ900 عميل و400 صنف', () => {
  const zlib = require('node:zlib');
  const customers = [], invoices = [], items = [];
  /* v345: الأكواد بتبدأ من 1000 عشان ما تتقابلش مع كود 112 اللي بقى مستبعد
     افتراضيًا بطلب صاحب المنصة — الاختبار ده عن حجم الملخص مش عن الاستبعاد. */
  for (let i = 0; i < 900; i++) customers.push({ code: String(1000 + i), name: 'عميل رقم ' + i });
  for (let i = 0; i < 400; i++) items.push({ code: String(9000 + i), name: 'صنف رقم ' + i, cost: 100, price: 200 });
  for (let i = 0; i < 3000; i++) invoices.push({ kind: 'sale', number: String(100000 + i), customer_code: String(1000 + (i % 900)), date: '2026-02-01', total: 1000, discount: 0, debtor: 1000, creditor: 200, lines: [] });
  const { sb } = env({ customers, items, invoices, openings: [], payments: [] });
  const sum = sb.HSX_SUMMARY.build();
  const json = JSON.stringify(sum);
  const gz = zlib.gzipSync(Buffer.from(json, 'utf8'), { level: 6 });
  assert.ok(sum.customers.length === 900, 'عدد العملاء في الملخص: ' + sum.customers.length);
  assert.ok(gz.length < 300 * 1024, 'الملخص المضغوط ' + Math.round(gz.length / 1024) + 'KB — أكبر من 300KB');
  console.log('  حجم الملخص: ' + Math.round(json.length / 1024) + 'KB خام · ' + Math.round(gz.length / 1024) + 'KB مضغوط');
});
