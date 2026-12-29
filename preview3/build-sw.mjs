/* بصمة البناء في اسم كاش الـSW: أي تغيير في أي ملف من الشل = اسم كاش جديد. */
import fs from 'node:fs';
import crypto from 'node:crypto';

/* v491: mod-reports.js وملفات الشل اللي بتتحمّل لوحدها لازم تدخل البصمة — وإلا
   تعديل فيها مابيغيّرش اسم الكاش والجهاز يفضل على نسخة قديمة. */
export const SW_BUILD_FILES = ['index.html', 'app-bundle.js', 'app-lazy.js', 'assistant-bundle.js', 'bundle.css', 'core.min.js', 'hsx7.min.js', 'app.min.js', 'mod-reports.js', 'flags.js', 'store.js', 'calc.js', 'migrate.js', 'store-cache.js', 'data-worker.js'];

export function buildTag(root) {
  const dir = root || '.';
  const h = crypto.createHash('sha256');
  for (const f of SW_BUILD_FILES) {
    try {
      h.update(f + ':');
      let buf = fs.readFileSync(dir + '/' + f);
      /* v491: بصمة البناء مكتوبة جوه index.html — بنحيّدها من الحساب عشان البصمة
         ماتبقاش بتغيّر نفسها كل بناء. */
      if (f === 'index.html') buf = Buffer.from(String(buf).replace(/window\.__HSX_BUILD\s*=\s*"[^"]*"/, 'window.__HSX_BUILD=""'), 'utf8');
      h.update(buf);
    } catch (e) { h.update(f + ':missing'); }
  }
  return h.digest('hex').slice(0, 10);
}

if (import.meta.url === 'file://' + process.argv[1]) {
  const tag = buildTag('.');
  const sw = fs.readFileSync('sw.js', 'utf8');
  if (!/const BUILD_TAG = '[^']*';/.test(sw)) { console.error('✖ مش لاقي BUILD_TAG في sw.js'); process.exit(1); }
  const next = sw.replace(/const BUILD_TAG = '[^']*';/, "const BUILD_TAG = '" + tag + "';");
  if (next !== sw) fs.writeFileSync('sw.js', next);
  /* v491: بصمة البناء في الصفحة نفسها — بيها نعرف إن الجهاز على نسخة قديمة */
  try {
    const html = fs.readFileSync('index.html', 'utf8');
    const nhtml = html.replace(/window\.__HSX_BUILD\s*=\s*"[^"]*"/, 'window.__HSX_BUILD="' + tag + '"');
    if (nhtml !== html) fs.writeFileSync('index.html', nhtml);
  } catch (e) { console.error('✖ مش قادر أكتب بصمة البناء في index.html'); process.exit(1); }
  console.log('BUILD_TAG=' + tag + (next === sw ? ' (مطابق)' : ' (اتحدث)'));
}
