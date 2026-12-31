/* v581 (جولة 18 — 31/12): FINAL_SHA256SUMS.txt بيتولّد من الملفات الفعلية مش تعديل يدوي.
   بيغطي كل ملف في الحزمة (نفس قواعد الاستثناء بتاعة بصمة البناء) وبينسى نفسه. */
import fs from 'node:fs';
import crypto from 'node:crypto';
const SKIP_DIRS = new Set(['node_modules', '.git', 'coverage', '.cache']);
const SELF = 'FINAL_SHA256SUMS.txt';
function walk(dir, base, out) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === '.DS_Store') continue;
    const abs = dir + '/' + ent.name;
    const rel = base ? (base + '/' + ent.name) : ent.name;
    if (ent.isDirectory()) { if (!SKIP_DIRS.has(ent.name)) walk(abs, rel, out); }
    else if (rel !== SELF) out.push(rel);
  }
  return out;
}
const files = walk('.', '', []).sort();
const lines = files.map(f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex') + '  ./' + f);
fs.writeFileSync(SELF, lines.join('\n') + '\n');
console.log('FINAL_SHA256SUMS.txt: ' + lines.length + ' ملف');
