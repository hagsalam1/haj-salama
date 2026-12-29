/* v411 — زرار «اطبع الكشف» جوه درج كشف الحساب (طلب المالك). */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const HSX = fs.readFileSync(path.join(__dirname, '..', 'hsx7.js'), 'utf8');

test('v411: زرار «اطبع الكشف» موجود جوه درج الطرف', () => {
  assert.match(HSX, /id="pcPrintSt">' \+ ico\('printer'\) \+ 'اطبع الكشف/);
});

test('v411: الزرار بينده نفس مسار الطباعة اللي بيطلع ورقة الكشف', () => {
  const i = HSX.indexOf("var _pst = $('pcPrintSt');");
  assert.ok(i > 0, 'مفيش ربط للزرار');
  const body = HSX.slice(i, i + 400);
  assert.match(body, /printScreen\(\)/);
});

test('v411: الزرار جوه صف أزرار الدرج (pc-btns) مش بره', () => {
  const i = HSX.indexOf('class="pc-btns"');
  const body = HSX.slice(i, i + 900);
  assert.ok(body.includes('id="pcPrintSt"'), 'الزرار مش جوه pc-btns');
});
