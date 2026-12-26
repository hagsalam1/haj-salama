# إصلاح بوابة CI (v220)

## السبب الحقيقي لـ exit 2
`npm run lint` في `package.json` كان بينادي ESLint على **تلات ملفات مش موجودة في المستودع**:

- `firebase-config.test.js`
- `hsx.js`  ← الملف اتسمى `hsx7.js` من زمان
- `test-auth.js`

ESLint 9/10 بيرجع **exit 2** (مش 1) لما نمط ملف مش مطابق: «No files matching the pattern "firebase-config.test.js" were found». ده مش مخالفات — ده الأمر نفسه فشل. Pages بيفضل ينجح لأنه مش بيمر على البوابة دي.

## اللي اتغيّر
1. `package.json` → `lint` بقى على الملفات الموجودة فعلاً، و`hsx.js` بقى `hsx7.js`، وضفت `schema.js`. و`dup`/`cycles` بقوا على `hsx7.js`. و`eslint` على `^9.39.0` (الإصدار اللي اتقاس عليه) بدل `^10`.
2. `eslint.config.mjs` → ضفت `URLSearchParams` و`WeakSet` للـglobals.
3. `app.js` (و`app.min.js` معاد بناؤه) → `root.HSX_FOLLOWUP` بقى `window.HSX_FOLLOWUP`. **ده كان عيب حقيقي**: `root` مش معرّف في النطاق ده، فكل نداء لشاشة «متابعة التحصيل» من تنقل `app.js` كان بيرمي ReferenceError بيتاكل في `try/catch` — يعني الشاشة ماكانتش بترسم من المسار ده.
4. `bak-engine.js` → سطر `readTable(data, …)` كان بينادي دالة ومتغير مش موجودين في النطاق (استثناء مكتوم → قايمة عملاء الباك فاضية دايمًا). اتشال وبقى `[]` بصراحة مع تعليق. مفيش أثر على الأرقام: أرصدة العملاء من ملف المديونات (المصدر المعتمد).

## الإثبات (ESLint 9.39.5، نفس الأمر)
- الأمر القديم → `No files matching the pattern "firebase-config.test.js"` · **exit 2**
- الأمر الجديد → **exit 0** · `0 errors · 85 warnings` (التحذيرات مش بتفشّل البوابة)

## v225 — Unit tests (كانت 4 فاشلة، بقت 24/24)
1. **`raw.meta` بقى فيه تشخيص السطور**: `lines_unmatched` · `lines_unmatched_value` · `lines_attached` (رقم) · `lines_by_kind.{sale,purchase,saleback,buyback}.{ok,attached,unmatched,unmatched_value}` · `tables_found` · `schema_fingerprint` (8 حروف) — كلها تجميع لأرقام كانت بتتحسب جوه `toRaw` وتترمي، مفيش حساب جديد.
2. **`report.lines_buy_sample`** = أول سطر شراء (number/total/item)، و**`report.lines_examples`** = أول 20 سطر غير مربوط.
3. **`test/schema.test.js` — التيست الأول اتغيّر عن قصد:** كان بيفحص `HSBI_DECODE_LINE`، وهي **دالة مش موجودة في الكود أصلًا** (مش مصدّرة ولا معرّفة). مش لفّقت دالة عشان التيست يعدي — كتبت التيست على الواجهة الحقيقية `HSBI_MDF_EXT.extractFromUint8` (المدخل اللي بيقرا باك من بايتات) وبنفس الفكرة: بايتات عشوائية لازم تطلع خطأ مفهوم مش crash.
   الباقي زي ما هو: `lines_by_kind.purchase.ok` بقى موجود لأن التيست بيفحصه.
4. النتيجة محليًا بنفس أمر الـCI: **`node --test test/accounting.test.js test/schema.test.js` → 24 pass · 0 fail.**
