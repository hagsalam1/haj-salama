/* v399 — إصلاحات جولة الحالة الفاضية: عزل المشاريع، حجب شاشة الرفع، وتناسق النصوص. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const HSX = fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8');
const APP = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');

test('v399: عزل المشروع بيتأكد من projectId وقت التشغيل (مش من ثابت)', () => {
  assert.match(HSX, /function hsxProjectGuard\(\)/);
  assert.match(HSX, /HSXA\.fb\.db\.app\.options/);
  assert.ok((HSX.match(/hsxProjectGuard\(\);/g) || []).length >= 2, 'الحارس مش متنادى بعد تهيئة Firebase');
  assert.match(HSX, /HSX_PURGE_ONCE/);
});

test('v399: شاشة الرفع محجوبة عن غير المالك/المدير في كل المسارات', () => {
  const i = HSX.indexOf('function renderUpload()');
  const body = HSX.slice(i, i + 600);
  assert.match(body, /hsxCanSee\('upload'\)/, 'renderUpload من غير حارس');
  assert.match(HSX, /if \(key === 'upload' && !hsxCanSee\('upload'\)\)/, 'focusGo/focusGoNow من غير حارس');
});

test('v399: البانر بيتشال بعد تنزيل ناجح', () => {
  const i = HSX.indexOf("console.info('[HSX-SNAP] نزلت بيانات المنصة في");
  const before = HSX.slice(Math.max(0, i - 400), i);
  assert.match(before, /hsxSnapEmpty/, 'مفيش إزالة للبانر بعد النجاح');
  assert.match(before, /snapClearProblem/);
});

test('v399: نص المستندات مش «فاتورة»', () => {
  assert.ok(!/نزلت بيانات المنصة — ' \+ \(\(m && m\.invoices\) \|\| 0\) \+ ' فاتورة/.test(HSX));
  assert.match(HSX, /مستند/);
});

test('v399: الهيدر ما يعرضش تاريخ وهو فاضي', () => {
  assert.match(HSX, /لسه مفيش بيانات محمّلة/);
});

test('v399: مفيش نص Firestore تقني في رسالة الخطأ', () => {
  assert.ok(!/تعذّرت قراءة بيانات الحساب من Firestore/.test(HSX));
  assert.match(HSX, /مفيش نسخة مرفوعة على السحابة/);
});

test('v399: تقدم التنزيل بيظهر جزء X من Y + نسبة', () => {
  assert.match(HSX, /root\.__hsxDlText/);
  assert.match(APP, /__hsxDlText/);
});
