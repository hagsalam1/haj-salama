/* v581 (جولة 18 — 31/12): مكتبات اتشالت من المنصة (مفيش أي سطر كود بيستدعيها).
   السكربت بيمسحها من أي مكان تحت الجذر اللي تختاره — الجذر والفروع، مش نسخة واحدة. */
import fs from 'node:fs';
import path from 'node:path';
const DEAD = [
  'chart.umd.min.js', 'flatpickr.min.js', 'flatpickr.ar.js', 'flatpickr.min.css',
  'list.min.js', 'print.min.js', 'notyf.min.js', 'notyf.min.css'
];
const root = process.argv[2] || '.';
let removed = 0, bytes = 0;
function walk(dir) {
  let ents = [];
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
  for (const ent of ents) {
    if (ent.name === 'node_modules' || ent.name === '.git') continue;
    const abs = path.join(dir, ent.name);
    if (ent.isDirectory()) { walk(abs); continue; }
    if (DEAD.indexOf(ent.name) === -1) continue;
    try { bytes += fs.statSync(abs).size; fs.unlinkSync(abs); removed++; console.log('اتشال: ' + abs); } catch (e) { }
  }
}
walk(root);
console.log('اتشال ' + removed + ' ملف · ' + bytes + ' بايت');
