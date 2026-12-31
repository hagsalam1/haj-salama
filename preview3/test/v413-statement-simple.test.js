/* v413 — كشف الحساب بشكل مقروء: 5 أعمدة، سطر لكل حركة، 3 كروت، سطر بكلام عادي. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const HSX = fs.readFileSync(path.join(__dirname, '..', 'hsx7.js'), 'utf8');

function stDocBody() {
  const i = HSX.indexOf('function stDoc(kind, party, code, data, from, to)');
  /* v629: بدل نافذة رقم ثابت — لحد بداية الدالة اللي بعدها (النافذة الثابتة
     كانت بتعدّي على كود تاني بعد ما الملفات اتقسمت). */
  const end = HSX.indexOf('\n  function ', i + 10);
  return HSX.slice(i, end > i ? end : i + 14000);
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

/* v506 (طلب المالك 30/12: «كشف الحساب سهل خالص»): الكروت التلاتة والسطر الطويل
   اتشالوا من الطبعة، وبقى سطر واحد كبير «الباقي» وتحته «الباقي كتابة» و«إجمالي الحركة كتابة». */
test('v506: كشف الحساب سطر واحد كبير — الكروت التلاتة والسطر الطويل اتشالوا', () => {
  const b = stDocBody();
  assert.ok(!b.includes('bd-big3'), 'لسه فيه الكروت التلاتة في الطبعة');
  assert.ok(!b.includes('class="bd-plain"'), 'لسه فيه السطر الطويل في الطبعة');
  assert.match(b, /class="bd-bigrest"/);
  assert.match(b, /<b>الباقي كتابة:<\/b>/);
  /* v507 (قرار المالك 30/12): «الباقي كتابة» بس — سطر إجمالي الحركة اتشال. */
  assert.ok(!b.includes('إجمالي الحركة كتابة'), 'لسه فيه سطر إجمالي الحركة');
});

test('v506: البيان كلمة واحدة والملاحظات مش في الطبعة', () => {
  const b = stDocBody();
  assert.match(b, /__shortLabel\(r\)/);
  assert.ok(!/bd-note.*ملاحظة:/.test(b), 'لسه فيه ملاحظة مطبوعة في سطر الحركة');
  assert.ok(HSX.includes('function __shortLabel('), 'دالة البيان القصير مش موجودة');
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
