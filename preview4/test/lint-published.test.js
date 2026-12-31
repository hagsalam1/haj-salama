/* v673: بوابة lint على الملفات اللي بتتنشر فعلاً — لازم تفشل لو ملف منشور
   مالوش سورس، أو السورس فيه أخطاء lint. */
const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
/* v687: تشغيل السويت من الزيب من غير npm ci — مفيش eslint، فالبوابة بتتخطى. */
const __root = path.resolve(__dirname, '..');
const hasEslint = require('node:fs').existsSync(path.join(__root, 'node_modules', '.bin', 'eslint'));

test('v673: كل ملف منشور له سورس نظيف على lint', { skip: hasEslint ? false : 'eslint مش مركّب' }, () => {
  const root = path.resolve(__dirname, '..');
  const out = execFileSync('node', ['tools/lint-published.mjs'], { cwd: root, encoding: 'utf8', timeout: 240000 });
  const j = JSON.parse(out.trim().split('\n').pop());
  assert.equal(j.problems, 0, 'مفيش ملف منشور بلا سورس');
  assert.equal(j.lintErrors, 0, 'السورس المنشور نظيف من أخطاء lint');
  assert.ok(j.sources >= 10, 'عدد الملفات اللي اتفحصت معقول: ' + j.sources);
});
