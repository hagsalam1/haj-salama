/* v266 (عيب المراجع 28/12): الهوم كان بيعرض رقم نهائي وملف ناقص.
   رفع باك + مبيعات + دفعات بس (من غير مديونات ولا جرد) → شاشة الرفع بتقول
   «المنصة ناقصها: المديونات · جرد المخزون» لكن الهوم بيعرض «صافي مديونية العملاء»
   نهائي. الاختبار ده بيقفل الباب: أي كارت بيعتمد على ملف مش مرفوع يتحسب ناقص.
   البيانات هنا وهمية بالكامل. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT, makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

const EXT = {
  suppliers: [{ code: '52', name: 'مورد أ' }],
  buy_invoices: [{ number: '1', supplier_code: '52', supplier_name: 'مورد أ', date: '2025-10-28', total: 100, creditor: 0, debtor: 100 }]
};

function env(state) {
  const sb = makeSandbox();
  loadData(sb, rawData({ ext: EXT }));
  sb.HSX._force();
  if (state) sb.localStorage.setItem('hsx-src-v1', JSON.stringify(state));
  return sb;
}
const at = { at: '2026-12-27T10:00:00.000Z', file: 'f.xlsx', rows: 10 };

test('هوم بملفات ناقصة: المديونات والجرد بيتحسبوا ناقصين', () => {
  const sb = env({ bak: { at: '2026-12-27T09:00:00.000Z', file: 'b.bak', rows: 5 }, sales: at, pay: at });
  const missing = sb.HSX._homeMissing();
  assert.ok(missing.indexOf('المديونات') >= 0, 'لازم المديونات تتحسب ناقصة');
  assert.ok(missing.indexOf('جرد المخزون') >= 0, 'لازم الجرد يتحسب ناقص');
  assert.equal(missing.indexOf('المبيعات'), -1, 'المبيعات مرفوعة — مش ناقصة');
});

test('هوم بكل الملفات: مفيش أي تحذير', () => {
  const sb = env({ bak: { at: '2026-12-27T09:00:00.000Z', file: 'b.bak', rows: 5 }, sales: at, pay: at, debts: at, stock: at });
  assert.equal(sb.HSX._homeMissing().length, 0);
});

test('من غير ملفات مرفوعة: الجرد والمديونات ناقصين (الباك الحي بيغطي المبيعات)', () => {
  const sb = env({});
  const missing = sb.HSX._homeMissing();
  ['جرد المخزون', 'المديونات'].forEach((n) => {
    assert.ok(missing.indexOf(n) >= 0, 'لازم ' + n + ' يتحسب ناقص');
  });
  /* الباك مش ناقص لما النسخة فيها فواتير — قاعدة الباك الحية (v266)،
     والمبيعات بتتقري من دفتر الباك لما ملف المبيعات مش مرفوع. */
  assert.equal(missing.indexOf('الباك'), -1, 'النسخة النشطة بتغطي الباك');
  assert.equal(missing.indexOf('المبيعات'), -1, 'المبيعات بتتقري من دفتر الباك');
});

test('كارت الهوم نفسه بيعرض «البيانات ناقصة» مش رقم نهائي', () => {
  const src = fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8');
  assert.match(src, /البيانات ناقصة/, 'لازم نص التحذير موجود في كروت الهوم');
  assert.match(src, /function homeMissingSources\(\)/, 'مصدر واحد لقايمة الملفات الناقصة');
  assert.match(src, /need: \['debts'\]/, 'كارت مديونية العملاء مربوط بملف المديونات');
});

test('المساعد: مفيش «المفتاح مش متسجل» كإجابة على سؤال بره النوايا', () => {
  const src = fs.readFileSync(path.join(ROOT, 'hsx-ai-agent.js'), 'utf8');
  assert.equal(/kind: 'no_key'/.test(src), false, 'ممنوع نرجّع نوع no_key كإجابة');
  assert.match(src, /مش فاهم السؤال — جرّب/, 'لازم رسالة التوجيه للنوايا');
});

test('المساعد: النوايا الجديدة موجودة في الراوتر', () => {
  const src = fs.readFileSync(path.join(ROOT, 'hs-ai-tools.js'), 'utf8');
  assert.match(src, /عدد الدفعات/, 'نية عدد الدفعات');
  assert.match(src, /المرتجعات: مرتجع بيع/, 'نية إجمالي المرتجعات');
  assert.match(src, /عدد الفواتير/, 'نية عدد الفواتير');
  assert.match(src, /عدد الموردين/, 'نية عدد الموردين');
});
