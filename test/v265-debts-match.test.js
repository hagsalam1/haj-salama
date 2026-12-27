/* v265 — مطابقة ملف المديونيات: الموبايل/الهاتف الأول، ثم الاسم الفريد،
   والملتبس بيروح للمراجعة بدل ما يتطابق عشوائي. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox } = require('./helpers/sandbox.js');

function env(customers) {
  const sb = makeSandbox();
  const data = { meta: { ok: true }, customers: customers || [], invoices: [], openings: [], payments: [] };
  sb.HSBI_GET_DATA = () => data;
  return { sb, data, HSX: sb.HSX };
}
const TWO = () => [
  { code: 'A', name: 'اسم مكرر', mobile: '01000000001', balance: 5 },
  { code: 'B', name: 'اسم مكرر', mobile: '01000000002', balance: 7 }
];

test('الموبايل بيحسم الاسم المتكرر: الصف بيروح للعميل الصح', () => {
  const { sb, data, HSX } = env(TWO());
  HSX._srcSet('debts', [{ customer: 'اسم مكرر', balance: 100, mobile: '01000000002', phone: '' }]);
  assert.equal(sb.HSX_DEBTS.apply(), 1);
  assert.equal(data.customers[0].balance, 5, 'العميل الأول مالوش علاقة');
  assert.equal(data.customers[1].balance, 100, 'العميل صاحب الموبايل هو اللي اتحدّث');
});

test('الهاتف الأرضي بيمشي زي الموبايل لو الموبايل مش موجود', () => {
  const { sb, data, HSX } = env([{ code: 'A', name: 'اسم مكرر', phone: '0233333333', balance: 5 },
    { code: 'B', name: 'اسم مكرر', mobile: '01000000009', balance: 7 }]);
  HSX._srcSet('debts', [{ customer: 'اسم مكرر', balance: 50, mobile: '', phone: '0233333333' }]);
  assert.equal(sb.HSX_DEBTS.apply(), 1);
  assert.equal(data.customers[0].balance, 50);
  assert.equal(data.customers[1].balance, 7);
});

test('الاسم الفريد بيتطابق من غير موبايل', () => {
  const { sb, data, HSX } = env([{ code: 'A', name: 'عميل وحيد', balance: 5 }]);
  HSX._srcSet('debts', [{ customer: 'عميل وحيد', balance: 321.45, mobile: '' }]);
  assert.equal(sb.HSX_DEBTS.apply(), 1);
  assert.equal(data.customers[0].balance, 321.45);
});

test('الاسم المتكرر من غير رقم: مبيتطابقش عشوائي وبيروح للمراجعة', () => {
  const { sb, data, HSX } = env(TWO());
  HSX._srcSet('debts', [{ customer: 'اسم مكرر', balance: 100, mobile: '' }]);
  assert.equal(sb.HSX_DEBTS.apply(), 0);
  assert.equal(data.customers[0].balance, 5);
  assert.equal(data.customers[1].balance, 7);
  assert.equal(data.meta.debt_match_review.length, 1);
  assert.equal(data.meta.debt_match_review[0].reason, 'duplicate_name');
  assert.deepEqual(Array.from(data.meta.debt_match_review[0].codes), ['A', 'B']);
});

test('عميل مش موجود في النسخة: بيروح للمراجعة بسبب not_found', () => {
  const { sb, data, HSX } = env([{ code: 'A', name: 'عميل موجود', balance: 5 }]);
  HSX._srcSet('debts', [{ customer: 'عميل جديد', balance: 80, mobile: '' }]);
  sb.HSX_DEBTS.apply();
  assert.equal(data.meta.debt_match_review.length, 1, 'الصف اتسجل للمراجعة');
  assert.equal(data.meta.debt_match_review[0].reason, 'not_found');
  assert.equal(data.meta.debt_match_review[0].customer, 'عميل جديد');
});

test('ملخص المطابقة بيسجّل عدد المطابقات بالموبايل', () => {
  const { sb, data, HSX } = env(TWO());
  HSX._srcSet('debts', [{ customer: 'اسم مكرر', balance: 100, mobile: '01000000002', phone: '' }]);
  sb.HSX_DEBTS.apply();
  assert.equal(data.meta.debt_match_summary.applied, 1);
  assert.equal(data.meta.debt_match_summary.by_mobile, 1);
  assert.equal(data.meta.debt_match_summary.review, 0);
});

test('كل الصفوف متطابقة = مفيش أي صف في المراجعة', () => {
  const { sb, data, HSX } = env([{ code: 'A', name: 'عميل أ', mobile: '01000000001', balance: 0 }]);
  HSX._srcSet('debts', [{ customer: 'عميل أ', balance: 10, mobile: '01000000001' }]);
  sb.HSX_DEBTS.apply();
  assert.equal(data.meta.debt_match_review.length, 0);
  assert.equal(data.meta.debt_match_summary.review, 0);
});

test('الرصيد بيتطبق للقرش (كسر 3 خانات بيتقرب لقرشين)', () => {
  const { sb, data, HSX } = env([{ code: 'A', name: 'عميل أ', balance: 0 }]);
  HSX._srcSet('debts', [{ customer: 'عميل أ', balance: 1234.567, mobile: '' }]);
  sb.HSX_DEBTS.apply();
  assert.equal(data.customers[0].balance, 1234.57);
});

test('الرصيد السالب في ملف المديونيات بيتطبق زي ما هو', () => {
  const { sb, data, HSX } = env([{ code: 'A', name: 'عميل أ', balance: 0 }]);
  HSX._srcSet('debts', [{ customer: 'عميل أ', balance: -250.5, mobile: '' }]);
  sb.HSX_DEBTS.apply();
  assert.equal(data.customers[0].balance, -250.5);
});

test('ملف مديونيات فاضي: مفيش أي تغيير على أرصدة العملاء', () => {
  const { sb, data, HSX } = env([{ code: 'A', name: 'عميل أ', balance: 33 }]);
  HSX._srcSet('debts', []);
  assert.equal(sb.HSX_DEBTS.apply(), 0);
  assert.equal(data.customers[0].balance, 33);
});

test('صف تذييل بلا اسم في ملف المديونيات مش بيتحول عميل', () => {
  const { HSX } = env();
  const header = ['الرصيد', 'الموبايل', '', 'الهاتف', '', 'اسم العميل'];
  const footer = ['999999', '', '', '', '', ''];
  const rows = [[], [], [], [], [], header, footer, [500, '01000000000', '', '', '', 'عميل أ']];
  const norm = Array.from(HSX._srcNorm('debts', rows));
  assert.equal(norm.length, 1, 'الصف الوحيد هو العميل الحقيقي');
  assert.equal(norm[0].customer, 'عميل أ');
});

test('مطابقة المديونيات بتستخدم نفس كشف الترويسة (عمود «الرصيد» بالتعريف)', () => {
  const { HSX } = env();
  const header = ['الرصيد', 'الموبايل', '', 'الهاتف', '', 'اسم العميل'];
  const rows = [[], [], [], [], [], header, [500, '01000000000', '', '0233333333', '', 'عميل أ']];
  const norm = Array.from(HSX._srcNorm('debts', rows));
  assert.equal(norm.length, 1);
  assert.equal(norm[0].balance, 500);
  assert.equal(norm[0].mobile, '01000000000');
  assert.equal(norm[0].phone, '0233333333');
});
