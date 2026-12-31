/* v471 — إصلاحات مراجعة موديل صاحب المنصة. كل اختبار بيقيس العيب نفسه. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('v471 calc.js: buildView مع totals.customers جاهزة مايرميش ReferenceError', () => {
  const root = {};
  const ctx = vm.createContext({ window: root, console });
  vm.runInContext(R('calc.js'), ctx);
  assert.equal(typeof ctx.HSX_CALC.buildView, 'function', 'buildView موجودة');
  const v = ctx.HSX_CALC.buildView({ customers: [{ code: '1', name: 'عميل أول', balance: 100 }], totals: { customers: 7 } });
  assert.equal(v.totals.customers, 7, 'العدد الجاهز بيتحترم');
  const v2 = ctx.HSX_CALC.buildView({ customers: [{ code: '1', name: 'عميل أول', balance: 100 }], totals: { customers: 'غير رقم' } });
  assert.equal(v2.totals.customers, 1, 'قيمة مش رقم بترجع لعدد العملاء');
});

test('v471 core.js: مفيش "+ +" قبل نص HTML (يوناري بلس على نص)', () => {
  const core = R('core.js');
  assert.ok(!/\+\s\+\s*'/.test(core), 'مفيش + + في core.js');
});

test('v471 hsx-shell.js: بيقرا نفس مفتاح الحالة اللي hsx7 بيكتب بيه', () => {
  const sh = R('hsx-shell.js');
  assert.ok(sh.indexOf("localStorage.getItem('hsx-src-v1')") >= 0, 'المفتاح الصح');
  assert.ok(!/getItem\('hsx\.src\.state\.v1'\)/.test(sh), 'المفتاح الغلط اتشال من القراءة');
});

test('v471 exclLoad: كاش في الذاكرة وبيتبطّل عند exclSave', () => {
  const h = R('hsx7.js');
  assert.match(h, /var __exclMemo = null, __exclMemoRaw = null;/);
  assert.match(h, /if \(__exclMemoRaw !== null && raw === __exclMemoRaw\) return __exclMemo;/);
  const save = h.slice(h.indexOf('function exclSave(x)'), h.indexOf('function exclSave(x)') + 300);
  assert.match(save, /__exclMemo = null; __exclMemoRaw = null;/, 'الإبطال في exclSave');
});

test('v471 MutationObserver على الـbody بقى debounce', () => {
  const h = R('hsx7.js');
  assert.match(h, /__lblT = setTimeout\(function \(\) \{ __lblT = null; try \{ label\(document\); \}/);
});

test('v471 scroll: مفيش كتابة localStorage مع كل حدث سكرول', () => {
  const h = R('hsx7.js');
  assert.ok(!/addEventListener\('scroll', function \(\) \{ if \(current\) saveScroll\(\); \}/.test(h), 'النداء المباشر اتشال');
  assert.match(h, /__scT = setTimeout\(function \(\) \{ __scT = 0; try \{ saveScroll\(\); \}/);
});

test('v471 __hsxSnapBusy: الفحص قبل رفع الأعلام + حارس وقت', () => {
  const h = R('hsx7.js');
  const i = h.indexOf('function snapDownloadRun(opts)');
  const seg = h.slice(i, i + 900);
  const fbAt = seg.indexOf('var fb = snapFb();');
  const busyAt = seg.indexOf('root.__hsxSnapBusy = true');
  assert.ok(fbAt >= 0 && busyAt > fbAt, 'snapFb قبل رفع العلم');
  assert.match(seg, /__hsxBusyT = setTimeout\(/, 'حارس وقت موجود');
});

test('v471 store.js: _opening بيتصفّر لما الفتح يفشل أو يتحجب', () => {
  const s = R('store.js');
  assert.match(s, /r\.onerror = function \(\) \{ _opening = null; res\(null\); \}/);
  assert.match(s, /r\.onblocked = function \(\) \{ _opening = null; res\(null\); \}/);
});

test('v471 migrate.js: onblocked موجود', () => {
  assert.match(R('migrate.js'), /r\.onblocked = function \(\) \{ ok\(null\); \}/);
});

test('v471 حلقات PDF بسقف 200 صفحة', () => {
  const h = R('hsx7.js');
  const caps = h.match(/while \(left > 0 && __pg2?\+\+ < 200\)/g) || [];
  assert.equal(caps.length, 2, 'الحلقتين ليهم سقف');
  assert.ok(!/while \(left > 0\) \{/.test(h), 'مفيش حلقة بلا سقف');
});
