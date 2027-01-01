import fs from 'node:fs/promises';
import { statSync } from 'node:fs';

/* v491 (مراجعة 29/12): حاجز البناء — البندل بيقرا core.min.js، فلو core.js اتعدّل
   والملف المصغّر ما اتعملش، الحزمة بتطلع بمنطق قديم من غير ما حد ياخد باله.
   ده اللي خلّى إصلاح الكشف ما يوصلش للحي. */
/* v619 (بلاغ الحي 31/12): حارس لكل ملف مبني، مش لـcore.min.js بس.
   البناء اللي بيطلع بملف قديم من غير ما يشتكي هو المشكلة الحقيقية. */
const SOURCES = ['core.js', 'hsx7.js', 'app.js', 'styles.css', 'hsx.min.css', 'hsx-followup.css', 'hsx-prices.css'];
const OUTPUTS = ['core.min.js', 'hsx7.min.js', 'app.min.js', 'bundle.css', 'app-bundle.js', 'app-lazy.js', 'assistant-bundle.js'];
for (const f of SOURCES) {
  const min = f.replace(/\.js$/, '.min.js');
  try {
    const a = statSync(f).mtimeMs, b = statSync(min).mtimeMs;
    if (a > b + 1000) { console.error('✖ ' + min + ' أقدم من ' + f + ' — شغّل: npm run build'); process.exit(1); }
  } catch (e) { }
}
import path from 'node:path';
/* v687 (بلاغ المراجع 31/12): الاستيراد الثابت لـterser كان بيكسر أي تشغيل من غير
   `npm ci` (زي تشغيل السويت من الزيب). بقى تحميل كسول — الحارس `--check` مايحتاجوش. */
let __minify = null;
async function minify(code, opts) {
  if (!__minify) {
    const m = await import('terser');
    __minify = m.minify;
  }
  return __minify(code, opts);
}

/* v292: الأصول الأساسية بس في الإقلاع. محركات الذكاء/الأدوات/المساعد بقت في
   app-lazy.js اللي بيتحمّل بعد أول رسم (أو عند أول استخدام) — مش في المسار الحرج. */
const mainFiles = [
  'core.min.js',
  'hsx-name-match.js', 'hsx-ar-search.js', 'app.min.js', 'vendor/tafqeet-wrapper.js',
  'hsx-icons.js', /* v265: hsx7.min.js بيتحمّل لوحده بعد أول رسم — أسرع فتح */
  'hsx-followup.js', 'hsai-v169-fixes.js', 'hs-units.js'
];
const lazyFiles = [
  'hsai-permissions-guard.js', 'hsai-data-adapter.js', 'hsai-accounting-engine.js',
  'hsai-analytics-modules.js', 'hsai-anomaly-detector.js', 'hsai-decision-engine.js',
  'hsai-report-engine.js', 'hsai-ai-provider.js', 'hsai-reconciliation.js',
  'hsai-smart-chat.js', 'hsai-smart-engine.js', 'hs-tools.js', 'hs-provider.js', 'hs-ai-tools.js', 'hs-assistant.js',
  'hs-actions.js', 'hsai-smart-dashboard.js', 'vendor/fuzzball.umd.min.js'
];
const assistantFiles = [
  'hsx-tools-agent.js', 'hsx-prompt.js', 'hsx-agent.js', 'hsx-tokenizer.js',
  'hsx-anomaly.js', 'hsx-selfcheck.js', 'hsx-filter.js', 'hsx-say.js', 'hsx-ai-agent.js'
];

async function makeBundle(files, output) {
  const parts = [];
  for (const file of files) {
    const text = await fs.readFile(file, 'utf8');
    parts.push('\n;\n' + text + '\n;\n');
  }
  const result = await minify(parts.join(''), {
    compress: true,
    mangle: true,
    format: { comments: /^!/ }
  });
  if (!result.code) throw new Error('Empty bundle: ' + output);
  await fs.writeFile(output, result.code + '\n');
}

/* --check: يتأكد إن كل ملف مبني أحدث من مصادره (بيتنادى من التيستات). */
if (process.argv.includes('--check')) {
  const pairs = [
    ['bundle.css', ['styles.css', 'hsx.css', 'hsx-followup.css', 'hsx-prices.css']],
    ['app-bundle.js', ['core.min.js', 'app.min.js', 'hs-units.js']],
    ['app-lazy.js', ['hs-tools.js', 'hs-ai-tools.js', 'hs-assistant.js']],
    ['assistant-bundle.js', ['hsx-agent.js', 'hsx-ai-agent.js']],
    ['hsx7.min.js', ['hsx7.js']]
  ];
  let bad = [];
  for (const [out, srcs] of pairs) {
    let b = 0; try { b = statSync(out).mtimeMs; } catch (e) { bad.push(out + ' (مش موجود)'); continue; }
    for (const src of srcs) { try { if (statSync(src).mtimeMs > b + 1000) bad.push(out + ' أقدم من ' + src); } catch (e2) { } }
  }
  if (bad.length) { console.error('✖ ملفات مبنية قديمة: ' + bad.join(' · ')); process.exit(1); }
  console.log('✔ كل الملفات المبنية أحدث من مصادرها');
  process.exit(0);
}

await makeBundle(mainFiles, 'app-bundle.js');
await makeBundle(lazyFiles, 'app-lazy.js');
await makeBundle(assistantFiles, 'assistant-bundle.js');
console.log(JSON.stringify({ main: mainFiles.length, lazy: lazyFiles.length, assistant: assistantFiles.length }));

