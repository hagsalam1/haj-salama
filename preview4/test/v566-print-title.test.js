import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const src = fs.readFileSync(path.join(root, 'hsx7.js'), 'utf8');

/* v566 (عيب 31/12): عنوان الطباعة كان بيتقرا من pageTitle المحفوظ، فشاشة مش
   بتحدّث العنوان كانت تطبع عنوان الشاشة اللي قبلها (ورقة مخزون مكتوب فوقها «المرتجعات»). */
test('v566: عنوان الطباعة بيتولّد من الشاشة المفعّلة وقت الطباعة', () => {
  assert.match(src, /function activeViewLabel\(\)/);
  const i = src.indexOf('function screenPrintHtml');
  const block = src.slice(i, i + 900);
  assert.match(block, /activeViewLabel\(\) \|\| \(\$\('pageTitle'\)/, 'الشاشة المفعّلة قبل عنوان الصفحة');
  assert.ok(block.indexOf('activeViewLabel()') < block.indexOf("$('pageTitle')"), 'الترتيب: الشاشة الأول');
});

test('v567: أسماء الشاشات من الخريطة الرسمية __VIEW_LABELS (مصدر واحد)', () => {
  const i = src.indexOf('function activeViewLabel');
  const block = src.slice(i, i + 900);
  assert.match(block, /__VIEW_LABELS\[key\]/, 'activeViewLabel لازم تقرا من __VIEW_LABELS');
  const map = src.slice(src.indexOf('var __VIEW_LABELS'), src.indexOf('var __VIEW_LABELS') + 1400);
  ['المدير الذكي', 'أكبر المديونيات', 'العملاء المتأخرين', 'تحليل المناديب', 'أعمار الديون', 'المرتجعات', 'المخزون'].forEach((lbl) => {
    assert.ok(map.indexOf(lbl) !== -1, 'عنوان ناقص في الخريطة: ' + lbl);
  });
});
