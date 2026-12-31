/* v715 (CodeQL): أي قيمة جاية من الرابط/ملف/كاش لازم تتهرّب قبل أي innerHTML. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('v715: ?hsxauth من الرابط محدود بقايمة مسموحة', () => {
  const s = R('hsx7.js');
  assert.ok(s.indexOf("['owner', 'manager', 'viewer', 'pending', 'user'].indexOf(m[1]) < 0") > 0, 'مفيش قايمة مسموحة لـhsxauth');
});

test('v715: كاش كروت الرئيسية بيهرّب كل قيمة قبل الحقن', () => {
  const s = R('hsx7.js');
  assert.ok(s.indexOf("esc(String(x.cls || 'up'))") > 0, 'cls مش مهروب');
  assert.ok(s.indexOf("esc(String(x.go || ''))") > 0, 'go مش مهروب');
  assert.ok(s.indexOf("esc(String(x.n))") > 0, 'الرقم مش مهروب');
});

test('v715: اسم الملف والأيقونات وأسماء الموديلات', () => {
  assert.ok(R('hsx7.js').indexOf("esc(String(file.name || ''))") > 0, 'file.name مش مهروب');
  assert.ok(R('hsx7.js').indexOf("replace(/[^A-Za-z0-9_\\- ]/g, '')") > 0, 'class الأيقونة مش منظّف');
  /* v717: أسماء الموديلات بقت عناصر option بـDOM بدل سلسلة HTML، والحالة بـtextContent */
  assert.ok(R('hsx-ai-agent.js').indexOf("document.createElement('option')") > 0, 'أسماء الموديلات مش مبنية بـDOM');
  assert.ok(R('hsx-ai-agent.js').indexOf('dl.innerHTML') < 0, 'لسه بتحقن HTML في قايمة الموديلات');
  assert.ok(R('hsx-ai-agent.js').indexOf("st.textContent = 'المتاح ('") > 0, 'حالة الموديلات مش textContent');
});

test('v715: فحص الأوريجين في الـSW والوركر', () => {
  assert.ok(R('sw.js').indexOf('event.origin !== __own') > 0, 'sw.js مفيش فحص أوريجين');
  assert.ok(R('data-worker.js').indexOf('ev.origin !== __own2') > 0, 'data-worker مفيش فحص أوريجين');
});
