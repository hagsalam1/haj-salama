/* v796 — ممنوع نشر نسخة ناقصة: الإعلان مشروط بالصفوف، والرفع بيتوقف بالاسم. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');
const ROOT = path.join(__dirname, '..');
const R = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('v796: الحمولة ما بتعلنش ملف من غير صفوف', () => {
  const sb = makeSandbox({});
  loadData(sb, rawData({}));
  sb.HSX._force();
  sb.HSX._srcSet('sales', [{ number: '1', date: '2026-01-01', customer: 'عميل أ', total: 100, paid: 0 }], []);
  sb.HSX._srcSet('pay', [{ date: '2026-01-01', customer: 'عميل أ', amount: 10 }], []);
  sb.HSX._srcSet('debts', [{ code: '1', name: 'عميل أ', balance: 90 }], []);
  sb.HSX._srcSet('stock', [{ code: '9', name: 'صنف أ', bal: 5, value: 500 }], []);
  const pl = sb.HSX._packPayload();
  assert.ok(pl, 'الحمولة اتبنت');
  Object.keys(pl.files).forEach(function (k) {
    if (k === 'bak') {
      /* v804: صفوف الباك مش في payload.rows — الباك بيتحط في payload.bak */
      assert.ok(Number(pl.files.bak.rows) > 0, 'عدّاد الباك مش صفر: ' + pl.files.bak.rows);
      return;
    }
    assert.ok((pl.rows[k] || []).length > 0, 'كل ملف معلن عنده صفوف: ' + k);
  });
});

test('v796: الرفع بيتوقف لو ملف أساسي مش محمّل', () => {
  const sb = makeSandbox({});
  loadData(sb, rawData({}));
  sb.HSX._force();
  let err = null;
  /* مصدر واحد محمّل والباقي ناقص = رفعة ناقصة مرفوضة */
  sb.HSX._srcSet('sales', [{ number: '1', date: '2026-01-01', customer: 'عميل أ', total: 100, paid: 0 }], []);
  const r = sb.HSX._packPayload();
  err = r && r.err ? new Error(r.err) : null;
  assert.ok(err, 'البناء لازم يرمي');
  assert.match(String(err.message || ''), /الرفع اتوقف/, 'الرسالة بتقول الرفع اتوقف');
  assert.match(String(err.message || ''), /ملف الدفعات|ملف المديونات|ملف المخزون/, 'وبتسمّي الملف الناقص');
});

test('v796: البناء المُسلَّم فيه قاعدة الاكتمال', () => {
  const min = R('hsx7.min.js');
  assert.match(min, /INCOMPLETE_PAYLOAD/);
  assert.match(min, /الرفع اتوقف/);
});
