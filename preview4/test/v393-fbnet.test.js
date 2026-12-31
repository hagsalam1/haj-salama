/* v393 — مسار Firebase: مدة صلاحية الميتا + إعادة محاولة الجزء. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'hsx7.js'), 'utf8');
const flags = fs.readFileSync(path.join(root, 'flags.js'), 'utf8');

test('v393: مدة صلاحية الميتا بقت 20 دقيقة ورا flag fbnet', () => {
  assert.match(src, /SNAP_META_TTL_FAST\s*=\s*20\s*\*\s*60\s*\*\s*1000/);
  assert.match(src, /__metaBootForced/);
  assert.match(src, /function fbNetOn\(\)/);
});

test('v393: أول نداء ميتا في الفتحة بيتأكد من الشبكة', () => {
  const i = src.indexOf('function snapMeta(force)');
  assert.ok(i > 0);
  const body = src.slice(i, i + 700);
  assert.match(body, /__fast && !force && !__metaBootForced/);
});

test('v393: إعادة محاولة للجزء 3 مرات', () => {
  assert.match(src, /function snapGetDocRetry\(api, ref, tries\)/);
  /* v679: القراءة بقت على قايمة مسارات (الجديد ثم القديم) — نفس إعادة المحاولة 3 مرات */
  assert.match(src, /snapGetDocRetry\(F, __refs\[j\], 3\)/);
  assert.match(src, /var __refs = snapChunkRefs\(m, idx\);/);
  /* v394: أجزاء متوازية، والتجميع بالترتيب — v450 رفعها لـ6 */
  assert.match(src, /__CONC = fbNetOn\(\) \? (4|6) : 1/);
  /* v491: الجزء بقى بيتحفظ في متغير عشان نحسب منه البايتات الواصلة */
  assert.match(src, /var __u8 = snapB64ToU8\(snap\.data\(\)\.d\);/);
  assert.match(src, /parts\[idx\] = __u8;/);
});

test('v393: الflag مفعّل في القائمة', () => {
  assert.match(flags, /var on = \[[^\]]*'fbnet'/);
});

test('v393: الحزمة المصغّرة فيها التعديل (مش نسخة قديمة)', () => {
  const min = fs.readFileSync(path.join(root, 'hsx7.min.js'), 'utf8');
  assert.ok(min.includes('fbnet'), 'hsx7.min.js مش فيها flag fbnet — لازم إعادة تصغير');
  assert.match(min, /12e5|1200000/);
});
