/* v819: VERSION.md بيتولد من البناء نفسه — ممنوع يبقى مكتوب بإيد ويتقادم. */
import { readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
const ver = (readFileSync('hsx7.js', 'utf8').match(/_version:\s*'v(\d+)'/) || [])[1] || '?';
const shell = (readFileSync('sw.js', 'utf8').match(/SHELL_V\s*=\s*'(\d+)'/) || [])[1] || '?';
const tag = execSync('node tools/tag.mjs', { encoding: 'utf8' }).trim().split('\n').pop().trim();
const md = `# VERSION.md — مصدر الحقيقة الوحيد للنسخة الحالية

> الملف ده **بيتولد تلقائيًا** من \`tools/version-md.mjs\` في كل بناء. ممنوع تعدّله بإيد.

| البند | القيمة |
| --- | --- |
| النسخة (ver) | **${ver}** |
| BUILD_TAG | **${tag}** |
| رقم الإصدار داخل الحزمة (\`_version\`) | \`v${ver}\` |
| \`SHELL_V\` في \`sw.js\` | \`${shell}\` |
| الملفات المحسوبة | \`hsx7.min.js\` · \`app-bundle.js\` · \`bundle.css\` · \`hsx.min.css\` · \`sw.js\` |

## قواعد الإصدار
1. **أي تغيير في البايتات = BUILD_TAG جديد** (الـtag = sha256 لـ\`hsx7.min.js\` بعد شيل سطر الهوية، أول 10 حروف).
2. **رقم الإصدار بيتغيّر في كل بناء**: \`_version\` في \`hsx7.js\` · \`SHELL_V\` في \`sw.js\` · تذييل الصفحة · كل \`?v=\` في \`index.html\`.
3. **\`VERSION.md\` هو المرجع** — بيتحدّث في نفس البناء، وأي ملف تاني بيقول رقم مختلف يبقى غلط.
4. **قبل أي تسليم:** \`npm run build\` → \`node tools/lint-published.mjs\` (0 مشاكل) → \`node version-gate.mjs\` (✔) → \`npm test\` (كله ناجح) → zip → sha256.
5. **مفيش رفع ولا نشر ولا commit من الوكلاء** — النشر لصاحب المنصة.
6. **الملفات غير المصغّرة ممنوع تتنشر** — الصفحة بتحمّل المصغّر بس، والملفات المصدر بتتسرب منها أسماء وتعليقات.
`;
writeFileSync('VERSION.md', md);
console.log('VERSION.md: ver=' + ver + ' tag=' + tag);
