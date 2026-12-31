/* v645 (بلاغ المراجع 31/12): القواعد بترفض إن مدير يوقف أو يمسح مدير —
   فالزرارين بيتشالوا من صفوف المديرين للمدير، وبيفضلوا للمالك. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const H = fs.readFileSync(path.join(__dirname, '..', 'hsx7.js'), 'utf8');

test('v645: زرار «إيقاف» بيتشال من صفوف المديرين للمدير', () => {
  assert.ok(/var __viewerOwner = hsxIsOwner\(\);/.test(H), 'المشاهد بيتحدد');
  assert.ok(/var __isMgrRow = !isOwn && \(u\.role === 'manager' \|\| u\.role === 'admin'\);/.test(H), 'صف المدير بيتحدد');
  assert.ok(/if \(st === 'approved' && !\(__isMgrRow && !__viewerOwner\)\) btns\.push\([^)]*data-uact="disable"/.test(H), 'الإيقاف محكوم');
});

test('v645: زرار «مسح» بيتشال من صفوف المديرين للمدير', () => {
  assert.ok(/if \(!\(__isMgrRow && !__viewerOwner\)\) btns\.push\([^)]*data-uact="delete"/.test(H), 'المسح محكوم');
});

test('v645: المالك لسه بيشوف الزرارين على كل الصفوف', () => {
  const i = H.indexOf("var __viewerOwner = hsxIsOwner();");
  const chunk = H.slice(i, i + 1400);
  assert.ok(/__isMgrRow && !__viewerOwner/.test(chunk), 'الشرط بيفرّق بين المالك والمدير');
  assert.ok(!/__viewerOwner === false \|\|/.test(chunk), 'مفيش شرط بيقفل الزرار على المالك');
});

test('v645: مسار مفتاح جيميناي مطابق للقاعدة المنشورة company/ai/settings/{document=**}', () => {
  const AI = fs.readFileSync(path.join(__dirname, '..', 'hsx-ai-agent.js'), 'utf8');
  assert.ok(/var AI_PATH = \['company', 'ai', 'settings', 'main'\]/.test(AI), 'المسار بالظبط company/ai/settings/main');
  const fields = ['geminiKey', 'model', 'updatedAt', 'updatedBy', 'updatedByName'];
  fields.forEach((f) => assert.ok(AI.indexOf(f) > 0, 'الحقل ' + f + ' هو اللي بيتكتب'));
});
