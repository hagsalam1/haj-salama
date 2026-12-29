/* v404 — قياسات زمن في مسار الاستيراد، ورا flag، من غير تغيير سلوك. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const HSX = fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8');
const FLAGS = fs.readFileSync(path.join(ROOT, 'flags.js'), 'utf8');

test('v404: القياسات ورا flag baktime', () => {
  assert.match(FLAGS, /'baktime'/);
  assert.match(HSX, /flag\('baktime'\)/);
});

test('v404: مراحل القياس موجودة في المسار', () => {
  for (const m of ['start', 'engine: loaded', 'ingest: done', 'shape: start', 'shape: done', 'data: loaded', 'compute: done', 'ui: refreshed', 'ui: first frame']) {
    assert.ok(HSX.includes("btMark('" + m + "')"), 'ناقص: ' + m);
  }
});

test('v404: القياسات بتتكتب في الكونسول بس', () => {
  assert.match(HSX, /console\.info\('\[HSX-BAK-TIME\]/);
});
