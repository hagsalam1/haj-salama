/* v266 (مانع نشر 28/12): ورقة الفاتورة المطبوعة كانت فيها سطر تقني داخلي:
   «سبب «غير متاح»: الحقل غير موجود في بيانات السطر؛ وعمود العدد يحتاج معامل تعبئة مسجلًا.»
   على كل فاتورة (بيع · شراء · مرتجع). المستند للعميل والتشخيص للمنصة.
   القاعدة من دلوقتي: أي مستند بيتطبع أو بيتصدّر = صفر نص تقني · صفر «غير متاح» · صفر NaN. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('./helpers/sandbox.js');

/* v625: دوال الطباعة اتنقلت لـhsx-print.js — بنقرا الملفين مع بعض. */
const SRC = fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8') + '\n' + fs.readFileSync(path.join(ROOT, 'hsx-print.js'), 'utf8');

const CODE = SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const PRINT = fs.readFileSync(path.join(ROOT, 'hsx-print.js'), 'utf8');
/* v625: دوال الطباعة بقت في hsx-print.js — بنجيب جسمها من هناك (المحرك فيه غلاف رقيق). */
function body(name) {
  const inPrint = PRINT.indexOf('function ' + name + '(');
  if (inPrint > 0) {
    const jp = PRINT.indexOf('\n  function ', inPrint + 10);
    return PRINT.slice(inPrint, jp > 0 ? jp : inPrint + 20000);
  }
  const i = SRC.indexOf('function ' + name + '(');
  assert.ok(i > 0, 'الدالة ' + name + ' موجودة');
  const j = SRC.indexOf('\n  function ', i + 10);
  return SRC.slice(i, j > 0 ? j : i + 20000);
}

test('الشرح التشخيصي مالوش وجود إلا جوه دالة التنظيف نفسها', () => {
  const all = CODE.split('سبب «غير متاح»').length - 1;
  const inSanitizer = body('docSanitize').replace(/\/\*[\s\S]*?\*\//g, '').split('سبب «غير متاح»').length - 1;
  assert.equal(all, inSanitizer, 'أي ذكر للشرح لازم يكون جوه docSanitize بس (بعد استبعاد التعليقات)');
});

test('ورقة الفاتورة الكبيرة نظيفة من النصوص التشخيصية', () => {
  const b = body('invoiceDocBig').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.equal(b.indexOf('غير متاح'), -1, 'مفيش «غير متاح» في ورقة الفاتورة');
  assert.equal(b.indexOf('NaN'), -1, 'مفيش NaN');
});

test('ورقة الفاتورة العادية نظيفة', () => {
  const b = body('printInvoice').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.equal(b.indexOf('غير متاح'), -1, 'مفيش «غير متاح» في ورقة الطباعة');
});

test('حاجز التنظيف بيتنفذ على أي ورقة طباعة وأي PDF', () => {
  assert.match(SRC, /function docSanitize\(html\)/, 'دالة التنظيف موجودة');
  const ps = body('openPrintSheet');
  assert.match(ps, /html = (?:api\.)?docSanitize\(html\)/, 'أي ورقة طباعة بتتنضف');
  assert.match(SRC, /__clone\.innerHTML = docSanitize\(__clone\.innerHTML\)/, 'أي PDF بيتنضف');
});

test('معامل التعبئة بيتقرا من نص الصنف لما الحقل مش مسجل', () => {
  assert.match(SRC, /function packFromName\(name\)/, 'الدالة موجودة');
  const b = body('packFromName');
  assert.match(b, /\\\+\\s\*\(\\d\{1,4\}\)/, 'بتقرا «+300» من الاسم');
});

test('عمود «عدد» بيتشال لما مفيش معامل تعبئة', () => {
  assert.match(CODE, /var hasPack = lineCnt\.some/, 'فيه فحص لوجود المعامل');
  assert.match(CODE, /hasPack \? '<th>عدد<\/th>' : ''/, 'عنوان العمود شرطي');
});
