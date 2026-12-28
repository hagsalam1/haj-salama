# نشر v265

**الحالة: نسخة محلية — مفيش رفع على GitHub ومفيش نشر على أي رابط.**

## اللي محتاج يتنشر لما المالك يقول

كل ملفات الجذر زي ما هي (GitHub Pages بيخدم الجذر): `index.html` · `app-bundle.js` · `assistant-bundle.js` · `hsx7.min.js` · باقي ملفات JS · `styles.css` · `hsx.min.css` · `hsx-followup.css` · `hsx-prices.css` · `manifest.webmanifest` · `sw.js` · `vendor/` · الأيقونات.

## خطوات النشر (وقت ما يتقرر)

1. `npm ci` ثم `npm run prep` ثم `npm test` — لازم 160/160.
2. `npx terser hsx7.js --compress --mangle --comments '/^!​/' -o hsx7.min.js` ثم `node build-bundles.mjs` (الحزمة بتتبني من `hsx7.min.js`).
3. رفع نفس الملفات على نفس المستودع (`hagsalam1/haj-salama`) مع الإبقاء على النسخة القديمة في تاريخ git (قرار المالك).
4. `sw.js` بيعمل تحديث تلقائي — الزرار «تحديث الآن» بيظهر للمستخدم.
5. **مفيش تغيير على Firebase ولا على القواعد المنشورة** في v265.

## رجوع

النسخة القديمة موجودة في تاريخ المستودع — الرجوع بنشر الملفات السابقة زي ما هي. البيانات على Firestore مش بتتغيّر بالرجوع.

## تحذير

الحزمة فيها **إعداد Firebase web** (`FBCFG`: apiKey/authDomain/projectId) — ده معلن بالتصميم في أي تطبيق Firebase ويحميه القواعد. مفيش أي مفتاح ذكاء اصطناعي مكتوب في الكود (مغطّى باختبار).
