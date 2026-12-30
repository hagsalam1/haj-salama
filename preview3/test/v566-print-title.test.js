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

test('v566: كل شاشة ليها عنوان في خريطة الطباعة', () => {
  const i = src.indexOf('function activeViewLabel');
  const block = src.slice(i, i + 900);
  ['المخزون', 'المرتجعات', 'المديونيات', 'المبيعات', 'الموردين'].forEach((lbl) => {
    assert.ok(block.indexOf(lbl) !== -1, 'عنوان ناقص: ' + lbl);
  });
});
