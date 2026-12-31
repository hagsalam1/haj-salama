/* v678: بوابة واحدة — كل أداة لازم تفشل البناء فعلاً لما فيه مشكلة.
   المستخدم دلوقتي: lint على المنشور · npm audit (high) · jscpd (تكرار).
   اللي مش مركّب بيتخطى بصريح العبارة، مش بيعدّي بالسكوت. */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const run = (cmd, args, opts = {}) => {
  try {
    const out = execFileSync(cmd, args, { encoding: 'utf8', stdio: 'pipe', timeout: 240000, ...opts });
    return { ok: true, out: String(out || '') };
  } catch (e) {
    return { ok: false, out: String((e.stdout || '') + (e.stderr || '')), code: e.status };
  }
};

const results = [];
const add = (name, r, detail) => results.push({ name, ok: r.ok, detail: detail || (r.ok ? 'pass' : 'fail') });

/* 1) lint على الملفات اللي بتتنشر فعلاً */
{
  const r = run('node', ['tools/lint-published.mjs']);
  add('lint-published', r, r.ok ? 'pass' : r.out.split('\n').slice(-6).join(' | '));
}

/* 2) ثغرات معروفة — يفشل على high فقط */
{
  const r = run('npm', ['audit', '--audit-level=high']);
  add('npm-audit-high', r, r.ok ? 'pass' : r.out.split('\n').slice(-8).join(' | '));
}

/* 3) التكرار — يفشل لو زاد عن 3% */
{
  const has = fs.existsSync('node_modules/.bin/jscpd');
  if (!has) add('jscpd', { ok: true }, 'skipped (مش مركّب)');
  else {
    const r = run('npx', ['jscpd', '--threshold', '3', '--min-lines', '20', '--max-size', '5mb',
      '--reporters', 'silent', '--ignore', 'node_modules/**,test-results/**,**/*.min.js,vendor/**,preview*/**',
      'hsx7.js', 'app.js', 'core.js', 'hs-assistant.js', 'hs-tools.js', 'hs-ai-tools.js', 'hs-units.js']);
    add('jscpd-3%', r, r.ok ? 'pass' : r.out.split('\n').slice(-4).join(' | '));
  }
}

const failed = results.filter((x) => !x.ok);
console.log(JSON.stringify({ gates: results.length, failed: failed.length, results }));
process.exit(failed.length ? 1 : 0);
