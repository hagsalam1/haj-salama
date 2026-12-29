/* v413 — كشف الحساب بشكل مقروء: 5 أعمدة، سطر لكل حركة، 3 كروت، سطر بكلام عادي. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const HSX = fs.readFileSync(path.join(__dirname, '..', 'hsx7.js'), 'utf8');

function stDocBody() {
  const i = HSX.indexOf('function stDoc(kind, party, code, data, from, to)');
  return HSX.slice(i, i + 12000); /* v445: نافذة أوسع — دالة الكشف كبرت بحساب stmtMath */
}

test('v413: أعمدة الكشف خمسة: التاريخ · البيان · عليه · دفع · الباقي', () => {
  const b = stDocBody();
  for (const h of ['>التاريخ<', '>البيان<', '>عليه<', '>دفع<', '>الباقي<']) assert.ok(b.includes(h), 'ناقص: ' + h);
  assert.ok(!b.includes('>مدين<'), 'لسه فيه «مدين»');
  assert.ok(!b.includes('>دائن<'), 'لسه فيه «دائن»');
});

test('v413: الرصيد الجاري عمود واحد والجملة الطويلة تحت السطر اتشالت', () => {
  const b = stDocBody();
  assert.ok(!b.includes('الرصيد بعدها'), 'لسه فيه جملة «الرصيد بعدها» تحت كل سطر');
  assert.match(b, /class="n r">' \+ __signed\(__run\)/);
});

test('v413: التلات كروت + السطر المفهوم في آخر الكشف', () => {
  const b = stDocBody();
  assert.match(b, /var __salesLbl = isSup \? 'إجمالي المشتريات' : 'إجمالي المبيعات'/);
  assert.match(b, /var __paidLbl = isSup \? 'إجمالي اللي دفعناه' : 'إجمالي المدفوعات'/);
  assert.match(b, /class="bd-plain"/);
});

test('v413: أزرار الفترة السريعة (هذا الشهر · الشهر اللي فات · آخر 3 شهور · الكل)', () => {
  for (const q of ['data-st-q="month">هذا الشهر', 'data-st-q="lastmonth">الشهر اللي فات', 'data-st-q="last3">آخر 3 شهور', 'data-st-q="all">الكل']) {
    assert.ok(HSX.includes(q), 'ناقص: ' + q);
  }
  assert.match(HSX, /q === 'last3'\) \{ stFrom = iso\(new Date\(d0\.getFullYear\(\), d0\.getMonth\(\) - 2, 1\)\)/);
});

test('v413: اتجاه الباقي من balDir (كارت المورد مش بيقول «لينا» والسطر «علينا»)', () => {
  const b = stDocBody();
  assert.match(b, /var lblRest = 'الباقي ' \+ balDir\(isSup, __rest\)\.text/);
});
