/* v483 — تاريخ شريط الأوفلاين من مصدر الشارة + توست التثبيت المضمون. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('v483 تاريخ البيانات من badgeInfo', () => {
  const h = R('hsx7.js');
  assert.match(h, /function dataDayText\(\) \{[\s\S]{0,120}badgeInfo\(\)/);
  assert.match(h, /_dataDay: dataDayText/);
  const a = R('app.js');
  assert.match(a, /if \(window\.HSX && HSX\._dataDay\) day = String\(HSX\._dataDay\(\) \|\| ''\)/);
});

test('v483 توست مضمون لل تثبيت', () => {
  const h = R('hsx7.js');
  assert.match(h, /function hsxToast\(t\)/);
  assert.match(h, /id = 'hsxToastX'/);
  assert.match(h, /var say = function \(t\) \{ hsxToast\(t\); \}/);
});

test('v483 معالج التثبيت بالتفويض', () => {
  const h = R('hsx7.js');
  assert.match(h, /closest\('#hsxInstallMore'\)/);
  assert.match(h, /try \{ hsxInstall\(\); \} catch \(err\) \{ hsxToast\(/);
});
