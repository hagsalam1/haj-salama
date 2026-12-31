/* v491 — شريط التنزيل: النسبة من البايتات اللي وصلت فعلاً، والنص «جزء X من Y» مع النسبة. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const HSX = fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8');

test('v491: النسبة محسوبة من البايتات الواصلة مش من عدد الأجزاء', () => {
  assert.match(HSX, /__dlGotBytes \+= __u8\.length/);
  assert.match(HSX, /__dlGotBytes \/ __tot/);
  assert.ok(!/\(__doneN \/ Math\.max\(1, m\.chunks\)\) \* 55/.test(HSX), 'لسه فيه حساب بالنسبة من عدد الأجزاء');
});

test('v491: نص التنزيل بيقول «جزء X من Y» وبعده النسبة', () => {
  assert.match(HSX, /'بينزّل البيانات — جزء ' \+ __doneN \+ ' من ' \+ m\.chunks/);
  assert.match(HSX, /var __line = pct \? \(String\(txt \|\| ''\) \+ ' · ' \+ Math\.round\(pct\) \+ '%'\)/);
});

test('v491: قبل أول بايت مفيش نسبة وهمية — شريط متحرك', () => {
  assert.match(HSX, /function hsxDlInd\(\)/);
  assert.match(HSX, /@keyframes hsxDlInd\{/);
  assert.match(HSX, /if \(pct && __dlGotBytes > 0\) \{ hsxDlDet\(pct\)/);
  assert.match(HSX, /hsxDlReset\(\);\s*\n?\s*try \{ __dlTotalBytes/);
});

test('v491: الفشل وإعادة المحاولة بيصفّروا العدادات ويرجعوا للشريط المتحرك', () => {
  const i = HSX.indexOf('function hsxDlFailUi(msg)');
  const body = HSX.slice(i, i + 1400);
  assert.match(body, /hsxDlReset\(\)/);
  assert.match(body, /hsxDlInd\(\)/);
  assert.match(body, /bar\.style\.animation = 'none'/);
});
