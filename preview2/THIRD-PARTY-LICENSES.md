# مكتبات مفتوحة المصدر مستخدمة في المنصة

كل المكتبات **vendored جوه الريبو** (مجلد `vendor/`) — مفيش CDN، والمنصة بتشتغل من غير إنترنت.
كلها مجانية ومفتوحة المصدر، ورخصها بتسمح بالاستخدام التجاري.

| المكتبة | النسخة | الرخصة | الحجم | مستخدمة في |
|---|---|---|---|---|
| **Apache ECharts** | **5.5.1** | **Apache-2.0** | **1,007 ك.ب** | **الرسوم: أكبر المديونيات · أداء المندوبين (المحرك الأساسي)** |
| Chart.js | 4.4.4 | MIT | 201 ك.ب | احتياطي لو ECharts ماتحمّلتش |
| List.js | 2.3.1 | MIT | 19 ك.ب | البحث والفرز والترقيم في القوائم |
| Notyf | 3.10.0 | MIT | 7.5 ك.ب (+5 ك.ب CSS) | التنبيهات المنبثقة |
| flatpickr | 4.6.13 | MIT | 49 ك.ب (+16 ك.ب CSS + لغة عربية) | اختيار التاريخ |
| print-js | 1.6.0 | MIT | 16 ك.ب | الطباعة وملفات PDF من المتصفح |
| Cairo (خط) | 5.0.13 (fontsource) | SIL Open Font License 1.1 | 26 ك.ب (وزنين) | خط الواجهة العربي |

**الأرقام والتواريخ العربية:** بتنسيق `Intl` المدمج في المتصفح (معيار ECMA-402) — مش مكتبة خارجية، عشان الحجم ميفضلش معقول.

## مصادر التنزيل
- `https://cdn.jsdelivr.net/npm/echarts@5.5.1/dist/echarts.min.js` — https://github.com/apache/echarts (Apache-2.0)
- `https://cdn.jsdelivr.net/npm/chart.js@4.4.4/dist/chart.umd.min.js`
- `https://cdn.jsdelivr.net/npm/list.js@2.3.1/dist/list.min.js`
- `https://cdn.jsdelivr.net/npm/notyf@3.10.0/notyf.min.js` و`notyf.min.css`
- `https://cdn.jsdelivr.net/npm/flatpickr@4.6.13/dist/flatpickr.min.js` و`flatpickr.min.css` و`l10n/ar.js`
- `https://cdn.jsdelivr.net/npm/print-js@1.6.0/dist/print.min.js`
- `https://cdn.jsdelivr.net/npm/@fontsource/cairo@5.0.13/files/cairo-arabic-400-normal.woff2` و`-700-normal.woff2`

نصوص الرخص الكاملة: MIT (https://opensource.org/license/mit) · OFL-1.1 (https://openfontlicense.org).

## سبب اختيار ECharts
رسم تفاعلي بيشتغل على موبايل وديسكتوب، بيقرا نفس أرقام Chart.js بالحرف، Apache-2.0 بتسمح بالاستخدام التجاري، وبيتعرض للطباعة من غير مشاكل. Chart.js اتساب كاحتياطي لحد ما ECharts تثبت على كل الشاشات.
| Lucide | https://github.com/lucide-icons/lucide | ISC | أيقونات SVG بدل الإيموجي في الأزرار والشريط | `vendor/lucide.min.js` (358,106 بايت · v0.469.0) | نعم — الشاشات كلها اتعرضت والأيقونات ظاهرة | — |
| PapaParse | https://github.com/mholt/PapaParse | MIT | تصدير CSV صح (اقتباسات وفواصل وأسطر) في التقارير | `vendor/papaparse.min.js` (19,025 بايت · v5.7.2) | نعم — التصدير اشتغل والملف بيفتح في Excel | — |
| ExcelJS | https://github.com/exceljs/exceljs | MIT | تصدير Excel حقيقي (.xlsx) بدل CSV — أرقام كخلايا أرقام واتجاه RTL | `vendor/exceljs.min.js` (947,702 بايت · v4.4.0) | نعم — ملف اتفتح والأرقام طلعت numeric | — |
| jsPDF | https://github.com/parallax/jsPDF | MIT | PDF حقيقي (مع html2canvas) — العربي متصل لأن التصوير من المتصفح | `vendor/jspdf.umd.min.js` (365,730 بايت · v2.5.2) | نعم — PDF اتفتح والعربي متصل | jsPDF لوحده بيكتب عربي مقطّع؛ لازم html2canvas |
| html2canvas | https://github.com/niklasvh/html2canvas | MIT | تصوير HTML الطباعة عشان العربي يطلع زي الشاشة | `vendor/html2canvas.min.js` (198,689 بايت · v1.4.1) | نعم | — |
| Zod | https://github.com/colinhacks/zod | MIT | تحقق من شكل الملف عند الاستيراد — ملف ناقص/تالف يترفض برسالة | `vendor/zod.umd.js` (176,626 بايت · v3.24.1) | نعم — فاضي/نوع غلط اترفض، سليم عدّى | — |
