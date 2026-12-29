/* v467 — بوابات إلزامية قبل أي إرسال/نشر.
   السبب: حزمة اتبنت من شجرة غلط وفيها projectId مشروع الإنتاج (haj-salama-accounts)
   ورقم إصدار قديم (v372) واسم كاش قديم — وكانت هتتنشر على preview3 وتكتب في
   بيانات الشغل الحقيقية. الاختبار ده بيفشل بصوت عالي لو أي واحدة رجعت. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const exists = (f) => fs.existsSync(path.join(ROOT, f));

const html = read('index.html');
const sw = read('sw.js');
const hsx = read('hsx7.js');
const V = (() => { const m = /hsx7\.min\.js\?v=(\d+)/.exec(html); return m ? m[1] : null; })();

test('v467: مشروع Firebase = trial (مش الإنتاج) في hsx7.js', () => {
  assert.match(hsx, /projectId:\s*'haj-salama-trial'/, 'projectId لازم يكون haj-salama-trial');
  assert.match(hsx, /authDomain:\s*'haj-salama-trial\.firebaseapp\.com'/, 'authDomain لازم يكون trial');
  assert.doesNotMatch(hsx, /haj-salama-accounts/, 'ممنوع أي إشارة لمشروع الإنتاج');
});

test('v467: مشروع Firebase = trial في hsx7.min.js المبني', () => {
  assert.ok(exists('hsx7.min.js'), 'hsx7.min.js موجود');
  const min = read('hsx7.min.js');
  assert.match(min, /haj-salama-trial/, 'الملف المبني لازم يكون trial');
  assert.doesNotMatch(min, /haj-salama-accounts/, 'الملف المبني فيه مشروع الإنتاج');
});

test('v467: رقم الإصدار موحّد في كل مكان', () => {
  assert.ok(V, 'رقم الإصدار موجود في index.html');
  const e = /var e="v(\d+)"/.exec(html);
  assert.ok(e, 'var e="vNNN" موجود في index.html');
  assert.equal(e[1], V, 'var e = ?v=');
  assert.match(html, new RegExp('>' + 'v' + V + '<\\/footer>'), 'الفوتر = رقم الإصدار');
  assert.match(hsx, new RegExp("_version: 'v" + V + "'"), 'hsx7._version = رقم الإصدار');
  const swV = /const SHELL_V = '(\d+)'/.exec(sw);
  assert.ok(swV, 'SHELL_V موجود في sw.js');
  assert.equal(swV[1], V, 'SHELL_V = رقم الإصدار');
  const all = Array.from(html.matchAll(/\?v=(\d+)/g)).map((m) => m[1]);
  assert.deepEqual(Array.from(new Set(all)), [V], 'كل روابط ?v= بنفس الرقم');
});

test('v467: اسم الكاش مربوط بالإصدار', () => {
  /* v490: اسم الكاش بقى shell-v<SHELL_V>-<BUILD_TAG> — الرقم + بصمة البناء،
       عشان أكتر من حزمة بنفس الرقم ما تشاركش نفس الكاش. */
  assert.match(sw, /const CACHE = PREFIX \+ 'shell-v' \+ SHELL_V \+ '-' \+ BUILD_TAG;/, 'اسم الكاش = shell-v<SHELL_V>-<BUILD_TAG>');
  assert.match(sw, /const BUILD_TAG = '[0-9a-f]{6,}';/, 'بصمة البناء متولّدة مش dev');
  assert.doesNotMatch(sw, /'shell-v1'/, 'مفيش اسم كاش ثابت قديم');
});
