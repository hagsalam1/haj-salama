/* v395 — مسار مستند الاستبعادات لازم يكون وثيقة صحيحة (عدد أجزاء زوجي). */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'hsx7.js'), 'utf8');

test('v395: مفيش مسار exclusions بثلاث أجزاء', () => {
  assert.ok(!/'company',\s*'config',\s*'exclusions'\)/.test(SRC), 'لسه فيه doc(db,company,config,exclusions)');
});

test('v395: المسار بقى 4 أجزاء في القراءة والكتابة', () => {
  assert.match(SRC, /EXCL_DOC_PATH\s*=\s*\['company',\s*'config',\s*'exclusions',\s*'main'\]/);
  const uses = SRC.match(/EXCL_DOC_PATH\[0\]/g) || [];
  assert.ok(uses.length >= 2, 'المسار لازم يتستخدم في الكتابة والقراءة');
});
