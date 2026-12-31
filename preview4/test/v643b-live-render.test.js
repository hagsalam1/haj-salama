/* v643b (بلاغ المراجع 31/12): الشاشات الحية بيترسمها hsx7 مش app.js — الإصلاحات
   الأربعة لازم تكون في hsx7 نفسه، والرسم القديم مايلغيهاش. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const H = fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8');

test('v643b: كارت المورد فيه data-sup-code + التفصيل اللي بيقفل على الرصيد', () => {
  assert.ok(/data-sup-code="' \+ esc\(s\.code\)/.test(H), 'data-sup-code موجود على كارت المورد');
  assert.ok(/مشتريات 2026 بدون مرتجعات/.test(H), 'التسمية الصح للمشتريات');
  assert.ok(/مرتجعات ' \+ money\(s\.returns \|\| 0\)/.test(H), 'المرتجعات ظاهرة');
  assert.ok(/أول المدة ' \+ \(s\.noOpening \? 'غير متاح' : money\(s\.openingUsed\)\)/.test(H), 'أول المدة ظاهر');
  assert.ok(/الحساب مقفول/.test(H) && /فرق في الحساب/.test(H), 'التحقق من القفل ظاهر');
});

test('v643b: الرئيسية فيها تحصيل داخل الفواتير + سداد نقدي', () => {
  assert.ok(/تحصيل داخل الفواتير: /.test(H));
  assert.ok(/سداد نقدي: /.test(H));
});

test('v643b: المخزون بيقول الصافي', () => {
  assert.ok(/السالب ' \+ __sfNegN \+ ' صنف بقيمة ' \+ money\(__sfNegVal\) \+ ' · الصافي = ' \+ money\(__sfAll\)/.test(H));
});

test('v643b: العنوان الفرعي بيتبع الشاشة', () => {
  assert.ok(/__VIEW_SUBS/.test(H), 'خريطة العناوين الفرعية موجودة');
  assert.ok(/if \(s && !arguments\[2\]\)/.test(H), 'الفرعي بيتحدث لما مفيش عنوان صريح');
});

test('v643b: hsx7.min.js متولد من hsx7.js (مش نسخة قديمة)', () => {
  const min = fs.readFileSync(path.join(ROOT, 'hsx7.min.js'), 'utf8');
  assert.ok(/data-sup-code/.test(min), 'الملف المصغّر فيه التعديل');
  assert.ok(/الحساب مقفول/.test(min), 'نص التحقق في المصغّر');
  assert.ok(min.length > 100000, 'الملف المصغّر مش فاضي');
});
