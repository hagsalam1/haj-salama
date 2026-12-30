/* v411 ثم v519 — أزرار كشف الحساب في درج الطرف.
   v411 كان بيطلب زرار «اطبع الكشف» جوه الدرج.
   v519 (طلب المستخدم 30/12): الزرار اتشال — الطباعة من أيقونة الطباعة فوق،
   والكشف بيظهر تلقائي. الاختبار بيقفل القرار الجديد عشان مايرجعش بالغلط. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const HSX = fs.readFileSync(path.join(__dirname, '..', 'hsx7.js'), 'utf8');

test('v519: مفيش زرار «اطبع الكشف» جوه درج الطرف', () => {
  assert.ok(!/id="pcPrintSt"/.test(HSX), 'زرار اطبع الكشف لسه موجود');
  assert.ok(!/id="pcPrintSt">/.test(HSX), 'نص الزرار لسه مربوط في الماركب');
});

test('v519: مفيش زرار «كشف حساب» منفصل جوه الدرج — الكشف بيظهر تلقائي', () => {
  assert.ok(!/id="pcStatement"[^>]*>كشف حساب</.test(HSX), 'زرار كشف حساب لسه في الماركب');
});

test('v519: تغيير الشخص أو التاريخين يعيد بناء الكشف من غير زرار', () => {
  const i = HSX.indexOf("['#stFrom', '#stTo'].forEach");
  assert.ok(i > 0, 'مفيش ربط لتغيير التاريخ');
  const body = HSX.slice(i, i + 400);
  assert.match(body, /onchange = go/);
  assert.match(body, /#stPick/);
});
