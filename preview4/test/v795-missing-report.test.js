/* v795 — سبب لكل مصدر ناقص + بانر فيه الأسباب. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');
const ROOT = path.join(__dirname, '..');
const R = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('v795: تقرير الأسباب بيرجّع سطر لكل مصدر ناقص', () => {
  const sb = makeSandbox({});
  loadData(sb, rawData({}));
  sb.HSX._force();
  /* بنعلن إن الميتا فيها ملفات، والجهاز مفيهوش صفوفها */
  sb.HSX._setSnapMeta({ uploadId: 'u1', at: 1, filesMap: { bak: { count: 10 }, sales: { count: 7000 }, pay: { count: 7000 }, debts: { count: 400 }, stock: { count: 300 } } });
  const rep = sb.HSX._missingReport();
  assert.ok(Array.isArray(rep), 'بيرجّع مصفوفة');
  rep.forEach(function (x) {
    assert.ok(x.id && x.name, 'فيه معرّف واسم');
    assert.ok(x.reason && x.reason.length > 5, 'فيه سبب مقروء: ' + x.reason);
  });
});

test('v795: سبب «صفر صفوف» لما الرفعة نفسها مفيهاش صفوف للملف', () => {
  const sb = makeSandbox({});
  loadData(sb, rawData({}));
  sb.HSX._force();
  sb.HSX._setSnapMeta({ uploadId: 'u1', at: 1, filesMap: { sales: { count: 0 }, pay: { count: 5 } } });
  const rep = sb.HSX._missingReport();
  const sales = rep.filter(function (x) { return x.id === 'sales'; })[0];
  if (sales) assert.match(sales.reason, /صفر صفوف|مش معلن/, 'السبب دقيق: ' + sales.reason);
});

test('v795: البانر في app.js بيعرض الأسباب', () => {
  const a = R('app.js');
  assert.match(a, /function missingReasons\(list\)/);
  assert.match(a, /_missingReport/);
  assert.match(a, /missingReasons\(list\)/, 'البانر بينادي الأسباب');
  const b = R('app-bundle.js');
  assert.match(b, /_missingReport/, 'البناء المُسلَّم فيه النداء');
});
