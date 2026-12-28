import fs from 'node:fs/promises';
import { minify } from 'terser';

/* v331: الشل بيتحط جوّه index.html مضمّن — مفيش رحلة شبكة قبل تعريف window.HSX.
   المصدر الوحيد هو hsx-shell.js، والبناء بيملأ البلوك بين العلامتين. */
const src = await fs.readFile('hsx-shell.js', 'utf8');
const out = await minify(src, { compress: true, mangle: true, format: { comments: /^!/ } });
if (!out.code) throw new Error('empty shell');
const html = await fs.readFile('index.html', 'utf8');
const START = '/*HSX-SHELL:START*/', END = '/*HSX-SHELL:END*/';
const a = html.indexOf(START), b = html.indexOf(END);
if (a < 0 || b < a) throw new Error('shell markers missing in index.html');
const next = html.slice(0, a + START.length) + '\n' + out.code + '\n' + html.slice(b);
await fs.writeFile('index.html', next);
await fs.writeFile('hsx-shell.min.js', out.code + '\n');
console.log(JSON.stringify({ shell: out.code.length, html: next.length }));
