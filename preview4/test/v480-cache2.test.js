/* v480 — شاشتين كمان على الكاش (الموردين + المبيعات) + patchRows + seen. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('v480 الموردين والمبيعات على الكاش', () => {
  const h = R('hsx7.js');
  assert.match(h, /suppliers: function \(\) \{ try \{ cachedScreen\('suppliers', showSuppliers, refSales\); \}/);
  assert.match(h, /sales: function \(\) \{ try \{ cachedScreen\('sales', function \(\) \{ renderLedger\('sales'\); \}, refSales\); \}/);
});

test('v480 كل شاشة ليها seen', () => {
  assert.match(R('hsx7.js'), /__screenCache\[key\] = \{ v: v, ref: Number\(refFn\(\)\), seen: Date\.now\(\) \}/);
});

test('v480 patchRows بمفاتيح data-key', () => {
  const h = R('hsx7.js');
  assert.match(h, /function patchRows\(box, rows, create, update\)/);
  assert.match(h, /data-key=/);
  assert.match(h, /_patchRows: patchRows/);
});

test('v480 الإبطال شامل (memo + شاشات)', () => {
  const h = R('hsx7.js');
  const i = h.indexOf('function bumpDataVersion');
  const seg = h.slice(i, i + 400);
  assert.match(seg, /__memo\.clear\(\)/);
  assert.match(seg, /__screenCache = Object\.create\(null\)/);
});

test('v480 حفظ اللقطة في معاملة واحدة', () => {
  const h = R('hsx7.js');
  const i = h.indexOf('function srcDbPut');
  /* v732: السجل بقى بيتقسم لأجزاء صغيرة جوه نفس المعاملة — النافذة اتوسّعت
     (السلوك زي ما هو: معاملة واحدة بتنتهي في oncomplete). */
  const seg = h.slice(i, i + 1800);
  assert.match(seg, /db\.transaction\(SRC_STORE, 'readwrite'\)/, 'transaction واحدة');
  assert.match(seg, /t\.oncomplete/, 'الحفظ بينتهي في oncomplete');
});
