/* v801 — أرقام الشاشة من غير «.00»، والمطبوع بيفضل بالقروش، وحقل البحث مايفقدش التركيز. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeSandbox } = require('./helpers/sandbox.js');
const ROOT = path.join(__dirname, '..');
const R = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('v801: money على الشاشة بيشيل .00 والقيمة العشرية بتفضل', () => {
  const sb = makeSandbox({});
  const m = sb.HSX._money;
  assert.equal(m(177670), '177,670', 'رقم صحيح من غير كسور');
  assert.equal(m(177670.5), '177,670.50', 'الكسر بيتعرض');
  assert.equal(m(-2500), '−2,500', 'السالب زي ما هو');
});

test('v801: في الطباعة القروش بتفضل', () => {
  const sb = makeSandbox({});
  sb.__hsxPrintMoney = true;
  assert.equal(sb.HSX._money(177670), '177,670.00', 'المطبوع بالقروش');
  sb.__hsxPrintMoney = false;
  assert.equal(sb.HSX._money(177670), '177,670');
});

test('v801: مسار الطباعة بيرفع العلم ويرجّعه', () => {
  const p = R('hsx-print.js');
  const i = p.indexOf('function statementPrintHtml(pp)');
  const seg = p.slice(i, i + 700);
  assert.match(seg, /__hsxPrintMoney = true/, 'العلم بيرتفع');
  const tail = p.slice(i);
  assert.match(tail, /__hsxPrintMoney = __prevPM/, 'والعلم بيترجع زي ما كان');
});

test('v801: مستمع إرجاع التركيز موجود', () => {
  const h = R('hsx7.js');
  assert.match(h, /addEventListener\('input', function \(ev\)/);
  assert.match(h, /setSelectionRange\(pos, pos\)/, 'بيرجّع مكان المؤشر');
  const min = R('hsx7.min.js');
  assert.match(min, /selectionStart/, 'موجود في البناء المُسلَّم');
});
