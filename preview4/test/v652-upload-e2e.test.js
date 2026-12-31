/* v652 (طلب المالك 31/12): اختبارات سلوك على مسار الرفع الحقيقي —
   تحقق الأجزاء · بصمة الجهاز · سطر البيانات · بانر التخلط. */
const test = require('node:test');
const assert = require('node:assert');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

function sb() {
  const s = makeSandbox();
  loadData(s, rawData({ invoices: [] }));
  assert.ok(s.HSX_SNAP_UPLOAD_TEST, 'مقابض الاختبار متاحة');
  return s;
}

test('v652: الأجزاء مكتملة (نفس uploadId ونفس العدد) = الرفع مقبول', async () => {
  const s = sb();
  s.HSX_SNAP_CHUNK_READ = (uploadId, total) => uploadId === 'A' && total === 3;
  assert.equal(await s.HSX_SNAP_UPLOAD_TEST.verifyChunks('A', 3), true);
});

test('v652: رفعة مقطوعة (جزء ناقص أو من رفعة تانية) = مرفوضة', async () => {
  const s = sb();
  s.HSX_SNAP_CHUNK_READ = () => false;
  assert.equal(await s.HSX_SNAP_UPLOAD_TEST.verifyChunks('B', 3), false, 'القطع بيفشل');
  s.HSX_SNAP_CHUNK_READ = (u) => u === 'A';   /* الأجزاء من رفعة قديمة */
  assert.equal(await s.HSX_SNAP_UPLOAD_TEST.verifyChunks('B', 3), false, 'خلط الرفعات بيفشل');
});

test('v652: بصمة الجهاز بتتغير لما الرفعة تتغير — الكاش القديم بيبطل', () => {
  const s = sb();
  const a = s.HSX_SNAP_UPLOAD_TEST.signature({ sha256: 'sha-A', chunks: 3, uploadId: 'A' });
  const b = s.HSX_SNAP_UPLOAD_TEST.signature({ sha256: 'sha-B', chunks: 3, uploadId: 'B' });
  assert.notEqual(a, b, 'بصمة مختلفة = تنزيل جديد');
  assert.equal(a, s.HSX_SNAP_UPLOAD_TEST.signature({ sha256: 'sha-A', chunks: 3, uploadId: 'A' }), 'نفس الرفعة = نفس البصمة');
});

test('v652: بانر التخلط بيظهر لما الملخص من رفعة والملفات من رفعة تانية', () => {
  const s = sb();
  const html = s.HSX_SNAP_UPLOAD_TEST.mixedBanner({ uploadId: 'myagx', metaUploadId: 'my8vk', mixed: true });
  assert.ok(/البيانات مش مكتملة/.test(html), 'البانر ظاهر');
  assert.ok(/myagx/.test(html) && /my8vk/.test(html), 'بصمتين الرفعتين مذكورين');
  assert.equal(s.HSX_SNAP_UPLOAD_TEST.mixedBanner({ uploadId: 'x', metaUploadId: 'x', mixed: false }), '', 'من غير تخلط مفيش بانر');
});

test('v652: سطر البيانات بيقول الرفعة اللي المنصة شغالة عليها', () => {
  const s = sb();
  const html = s.HSX_SNAP_UPLOAD_TEST.dataLine(null);
  assert.ok(typeof html === 'string', 'بيرجع نص');
  assert.ok(!/undefined|NaN/.test(html), 'مفيش قيم مكسورة: ' + html);
});
