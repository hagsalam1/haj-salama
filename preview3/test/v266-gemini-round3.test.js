/* v266 — دفعة Gemini التالتة: المخزون (موجب بس) · صفوف التذييل · تواريخ الملفات · أرقام الفواتير.
   كل الأسماء والأرقام هنا وهمية. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');
const round2 = n => Math.round(Number(n) * 100) / 100;

function env(over) {
  const sb = makeSandbox();
  const D = loadData(sb, rawData(over || {}));
  return { sb, D };
}

test('قيمة المخزون: 1000 موجب وسالب −200 بره القيمة', () => {
  const { sb } = env();
  sb.HSX._srcSet('stock', [
    { item: 'صنف أ', code: '9', bal: 10, value: 1000 },
    { item: 'صنف ب', code: '8', bal: -2, value: -200 }
  ]);
  const t = sb.HSX._stockFileTotals();
  assert.equal(t.ok, true);
  assert.equal(round2(t.positiveValue), 1000);
  assert.equal(round2(t.negativeValue), -200);
  assert.equal(t.negativeItems, 1);
});

test('صف تذييل في ملف الجرد مش صنف ومش بيقلب القيمة لـ«غير متاح»', () => {
  const { sb } = env();
  const rows = [
    ['اسم الصنف', 'كود الصنف', 'الوحدة', 'وارد', 'صادر', 'الباقي', 'اجمالي السعر'],
    ['صنف أ', '9', 'قطعه', 20, 10, 10, 1000],
    ['صنف ب', '8', 'قطعه', 1, 3, -2, -200],
    ['الإجمالي', '', '', '', '', '', null]
  ];
  const norm = sb.HSX._stockNormalize(rows);
  assert.equal(norm.length, 2, 'صف التذييل دخل كصنف');
  sb.HSX._srcSet('stock', norm);
  const t = sb.HSX._stockFileTotals();
  assert.equal(t.valueKnown, true, 'صف التذييل خلّى القيمة غير متاحة');
  assert.equal(round2(t.positiveValue), 1000);
});

test('normDate بيفهم تواريخ ملفات حساباتي ويطلع ISO', () => {
  const { sb } = env();
  assert.equal(sb.HSX._normDate('9-9-2026 9:15:00'), '2026-09-09');
  assert.equal(sb.HSX._normDate('1-1-2025 1'), '2025-01-01');
  assert.equal(sb.HSX._normDate('2026-06-30'), '2026-06-30');
});

test('رقم الفاتورة 5555.0 في الملف يطابق 5555 في الباك', () => {
  const { sb } = env();
  sb.HSX._srcSet('sales', [{ customer: 'عميل أ', number: '5555.0', total: 1200, paid: 300, date: '2026-02-01' }]);
  const m = sb.HSX._salesFileMap();
  assert.ok(m['5555'], 'المفتاح اتخزن خام (5555.0) بدل ما يتوحّد');
  assert.equal(round2(m['5555'].total), 1200);
  assert.equal(sb.HSX._docNoKey('١٢٣٤'), '1234');
  assert.equal(sb.HSX._docNoKey('1234'), '1234');
});

test('صف «الإجمالي» في ملف المديونات مش عميل', () => {
  const { sb } = env();
  const rows = [
    ['اسم العميل', 'الرصيد', 'الموبايل'],
    ['عميل أ', 500, '0100'],
    ['الإجمالي', 99999, ''],
    ['المجموع', 99999, '']
  ];
  const norm = sb.HSX._srcNorm('debts', rows);
  assert.equal(norm.length, 1, 'صفوف التذييل اتحسبت عملاء');
  assert.equal(norm[0].customer, 'عميل أ');
});
