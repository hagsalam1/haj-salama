import fs from 'node:fs/promises';
import { minify } from 'terser';

/* v331: الشل بيتحط جوّه index.html مضمّن — مفيش رحلة شبكة قبل تعريف window.HSX.
   المصدر الوحيد هو hsx-shell.js، والبناء بيملأ البلوك بين العلامتين. */
/* v466: رقم إصدار الشل بييجي من index.html نفسه (`?v=`) — مصدر واحد.
   قبل كده كان مثبّت في hsx-shell.js وفضل v372 لشهور، فالشل كان بيقول رقم قديم. */
let src = await fs.readFile('hsx-shell.js', 'utf8');
const html0 = await fs.readFile('index.html', 'utf8');
const V = (html0.match(/\?v=(\d+)/) || [])[1];
if (V) src = src.replace(/var VERSION = 'v\d+';/, "var VERSION = 'v" + V + "';");
if (V && !new RegExp("var VERSION = 'v" + V + "'").test(src)) throw new Error('shell VERSION mismatch: index.html says v' + V);
const out = await minify(src, { compress: true, mangle: true, format: { comments: /^!/ } });
if (!out.code) throw new Error('empty shell');
const html = html0;
const START = '/*HSX-SHELL:START*/', END = '/*HSX-SHELL:END*/';
const a = html.indexOf(START), b = html.indexOf(END);
if (a < 0 || b < a) throw new Error('shell markers missing in index.html');
const next = html.slice(0, a + START.length) + '\n' + out.code + '\n' + html.slice(b);
await fs.writeFile('index.html', next);
console.log(JSON.stringify({ shell: out.code.length, html: next.length }));
