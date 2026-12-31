/* v582 — التفقيط: مطابقة العدد والمعدود + المبلغ السالب.
   الاختبار بينادي الدالة فعلًا على مكتبة التفقيط الحقيقية (vendor/tafqeet.min.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');

function tfq() {
  const sb = { console };
  sb.window = sb;
  vm.createContext(sb);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'vendor/tafqeet.min.js'), 'utf8'), sb, { filename: 'tafqeet.min.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'vendor/tafqeet-wrapper.js'), 'utf8'), sb, { filename: 'tafqeet-wrapper.js' });
  return sb.HSX_TFQ;
}

test('v582: الواحد — «جنيه واحد» مش «واحد جنيه»', () => {
  const a = tfq().amount(1);
  assert.match(a, /جنيه واحد/);
  assert.ok(!/واحد جنيه/.test(a), 'لسه «واحد جنيه»: ' + a);
});

test('v582: الاثنان — «جنيهان» من غير «اثنان»', () => {
  const a = tfq().amount(2);
  assert.match(a, /جنيهان/);
  assert.ok(!/اثنان/.test(a), 'لسه فيه «اثنان»: ' + a);
});

test('v582: ٣–١٠ جمع، ١١–٩٩ مفرد منصوب', () => {
  const T = tfq();
  [3, 5, 10].forEach(n => assert.match(T.amount(n), /جنيهات/, n + ' لازم تكون جنيهات: ' + T.amount(n)));
  [11, 21, 99].forEach(n => assert.match(T.amount(n), /جنيهًا/, n + ' لازم تكون جنيهًا: ' + T.amount(n)));
});

test('v582: ١٠٠+ حسب آخر رقمين', () => {
  const T = tfq();
  assert.match(T.amount(100), /مائة جنيه لا غير/);
  assert.match(T.amount(200), /مائتا جنيه لا غير/);
  assert.match(T.amount(1200), /ألف ومائتا جنيه لا غير/);
  assert.match(T.amount(2000), /ألفا جنيه لا غير/);
  assert.match(T.amount(11000), /أحد عشر ألف جنيه لا غير/);
  assert.match(T.amount(1000000), /مليون جنيه لا غير/);
  assert.match(T.amount(101), /مائة وواحد جنيهًا/);
});

test('v582: الكسور والقرش', () => {
  const T = tfq();
  assert.match(T.amount(0.01), /قرش واحد/);
  assert.match(T.amount(0.75), /خمسة وسبعون قرشًا/);
  assert.match(T.amount(5800.75), /خمسة آلاف وثمانمائة جنيه وخمسة وسبعون قرشًا/);
  assert.match(T.amount(0), /صفر جنيه لا غير/);
});

test('v582: المبلغ السالب — «دائن» ومفيش «سالب»', () => {
  const T = tfq();
  const a = T.amount(-5);
  assert.ok(!/سالب/.test(a), 'لسه فيه «سالب»: ' + a);
  assert.match(a, /دائن/, 'مفيش «دائن»: ' + a);
  assert.match(a, /خمسة جنيهات/, 'صيغة العدد غلط في السالب: ' + a);
  const b = T.amount(-5800.75);
  assert.match(b, /دائن/);
  assert.ok(!/سالب/.test(b));
});

test('v582: المبالغ الكبيرة زي ما هي', () => {
  const a = tfq().amount(1234567.89);
  assert.match(a, /مليون ومائتان وأربعة وثلاثون ألفًا وخمسمائة وسبعة وستون جنيهًا وتسعة وثمانون قرشًا/);
});
