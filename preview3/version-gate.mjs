/* بوابة الإصدار: رقم الإصدار لازم يكون واحد في كل مكان قبل أي تسليم. */
import fs from 'node:fs';
const idx = fs.readFileSync('index.html', 'utf8');
const sw = fs.readFileSync('sw.js', 'utf8');
const hsx = fs.readFileSync('hsx7.js', 'utf8');
const foot = (idx.match(/id="buildBadge"[^>]*>v(\d+)</) || [])[1];
const assets = [...new Set([...idx.matchAll(/\?v=(\d+)/g)].map(m => m[1]))];
/* v473: اسم الكاش القديم (his-p2-vNNN) مش موجود — الرقم بقى في SHELL_V. */
const cache = (sw.match(/const SHELL_V = '(\d+)'/) || [])[1];
const ver = (hsx.match(/_version: 'v(\d+)'/) || [])[1];
const all = [foot, cache, ver, ...assets];
const bad = all.filter(x => !x);
const uniq = [...new Set(all)];
console.log(`footer=${foot} sw=${cache} _version=${ver} assets=${assets.join(',')}`);
if (bad.length || uniq.length !== 1) {
  console.error('✖ بوابة الإصدار: الأرقام مش متطابقة -> ' + JSON.stringify(uniq));
  process.exit(1);
}
console.log('✔ بوابة الإصدار: ' + uniq[0]);
