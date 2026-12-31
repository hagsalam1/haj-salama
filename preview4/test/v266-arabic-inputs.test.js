/* v266 (مانع نشر 28/12): <input type="number"> بيرمي أي رقم مش لاتيني قبل ما الـJS
   يشوفه — المالك يكتب ٥٨٠٠ بالكيبورد العربي فيفضل الحقل فاضي والسعر مايتغيرش.
   القاعدة: كل حقل رقمي يدوي = type="text" + inputmode="decimal"، والتطبيع على الإدخال. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('./helpers/sandbox.js');

/* v686 (قرار المالك 29/12): الجذر = المنصة القديمة (ممنوع تتلمس)، والجديدة في preview4/.
   الاختبارات لازم تقرا الجديدة: بنجرّب preview4/ الأول وبنرجع للجذر لو الملف مش موجود. */
const __P_ROOT = path.join(__dirname, '..');
const __P_NEW = path.join(__P_ROOT, 'preview4');
function P() {
  const parts = Array.prototype.slice.call(arguments);
  const a = path.join.apply(path, [__P_NEW].concat(parts));
  try { if (fs.existsSync(a)) return a; } catch (e) { }
  return path.join.apply(path, [__P_ROOT].concat(parts));
}


const FILES = ['hsx7.js', 'app.js', 'core.js', 'index.html', 'hs-assistant.js'];
/* v625: أوراق الطباعة (الفاتورة/الكشف) اتنقلت لـhsx-print.js — قراءة hsx7 بقت
   بتحط الملفين مع بعض عشان فحوص النصوص العربية تفضل شغالة. */
const read = (f) => fs.readFileSync(P(f), 'utf8') +
  (f === 'hsx7.js' ? ('\n' + fs.readFileSync(P('hsx-print.js'), 'utf8')) : '');

test('مفيش أي <input type="number"> في الحزمة', () => {
  FILES.forEach((f) => {
    const src = read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    const hits = (src.match(/<input[^>]*type="number"/g) || []);
    assert.equal(hits.length, 0, f + ' فيه input type=number');
  });
});

test('الحقول الرقمية بقت type=text + inputmode=decimal', () => {
  const src = read('hsx7.js');
  assert.match(src, /id="plU"[^>]*|inputmode="decimal"[^>]*id="plU"/);
  const decimalInputs = (src.match(/inputmode="decimal"/g) || []).length;
  assert.ok(decimalInputs >= 4, 'كل حقول الأسعار اتغيرت (لقي ' + decimalInputs + ')');
});

test('فيه مطبِّع عام بيحوّل ٠١٢٣ لـ0123 على أول إدخال', () => {
  const src = read('hsx7.js');
  assert.match(src, /function installDecimalNormalizer\(\)/);
  assert.match(src, /\[ensureInputLabels[^\]]*installDecimalNormalizer[^\]]*\]/, 'متثبت في الإقلاع');
  assert.match(src, /addEventListener\('input'/, 'بيسمع الإدخال');
});

test('حفظ السعر بيعدّي على num() مش Number()', () => {
  const src = read('hsx7.js');
  assert.match(src, /var u = uEl && uEl\.value !== '' \? num\(uEl\.value\) : null;/);
  assert.match(src, /var c = cEl && cEl\.value !== '' \? num\(cEl\.value\) : null;/);
  assert.match(src, /var pct = num\(inp\.value\)/);
});

test('سطر «المبلغ كتابة» موجود في الدرج وعلى الورقة', () => {
  const src = read('hsx7.js');
  const drawer = src.indexOf("openDrawer(__badge + ' رقم '");
  const seg = src.slice(drawer, drawer + 2500);
  assert.match(seg, /wordsLine\(num\(v\.total\)\)/, 'الدرج فيه سطر التفقيط');
  /* v588 (جولة 26): الورقة الكبيرة بقى فيها سطرين معنونين — قيمة الفاتورة، والباقي —
     وكل واحد بيتفقّط من نفس الرقم المعروض (مش رقم تالت). */
  assert.match(src, /bdWordsInner\(t, d\)/, 'الورقة بتفقّط بالقيمة والباقي');
  assert.match(src, /قيمة الفاتورة كتابة: '/, 'سطر قيمة الفاتورة كتابة');
  assert.match(src, /الباقي كتابة: '/, 'سطر الباقي كتابة');
  assert.match(src, /var t = \(total != null && isFinite\(total\) && total > 0\) \? total : null;/, 'القيمة من إجمالي الفاتورة نفسه');
  assert.match(src, /var d = \(dueAll > 0\) \? dueAll : null;/, 'الباقي من الباقي نفسه');
});

/* v590 (جولة 28): مسار الفاتورة البسيطة لازم يمنع كسر عرض A4 بكلمة طويلة من غير مسافات،
   ولازم يكون فيه سطر «قيمة الفاتورة كتابة» و«الباقي كتابة» زي المستند الكبير. */
test('الفاتورة البسيطة: قصّ الكلمات الطويلة + سطرا التفقيط', () => {
  /* v625: الدالة اتنقلت لـhsx-print.js. */
  const src = fs.readFileSync(P('hsx-print.js'), 'utf8');
  const start = src.indexOf('function invoiceDocHtml(v)');
  assert.ok(start > 0, 'مش لاقي دالة الفاتورة البسيطة');
  const seg = src.slice(start, src.indexOf('\n  function ', start + 10));
  assert.match(seg, /th,td\{[^}]*overflow-wrap:anywhere/, 'خانات الجدول مش بتقصّ الكلمة الطويلة');
  assert.match(seg, /\.meta\{[^}]*overflow-wrap:anywhere/, 'خانات الطرف/الكود مش بتقصّ الكلمة الطويلة');
  assert.match(seg, /قيمة الفاتورة كتابة/, 'سطر قيمة الفاتورة كتابة ناقص');
  assert.match(seg, /الباقي كتابة/, 'سطر الباقي كتابة ناقص');
});
