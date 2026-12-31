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
export function buildTag(dir) {
  /* v703 (قرار المالك 31/12): التاج = أول 10 حروف من sha256 بتاع hsx7.min.js نفسه.
     قبل كده كان بصمة على كل الملفات، وحصل إن كوميتين طلعوا بنفس التاج والملف مختلف —
     فأجهزة المندوبين تفضل على كود قديم بنفس رقم النسخة. كده مستحيل يتكرر: أي تغيير
     في الكود = تاج جديد، ونفس الملف = نفس التاج بالحرف. */
  const f = dir + '/hsx7.min.js';
  try {
    /* بنشيل سطر الهوية (__HSX_SELF) قبل الحساب — وإلا التاج بيتغيّر كل مرة بيحقن
       فيه نفسه. الهوية بتتحقن بعد الحساب، فالتاج بيفضل ثابت لنفس الكود. */
    const raw = fs.readFileSync(f);
    const txt = raw.toString('utf8');
    const stripped = /^window\.__HSX_SELF="[^"]*";\n/.test(txt) ? Buffer.from(txt.replace(/^window\.__HSX_SELF="[^"]*";\n/, ''), 'utf8') : raw;
    return crypto.createHash('sha256').update(stripped).digest('hex').slice(0, 10);
  } catch (e) { console.error('✖ مش لاقي hsx7.min.js لحساب التاج'); process.exit(1); }
}

if (import.meta.url === 'file://' + process.argv[1]) {
  const tag = buildTag('.');
  const sw = fs.readFileSync('sw.js', 'utf8');
  if (!/const BUILD_TAG = '[^']*';/.test(sw)) { console.error('✖ مش لاقي BUILD_TAG في sw.js'); process.exit(1); }
  /* v704: الكود لازم يقول هويته بنفسه — لأن المتصفح ممكن يشغّل بايتس قديمة من الكاش
     تحت رابط جديد. بنحسب التاج من بايتس الـmin، وبعدها بنحقن سطر الهوية في نفس الملف،
     فالكود اللي اشتغل بيعلن تاجه والحارس بيقارنه بتاج الصفحة. */
  try {
    const mp = 'hsx7.min.js';
    let code = fs.readFileSync(mp, 'utf8').replace(/^window\.__HSX_SELF="[^"]*";\n?/, '');
    fs.writeFileSync(mp, 'window.__HSX_SELF="' + tag + '";\n' + code);
  } catch (e) { console.error('✖ مش قادر أحقن هوية البناء في hsx7.min.js'); process.exit(1); }
  /* v710: تحقق صارم — سطر الهوية جوه الملف لازم يساوي التاج بالحرف، وإلا البناء يفشل */
  try {
    const head = fs.readFileSync('hsx7.min.js', 'utf8').slice(0, 80);
    const mSelf = head.match(/^window\.__HSX_SELF="([0-9a-f]+)";/);
    if (!mSelf || mSelf[1] !== tag) { console.error('✖ الهوية جوه hsx7.min.js مش مطابقة للتاج: ' + (mSelf ? mSelf[1] : 'مفيش') + ' ≠ ' + tag); process.exit(1); }
  } catch (e) { console.error('✖ فشل التحقق من الهوية: ' + (e && e.message)); process.exit(1); }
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
      /* v703: الميتا دي هي مصدر الحارس — مكتوبة في الهيد ومابتتمسحش بالبناء. */
      .replace(/(<meta name="hsx-build" content=")[^"]*(")/, '$1' + tag + '$2')
      .replace(/([?&])b=[0-9a-f]{10}/g, '')
      .replace(/(\?v=[0-9]+)(?!&b=)/g, '$1&b=' + tag);
    if (nhtml !== html) fs.writeFileSync('index.html', nhtml);
    /* v718 (موافقة المالك 31/12): بصمة الصفحة — ميتا + ستامب inline، والحارس بيقارنهم
       بالصفحة اللي على الشبكة. التاج نفسه (بصمة المحرّك) ما اتغيّرش. */
    try {
      const h2 = fs.readFileSync('index.html', 'utf8');
      const norm = h2
        .replace(/(<meta name="hsx-build-index" content=")[^"]*(")/, '$1$2')
        .replace(/(window\.__HSX_INDEX\s*=\s*")[^"]*(")/, '$1$2');
      const idxTag = crypto.createHash('sha256').update(Buffer.from(norm, 'utf8')).digest('hex').slice(0, 10);
      const h3 = h2
        .replace(/(<meta name="hsx-build-index" content=")[^"]*(")/, '$1' + idxTag + '$2')
        .replace(/(window\.__HSX_INDEX\s*=\s*")[^"]*(")/, '$1' + idxTag + '$2');
      if (h3 !== h2) fs.writeFileSync('index.html', h3);
    } catch (eI) { console.error('✖ مش قادر أكتب بصمة الصفحة'); process.exit(1); }
  } catch (e) { console.error('✖ مش قادر أكتب بصمة البناء في index.html'); process.exit(1); }
  /* v710: تحقق نهائي بعد كتابة الميتا والروابط — التاج في الملف = الميتا = sw */
  try {
    const idx2 = fs.readFileSync('index.html', 'utf8');
    const mMeta2 = idx2.match(/<meta name="hsx-build" content="([0-9a-f]*)"/);
    const mB = idx2.match(/\?v=\d+&b=([0-9a-f]{10})/);
    const self2 = fs.readFileSync('hsx7.min.js', 'utf8').slice(0, 80).match(/^window\.__HSX_SELF="([0-9a-f]+)";/);
    if (!mMeta2 || mMeta2[1] !== tag) { console.error('✖ ميتا index.html مش مطابقة للتاج'); process.exit(1); }
    if (!mB || mB[1] !== tag) { console.error('✖ روابط b= مش مطابقة للتاج'); process.exit(1); }
    if (!self2 || self2[1] !== tag) { console.error('✖ سطر الهوية مش مطابق'); process.exit(1); }
  } catch (e) { console.error('✖ تحقق الهوية فشل: ' + (e && e.message)); process.exit(1); }
  console.log('BUILD_TAG=' + tag + (next === sw ? ' (مطابق)' : ' (اتحدث)'));
}
