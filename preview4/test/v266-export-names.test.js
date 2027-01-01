/* v266 (عيب 28/12): زرار «نزّل السجل (CSV)» في شاشة السكيما كان بينزّل XLSX باسم .csv —
   الملف سليم بس اسمه غلط، والمالك بيدوس CSV ويلاقي Excel. القاعدة:
   CSV = CSV حقيقي (UTF-8 + BOM) · Excel = .xlsx · وكل ملف اسمه واضح وفيه التاريخ. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('./helpers/sandbox.js');

const SRC = fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8');
const APP = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');

test('فيه دالة CSV حقيقية بـUTF-8 + BOM', () => {
  assert.match(SRC, /function csvDownload\(opts\)/);
  const i = SRC.indexOf('function csvDownload(opts)');
  const body = SRC.slice(i, i + 1200);
  assert.match(body, /\\ufeff/, 'BOM موجود');
  assert.match(body, /text\/csv;charset=utf-8/, 'نوع الملف CSV');
  assert.match(body, /\\r\\n/, 'سطور CRLF');
});

test('سجل الاستيراد بينزل CSV مش Excel', () => {
  const i = SRC.indexOf("csvDownload({ file: 'سجل-الاستيراد-");
  assert.ok(i > 0, 'بيستخدم csvDownload');
  assert.match(SRC, /csvDownload\(\{ file: 'سجل-الاستيراد-' \+ \(refDay\(\)/, 'الاسم فيه التاريخ');
  assert.equal(/xlsxDownload\(\{ title: 'سجل الاستيراد'/.test(SRC), false, 'مفيش XLSX في مسار السجل');
});

test('أي ملف Excel بيطلع بامتداد .xlsx', () => {
  const i = SRC.indexOf('function xlsxDownload(opts)');
  const body = SRC.slice(i, i + 2000);
  assert.match(body, /\.xlsx\$\/i\.test\(__f\)/, 'بيتحقق من الامتداد');
  assert.match(body, /\+ '\.xlsx'/, 'بيصلّح الاسم لو مش xlsx');
});

test('كل تصدير في المنصة امتداده مطابق لنوعه', () => {
  const all = (SRC + APP).split('\n').filter((l) => /\.download = /.test(l));
  assert.ok(all.length >= 8, 'لقي تصديرات (' + all.length + ')');
  all.forEach((l) => {
    if (/a\.download = __f;/.test(l)) {
      /* الاسم بيتظبط على .xlsx فوقه */
      assert.match(SRC, /__f = __f\.replace\(/);
      return;
    }
    if (/a\.download = name;/.test(l)) {
      /* اسم متغير: لازم يكون مبني في نفس المكان بامتداد */
      assert.match(SRC, /'haj-salama-' \+ \(m2\.day \|\| m2\.period_to \|\| 'copy'\) \+ '\.json'/);
      return;
    }
    if (/\.download = __nm3;/.test(l)) {
      /* v806: اسم ورقة الطباعة مبني فوق السطر بامتداد .html */
      assert.match(SRC, /\+ '\.html'/, 'امتداد ورقة الطباعة موجود');
      return;
    }
    assert.match(l, /\.(csv|xlsx|pdf|zip|png|bak|html)['"]/, 'امتداد معروف: ' + l.trim().slice(0, 90));
  });
});

test('أسماء التصديرات فيها تاريخ أو رقم مستند', () => {
  assert.match(SRC, /'قائمة-الأسعار-' \+ \(PERIOD\.to \|\| refDay\(\)\) \+ '\.csv'/, 'قائمة الأسعار بتاريخ');
  assert.match(SRC, /'سجل-الاستيراد-' \+ \(refDay\(\)/, 'السجل بتاريخ');
  assert.match(APP, /اسعار-البيع' : 'اسعار-الشراء'\) \+ '-' \+ new Date\(\)\.toISOString\(\)\.slice\(0, 10\)/, 'تصدير app.js بتاريخ');
});
