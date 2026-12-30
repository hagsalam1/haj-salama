import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const src = fs.readFileSync(path.join(root, 'hsx7.js'), 'utf8');
const tools = fs.readFileSync(path.join(root, 'hs-ai-tools.js'), 'utf8');

/* v565 (جولة 11 — 31/12): محلل الفترة. القاعدة: أي تعبير زمني مش مفهوم = تصريح،
   ممنوع أي default صامت، وكل تاريخ بيتحقق قبل ما يدخل الاستعلام. */
test('v565: آخر يوم في الشهر بيتحسب فعليًا مش 31 ثابتة', () => {
  assert.match(src, /function monthEndDay\(yy, mm\)/);
  /* السماح الوحيد: احتياط جوّه monthEndDay لو Date رمت خطأ. */
  var hard = (src.match(/padStart\(2, '0'\) \+ '-31'/g) || []).length;
  assert.ok(hard <= 1, 'ممنوع تركيب -31 ثابتة برّه monthEndDay');
  var fn = src.slice(src.indexOf('function monthEndDay'), src.indexOf('function monthEndDay') + 400);
  if (hard === 1) assert.match(fn, /catch \(e\) \{ return .*'-31'; \}/);
});

test('v565: تحقق من الشهر واليوم وترتيب الفترة', () => {
  assert.match(src, /if \(!\(yy >= 1900 && yy <= 2100\) \|\| !\(mm >= 1 && mm <= 12\)\) return null;/);
  assert.match(src, /if \(f > tt\) return unk\('reversed'/);
  assert.match(src, /return unk\('invalid', 'رقم الشهر لازم يكون من 1 لـ12'\)/);
});

test('v565: صيغ مش مفهومة بترجع unknown مش «كل الفترة»', () => {
  assert.match(src, /if \(\/شهر\|سنة\|سنه\|عام\|فترة\|ربع\|نص\|نصف\|يوم\|اسبوع\|أسبوع\|من\\s\|إلى\|الى\|لـ\|خلال\|بين\|اخر\|آخر\/\.test\(t\)\) return unk\('format'/);
  assert.match(src, /if \(per && per\.unknown\) return Promise\.resolve/);
});

test('v565: المساعد بيمر على محلل الفترة الموحد قبل أي default', () => {
  assert.match(tools, /root\.HSX\._askPeriod\) \? root\.HSX\._askPeriod\(question\)/);
  assert.match(tools, /مفيش أرقام اتحسبت على فترة غلط/);
});
