/* v703: حارس تطابق نسخة الصفحة مع نسخة الكود — النشر على GitHub Pages بيسلّم
   index.html قبل الملفات الثقيلة، فلازم مفيش أرقام تتعرض بكود قديم. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const hsx = fs.readFileSync(path.join(root, 'hsx7.js'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');

test('v703: index.html فيه تاج البناء المتوقع', () => {
  const m = html.match(/window\.__HSX_BUILD\s*=\s*"([0-9a-f]{6,})"/);
  assert.ok(m, 'window.__HSX_BUILD مش موجود في index.html');
});

test('v703: الكود بيقارن تاج الصفحة بتاج السكربت', () => {
  assert.ok(hsx.indexOf('__hsxBuildGuard') > 0, 'مفيش حارس');
  assert.ok(hsx.indexOf('__HSX_CODE_TAG') > 0, 'مفيش تاج الكود');
  assert.ok(hsx.indexOf('if (__hsxBuildGuard) return;') > 0, 'الحارس مش بيمنع الإقلاع');
  assert.ok(hsx.indexOf('hsxBuildBar') > 0, 'مفيش شريط تحديث');
  assert.ok(hsx.indexOf('hsx.build.tries') > 0, 'مفيش حد لعدد المحاولات');
  assert.ok(hsx.indexOf('hsxBuildReload') > 0, 'مفيش زرار تحديث بعد المحاولات');
});

test('v703: sw بينادي skipWaiting', () => {
  assert.ok(sw.indexOf('self.skipWaiting();') > 0, 'مفيش skipWaiting');
});

test('v703: بصمة البناء مابتغيّرش نفسها', () => {
  const buildSw = fs.readFileSync(path.join(root, 'build-sw.mjs'), 'utf8');
  assert.ok(buildSw.indexOf('window\\.__HSX_BUILD') > 0, 'البصمة بتحسب __HSX_BUILD نفسه');
});
