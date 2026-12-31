/* v678: البوابة الآلية — lint المنشور + npm audit (high) + التكرار (jscpd ≤ 3%). */
const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
/* v687: تشغيل السويت من الزيب من غير npm ci — مفيش eslint، فالبوابة بتتخطى. */
const __root = path.resolve(__dirname, '..');
const hasEslint = require('node:fs').existsSync(path.join(__root, 'node_modules', '.bin', 'eslint'));

test('v678: البوابة كلها خضراء', { skip: hasEslint ? false : 'eslint مش مركّب' }, () => {
  const root = path.resolve(__dirname, '..');
  const out = execFileSync('node', ['tools/gate.mjs'], { cwd: root, encoding: 'utf8', timeout: 240000 });
  const j = JSON.parse(out.trim().split('\n').pop());
  assert.equal(j.failed, 0, 'كل بوابة لازم تعدّي: ' + JSON.stringify(j.results.filter((r) => !r.ok)));
  assert.ok(j.gates >= 3, 'عدد البوابات: ' + j.gates);
});
