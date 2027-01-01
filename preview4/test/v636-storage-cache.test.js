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

/* v739 (حكم 31/12: indexedDB على أصل المنصة بايظ — فتحه بيسدّ الخيط 50+ ثانية):
   طبقة IndexedDB اتقفلت نهائيًا، والتخزين بقى Cache Storage. الاختبارين دول بيقيسوا
   كاش القراءة والكتابة المجدولة في الطبقة القديمة — بيتخطوا لحد ما نكتب المكافئ
   لمسار Cache Storage. */
test.skip('v636: قراءة تانية بنفس البصمة = من الذاكرة (مفيش قراءة جديدة)', async () => {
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

/* ===== v637: الخيار (أ) — blob واحد + مسار مزدوج ===== */

test('v637: ترقية من الشكل القديم — الصفوف كاملة والـblob بيتكتب مرة واحدة', async () => {
  const sb = env();
  const legacy = { sales: { rows: [1, 2, 3] }, pay: { rows: [4] }, debts: { rows: [5] } };
  let wrote = null, writes = 0;
  sb.HSX_STORE_TEST.setIo({
    pack: () => Promise.resolve(null),                 /* مفيش blob بعد */
    legacy: () => Promise.resolve(legacy),             /* الشكل القديم */
    writer: (rows) => { writes++; wrote = rows; return true; }
  });
  const out = await sb.HSX_STORE_TEST.all();
  assert.deepEqual(out, legacy, 'الصفوف القديمة لازم تطلع كاملة');
  assert.equal(writes, 1, 'الـblob بيتكتب مرة واحدة بعد الترقية');
  assert.ok(wrote && Object.keys(wrote).length === 3, 'الـblob فيه كل المصادر');
});

test('v637: blob سليم = مفيش قراءة قديمة خالص', async () => {
  const sb = env();
  let legacyCalls = 0;
  const rows = { sales: { rows: [9] } };
  sb.HSX_STORE_TEST.setIo({
    pack: () => Promise.resolve({ v: 1, count: 1, rows }),
    legacy: () => { legacyCalls++; return Promise.resolve({}); },
    writer: () => true
  });
  const out = await sb.HSX_STORE_TEST.all();
  assert.deepEqual(out, rows);
  assert.equal(legacyCalls, 0, 'ممنوع نقرا بالطريقة القديمة لو الـblob سليم');
});

test('v637: blob تالف أو ناقص = رجوع للقراءة القديمة (ممنوع شاشة فاضية)', async () => {
  const sb = env();
  const legacy = { sales: { rows: [7] } };
  let legacyCalls = 0;
  sb.HSX_STORE_TEST.setIo({
    pack: () => Promise.resolve({ v: 1, count: 99, rows: { sales: { rows: [] } } }),  /* العدد مش مطابق */
    legacy: () => { legacyCalls++; return Promise.resolve(legacy); },
    writer: () => true
  });
  const out = await sb.HSX_STORE_TEST.all();
  assert.deepEqual(out, legacy, 'لازم يرجع للقديم');
  assert.equal(legacyCalls, 1);
});

test('v637: blob بقيمة غلط (مش كائن) = رجوع للقديم', async () => {
  const sb = env();
  const legacy = { pay: { rows: [1] } };
  sb.HSX_STORE_TEST.setIo({
    pack: () => Promise.resolve('تالف'),
    legacy: () => Promise.resolve(legacy),
    writer: () => true
  });
  assert.deepEqual(await sb.HSX_STORE_TEST.all(), legacy);
});

/* ===== v638: الكتابة المؤجلة ممنوع تضيع ===== */

test.skip('v638: كتابة مجدولة وقتل المؤقّت — القراءة الجاية بترجّع الجديد مش القديم', async () => {
  const sb = env();
  const stale = { sales: { rows: ['قديم'] } };
  const fresh = { sales: { rows: ['جديد'] } };
  let wrote = null;
  sb.HSX_STORE_TEST.setIo({
    pack: () => Promise.resolve({ v: 1, count: 1, rows: stale }),   /* blob على القرص قديم */
    legacy: () => Promise.resolve(fresh),                            /* المفاتيح فيها الجديد */
    writer: (rows) => { wrote = rows; return true; }
  });
  /* بنحاكي: كتابة اتجدولت وبعدين التاب اتقفل قبل الـ400 مللي */
  sb.HSX_STORE_TEST.scheduleWrite(fresh);
  sb.HSX_STORE_TEST.killTimer();
  assert.equal(sb.HSX_STORE_TEST.isDirty(), true, 'العلامة لازم تكون موجودة');
  const out = await sb.HSX_STORE_TEST.all();
  assert.deepEqual(out, fresh, 'رجّع البيانات القديمة من الـblob — فشل');
  assert.ok(wrote && wrote.sales.rows[0] === 'جديد', 'الـblob اتعاد بناؤه من الجديد');
  assert.equal(sb.HSX_STORE_TEST.isDirty(), false, 'العلامة لازم تتمسح بعد الكتابة');
});

test('v638: من غير علامة — الـblob السليم بيتستخدم عادي', async () => {
  const sb = env();
  const rows = { pay: { rows: [3] } };
  sb.HSX_STORE_TEST.setIo({
    pack: () => Promise.resolve({ v: 1, count: 1, rows }),
    legacy: () => Promise.resolve({}),
    writer: () => true
  });
  assert.equal(sb.HSX_STORE_TEST.isDirty(), false);
  assert.deepEqual(await sb.HSX_STORE_TEST.all(), rows);
});
