/* v619 (بلاغ الحي 31/12): عدّلت styles.css والمخرج (bundle.css) فضل قديم.
   البناء اللي بيطلع بملف قديم من غير ما يشتكي هو المشكلة — الحارس ده بيمنعها. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
/* v687 (بلاغ المراجع 31/12): تشغيل السويت من الزيب من غير `npm ci` مفيش فيه terser.
   الاختبار بيتخطى نفسه بدل ما يفشل، والبناء الحقيقي (اللي بيصغّر) بيمسك الغياب. */
function hasTerser() { try { require.resolve('terser'); return true; } catch (e) { return false; } }

test('v619: كل ملف مبني (bundle.css · app-bundle · app-lazy · assistant · hsx7.min) أحدث من مصادره', { skip: hasTerser() ? false : 'terser مش مركّب — تشغيل من غير npm ci' }, () => {
  const out = execFileSync(process.execPath, ['build-bundles.mjs', '--check'], { cwd: ROOT, encoding: 'utf8' });
  assert.match(out, /أحدث من مصادرها/);
});

test('v619: bundle.css هو الملف اللي الصفحة بتحمّله وفيه تعديلات styles.css', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /href="bundle\.css\?v=/, 'الصفحة مش بتحمّل bundle.css');
  const bundle = fs.readFileSync(path.join(ROOT, 'bundle.css'), 'utf8');
  const styles = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
  /* قاعدة side-meta: نفس نص المصدر بالحرف */
  const pick = (s) => (s.match(/\.side-meta\s*\{[^}]*\}/) || [''])[0].replace(/\s+/g, ' ');
  assert.ok(pick(styles), 'القاعدة مش في styles.css');
  assert.equal(pick(bundle), pick(styles), 'bundle.css فيه قاعدة قديمة — المصدر اتعدّل والمخرج لأ');
});

test('v622: مؤشر أوفلاين عربي + تعافي تلقائي + رسالة شبكة على زرار الدخول', () => {
  const shell = fs.readFileSync(path.join(ROOT, 'hsx-shell.js'), 'utf8');
  assert.match(shell, /hsxNetBar/, 'مفيش شريط أوفلاين');
  assert.match(shell, /مفيش اتصال بالإنترنت/, 'مفيش نص عربي للأوفلاين');
  assert.match(shell, /addEventListener\('online'/, 'مفيش تعافي تلقائي على رجوع الشبكة');
  assert.match(shell, /__netOfflineFlag/, 'حالة الأوفلاين مش متتبعة');
  assert.match(shell, /مفيش اتصال بالإنترنت — جرّب لما الشبكة ترجع/, 'زرار الدخول مش بيرد برسالة شبكة');
});
