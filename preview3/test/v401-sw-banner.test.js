/* v401 — بانر «يتوفر تحديث» يظهر بس لما النسخة مختلفة فعلًا. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const HTML = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('v401: البانر مربوط بمقارنة نسخة مش بوجود waiting', () => {
  assert.match(HTML, /function swIsNewer\(\)/);
  assert.match(HTML, /if \(swIsNewer\(\)\) showUpdate\(reg\.waiting\)/);
  /* v491: الشرط اتفكّ لسطور (اتضاف طلب SKIP_WAITING بعد التثبيت). */
  assert.match(HTML, /nw\.state !== 'installed'\) return;/);
  assert.match(HTML, /if \(swIsNewer\(\)\) showUpdate\(nw\);/);
});

test('v401: رقم النسخة بيتقرا من الفوتر مش مكتوب بالإيد', () => {
  assert.match(HTML, /getElementById\('buildBadge'\)/);
  assert.ok(!/var SWVER = '\d+'/.test(HTML), 'النسخة مكتوبة بالإيد');
});
