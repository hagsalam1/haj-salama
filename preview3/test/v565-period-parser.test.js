/* v565/v567 (جولة 11 و12 — 31/12): محلل الفترة. الاختبارات دي **بتنادي الدالة**
   وتتحقق من النتيجة، مش من نص الكود. البيانات وهمية (آخر يوم فيها 2026-02-06). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

const sb = makeSandbox();
loadData(sb, rawData());
const per = (q) => sb.HSX._askPeriod(q);

test('v565: نطاق بتاريخ كامل بيستخدم السنة المكتوبة للطرفين', () => {
  const r = per('من 1/12/2025 إلى 31/12/2025');
  assert.equal(r.from, '2025-12-01');
  assert.equal(r.to, '2025-12-31');
});

test('v565: الفترة المقلوبة بترجع unknown مش فترة فاضية', () => {
  const r = per('من 15/12 إلى 15/1');
  assert.equal(r.unknown, true);
  assert.equal(r.reason, 'reversed');
});

test('v565: سنة برقمين بتتحول صح (12/26 = ديسمبر 2026)', () => {
  const r = per('شهر 12/26');
  assert.equal(r.from, '2026-12-01');
  assert.equal(r.to, '2026-12-31');
});

test('v565: شهر مش موجود = unknown', () => {
  const r = per('شهر 13/2026');
  assert.equal(r.unknown, true);
});

test('v565: نطاق بأسماء الشهور بيغطي الشهور كلها', () => {
  const r = per('من يناير إلى مارس');
  assert.equal(r.from, '2026-01-01');
  assert.equal(r.to, '2026-03-31');
});

test('v565: آخر يوم في الشهر محسوب مش 31 ثابتة', () => {
  assert.equal(per('شهر 2/2026').to, '2026-02-28');
  assert.equal(per('شهر 11/2026').to, '2026-11-30');
});

test('v567: آخر شهرين = شهرين كاملين مش يوم واحد', () => {
  const r = per('آخر شهرين');
  assert.equal(r.unknown, undefined);
  assert.equal(r.to, '2026-02-06');
  assert.equal(r.from, '2025-12-09');   /* 60 يوم لآخر يوم في البيانات */
});

test('v567: آخر 3 أسابيع و آخر يومين', () => {
  assert.equal(per('آخر 3 أسابيع').from, '2026-01-17');
  assert.equal(per('آخر يومين').from, '2026-02-05');
});

test('v567: النهاردة وامبارح بالنسبة لتاريخ البيانات', () => {
  assert.equal(per('النهاردة').from, '2026-02-06');
  assert.equal(per('امبارح').from, '2026-02-05');
  assert.equal(per('امبارح').to, '2026-02-05');
});

test('v567: الأسبوع اللي فات = الأسبوع التقويمي السابق (بداية السبت)', () => {
  const r = per('الأسبوع اللي فات');
  /* 2026-02-06 جمعة → الأسبوع الحالي يبدأ السبت 31/1، فاللي فات 24/1 → 30/1 */
  assert.equal(r.from, '2026-01-24');
  assert.equal(r.to, '2026-01-30');
});

test('v565: صيغة فيها إشارة زمنية مش مفهومة = unknown مش «كل الفترة»', () => {
  const r = per('مبيعات في فترة غريبة');
  assert.equal(r.unknown, true);
});

test('v565: سؤال مفيهوش فترة أصلاً = كل الفترة', () => {
  const r = per('إجمالي المبيعات');
  assert.equal(r.label, 'كل الفترة');
  assert.equal(r.from, '');
});
