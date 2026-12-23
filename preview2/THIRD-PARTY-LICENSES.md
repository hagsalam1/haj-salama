# تراخيص المكتبات — نسخة preview2

كل مكتبة هنا **موجودة فعلًا** في `vendor/` ومحمّلة من الملف نفسه (مش CDN)، وكلها تراخيص تسمح بالاستخدام التجاري.

| المكتبة | GitHub | الرخصة | الإصدار | الحجم | فين بتستخدم | نتيجة الاختبار |
|---|---|---|---|---|---|---|
| Chart.js | https://github.com/chartjs/Chart.js | MIT | 4.6.3 | 222,343 | كل الرسوم البيانية (`chartInto`) | ✓ شغالة — الرسوم بتظهر بنفس الأرقام |
| Lucide | https://github.com/lucide-icons/lucide | ISC | 1.96.0 | 531,336 | أيقونات SVG في الشريط العلوي والأزرار | ✓ الأيقونات ظاهرة |
| PapaParse | https://github.com/mholt/PapaParse | MIT | 5.7.2 | 19,025 | تصدير CSV (تقارير وقائمة أسعار) | ✓ الملف بيتصدّر وبيفتح في Excel |
| ExcelJS | https://github.com/exceljs/exceljs | MIT | 4.4.0 | 947,702 | تصدير Excel حقيقي (.xlsx) | ✓ الأرقام خلايا numeric |
| jsPDF | https://github.com/parallax/jsPDF | MIT | 4.2.1 | 420,165 | بناء ملف PDF | ✓ PDF بيتعمل |
| html2canvas | https://github.com/niklasvh/html2canvas | MIT | 1.4.1 | 198,689 | تصوير HTML الطباعة عشان العربي يطلع متصل في الـPDF | ✓ العربي متصل في الـPDF |
| Zod | https://github.com/colinhacks/zod | MIT | 3.24.1 | 176,626 | التحقق من شكل الملف عند الاستيراد | ✓ ملف ناقص/نوع غلط بيترفض |
| List.js | https://github.com/javve/list.js | MIT | 2.3.1 | 19,487 | بحث وترتيب الجداول | ✓ اتحمّلت وبحث الجداول شغال |
| flatpickr | https://github.com/flatpickr/flatpickr | MIT | 4.6.13 | 50,679 (+ 16,166 CSS + 1,928 عربي) | منتقي التاريخ | ✓ اتحمّلت والتواريخ بتتفتح |
| Notyf | https://github.com/caroso1222/notyf | MIT | 3.10.0 | 7,646 (+ 5,159 CSS) | رسائل التنبيه | ✓ محمّلة |
| Print.js | https://github.com/crabbly/Print.js | MIT | 1.6.0 | 16,810 | الطباعة المنسّقة | ✓ الطباعة شغالة |
| Cairo (خط) | https://github.com/google/fonts/tree/main/ofl/cairo | SIL Open Font License 1.1 | — | 26,464 | خط الواجهة العربي | ✓ الخط بيظهر |

## ملاحظات
- **ECharts اتشالت نهائيًا.** ملفها ١ ميجا وكان بيرمي تاب الرفع على GitHub أربع مرات. كل الرسوم بقت على Chart.js مباشرة، ومفيش أي نداء على `echarts.min.js` أو `ec.min.js` في الكود.
- **Zod فضل على 3.24.1.** النسخة 4.x مفيهاش بناء UMD للمتصفح (جرّبت ٣ مسارات على jsdelivr كلها 404)، فمش هينفع تحميلها بـ`<script>` من غير bundler.
- **jsPDF اتحدّث لـ4.2.1** واتأكد إن التصدير شغال بعد التحديث.
- مفيش مكتبة في الملف ده مش موجودة في `vendor/`، ومفيش مكتبة في `vendor/` مش مذكورة هنا.
