/* v578 — مكتبة فشلت في التحميل لازم تتجرّب تاني في نفس الجلسة (من غير reload).
   الاختبار بينادي الدالة فعلًا على DOM مزيّف: فشل → محاولة جديدة → نجاح. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeSandbox } = require('./helpers/sandbox.js');
const ROOT = path.join(__dirname, '..');

function env() {
  const sb = makeSandbox();
  const made = [];
  sb.document.head.appendChild = function (el) { made.push(el); return el; };
  return { sb, made };
}

test('v578: مكتبة فشلت → المحاولة التانية بتحصل فعلًا وبتنجح', async () => {
  const { sb, made } = env();
  const first = sb.HSX._loadJs('vendor/exceljs.min.js');
  assert.equal(made.length, 1, 'مفيش محاولة تحميل أولى');
  made[0].onerror();
  assert.equal(await first, false, 'الفشل مش راجع false');

  const second = sb.HSX._loadJs('vendor/exceljs.min.js');
  assert.equal(made.length, 2, 'الفشل اتخزن للأبد — مفيش محاولة تانية');
  made[1].onload();
  assert.equal(await second, true, 'المحاولة التانية مش ناجحة');
});

test('v578: الفشل المتكرر مايكسرش المحاولات الجديدة', async () => {
  const { sb, made } = env();
  for (let i = 0; i < 3; i++) {
    const p = sb.HSX._loadJs('vendor/pdf-lib.min.js');
    assert.equal(made.length, i + 1, 'المحاولة رقم ' + (i + 1) + ' مش حصلت');
    made[i].onerror();
    assert.equal(await p, false);
  }
  const last = sb.HSX._loadJs('vendor/pdf-lib.min.js');
  assert.equal(made.length, 4, 'بعد 3 فشل مفيش محاولة رابعة');
  made[3].onload();
  assert.equal(await last, true);
});

test('v578: مسح الفاشل عند رجوع النت', async () => {
  const { sb, made } = env();
  const p = sb.HSX._loadJs('vendor/html2canvas.min.js');
  made[0].onerror();
  await p;
  sb.HSX._vendorForgetFailed();
  const again = sb.HSX._loadJs('vendor/html2canvas.min.js');
  assert.equal(made.length, 2, 'مسح الفاشل مأثرش');
  made[1].onload();
  assert.equal(await again, true);
});

test('v578: المكتبة الناجحة بتفضل متخزنة (مفيش تحميل مكرر)', async () => {
  const { sb, made } = env();
  const p = sb.HSX._loadJs('vendor/jspdf.umd.min.js');
  made[0].onload();
  assert.equal(await p, true);
  const again = sb.HSX._loadJs('vendor/jspdf.umd.min.js');
  assert.equal(made.length, 1, 'مكتبة ناجحة اتحمّلت مرتين');
  assert.equal(await again, true);
});
