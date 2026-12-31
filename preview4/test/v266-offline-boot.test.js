/* v266 — الفتح السريع من آخر حالة معروفة + شريط الحالة + سقف الأوفلاين.
   القرارات اللي الاختبار ده بيحرسها (قرار المالك 27/12):
   - الجلسة المحلية للعرض بس، وبعد 72 ساعة من غير تحقق ناجح بنقفل العرض.
   - الحساب الموقوف/التوكن المرفوض → مسح كل الكاش المحلي.
   - النسخة الأحدث على السحابة ما بتغيّرش الرقم تحت إيد المستخدم: شريط وضغطة.
   - تاريخ البيانات ظاهر دايمًا فوق الشاشات. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

const AUTH_KEY = 'hsx.auth.last.v1';
const H = 3600 * 1000;

function env(over) {
  const sb = makeSandbox();
  loadData(sb, rawData(over || {}));
  return sb;
}
function session(sb, ageMs) {
  sb.localStorage.setItem(AUTH_KEY, JSON.stringify({
    uid: 'uid-1', email: 'a@b.test', name: 'مستخدم', role: 'user', status: 'approved',
    at: Date.now() - ageMs, checkedAt: Date.now() - ageMs, readIssue: ''
  }));
}

test('جلسة عمرها ساعتين → بتفتح للعرض (uid + الدور)', () => {
  const sb = env(); session(sb, 2 * H);
  const r = sb.HSX_AUTH._authLast();
  assert.ok(r, 'الجلسة الحديثة اترفضت');
  assert.equal(r.uid, 'uid-1');
  assert.equal(r.role, 'user');
});

test('سقف أوفلاين 72 ساعة: جلسة آخر تحقق منها 73 ساعة → مفيش فتح', () => {
  const sb = env(); session(sb, 73 * H);
  assert.equal(sb.HSX_AUTH._authLast(), null, 'الجهاز فتح بعد 72 ساعة من غير تحقق');
});

test('حد الـ72 ساعة نفسه: 71 ساعة لسه بتفتح', () => {
  const sb = env(); session(sb, 71 * H);
  assert.ok(sb.HSX_AUTH._authLast());
});

test('جلسة مش معتمدة أو من غير uid → مفيش فتح', () => {
  const sb = env();
  sb.localStorage.setItem(AUTH_KEY, JSON.stringify({ uid: 'u', status: 'pending', at: Date.now(), checkedAt: Date.now() }));
  assert.equal(sb.HSX_AUTH._authLast(), null);
  sb.localStorage.setItem(AUTH_KEY, JSON.stringify({ status: 'approved', at: Date.now(), checkedAt: Date.now() }));
  assert.equal(sb.HSX_AUTH._authLast(), null);
});

test('الحساب الموقوف → مسح الجلسة وبصمة الحزمة من الجهاز', () => {
  const sb = env(); session(sb, H);
  sb.localStorage.setItem('hsx.snap.sig.v1', '1|2|3');
  sb.localStorage.setItem('hsx.snap.meta.v1', '{"at":1}');
  assert.equal(sb.HSX_AUTH._wipeLocal(), true);
  assert.equal(sb.localStorage.getItem(AUTH_KEY), null, 'الجلسة لسه على الجهاز');
  assert.equal(sb.localStorage.getItem('hsx.snap.sig.v1'), null, 'بصمة الحزمة لسه');
  assert.equal(sb.localStorage.getItem('hsx.snap.meta.v1'), null, 'بيانات النسخة لسه');
  assert.equal(sb.HSX_AUTH._authLast(), null);
});

test('مهلة التحقق في الخلفية 5 ثواني مش 20', () => {
  const sb = env();
  assert.equal(sb.HSX_AUTH._verifyMs(), 5000);
});

test('شريط الحالة بيقول تاريخ البيانات دايمًا', () => {
  const sb = env();
  const bi = sb.HSX_AUTH._badge();
  assert.ok(bi.day && bi.day.length >= 8, 'مفيش تاريخ بيانات في الشريط: ' + JSON.stringify(bi));
  assert.equal(bi.offline, false);
  assert.equal(bi.update, null);
});

test('v278: أول مزامنة بعد الدخول بتنزّل لوحدها مرة واحدة — وبعدها الشريط', async () => {
  /* v278 (طلب المستخدم 28/12): اتغيّر قرار v266 «مفيش تحديث صامت» في نقطة واحدة بس:
     أول مزامنة في الجلسة بتنزّل التحديث تلقائيًا. أي تحديث بعد كده بيرجع للشريط.
     الاختبار القديم كان بيتأكد إن **كل** مزامنة «pending» — ده بقى عكس القرار الجديد. */
  const sb = env();
  /* بيانات في الذاكرة + بصمة مطبقة قديمة، والسحابة بترجع بصمة أحدث. */
  sb.HSXA = sb.HSXA || {};
  sb.HSXA.ready = true;
  assert.equal(sb.HSX._snapNotifyState().applied, '', 'الحالة دي المفروض تبدأ من غير حزمة مطبقة');
  const fakeF = {
    doc: (db, a, b, c) => ({ path: [a, b, c].filter(Boolean).join('/') }),
    getDoc: () => Promise.resolve({ exists: () => true, data: () => ({ at: 9999999999999, chunks: 2, bytes: 10, day: '2026-12-26' }) }),
    setDoc: () => Promise.resolve(), deleteDoc: () => Promise.resolve(), serverTimestamp: () => 'ts'
  };
  sb.HSXA.fb = { F: fakeF, db: { fake: true }, A: {}, app: {} };
  sb.localStorage.setItem('hsx.snap.meta.v1', JSON.stringify({ at: 0, m: null }));
  /* السحابة الوهمية دي مالهاش أجزاء، فالتنزيل التلقائي بيفشل ويرجّع الشريط —
     المهم إنه **حاول** ينزّل لوحده بدل ما يستنى ضغطة من أول مرة. */
  const r1 = await sb.HSX._snapSilentSync();
  assert.notEqual(r1, 'pending', 'أول مزامنة في الجلسة لازم تحاول تنزّل لوحدها: ' + r1);
  const bi1 = sb.HSX_AUTH._badge();
  assert.ok(bi1.update, 'لما التنزيل التلقائي يفشل لازم الشريط يرجع');
  assert.equal(bi1.update.day, '2026-12-26');
  /* المزامنة التانية في نفس الجلسة → الشريط بس، مفيش تنزيل تاني. */
  const r2 = await sb.HSX._snapSilentSync();
  assert.equal(r2, 'pending', 'التحديث اللي بعد كده لازم يستنى ضغطة المستخدم: ' + r2);
});
