/* v584 — (١) مسار إعدادات المساعد الصح company/ai/settings/main
         (٢) رسالة الملف التالف عربية مفهومة من غير أي تفاصيل تقنية. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const R = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('v584: مسار إعدادات المساعد company/ai/settings/main في المصدر والبناء', () => {
  const src = R('hsx7.js');
  assert.ok(src.indexOf("['company', 'ai', 'settings', 'main']") >= 0, 'المسار الصح مش موجود في المصدر');
  assert.ok(!/var AI_CFG_PATH = \['ai', 'settings', 'main'\]/.test(src), 'لسه المسار القديم ai/settings/main');
  const built = R('hsx7.min.js');
  assert.ok(built.indexOf('"company","ai","settings","main"') >= 0, 'المسار الصح مش في الملف المبني');
});

test('v584: رسالة الملف التالف عربية من غير تفاصيل تقنية', () => {
  const be = R('bak-engine.js');
  assert.ok(be.indexOf("'الملف تالف أو مش نسخة صالحة — جرّب نسخة تانية.'") >= 0, 'الرسالة العربية مش موجودة');
  assert.ok(be.indexOf('e.detail =') >= 0, 'التفاصيل التقنية مش معزولة');
  const hsx = R('hsx7.js');
  assert.ok(!/say\('فشل في مرحلة/.test(hsx), 'لسه فيه رسالة تقنية في وش المستخدم');
  assert.ok(!/say\([^)]*e\.name/.test(hsx), 'لسه اسم الخطأ بيوصل للمستخدم');
});

test('v584: القواعد ما اتغيرتش', () => {
  const rules = R('firestore.rules');
  assert.match(rules, /match \/company\/\{document=\*\*\}/);
  assert.match(rules, /allow read: if isApproved\(\);/);
  assert.match(rules, /match \/\{document=\*\*\}/);
});

test('v584/v585: مستند مقترح القواعد فيه الحالي والمقترح والرجوع والعزل', () => {
  const doc = R('docs/firestore-rules-proposal.md');
  ['القواعد الحالية', 'المقترح', 'خطوات النشر', 'خطة الرجوع', 'المندوب محتاجه فعلًا'].forEach(sec => {
    assert.ok(doc.indexOf(sec) >= 0, 'مفيش قسم: ' + sec);
  });
  assert.ok(doc.indexOf('مفيش أي تعديل على `firestore.rules`') >= 0, 'المستند لازم يقول إن مفيش تطبيق');
  /* v585: العزل — جدول الأدوار بيقول المندوب ممنوع من لقطة الشركة والمفتاح */
  assert.match(doc, /\| `company\/snapshot\/chunks\/\*` \(لقطة الشركة\) \|[^\n]*\*\*ممنوع\*\*/, 'جدول الأدوار مش بيمنع المندوب من لقطة الشركة');
  assert.match(doc, /\| `company\/ai\/settings\/\*`[^\n]*\*\*ممنوع\*\*/, 'المفتاح مش ممنوع على المندوب في الجدول');
  assert.match(doc, /بتتجمع بـ OR/, 'لازم يشرح إن القواعد OR مش fail-closed');
  assert.match(doc, /المفتاح/, 'لازم يوضّح إن المفتاح للمدير بس');
  assert.match(doc, /allow read, write: if isManager\(\);/, 'المقترح لازم يقفل company على المدير');
  /* v586: المسارات الحقيقية ٤ أجزاء + حقيقة الملخص + تفاصيل repCode */
  assert.match(doc, /company\/snapshot\/summary\/main/, 'مسار الملخص الحقيقي مش مكتوب');
  assert.match(doc, /أربع أجزاء|٤/, 'مفيش تحذير عن عدد أجزاء المسار');
  assert.match(doc, /هو بيانات الشركة كلها/, 'المستند لازم يقول إن الملخص = بيانات الشركة كلها');
  assert.match(doc, /meData\(\)\.repCode == repCode/, 'شرط repCode مش موجود');
  assert.match(doc, /hasOnly\(\['status', 'decidedAt', 'repCode'\]\)/, 'قاعدة تحديث repCode مش موجودة');
  assert.match(doc, /size\(\) > 0/, 'شرط رفض repCode الفاضي مش موجود');
  assert.match(doc, /allow write: if isManager\(\);\s*\/\* المندوب مايكتبش/, 'الكتابة لازم تكون للمدير بس');
});
