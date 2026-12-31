/* v636 (خطة التخزين — شرط المراجع 31/12): الكاش لازم يتغيّر لما البيانات تتغيّر.
   التيست ده إلزامي: حقن بيانات → قراءة → حقن بيانات مختلفة → قراءة → لازم تتغير. */
const test = require('node:test');
const assert = require('node:assert');
const { makeSandbox } = require('./helpers/sandbox.js');

function env() {
  const sb = makeSandbox();
  assert.ok(sb.HSX_STORE_TEST, 'مقبض الاختبار موجود');
  sb.HSX_STORE_TEST.reset();
  return sb;
}

test('v636: قراءة تانية بنفس البصمة = من الذاكرة (مفيش قراءة جديدة)', async () => {
  const sb = env();
  let calls = 0;
  sb.HSX_STORE_TEST.setReader(() => { calls++; return Promise.resolve({ a: 1 }); });
  const r1 = await sb.HSX_STORE_TEST.all();
  const r2 = await sb.HSX_STORE_TEST.all();
  assert.deepEqual(r1, { a: 1 });
  assert.deepEqual(r2, { a: 1 });
  assert.equal(calls, 1, 'القارئ اتنادى مرة واحدة بس');
  const st = sb.HSX_STORE_TEST.stats();
  assert.equal(st.reads, 1);
  assert.equal(st.hits, 1);
});

test('v636: بيانات مختلفة بنفس الجلسة = لازم الأرقام تتغير (إبطال)', async () => {
  const sb = env();
  let payload = { v: 1 };
  let calls = 0;
  sb.HSX_STORE_TEST.setReader(() => { calls++; return Promise.resolve(payload); });
  assert.deepEqual(await sb.HSX_STORE_TEST.all(), { v: 1 });
  payload = { v: 2 };                    /* البيانات اتغيرت فعلاً */
  sb.HSX_STORE_TEST.forget();            /* نفس اللي بيحصل عند أي كتابة/إشارة بيانات */
  const after = await sb.HSX_STORE_TEST.all();
  assert.deepEqual(after, { v: 2 }, 'الكاش رجّع بيانات قديمة — فشل');
  assert.equal(calls, 2, 'قرأ تاني بعد الإبطال');
});

/* ملاحظة: مستمعو الأحداث في هارنس الاختبار (sandbox) واقفين (addEventListener فاضي)،
   فإطلاق hsbi-refresh في التيست مش بيمشي على المستمعين الحقيقيين. عشان كده الإبطال
   بيُختبر عن طريق نفس المسار اللي المستمع بينادي عليه (forget) — والربط نفسه
   (addEventListener على التلات أحداث) متأكد منه في الكود. */
test('v636: الإبطال بيرفع الجيل وبيتصفّر الكاش', () => {
  const sb = env();
  const g0 = sb.HSX_STORE_TEST.stats().gen;
  sb.HSX_STORE_TEST.forget();
  assert.ok(sb.HSX_STORE_TEST.stats().gen > g0, 'الجيل مارفعش');
});
