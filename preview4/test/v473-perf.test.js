/* v473 — بنود مراجعة الموديل: أداء ونظافة بلا أي تغيير في الأرقام. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('v473 applyDebtsBalances: مفيش .some() جوه حلقة العملاء (كانت O(N×M))', () => {
  const h = R('hsx7.js');
  const i = h.indexOf('function applyDebtsBalances');
  const seg = h.slice(i, i + 9000);
  assert.match(seg, /var __salesSet = Object\.create\(null\), __paySet = Object\.create\(null\)/);
  assert.match(seg, /__inSales = !!__salesSet\[__kName\]/);
  assert.match(seg, /__inPay = !!__paySet\[__kName\]/);
  assert.ok(!/__inSales = salesRows\.some\(/.test(seg), 'مفيش .some على صفوف المبيعات');
  assert.ok(!/__inPay = paymentRows\.some\(/.test(seg), 'مفيش .some على صفوف الدفعات');
});

test('v473 التكافؤ الرياضي: الخريطة = .some بالحرف', () => {
  const mk = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const rows = [];
  for (let i = 0; i < 500; i++) rows.push({ customer: 'عميل ' + (i % 40) });
  const set = Object.create(null);
  rows.forEach(r => { const k = mk(r.customer); if (k) set[k] = 1; });
  const names = [];
  for (let i = 0; i < 60; i++) names.push('عميل ' + i);
  names.forEach(n => {
    const k = mk(n);
    const viaSome = rows.some(r => mk(r.customer) === k);
    const viaSet = !!set[k];
    assert.equal(viaSet, viaSome, 'نفس النتيجة للاسم ' + n);
  });
});

test('v473 hs-actions: المراقب throttle 180 مللي + disconnect', () => {
  const s = R('hs-actions.js');
  assert.match(s, /\}, 180\);/);
  assert.match(s, /mo\.disconnect\(\)/);
});

test('v473 hs-units: المراقب بيشتغل بس في شاشة الأسعار', () => {
  const s = R('hs-units.js');
  assert.match(s, /if \(__pricesActive\(\)\) schedule\(\)/);
});

test('v473 index.html: أول تثبيت للـSW مابيعملش reload', () => {
  const h = R('index.html');
  assert.match(h, /var __hadController = !!navigator\.serviceWorker\.controller/);
  assert.match(h, /if \(!__hadController\)/);
});

test('v473 sw.js: مفيش تخزين مكرر (ملف له ?v= مايتخزنش من غير إصدار)', () => {
  const s = R('sw.js');
  assert.match(s, /refPaths\.add\(u\.pathname\)/);
  assert.match(s, /CORE_FILES\.filter\(function \(p\) \{/);
  assert.match(s, /return !refPaths\.has\(new URL\(p, BASE\)\.pathname\)/);
});

test('v473 version-gate: بيقرا SHELL_V من sw.js', () => {
  const v = R('version-gate.mjs');
  assert.ok(v.indexOf("const SHELL_V = '") >= 0, 'بيقرا SHELL_V');
  assert.ok(v.indexOf("sw.match(/his-p2-v") < 0, 'الاسم القديم اتشال من الكود');
});

test('v473 .size-limit: كل حد أكبر من الحجم الحقيقي', () => {
  const d = JSON.parse(R('.size-limit.json'));
  d.forEach(e => {
    const p = path.join(__dirname, '..', e.path);
    if (!fs.existsSync(p)) return;
    const kb = fs.statSync(p).size / 1024;
    const lim = parseFloat(e.limit);
    assert.ok(lim >= kb, e.path + ': الحد ' + e.limit + ' أقل من الحقيقي ' + kb.toFixed(1) + ' kB');
  });
});
