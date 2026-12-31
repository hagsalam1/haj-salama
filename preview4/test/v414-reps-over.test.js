/* v414 — «دفع زيادة» مايتخصمش من آجل المناديب. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const HSX = fs.readFileSync(path.join(__dirname, '..', 'hsx7.js'), 'utf8');

test('v414: السالب بيتجمع في over مش في remaining', () => {
  const i = HSX.indexOf('function repFileAgg()');
  const b = HSX.slice(i, i + 6500);
  assert.match(b, /var __neg = rm < 0 \? -rm : 0;/);
  assert.match(b, /o\.remaining \+= \(rm > 0 \? rm : 0\); o\.over \+= __neg;/);
  assert.match(b, /all\.remaining \+= \(rm > 0 \? rm : 0\); all\.over \+= __neg;/);
  assert.match(b, /dd\.remaining \+= \(rm > 0 \? rm : 0\); dd\.over \+= __neg;/);
  assert.match(b, /mm\.remaining \+= \(rm > 0 \? rm : 0\); mm\.over \+= __neg;/);
});

test('v414: «دفع زيادة» بتظهر جنب باع آجل لما تكون موجودة', () => {
  /* v662 (طلب صاحب المنصة 31/12): التسمية بقت «دفع زيادة عن المطلوب» جنب
     «متبقي على العملاء» — نفس الرياضة، اسم أوضح. */
  assert.match(HSX, /دفع زيادة عن المطلوب ' \+ money\(o\.over\)/);
  assert.match(HSX, /<span>متبقي على العملاء<\/span>/);
});
