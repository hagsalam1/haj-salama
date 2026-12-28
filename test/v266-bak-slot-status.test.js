/* v266 — خانة الباك في شاشة الرفع: بعد رفع الباك (النسخة النشطة) لازم تقول «مرفوع»،
   مش «محتاج ترفعه» (عيب من المراجع الشامل 27/12). */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

test('خانة الباك بتقول «مرفوع · النسخة النشطة» لما الباك يكون محمّل', () => {
  const sb = makeSandbox();
  loadData(sb, rawData({ customers: [], invoices: [], openings: [], payments: [] }));
  const st = { bak: { live: true, file: '2026-12-26--08_22.bak', rows: 1234 }, sales: { at: '2026-12-27T20:00:00', rows: 10, file: 's.xlsx' } };
  const s = sb.HSX._srcStatus(st, 'bak');
  assert.equal(s.txt.indexOf('محتاج ترفعه'), -1, 'الباك مرفوع وشغال — ممنوع «محتاج ترفعه»');
  assert.ok(/مرفوع/.test(s.txt), 'لازم تقول مرفوع: ' + s.txt);
});

test('خانة الباك لسه «محتاج ترفعه» لما مفيش أي باك', () => {
  const sb = makeSandbox();
  loadData(sb, rawData({ customers: [], invoices: [], openings: [], payments: [] }));
  const s = sb.HSX._srcStatus({ bak: {} }, 'bak');
  assert.equal(s.txt, 'محتاج ترفعه');
});

/* v266 (عيب المراجع 27/12 — تالت مرة): الحالة الحقيقية اللي شاشة الرفع بتقراها.
   الاختبار القديم كان بيبني الحالة بإيده، فكان بيعدّي والشاشة بتقول «محتاج ترفعه». */
test('بعد تحميل الباك: الحالة الحقيقية للخانة = «مرفوع · النسخة النشطة»', () => {
  const sb = makeSandbox();
  loadData(sb, rawData({
    customers: [{ code: '1', name: 'عميل أ' }],
    invoices: [{ kind: 'sale', number: '1', customer_code: '1', date: '2026-02-01', total: 100, debtor: 100, creditor: 0, lines: [] }]
  }));
  sb.HSX._force();
  const st = sb.HSX._srcStateLive();
  assert.ok(st.bak, 'مفيش حالة للباك');
  assert.equal(st.bak.live, true, 'الباك مش معلّم كنسخة نشطة');
  assert.ok(st.bak.at, 'مفيش وقت للنسخة النشطة');
  const s = sb.HSX._srcStatus(st, 'bak');
  assert.equal(s.txt, 'مرفوع · النسخة النشطة', 'الحالة الفعلية: ' + s.txt);
  assert.equal(s.cls, 'tag-ok');
});

test('من غير أي بيانات: الحالة الحقيقية = «محتاج ترفعه»', () => {
  const sb = makeSandbox();
  loadData(sb, rawData({ customers: [], invoices: [], openings: [], payments: [] }));
  sb.HSX._force();
  const st = sb.HSX._srcStateLive();
  const s = sb.HSX._srcStatus(st, 'bak');
  assert.equal(s.txt, 'محتاج ترفعه');
});

/* v266 (جذر المراجع 27/12): السجل نفسه لازم يتكتب في حالة المصادر وقت الرفع —
   مش بس يتقرأ متولّد وقت العرض. */
test('رفع الباك بيكتب سجل bak في حالة المصادر (live + at + file)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'hsx7.js'), 'utf8');
  const fn = src.slice(src.indexOf('function bakIngestAndApply'), src.indexOf('function bakIngestAndApply') + 9000);
  assert.ok(/__st\.bak\s*=\s*\{/.test(fn), 'مفيش كتابة سجل bak في bakIngestAndApply');
  assert.ok(/live:\s*true/.test(fn), 'السجل مش معلّم live');
  assert.ok(/localStorage\.setItem\(SRC_KEY/.test(fn) || /srcSave\(__st\)/.test(fn), 'السجل مش محفوظ');
});

/* v266 (مانع المراجع 27/12): srcStatusBlock كانت بتقع بـReferenceError (dd0)
   فأول ما الباك يبقى live شاشة «رفع نسخة» تبقى «غير متاح». */
test('بلوك حالة الملفات وشاشة الرفع بيتبنوا من غير أي خطأ بعد تحميل الباك', () => {
  const sb = makeSandbox();
  loadData(sb, rawData({
    customers: [{ code: '1', name: 'عميل أ' }],
    invoices: [{ kind: 'sale', number: '1', customer_code: '1', date: '2026-02-01', total: 100, debtor: 100, creditor: 0, lines: [] }]
  }));
  sb.HSX._force();
  const block = sb.HSX._srcStatusBlock({});
  assert.ok(block && typeof block.cards === 'string' && block.cards.length > 50, 'بلوك الحالة فاضي');
  assert.ok(block.cards.indexOf('النسخة النشطة') >= 0, 'بلوك الحالة مش فيه النسخة النشطة');
  const panel = sb.HSX._srcUploadPanel();
  assert.equal(typeof panel, 'string');
  assert.ok(panel.length > 200, 'شاشة الرفع فاضية');
  /* بنفحص كارت الباك لوحده — باقي الخانات مالهاش ملفات في البيئة دي */
  const i = panel.indexOf('data-slot="bak"');
  assert.ok(i >= 0, 'كارت الباك مش في شاشة الرفع');
  const after = panel.slice(i, i + 1200);
  const cut = after.indexOf('data-slot="', 12);
  const bakCard = cut > 0 ? after.slice(0, cut) : after;
  assert.ok(bakCard.indexOf('محتاج ترفعه') < 0, 'كارت الباك لسه بيقول محتاج ترفعه');
  assert.ok(bakCard.indexOf('النسخة النشطة') >= 0, 'كارت الباك مش بيقول النسخة النشطة');
});
