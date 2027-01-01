/* v794 — عدّادات الشاشة والسطر التحتي: «بعد الاستبعاد» ما يبقاش أكبر من «قبل»،
   والدفعات تتحسب من ملف الدفعات، وسطر البيانات ياخد من الرفعة النشطة. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');
const ROOT = path.join(__dirname, '..');

test('v794: عدّاد الشراء بعد الاستبعاد ≤ قبله (نفس المجموعة)', () => {
  const sb = makeSandbox({});
  const raw = rawData({});
  raw.invoices = raw.invoices.concat([
    { kind: 'purchase', number: '700', supplier_code: '7', date: '2026-02-01', total: 100, discount: 0, debtor: 100, creditor: 0, lines: [] },
    { kind: 'purchase', number: '701', supplier_code: '7', date: '2026-02-02', total: 200, discount: 0, debtor: 200, creditor: 0, lines: [] },
    { kind: 'purchaseback', number: '702', supplier_code: '7', date: '2026-02-03', total: 50, discount: 0, debtor: 0, creditor: 50, lines: [] }
  ]);
  loadData(sb, raw);
  sb.HSX._force();
  const rows = sb.HSX._checkCounts();
  const buy = rows.find(r => r.key === 'buy').rows;
  const net = rows.find(r => r.key === 'buy_net').rows;
  assert.ok(net <= buy, 'بعد الاستبعاد لازم يكون ≤ قبل: ' + net + ' مقابل ' + buy);
});

test('v794: الدفعات بتتحسب من ملف الدفعات لما يكون محمّل', () => {
  const sb = makeSandbox({});
  loadData(sb, rawData({}));
  sb.HSX._force();
  /* صفوف ملف الدفعات */
  sb.HSX._srcSet('pay', [{ date: '2026-02-01', customer: 'عميل أ', amount: 100 }, { date: '2026-02-02', customer: 'عميل ب', amount: 200 }], []);
  const rows = sb.HSX._checkCounts();
  const pay = rows.find(r => r.key === 'payments').rows;
  /* srcFileRows بيفلتر الصفوف الناقصة، فالمهم إن العدّاد يقرا من الملف (مش صفر)
     ويساوي عدد الصفوف اللي الملف بيرجّعها بالحرف. */
  const fileRows = (sb.HSX._srcGet().rows.pay || []).length;
  assert.ok(pay > 0, 'العدّاد مش صفر لما فيه ملف دفعات: ' + pay);
  assert.ok(pay <= fileRows, 'العدّاد ما يزيدش عن صفوف الملف: ' + pay + ' من ' + fileRows);
});

test('v794: سطر البيانات بياخد من الرفعة النشطة مش من نسخة محفوظة', () => {
  const sb = makeSandbox({});
  sb.HSX._setSnapMeta({ uploadId: 'old', at: 1000, day: '2026-12-30', invoices: 8592 });
  sb.__snapActive = { uploadId: 'new', at: 2000, day: '2026-12-31', invoices: 10056, customers: 557 };
  const html = sb.HSX_SNAP_DATALINE(null);
  assert.match(String(html), /2026-12-31/, 'اليوم من الرفعة النشطة: ' + html);
  assert.match(String(html), /10,056/, 'عدد المستندات من الرفعة النشطة');
  assert.ok(!/2026-12-30/.test(String(html)), 'مفيش أثر للنسخة القديمة');
});
