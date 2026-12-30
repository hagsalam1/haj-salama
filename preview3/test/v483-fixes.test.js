/* v483 — تاريخ شريط الأوفلاين من مصدر الشارة + توست التثبيت المضمون. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('v484 تاريخ البيانات من بيانات الباك نفسها (مش آخر تحديث ولا تاريخ اليوم)', () => {
  const h = R('hsx7.js');
  const i = h.indexOf('function dataDayText()');
  const seg = h.slice(i, i + 700);
  assert.match(seg, /d\.meta && \(d\.meta\.day \|\| d\.meta\.period_to\)/, 'من ميتا البيانات');
  assert.match(seg, /__snapMeta/, 'بديل: ميتا النسخة');
  assert.ok(seg.indexOf('refDay()') < 0, 'ممنوع refDay (بيرجع تاريخ اليوم كبديل)');
  const a = R('app.js');
  /* v540: HSX بقى بيتقرا من window بس (eslint no-undef) — نفس السلوك بالحرف. */
  assert.match(a, /var __H = window\.HSX; if \(__H && __H\._dataDay\) day = String\(__H\._dataDay\(\) \|\| ''\)/);
  assert.match(a, /تاريخ البيانات غير معروف/);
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
