/* v266 — حارس ضد أخطاء النطاق اللي بتضرب المنصة كلها:
   «F is not defined» (مرجع Firebase بره نطاقه) وأي معرّف مش معرّف في مسار القراءة.
   الاختبار بيقرا المصدر ويتأكد إن كل استخدام لـF جوه دالة معرّف فيها،
   وكمان بيشغّل مسار التنزيل فعليًا بـFirebase وهمي. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeSandbox, rawData, loadData, ROOT } = require('./helpers/sandbox.js');

const SRC = fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8');
const LINES = SRC.split('\n');

test('كل استخدام لـ F.<method>( جوه دالة معرّفة فيها F', () => {
  /* F. مش fb.F. ولا root.F. */
  const use = /(^|[^.\w$])F\.(getDoc|setDoc|doc|runTransaction|deleteDoc|addDoc|collection|getDocs|query|where|orderBy|limit|serverTimestamp|updateDoc)\s*\(/;
  const bad = [];
  for (let i = 0; i < LINES.length; i++) {
    if (!use.test(LINES[i])) continue;
    /* الدالة اللي على مستوى الموديول = أول سطر بمسافة بادئة 2 بيبدأ بـfunction قبل الاستخدام */
    let fnLine = -1;
    for (let j = i; j >= 0; j--) {
      if (/^ {2}function\s+\w+\s*\(/.test(LINES[j])) { fnLine = j; break; }
    }
    if (fnLine < 0) { bad.push(i + 1); continue; }
    const body = LINES.slice(fnLine, i + 1).join('\n');
    if (!/var\s+F\s*=/.test(body)) bad.push(i + 1);
  }
  assert.deepEqual(bad, [], 'استخدام F بره نطاقه في السطور: ' + bad.join(' · '));
});

test('مفيش متغيّر مستخدم بعد ما اتشال تعريفه (remoteAt وأمثاله)', () => {
  assert.ok(!/\bremoteAt\b/.test(SRC), 'remoteAt لسه مستخدم من غير تعريف');
});

test('مسار التنزيل بيشتغل بـFirebase وهمي من غير ReferenceError', async () => {
  const sb = makeSandbox();
  loadData(sb, rawData({}));
  const mkSnap = (d) => ({ exists: () => true, data: () => d });
  const fakeF = {
    doc: function () { return { path: 'company/snapshot/chunks/meta' }; },
    getDoc: function () { return Promise.resolve(mkSnap({ chunks: 1, bytes: 10, at: 1 })); },
    setDoc: function () { return Promise.resolve(); },
    deleteDoc: function () { return Promise.resolve(); },
    serverTimestamp: function () { return 'ts'; }
  };
  assert.ok(sb.HSXA, 'HSXA مش متصدّر');
  sb.HSXA.fb = { F: fakeF, db: { fake: true }, A: {}, app: {} };
  let err = null;
  try { await sb.HSX._snapDown({ force: true }); } catch (e) { err = e; }
  /* أي خطأ مقبول إلا خطأ نطاق — ده اللي كان بيوقف المنصة */
  if (err) assert.ok(!/is not defined/.test(String(err && err.message || err)), 'ReferenceError: ' + (err && err.message));
});
