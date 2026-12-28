# تراخيص المكتبات — نسخة preview2

كل مكتبة هنا **موجودة فعلًا** في `vendor/` ومحمّلة من الملف نفسه (مش CDN)، وكلها تراخيص تسمح بالاستخدام التجاري.

| المكتبة | GitHub | الرخصة | الإصدار | الحجم | فين بتستخدم | نتيجة الاختبار |
|---|---|---|---|---|---|---|
| Chart.js | https://github.com/chartjs/Chart.js | MIT | 4.6.3 | 222,343 | كل الرسوم البيانية (`chartInto`) | ✓ شغالة — الرسوم بتظهر بنفس الأرقام |
| Lucide | https://github.com/lucide-icons/lucide | ISC | 0.469.0 | 358,106 | أيقونات SVG في الشريط العلوي والأزرار | ✓ الأيقونات ظاهرة |
| PapaParse | https://github.com/mholt/PapaParse | MIT | 5.7.2 | 19,025 | تصدير CSV (تقارير وقائمة أسعار) | ✓ الملف بيتصدّر وبيفتح في Excel |
| ExcelJS | https://github.com/exceljs/exceljs | MIT | 4.4.0 | 947,702 | تصدير Excel حقيقي (.xlsx) | ✓ الأرقام خلايا numeric |
| jsPDF | https://github.com/parallax/jsPDF | MIT | 4.2.1 | 420,165 | بناء ملف PDF | ✓ PDF بيتعمل — الإصدار اللي في الملف نفسه 4.2.1 (مكتوب في هيدره) وهو اللي بيولّد الملف |
| html2canvas | https://github.com/niklasvh/html2canvas | MIT | 1.4.1 | 198,689 | تصوير HTML الطباعة عشان العربي يطلع متصل في الـPDF | ✓ العربي متصل في الـPDF |
| Zod | https://github.com/colinhacks/zod | MIT | 3.24.1 | 176,626 | التحقق من شكل الملف عند الاستيراد | ✓ ملف ناقص/نوع غلط بيترفض |
| List.js | https://github.com/javve/list.js | MIT | 2.3.1 | 19,487 | بحث وترتيب الجداول | ✓ اتحمّلت وبحث الجداول شغال |
| flatpickr | https://github.com/flatpickr/flatpickr | MIT | 4.6.13 | 50,679 (+ 16,166 CSS + 1,928 عربي) | منتقي التاريخ | ✓ اتحمّلت والتواريخ بتتفتح |
| Notyf | https://github.com/caroso1222/notyf | MIT | 3.10.0 | 7,646 (+ 5,159 CSS) | رسائل التنبيه | ✓ محمّلة |
| tafqeet | https://github.com/gamal215/tafqeet | Apache-2.0 | dist/tafqeet.min.js | 5,959 (+ 3,859 غلاف) | تفقيط المبلغ كتابة في الفاتورة وكشف الحساب | ✓ ٥١/٥١ حالة قبول |
| Print.js | https://github.com/crabbly/Print.js | MIT | 1.6.0 | 16,810 | الطباعة المنسّقة | ✓ الطباعة شغالة |
| fflate | https://github.com/101arrowz/fflate | MIT | 0.8.3 | 33,044 | فك ضغط ملف النسخة (.bak / ZIP) وسطور الفواتير | ✓ بيتحمّل عند الحاجة وبيفك النسخة |
| fuzzball | https://github.com/nol13/fuzzball.js | MIT | — | 20,932 | مطابقة أسماء العملاء العربية الضبابية (اقتراح بس) | ✓ محمّلة من `vendor/fuzzball.umd.min.js` |
| MiniSearch | https://github.com/lucaong/minisearch | MIT | — | 90,622 | فهرس بحث عربي في خانات البحث (بيتحمّل عند أول تفاعل) | ✓ بيرجع فهرس، ولو مش محمّل البحث القديم شغال |
| Cairo (خط) | https://github.com/google/fonts/tree/main/ofl/cairo | SIL Open Font License 1.1 | — | 26,464 | خط الواجهة العربي | ✓ الخط بيظهر |
| SheetJS (xlsx) | https://cdn.sheetjs.com/ (0.20.2) | Apache-2.0 | 0.20.2 | 276,801 | قراءة ملفات الإكسل (مبيعات · مديونات · مخزون) في شاشة المطابقة | ✓ 7,233 صف اتقروا |
| sql.js | https://github.com/sql-js/sql.js | MIT | 1.10.3 | 49,857 (+ 655,300 WASM) | قاعدة SQLite داخل المتصفح لاستعلامات المدير الذكي | ✓ القاعدة بتبني والاستعلام بيرجع صفوف |
| pdf-lib | https://github.com/Hopding/pdf-lib | MIT | 1.17.1 | 525,099 | بناء ملف PDF حقيقي للفاتورة وكشف الحساب | ✓ PDF بيتنزّل |
| Fuse.js | https://github.com/krisk/Fuse | Apache-2.0 | 7.0.0 | 23,850 | اقتراح أقرب اسم عميل للاسم غير المتطابق (اقتراح بس) | ✓ بيقترح ومش بيدمج |

## ملاحظات
- **ECharts اتشالت نهائيًا.** ملفها ١ ميجا وكان بيرمي تاب الرفع على GitHub أربع مرات. كل الرسوم بقت على Chart.js مباشرة، ومفيش أي نداء على `echarts.min.js` أو `ec.min.js` في الكود.
- **Zod فضل على 3.24.1.** النسخة 4.x مفيهاش بناء UMD للمتصفح (جرّبت ٣ مسارات على jsdelivr كلها 404)، فمش هينفع تحميلها بـ`<script>` من غير bundler.
- **jsPDF بقى 4.2.1 (420,165 بايت) وهو اللي منشور فعلًا** — الهيدر جوّا `vendor/jspdf.umd.min.js` مكتوب فيه `Version 4.2.1`، ومولّد الـPDF بيستخدمه وشغال. **Lucide فضل على 0.469.0** لأن تحديثه (1.96.0) كان بيوقّع تاب الرفع على GitHub زي ECharts. Chart.js اتحدّث لـ4.6.3 (222KB) وطلع سليم.

- **tafqeet** (Apache-2.0): ملف المكتبة في `vendor/tafqeet.min.js` **زي ما هو** من غير أي تعديل، و`vendor/tafqeet-NOTICE.txt` محفوظ معاه زي ما الرخصة بتطلب. كل قواعد الصياغة العربية في `vendor/tafqeet-wrapper.js` (خمس قواعد) — مش في المكتبة.
- مفيش مكتبة في الملف ده مش موجودة في `vendor/`، ومفيش مكتبة في `vendor/` مش مذكورة هنا.

## v257 — تحديثات أمان

- **SheetJS 0.18.5 ← 0.20.2** (GHSA-4r6h-8v6p-xvw6 تلوّث prototype · GHSA-5pgg-2g8v-p4x9 ReDoS). المصدر الرسمي `cdn.sheetjs.com` لأن 0.20.x مش على npm. اتأكدنا إن قراءة ملفي المالك (مبيعات 7,294 صف · مخزون 382 صف) طلعت **نفس الصفوف بالحرف** قبل وبعد.
- **fflate 0.8.2 ← 0.8.3** (GHSA-px8p-9vwx-vf98 لوب لا نهائي في ZIP تالف). فك حزمة v256 بالنسختين طلع **نفس 84 ملف بنفس البايتات**.
- **Zod 3.24.1**: مش اتحدّث (Zod 4 مش UMD للمتصفح). التحصين البديل: سقف `.max()` على كل `z.array` في سكيما الاستيراد (20,000 عميل/مورد · 50,000 صنف · 300,000 فاتورة).
- **ReDoS**: سقف طول على أي نص مستخدم قبل الـregex في hsx-filter · hsx-say · hsx-ai-agent · hs-assistant · شاشة المرتجعات.
