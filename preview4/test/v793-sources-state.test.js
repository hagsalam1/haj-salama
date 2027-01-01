/* v793 — «مصادر معلن عنها وما وصلتش»: الحالة بقت من اللي اتطبّق فعلًا،
   والتصحيح الذاتي بينزّل تاني لو حاجة ناقصة، وزرار «إعادة تنزيل النسخة»
   بيقول اللي لسه ناقص بدل ما ينجح وهو فاضي. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('v793: حالة المصادر بتتكتب بعد التطبيق من الصفوف المطبقة', () => {
  const h = R('hsx7.js');
  const i = h.indexOf('dl2:applied');
  assert.ok(i > 0);
  const after = h.slice(i, i + 1400);
  assert.match(after, /dl2:state/, 'علامة كتابة الحالة بعد التطبيق');
  assert.match(after, /e2\.shared = n2 > 0;/, 'الظهور من عدد الصفوف المطبقة');
  assert.match(after, /e2\.missing = n2 === 0;/, 'النقصان متسجل صريح');
  /* مفيش كتابة حالة قبل التطبيق */
  const before = h.slice(h.indexOf('var st = payload.files || {};'), h.indexOf('var __applyKeys = Object.keys(payload.rows || {});'));
  assert.ok(!/localStorage\.setItem\(SRC_KEY/.test(before), 'مفيش كتابة حالة قبل التطبيق');
});

test('v793: التصحيح الذاتي موجود وبيشتغل مرة واحدة لكل رفعة', () => {
  const h = R('hsx7.js');
  assert.match(h, /function hsxSelfHealSources\(\)/);
  const i = h.indexOf('function hsxSelfHealSources()');
  const seg = h.slice(i, i + 1800);
  assert.match(seg, /homeMissingSources\(\)/, 'بيتحقق من الناقص');
  assert.match(seg, /__selfHealTried === upId/, 'مرة واحدة لكل رفعة');
  assert.match(seg, /snapDownload\(\{ force: true \}\)/, 'تنزيل إجباري');
  assert.match(seg, /selfheal:start/, 'متسجل في التتبع');
});

test('v793: التنزيل الإجباري مايستناش تنزيل شغال', () => {
  const h = R('hsx7.js');
  assert.match(h, /if \(__snapDlP && !\(opts && opts\.force\)\) return __snapDlP;/);
});

test('v793: الإصلاح بيتحقق بعد التنزيل وبيقول الناقص', () => {
  const h = R('hsx7.js');
  const i = h.indexOf('function snapRepair()');
  const seg = h.slice(i, i + 2200);
  assert.match(seg, /homeMissingSources\(\)/, 'بيتحقق بعد التنزيل');
  assert.match(seg, /STILL_MISSING/, 'بيرفض لو لسه ناقص');
  assert.match(seg, /لسه مش على الجهاز/, 'الرسالة بتقول إيه الناقص');
});

test('v793: كل ده في البناء المُسلَّم', () => {
  const min = R('hsx7.min.js');
  assert.match(min, /selfheal:start/);
  assert.match(min, /dl2:state/);
  assert.match(min, /repair:check/);
});
