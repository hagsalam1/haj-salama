/* v401 — الاستبعادات تتزامن مع السحابة للمالك/المدير بس؛ حفظ المندوب محلي. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const HSX = fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8');

test('v401: حفظ الاستبعاد بيتحقق من الدور قبل المزامنة', () => {
  const i = HSX.indexOf('function exclDocsSave(arr)');
  const body = HSX.slice(i, i + 1600);
  assert.match(body, /__canSync = \(typeof hsxIsManager === 'function'\) \? hsxIsManager\(\) : false/);
  assert.match(body, /localOnly: true/);
  assert.match(body, /__hsxExclLocalOnly/);
});

test('v401: المزامنة بتحصل بعد الحفظ المحلي فقط', () => {
  const i = HSX.indexOf('function exclDocsSave(arr)');
  const body = HSX.slice(i, i + 2200);
  const localAt = body.indexOf('localStorage.setItem(EXCL_DOCS_KEY');
  const gateAt = body.indexOf('if (!__canSync)');
  const cloudAt = body.indexOf('.setDoc(');
  assert.ok(localAt > 0 && gateAt > localAt, 'الحفظ المحلي لازم يكون قبل فحص الدور');
  assert.ok(cloudAt > gateAt, 'المزامنة لازم تكون بعد فحص الدور');
});

test('v401: المساعد/الواجهة تعرف حالة المزامنة', () => {
  assert.match(HSX, /canSync: function \(\) \{ try \{ return hsxIsManager\(\); \}/);
  assert.match(HSX, /localOnlyNote:/);
});
