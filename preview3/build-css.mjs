/* v619 (بلاغ الحي 31/12): bundle.css هو الملف اللي الصفحة بتحمّله فعلاً، وكان
   بيتبني بإيد — فتعديل styles.css كان بيوصل للمصدر ومش للمخرج (نفس غلط الكشف
   وhs-ai-tools). البناء بقى بيولّده من المصادر بنفس الترتيب، وبيفشل لو المصدر
   أحدث من المخرج. */
import fs from 'node:fs';
import { statSync } from 'node:fs';

const PARTS = ['styles.css', 'hsx.css', 'hsx-followup.css', 'hsx-prices.css'];
const OUT = 'bundle.css';

if (process.argv.includes('--check')) {
  let bad = [];
  for (const f of PARTS) {
    try { if (statSync(f).mtimeMs > statSync(OUT).mtimeMs + 1000) bad.push(f); } catch (e) { }
  }
  if (bad.length) { console.error('✖ bundle.css أقدم من: ' + bad.join(' · ') + ' — شغّل npm run build'); process.exit(1); }
  console.log('✔ bundle.css محدّث');
  process.exit(0);
}

const parts = PARTS.map(f => '/* ==== ' + f + ' ==== */\n' + fs.readFileSync(f, 'utf8'));
const out = parts.join('\n');
if (!out.trim()) { console.error('✖ bundle.css فاضي'); process.exit(1); }
fs.writeFileSync(OUT, out);
console.log(JSON.stringify({ bundleCss: out.length, parts: PARTS.length }));
