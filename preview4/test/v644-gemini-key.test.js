/* v644 (طلب المالك 31/12): مفتاح جيميناي على المنصة — قراءة بترتيب (جهاز ثم سحابة)،
   كتابة للمالك/المدير بس، والمندوب بيستخدم من غير خانة كتابة. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const AI = fs.readFileSync(path.join(ROOT, 'hsx-ai-agent.js'), 'utf8');
const RULES = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');

test('v644: رسالة «المفتاح مش متسجّل — كلّم المدير»', () => {
  assert.ok(/var NO_KEY_MSG = 'المفتاح مش متسجّل — كلّم المدير';/.test(AI), 'النص المطلوب حرفيًا');
});

test('v644: ترتيب القراءة — مفتاح الجهاز قبل السحابة', () => {
  const dev = AI.indexOf("if (local.key) {\n      AIMEM = { key: local.key, model: local.model, loaded: true, source: 'device', err: '' };");
  const cloud = AI.indexOf('f.F.getDoc(ref)');
  assert.ok(dev > 0, 'بلوك مفتاح الجهاز موجود');
  assert.ok(cloud > 0, 'قراءة السحابة موجودة');
  assert.ok(dev < cloud, 'الجهاز بيتقرأ قبل السحابة');
});

test('v644: الحفظ للمالك/المدير بس، والمندوب ماعندوش خانة كتابة', () => {
  assert.ok(/if \(!aiIsManager\(\)\) return Promise\.resolve\(\{ ok: false, text: 'المفتاح بيتسجل من حساب المالك أو المدير بس\.'/.test(AI), 'الحفظ محكوم بالدور');
  const repBlock = AI.slice(AI.indexOf('if (!aiIsManager()) {'), AI.indexOf('var p = document.createElement(\'div\');'));
  assert.ok(repBlock.length > 50, 'شاشة المندوب موجودة');
  assert.ok(!/type="password"/.test(repBlock), 'مفيش خانة مفتاح للمندوب');
  assert.ok(/كلّم المدير/.test(repBlock), 'المندوب بيتبلغ يكلم المدير');
});

test('v644: المفتاح بيتعرض مموّه بعد الحفظ', () => {
  assert.ok(/value="' \+ \(getKey\(\) \? '••••••••' : ''\) \+ '"/.test(AI), 'الخانة مموّهة لما فيه مفتاح');
});

test('v644: تحذير أمني بسطر واحد في الشاشة', () => {
  assert.ok(/أي حساب معتمد يقدر يقرا المفتاح — اقصره عند جوجل على عنوان المنصة\./.test(AI));
});

test('v644: قواعد Firestore — قراءة للمعتمد وكتابة للمدير (company/ai/settings/main)', () => {
  assert.ok(/var AI_PATH = \['company', 'ai', 'settings', 'main'\]/.test(AI), 'المسار تحت company');
  assert.ok(/match \/company\/\{document=\*\*\} \{\s*allow read: if isApproved\(\);\s*allow write: if isManager\(\);/.test(RULES), 'القواعد تغطي المسار بالصلاحيات المطلوبة');
  assert.ok(/function isManager\(\)/.test(RULES) && /role == 'manager'/.test(RULES), 'المدير معرّف');
});
