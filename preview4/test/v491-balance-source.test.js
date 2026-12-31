/* v491 — مصدر رصيد العميل واحد: `balance` (ملف المديونات) قبل `balance_current`.
   `balance_current` بيسيب السدادات النقدية المستقلة بره الحساب (فرق 5,439,933.02). */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('v491: مفيش مسار عرض بيفضّل balance_current على balance', () => {
  ['app.js', 'hsx7.js', 'hs-tools.js', 'core.js'].forEach(f => {
    const src = R(f);
    const bad = src.match(/balance_current\s*!=\s*null\s*\?\s*\w+\.balance_current\s*:\s*\w+\.balance/g) || [];
    assert.equal(bad.length, 0, f + ' لسه بيفضّل balance_current: ' + bad[0]);
  });
});

test('v491: app.js بياخد balance أولًا', () => {
  /* v658 (أمر صاحب المنصة 31/12): الرقم الوحيد المعروض = balance — مفيش رجوع
     لـbalance_current خالص، فالتأكيد بقى على إن المصدر هو balance بس. */
  const app = R('app.js');
  assert.match(app, /balance: \(c\.balance != null \? Number\(c\.balance\) : null\)/);
  assert.ok(!/balance_current/.test(app.replace(/\/\*[\s\S]*?\*\//g, '')), 'مفيش balance_current في كود العرض');
});

test('v491: أدوات المساعد بتقرا balance أولًا', () => {
  const t = R('hs-tools.js');
  const i = t.indexOf('if (c.balance != null && isFinite(Number(c.balance))) return r2(Number(c.balance));');
  assert.ok(i > 0, 'مفيش قراءة لـbalance في hs-tools');
  /* داخل نفس الدالة: قراءة balance_current بعد قراءة balance */
  const seg = t.slice(i, i + 300);
  assert.ok(seg.indexOf('balance_current') > 0, 'مفيش fallback لـbalance_current');
});

test('v491: الرصيد الحالي (to فاضي) بيروح لرقم ملف المديونات زي الكارت', () => {
  const src = R('hsx7.js');
  assert.ok(src.indexOf('var __atEnd = !to || (!__end || String(to) >= __end);') > 0,
    'شرط __atEnd رجع يتخطى الحالة الحالية (to فاضي) — الرصيد هيختلف عن الكارت');
  assert.equal(/var __atEnd = !!to &&/.test(src), false,
    'لسه فيه !!to — الرصيد الحالي هيتحسب من الكشف بدل رقم الملف');
});

test('v491: المساعد بياخد رصيد العميل من نفس دالة الشاشة', () => {
  const src = R('hsx7.js');
  assert.ok(src.indexOf("b = custBalAsOf(c2, '');") > 0, 'المساعد مش بياخد الرصيد من custBalAsOf');
});
