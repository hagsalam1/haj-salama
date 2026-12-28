/* v266 (عيب المراجع 28/12): أزرار «طباعة» و«واتساب» في شريط الشاشة كانت ميتة على
   المخزون والتقارير وفحص البيانات والمستخدمين — الشاشات دي ماكانتش بتنادي wireToolbar
   خالص، فالزراير تفضل ظاهرة للمستخدم ومن غير أي onclick.
   الحل: ربط مفوَّض واحد على مستوى الصفحة، فمستحيل شاشة تنسى تربط.
   الاختبار هنا بيقفل الباب على المستوى المصدر + بيحرس ألوان الوضع الفاتح. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('./helpers/sandbox.js');

const SRC = fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8');
const CSS = fs.readFileSync(path.join(ROOT, 'bundle.css'), 'utf8');

test('شريط الأدوات بيرسم زرار الطباعة وواتساب', () => {
  assert.match(SRC, /data-hsx-print="1"/);
  assert.match(SRC, /data-hsx-share="1"/);
});

test('فيه ربط مفوَّض على مستوى الصفحة لأزرار الشريط', () => {
  assert.match(SRC, /function installToolbarDelegate\(\)/, 'الدالة موجودة');
  assert.match(SRC, /\[ensureInputLabels[^\]]*installToolbarDelegate[^\]]*\]/, 'الربط بيتثبت في الإقلاع');
  assert.match(SRC, /closest\('\[data-hsx-print\],\[data-hsx-share\]'\)/, 'المفوَّض بيلقط الزرارين');
});

test('المفوَّض مايزدوجش مع الشاشات اللي بتربط صريح', () => {
  assert.match(SRC, /if \(!t \|\| t\.onclick\) return;/, 'لو الزرار مربوط صريح المفوَّض بيسيبه');
  assert.match(SRC, /function wireToolbar\(host, title, text\)/, 'الربط الصريح لسه موجود');
});

test('الوضع الفاتح: ألوان النصوص الثانوية ورؤوس الجداول متعرّفة', () => {
  assert.match(CSS, /html\[data-theme=light\] \.hsx-kpi span/, 'نصوص المؤشرات في الوضع الفاتح');
  assert.match(CSS, /html\[data-theme=light\] thead th/, 'رؤوس الجداول في الوضع الفاتح');
  assert.match(CSS, /html\[data-theme=light\]\s*\{[^}]*--hsx-card-elev/, 'متغيّرات لوحة الثيم الفاتح');
});

test('الوضع النهاري افتراضيًا بيتبع نظام الجهاز', () => {
  assert.match(SRC, /function themePref\(\)/, 'اختيار المظهر');
  assert.match(SRC, /prefers-color-scheme: light/, 'بيقرا تفضيل النظام');
  assert.match(SRC, /return \(root\.matchMedia && root\.matchMedia\('\(prefers-color-scheme: light\)'\)\.matches\) \? 'light' : 'dark'/, 'الافتراضي تلقائي');
});
