/* v466 — تسريع التحميل: Service Worker + preload.
   1) رقم نسخة الشل في sw.js = ?v= في index.html = _version في hsx7.js (مصدر واحد للتحقق).
   2) الملفات اللي عليها ?v= بتتخدم من الكاش من غير أي طلب شبكة.
   3) التنقل: سباق شبكة/مؤقت 2000 مللي، والكاش بديل عند التأخر.
   4) hsx7.min.js متحمّل preload بـfetchpriority=low. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const hsx = fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8');

function vFrom(re, src) { const m = re.exec(src); return m ? m[1] : null; }

test('v466: رقم نسخة الشل موحّد بين sw.js وindex.html وhsx7.js', () => {
  const swV = vFrom(/const SHELL_V = '(\d+)'/, sw);
  const htmlV = vFrom(/hsx7\.min\.js\?v=(\d+)/, html);
  const codeV = vFrom(/_version: 'v(\d+)'/, hsx);
  assert.ok(swV, 'SHELL_V موجود في sw.js');
  assert.equal(swV, htmlV, 'sw.js = index.html');
  assert.equal(swV, codeV, 'sw.js = hsx7.js');
});

test('v466: كل روابط ?v= في index.html بنفس الرقم', () => {
  const all = Array.from(html.matchAll(/\?v=(\d+)/g)).map((m) => m[1]);
  const uniq = Array.from(new Set(all));
  assert.equal(uniq.length, 1, 'رقم واحد بس: ' + uniq.join(','));
});

test('v466: الملفات اللي عليها ?v= بتتخدم من الكاش الأول', () => {
  assert.match(sw, /V_RE/);
  assert.match(sw, /ignoreSearch: false/);
  const idx = sw.indexOf('const __vm = V_RE.exec');
  assert.ok(idx > 0, 'فرع ?v= موجود');
  const after = sw.slice(idx, idx + 700);
  assert.match(after, /if \(hit\) return hit/, 'الكاش بيرجع قبل أي fetch');
});

test('v469: التنقل مابيسلّمش index من الكاش غير لما أصوله تكون متكاشة بنفس الإصدار', () => {
  /* السباق القديم بمؤقت 2000 مللي اتشال: كان بيسلّم index قديم مع أصول جديدة. */
  assert.ok(!/__timeout/.test(sw), 'مفيش سباق مؤقت في التنقل');
  assert.match(sw, /async function cachedIndexComplete/);
  assert.match(sw, /const INDEX_V = new URL\('index\.html\?v=' \+ SHELL_V, BASE\)\.href/);
  assert.match(sw, /const cachedOk = await cachedIndexComplete\(c\)/);
  assert.match(sw, /if \(cachedOk\) \{/);
  /* فحص الأصول: لازم يدوّر على كل src/href من نوع js/css بنفس رقم الإصدار */
  assert.match(sw, /const re = \/\(\?:src\|href\)/);
  assert.match(sw, /const got = await c\.match\(u\.href, \{ ignoreSearch: false \}\)/);
  assert.match(sw, /if \(!got\) return null/);
  /* v470: الملفات الحرجة بس هي اللي تمنع التسليم — الأصول الكسولة مايوقفوهاش */
  assert.match(sw, /const CRITICAL_REFS = \['app-bundle\.js', 'bundle\.css', 'hsx7\.min\.js'\]/);
  assert.match(sw, /const need = refs\.filter/);
  assert.ok(!/for \(const raw of need\)[\s\S]{0,200}assistant/.test(sw), 'assistant-bundle مش شرط');
  /* التخزين المسبق بيحفظ كل ?v= بنفس الرابط */
  assert.ok(sw.indexOf("const re = /[\"'\\s]") >= 0 || /const re = \/\[/.test(sw), 'install بيدوّر على ?v= في index.html');
  assert.ok(sw.indexOf("?v=' + m[2]") >= 0, 'install بيخزن الرابط بالإصدار');
  /* وبيتخزن بمفتاح الإصدار */
  assert.match(sw, /c\.put\(INDEX_V, res\.clone\(\)\)/);
});

test('v611: المحرك بيتحمّل للراجع فورًا · الزائر الجديد بعد اللمسة · شبكة أمان 1500', () => {
  /* v553 كانت بتقول «المحرك بيتحمّل دايمًا وغير مشروط» — القاعدة دي اتغيّرت
     بقرار 31/12 بعد عطل الراجع: المحرك بيتحمّل مع/بعد الحزمة الأساسية،
     والزائر الجديد يستنى لمسة الفورم، وفيه شبكة أمان مطلقة. */
  assert.match(html, /__hsxLoadCore\(loadEngine\)/, 'المحرك مش بيتحمّل بعد الحزمة');
  assert.match(html, /function hasSession\(\)/, 'مفيش كشف جلسة محفوظة');
  assert.match(html, /firebase:authUser/, 'جلسة Firebase مش داخلة في الحساب');
  assert.match(html, /function forceEngine\(\)/, 'مفيش شبكة أمان للمحرك');
  assert.match(html, /\}, 1500\);/, 'شبكة الأمان مش 1500 مللي');
  assert.match(html, /function gateVisible\(\)/, 'البوابة الظاهرة مش محسوبة');
  /* الزائر الجديد: بوابة دخول قبل أي لمسة */
  assert.match(html, /setStage\('ادخل بحسابك', 30\)/);
});

test('v466: تنظيف نسخ ?v= القديمة بعد التأكد من النسخة الحالية', () => {
  assert.match(sw, /const cur = await c\.match\(new URL\('app-bundle\.js\?v=' \+ SHELL_V/);
  assert.match(sw, /mm\[1\] !== SHELL_V/);
});
