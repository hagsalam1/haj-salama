/* v823: بوابة الاختبارات لازم تفشل بصوت عالي لو ملف مذكور مش موجود.
   قبل كده `node --test <قائمة>` كان بيتخطى الملفات الناقصة بسكوت، فالبوابة
   تقرا أخضر وهي ناقصة. القاعدة الجديدة: أي ملف في القائمة مش على القرص =
   فشل فوري بأسمائه، وبعدها بس بيتشغل الباقي. */
import fs from 'node:fs';
import { spawn } from 'node:child_process';

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const line = String(pkg.scripts['test:list'] || '');
const listed = line.replace(/^node\s+--test\s+/, '').trim().split(/\s+/).filter(Boolean);

const missing = listed.filter(f => !fs.existsSync(f));
if (missing.length) {
  console.error('✖ بوابة الاختبارات: ' + missing.length + ' ملف مذكور ومش موجود على القرص:');
  for (const m of missing) console.error('   - ' + m);
  console.error('   الملفات دي كانت هتتخطى بسكوت، والبوابة كانت هتقرا أخضر وهي ناقصة.');
  process.exit(1);
}

const onDisk = fs.readdirSync('test').filter(f => f.endsWith('.test.js')).map(f => 'test/' + f);
const notListed = onDisk.filter(f => !listed.includes(f));
if (notListed.length) console.error('⚠ ملفات على القرص مش في القائمة (بتتشغل برضه): ' + notListed.join(' '));

console.log('▶ بوابة الاختبارات: ' + listed.length + ' ملف مذكور · ' + onDisk.length + ' على القرص');

const child = spawn(process.execPath, ['--test', ...listed], { stdio: 'inherit' });
child.on('exit', code => process.exit(code == null ? 1 : code));
