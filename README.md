# حاج سلامة — نظام إدارة المخزون والحسابات

[![ci](https://github.com/hagsalam1/haj-salama/actions/workflows/ci.yml/badge.svg)](https://github.com/hagsalam1/haj-salama/actions/workflows/ci.yml)

تطبيق ويب عربي (RTL) موبايل-أولًا لإدارة المخزون والمبيعات والمشتريات وحسابات الموردين والعملاء.

- **`preview2/`** = الملفات اللي بتتشحن فعلًا على GitHub Pages:
  https://hagsalam1.github.io/haj-salama/preview2/
  (`index.html` · `styles.css` · `app.js` · `core.js` · `bak-engine.js` · `hsx.js` · `hsx.css` · `sw.js` · ملفات مساعدة)
- **الجذر** = بوابة الجودة بس: `package.json` · `eslint.config.mjs` · `test/` · `.github/workflows/ci.yml`.
  مفيش أي ملف من الجذر بيتحمّل على الصفحة.

## البوابة (Gate)

```bash
npm ci
npm run prep    # ينسخ ملفات preview2/ للجذر عشان الاختبارات تلاقيها
npm run lint    # ESLint — لازم 0 errors
npm test        # node:test + fast-check
npm run audit   # npm audit --audit-level=high
npm run axe:local   # فحص الوصولية (axe / WCAG 2 A+AA) — لازم 0 مخالفة
npm run size    # حدود حجم الملفات (size-limit)
npm run dup     # تكرار الكود (jscpd)
npm run cycles  # الاعتماديات الدائرية (madge)
npm run smoke   # فحص الدخان على المتصفح (BASE=... npm run smoke)
```

كل push على `main` بيشغّل نفس البوابة في `.github/workflows/ci.yml`، والنتيجة على بادج الحالة فوق.

## قواعد ثابتة

- الملفات بتاعت صاحب المشروع (`index.html` · `styles.css` · `app.js`) ممنوع تتغيّر في التصميم؛ الإضافات بس في الأكواد المسموح بها.
- أي رقم غير موجود يظهر «غير متاح» — ممنوع تخمين رقم. الصفر المكتوب فعلًا يظهر `0`.
- لا اتصال بمشروع Firebase الإنتاجي — مشروع الاختبار `haj-salama-erp-test` بس.
