/* v799 — الفحص الشامل بقى شرائح مع Promise وتقدّم، مايقفلش الخيط. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');
const ROOT = path.join(__dirname, '..');
const R = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('v799: بيرجّع Promise وبيبلّغ بالتقدّم', async () => {
  const sb = makeSandbox({});
  const raw = rawData({});
  const customers = [];
  for (let i = 1; i <= 60; i++) customers.push({ code: String(i), name: 'عميل ' + i });
  raw.customers = customers;
  loadData(sb, raw);
  sb.HSX._force();
  const p = sb.HSX._printSelfCheckAll();
  assert.equal(typeof p.then, 'function', 'بيرجّع Promise');
  /* مؤقّت حيّ في بيئة الاختبار — مؤقتات الـsandbox مش بتشدّ الـevent loop. */
  const keep = setInterval(function () { }, 10);
  const r = await p;
  clearInterval(keep);
  assert.equal(r.done, true, 'خلص');
  assert.equal(r.progress, 100, 'التقدّم 100%');
  assert.ok(r.customers.total >= 60, 'عدّ كل العملاء: ' + r.customers.total);
});

test('v799: النسخة المتزامنة لسه موجودة للاختبارات', () => {
  const sb = makeSandbox({});
  loadData(sb, rawData({}));
  sb.HSX._force();
  const r = sb.HSX._printSelfCheckAllSync();
  assert.ok(r && r.customers && typeof r.customers.total === 'number', 'النسخة المتزامنة شغالة');
});

test('v799: الشرائح والتقدّم في البناء المُسلَّم', () => {
  const min = R('hsx7.min.js');
  assert.match(min, /print:check-progress/);
  assert.match(min, /print:check-start/);
});
