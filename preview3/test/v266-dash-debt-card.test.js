/* v266 (بلوكر المراجع 28/12): كارت «مديونيتهم زادت آخر ٣٠ يوم» كان بيطلع 0 دايمًا
   لأن رقم ملف المديونات (رصيد نهائي مالوش تاريخ) كان بيرجع لسؤال «الرصيد يوم كذا»،
   فالمقارنة بتبقى رقم مع نفسه = صفر.
   الاختبار ده بيقفل الباب: رقم الملف النهائي مايرجعش إلا لما التاريخ المطلوب
   يكون آخر يوم في البيانات. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/* v300: كود التقارير اتنقل لـmod-reports.js — الاختبار بيقرا الملفين مع بعض
   عشان يفضل بيدوّر على نفس الكود بعد التقسيم. */
const SRC = fs.readFileSync(path.join(process.cwd(), 'hsx7.js'), 'utf8');
const MOD_SRC = (() => { try { return fs.readFileSync(path.join(process.cwd(), 'mod-reports.js'), 'utf8'); } catch (e) { return ''; } })();
const ALL_SRC = SRC + '\n' + MOD_SRC;

function body(name) {
  const start = SRC.indexOf('function ' + name + '(');
  assert.ok(start > 0, 'الدالة ' + name + ' مش موجودة');
  let i = SRC.indexOf('{', start), depth = 0;
  for (let k = i; k < SRC.length; k++) {
    if (SRC[k] === '{') depth++;
    else if (SRC[k] === '}') { depth--; if (depth === 0) return SRC.slice(start, k + 1); }
  }
  return SRC.slice(start);
}

test('رصيد ملف المديونات مايستخدمش لتاريخ قديم (سبب كارت الصفر)', () => {
  const fn = body('__custBalAsOfRaw');
  assert.match(fn, /__atEnd/, 'شرط __atEnd مش موجود — رقم الملف النهائي هيرجع لأي تاريخ');
  /* v266: `!PERIOD.to` كانت بتخلي أي تاريخ «آخر يوم» في وضع «كل الفترة» → كارت صفر. */
  assert.doesNotMatch(fn, /!PERIOD\.to \|\|/, 'ممنوع اعتبار PERIOD.to الفاضي «أي تاريخ»');
  assert.match(fn, /HSBI_PERIOD\.window/, 'لازم يرجع لنهاية الفترة من الملف لما الفلتر ممسوح');
  /* v491: الحالة الوحيدة اللي بقى فيها `to` فاضي = «الرصيد الحالي» (زي الكارت)،
     فمسموح ترجع رقم الملف. أي تاريخ مطلوب وقديم لسه بيروح للكشف. */
  assert.match(fn, /__atEnd = !to \|\|/, 'لازم يشترط إن التاريخ المطلوب قديم يروح للكشف');
  assert.match(fn, /String\(to\) >= __end/, 'شرط مقارنة التاريخ مش موجود');
  const guardAt = fn.indexOf('__atEnd');
  const useAt = fn.indexOf("__dl && __dl.length");
  assert.ok(guardAt > 0 && useAt > guardAt, 'الشرط لازم ييجي قبل استخدام صفوف ملف المديونات');
  assert.match(fn, /__dl && __dl\.length && __atEnd/, 'الاستخدام لازم يكون مربوط بالشرط');
});

test('كارت مديونية زادت بيرجّع «غير متاح» مش صفر لما البيانات ناقصة', () => {
  const at = SRC.indexOf('out.debtUp =');
  assert.ok(at > 0, 'حساب الكارت مش موجود');
  const line = SRC.slice(at, SRC.indexOf('\n', at));
  assert.match(line, /:\s*null/, 'الكارت لازم يرجّع null لما البيانات ناقصة، مش صفر');
  assert.match(SRC, /debtUp == null \? 'غير متاح'/, 'العرض لازم يقول «غير متاح»');
});

test('كشف الحساب المفلتر: رصيد أول المدة بيتحوّل لـ«قبل الفترة» مش يفضل صف جوه الفترة', () => {
  const fn = body('stRows');
  assert.match(fn, /if \(x\.opening && from\) inR = false;/, 'مسار الملفات مش بيحوّل رصيد أول المدة');
  assert.match(fn, /if \(m\.type === 'opening' && from\) inR = false;/, 'مسار الباك مش بيحوّل رصيد أول المدة');
});

test('تقرير المتأخرين بياخد نفس رقم شاشة المتأخرين (مصدر واحد)', () => {
  const at = ALL_SRC.indexOf("title = 'تقرير العملاء المتأخرين'");
  assert.ok(at > 0, 'تقرير المتأخرين مش موجود');
  const block = ALL_SRC.slice(at, at + 1600);
  /* v300: بعد التقسيم النداء بقى INT.lateRows — نفس الدالة عبر الجسر. */
  assert.match(block, /var lateSrc = (INT\.)?lateRows\(lateMin\);/, 'التقرير لازم يستخدم lateRows بنفس عتبة الشاشة');
  assert.doesNotMatch(block, /daysPay > 30/, 'ممنوع عتبة 30 مثبتة في التقرير');
});
