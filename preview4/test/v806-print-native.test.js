/* v806 — الطباعة على مسارها القياسي: قسم طباعة في نفس الصفحة + window.print()،
   والتنزيل احتياطي مضمون. مفيش تاب ومفيش blob كطريق أول. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const R = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('v806: الطباعة بتحط الورقة في الصفحة وتطبع المستند الأعلى', () => {
  const h = R('hsx7.js');
  assert.match(h, /function hsxPrintDoc\(html\)/);
  const i = h.indexOf('function hsxPrintDoc(html)');
  const seg = h.slice(i, i + 2200);
  assert.match(seg, /id = 'hsxPrintArea'/, 'قسم طباعة في الصفحة');
  assert.match(seg, /root\.print\(\)/, 'بيطبع المستند الأعلى');
  assert.match(seg, /hsx-printing/, 'كلاس بيخفي باقي الصفحة وقت الطباعة');
  assert.match(seg, /st:print-native/, 'متسجل');
});

test('v806: مسار الكشف مابيفتحش تاب ومابيعتمدش على blob كطريق أول', () => {
  const h = R('hsx7.js');
  const i = h.indexOf("hsxTrace('st:print'");
  const j = h.indexOf('hsxStDownload', i);
  const seg = h.slice(i, j > i ? j : i + 6000);
  assert.match(seg, /hsxPrintDoc\(__h2\)/, 'الطريق الأول هو الطباعة في الصفحة');
  assert.ok(seg.indexOf('hsxPrintDoc(__h2)') < seg.indexOf('createObjectURL'), 'الطباعة قبل التنزيل');
  assert.ok(!/root\.open\(/.test(seg), 'مفيش فتح تاب في مسار الكشف');
});

test('v806: CSS الطباعة موجودة ومابتأثرش على الشاشة', () => {
  const h = R('hsx7.js');
  assert.match(h, /#hsxPrintArea\{display:none\}/, 'مخفي على الشاشة');
  assert.match(h, /@media print\{html\.hsx-printing body>\*:not\(#hsxPrintArea\)\{display:none!important\}/, 'وقت الطباعة يظهر لوحده');
});

test('v806: كله في البناء المُسلَّم', () => {
  const min = R('hsx7.min.js');
  assert.match(min, /hsxPrintArea/);
  assert.match(min, /st:print-native/);
});
