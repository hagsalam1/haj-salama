/* v406 — تفسير الفرق يذكر الفواتير المستقبلية كسبب تالت. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const HSX = fs.readFileSync(path.join(__dirname, '..', 'hsx7.js'), 'utf8');

test('v406: نص تفسير الفرق بيذكر التلاتة', () => {
  const i = HSX.indexOf("if (kind === 'pay') note =");
  assert.ok(i > 0, 'مفيش نص التفسير');
  const line = HSX.slice(i, i + 400);
  assert.match(line, /مرتجعات أو سدادات/);
  assert.match(line, /فواتير مستقبلية/);
  assert.match(line, /من غير رقم مستند/);
  assert.match(line, /النسخة الاحتياطية/);
});

test('v406: مفيش «الباك» في النص ده', () => {
  const i = HSX.indexOf("if (kind === 'pay') note =");
  const line = HSX.slice(i, i + 400);
  assert.ok(!/الباك/.test(line), 'لسه فيه «الباك»');
});

test('v406: مذكرة الأرباح فيها سطر الفواتير المستقبلية', () => {
  const F = fs.readFileSync(path.join(__dirname, '..', 'hsai-v169-fixes.js'), 'utf8');
  assert.match(F, /futureN/);
  assert.match(F, /فاتورة مستقبلية/);
  assert.match(F, /محسوبة في إجمالي المبيعات ومش في الإجمالي المعتمد هنا/);
});
