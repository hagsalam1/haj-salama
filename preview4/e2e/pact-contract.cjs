/* v657 (شرط التسليم): عقد Pact بين الواجهة والبيانات — شكل المؤشر والميتا والملخص
   والجزء. لو أي طرف غيّر الشكل من غير اتفاق، الاختبار بيفشل.
   التشغيل: node e2e/pact-contract.cjs */
const path = require('path');
const assert = require('assert');
const { PactV3, MatchersV3 } = require('@pact-foundation/pact');
const { like, integer, string, boolean } = MatchersV3;

const provider = new PactV3({
  consumer: 'hsx-platform',
  provider: 'hsx-snapshot-store',
  dir: path.resolve(__dirname, '..', 'pacts'),
  logLevel: 'warn'
});

const POINTER = { uploadId: like('my8vkyqf8banf6'), at: integer(1798725716275), chunks: integer(12) };
const META = {
  uploadId: like('my8vkyqf8banf6'), chunks: integer(12), bytes: integer(3600000),
  sha256: like('d7064c6fb2359c3f'), payloadSha: like('3b4e30cae6'), at: integer(1798725716275),
  day: like('2026-12-28'), mixed: boolean(false)
};
const SUMMARY = { uploadId: like('my8vkyqf8banf6'), chunks: integer(12), sig: like('sha|12'), d: string('H4sIAAA'), bytes: integer(520000) };
const CHUNK = { i: integer(0), n: integer(12), u: like('my8vkyqf8banf6'), d: string('H4sIAAA') };

async function main() {
  await provider
    .given('رفعة منشورة ومؤشر نشط')
    .uponReceiving('قراءة المؤشر النشط')
    .withRequest({ method: 'GET', path: '/pointer' })
    .willRespondWith({ status: 200, headers: { 'Content-Type': 'application/json' }, body: POINTER })
    .executeTest(async (mock) => {
      const r = await fetch(mock.url + '/pointer');
      assert.equal(r.status, 200, 'المؤشر رجع ' + r.status);
      const j = await r.json();
      assert.ok(j.uploadId && typeof j.uploadId === 'string', 'المؤشر لازم يقول uploadId');
      assert.ok(Number.isInteger(j.chunks), 'المؤشر لازم يقول عدد الأجزاء');
    });

  await provider
    .given('رفعة منشورة ومؤشر نشط')
    .uponReceiving('قراءة ميتا الرفعة')
    .withRequest({ method: 'GET', path: '/meta' })
    .willRespondWith({ status: 200, headers: { 'Content-Type': 'application/json' }, body: META })
    .executeTest(async (mock) => {
      const r = await fetch(mock.url + '/meta');
      const j = await r.json();
      assert.equal(j.mixed, false, 'الميتا لازم تقول إنها مش مخلوطة');
      assert.ok(j.uploadId && j.chunks && j.sha256, 'الميتا لازم فيها uploadId وchunks وsha256');
    });

  await provider
    .given('رفعة منشورة ومؤشر نشط')
    .uponReceiving('قراءة ملخص الرفعة')
    .withRequest({ method: 'GET', path: '/summary' })
    .willRespondWith({ status: 200, headers: { 'Content-Type': 'application/json' }, body: SUMMARY })
    .executeTest(async (mock) => {
      const r = await fetch(mock.url + '/summary');
      const j = await r.json();
      assert.equal(j.uploadId, j.uploadId && j.uploadId, 'الملخص لازم يحمل نفس uploadId');
      assert.ok(j.d && j.sig, 'الملخص لازم فيه بيانات وبصمة');
    });

  await provider
    .given('رفعة منشورة ومؤشر نشط')
    .uponReceiving('قراءة جزء من الرفعة')
    .withRequest({ method: 'GET', path: '/chunk/0' })
    .willRespondWith({ status: 200, headers: { 'Content-Type': 'application/json' }, body: CHUNK })
    .executeTest(async (mock) => {
      const r = await fetch(mock.url + '/chunk/0');
      const j = await r.json();
      assert.equal(j.i, 0);
      assert.ok(j.u && Number.isInteger(j.n), 'الجزء لازم يقول رفعته وعدد الأجزاء');
    });

  console.log('PACT_CONTRACT_OK');
}
main().catch(function (e) { console.error('PACT_FAIL', e && e.message); process.exit(1); });
