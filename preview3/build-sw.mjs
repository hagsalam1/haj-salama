/* بصمة البناء في اسم كاش الـSW: أي تغيير في أي ملف من الشل = اسم كاش جديد. */
import fs from 'node:fs';
import crypto from 'node:crypto';

/* v491: mod-reports.js وملفات الشل اللي بتتحمّل لوحدها لازم تدخل البصمة — وإلا
   تعديل فيها مابيغيّرش اسم الكاش والجهاز يفضل على نسخة قديمة. */
export const SW_BUILD_FILES = ['index.html', 'app-bundle.js', 'app-lazy.js', 'assistant-bundle.js', 'bundle.css', 'core.min.js', 'hsx7.min.js', 'hsx-print.min.js', 'hsx-diag.min.js', 'app.min.js', 'mod-reports.js', 'flags.js', 'store.js', 'calc.js', 'migrate.js', 'store-cache.js', 'data-worker.js', 'sw.js'];

/* v579 (جولة 17 — 31/12 · قاعدة صاحب المنصة): أي تغيير في البايتات = بصمة جديدة.
   القائمة الثابتة كانت بتسيب ملفات كتير بره البصمة (vendor/ · hsx7.js · docs)، فحزمة
   فيها حذف 8 ملفات طلعت بنفس بصمة اللي قبلها. البصمة بقت على كل ملفات الحزمة. */
const SKIP_DIRS = new Set(['node_modules', '.git', 'coverage', '.cache']);
function allFiles(dir, base, out) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === '.DS_Store' || ent.name === 'FINAL_SHA256SUMS.txt') continue;  /* v581: ملف مشتق — بيتحسب من الملفات نفسها */
    const abs = dir + '/' + ent.name;
    const rel = base ? (base + '/' + ent.name) : ent.name;
    if (ent.isDirectory()) { if (!SKIP_DIRS.has(ent.name)) allFiles(abs, rel, out); }
    else out.push(rel);
  }
  return out;
}
export function buildTag(root) {
  const dir = root || '.';
  const h = crypto.createHash('sha256');
  const list = allFiles(dir, '', []).sort();
  for (const f of list) {
    try {
      h.update(f + ':');
      let buf = fs.readFileSync(dir + '/' + f);
      /* v491: بصمة البناء مكتوبة جوه index.html — بنحيّدها من الحساب عشان البصمة
         ماتبقاش بتغيّر نفسها كل بناء. */
      /* sw.js فيه بصمة البناء نفسها — بنحيّدها وإلا البصمة بتغيّر نفسها كل بناء. */
      if (f === 'sw.js') buf = Buffer.from(String(buf).replace(/const BUILD_TAG = '[^']*';/, "const BUILD_TAG = '';"), 'utf8');
      if (f === 'index.html') buf = Buffer.from(String(buf)
        .replace(/window\.__HSX_BUILD\s*=\s*"[^"]*"/, 'window.__HSX_BUILD=""')
        /* v491: بصمة الـcache-busting في روابط الملفات مش جزء من البصمة، وإلا البصمة
           بتغيّر نفسها كل بناء. */
        .replace(/([?&])b=[0-9a-f]{10}/g, ''), 'utf8');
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
    /* v491 (عيب «اتصلح عندي ومش عندك»): روابط الملفات كانت ثابتة على ?v=490، فكاش
       المتصفح/الاستضافة بيسلّم نسخة قديمة من app-bundle.js مع index.html جديد.
       بنضيف بصمة البناء لكل رابط، فكل بناء بيجيب ملفاته من الشبكة. */
    const nhtml = html
      .replace(/window\.__HSX_BUILD\s*=\s*"[^"]*"/, 'window.__HSX_BUILD="' + tag + '"')
      .replace(/([?&])b=[0-9a-f]{10}/g, '')
      .replace(/(\?v=[0-9]+)(?!&b=)/g, '$1&b=' + tag);
    if (nhtml !== html) fs.writeFileSync('index.html', nhtml);
  } catch (e) { console.error('✖ مش قادر أكتب بصمة البناء في index.html'); process.exit(1); }
  console.log('BUILD_TAG=' + tag + (next === sw ? ' (مطابق)' : ' (اتحدث)'));
}
