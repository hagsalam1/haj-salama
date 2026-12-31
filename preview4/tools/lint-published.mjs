/* v673: بوابة lint على الملفات اللي بتتنشر فعلاً.
   المصدر الوحيد للحقيقة: ما يُحمَّل في المتصفح.
   - السكربتات المباشرة في index.html
   - الباندلز/الملفات المولّدة المذكورة في index.html أو في sw.js (precache)
   كل مولّد (.min.js / *-bundle.js / app-lazy.js) لازم يكون له سورس موجود،
   والسورس يعدّي eslint بصفر أخطاء. الباندل نفسه مش بيتفحص — ضوضاء مولّدة. */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const read = (f) => { try { return fs.readFileSync(path.join(root, f), 'utf8'); } catch (e) { return ''; } };

/* خريطة التوليد — نفس اللي في build-bundles.mjs (pairs) */
const GENERATED = {
  'core.min.js': ['core.js'],
  'hsx7.min.js': ['hsx7.js'],
  'app.min.js': ['app.js'],
  'app-bundle.js': ['core.js', 'app.js', 'hs-units.js'],
  'app-lazy.js': ['hs-tools.js', 'hs-ai-tools.js', 'hs-assistant.js'],
  'assistant-bundle.js': ['hsx-agent.js', 'hsx-ai-agent.js'],
  'bundle.css': []
};

const html = read('index.html');
const sw = read('sw.js');
const text = html + '\n' + sw;

const direct = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]);
const mentioned = Object.keys(GENERATED).filter((f) => text.includes(f));
const plainJs = [...new Set([...text.matchAll(/(?:^|[^\w./-])([a-z0-9][\w.-]*\.js)(?:\?|["')\s])/g)].map((m) => m[1]))];

const problems = [];
const sources = new Set();

for (const src of direct) {
  const rel = src.replace(/^\.\//, '').replace(/\?.*$/, '');
  if (!fs.existsSync(path.join(root, rel))) problems.push(`مفقود في الريبو: ${rel}`);
  else sources.add(rel);
}
for (const gen of mentioned) {
  if (!fs.existsSync(path.join(root, gen))) problems.push(`مولّد مفقود: ${gen}`);
  for (const s of GENERATED[gen]) {
    if (!fs.existsSync(path.join(root, s))) problems.push(`سورس مفقود لـ${gen}: ${s}`);
    else sources.add(s);
  }
}
for (const f of plainJs) {
  if (GENERATED[f] || /\.min\.js$/.test(f)) continue;
  if (fs.existsSync(path.join(root, f))) sources.add(f);
}

const list = [...sources].filter((f) => fs.existsSync(path.join(root, f))).sort();
let lintOut = '';
try {
  execFileSync('npx', ['eslint', '--no-config-lookup', '-c', 'eslint.config.mjs', ...list],
    { cwd: root, stdio: 'pipe', encoding: 'utf8', timeout: 240000 });
} catch (e) {
  lintOut = String((e.stdout || '') + (e.stderr || '')).trim();
}

const errLines = lintOut ? lintOut.split('\n').filter((l) => /\serror\s/.test(l)) : [];
console.log(JSON.stringify({ generated: mentioned.length, sources: list.length, problems: problems.length, lintErrors: errLines.length }));
if (problems.length || errLines.length) {
  if (problems.length) console.error(problems.join('\n'));
  if (errLines.length) console.error(errLines.slice(0, 20).join('\n'));
  process.exit(1);
}
