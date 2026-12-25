مجلد /preview2/ كامل — منصة الحاج سلامة (v157)
==============================================
المصدر: https://github.com/hagsalam1/haj-salama (مجلد preview2/) — المستودع عام
تاريخ السحب: 25/12/2026
عدد الملفات: 76 · الحجم: ~6.9 ميجا
حالة النشر: تجريبية على /preview2/ فقط — اللينك الأساسي لم يُنشر عليه شيء.

المحتوى:
  index.html              الهيكل وتحميل السكربتات
  hsx7.js / hsx7.min.js   الملف الأساسي (الشاشات + الحساب في bakLedger)
  bak-engine.js           قارئ ملفات SQL Server .bak
  core.js / app.js        الأساس (تسجيل الدخول، الأدوار، التنقل)
  hsx.css / styles.css    التنسيق والوضع الليلي وRTL
  hs-assistant.js         المساعد
  hs-tools.js             الأدوات
  hsx-ai-agent.js         وكيل الذكاء الاصطناعي
  hsai-*.js               محرك المحاسبة · التسوية · لوحة المعلومات · المحادثة الذكية
  hsx-followup.js         المتابعة
  vendor/                 المكتبات: exceljs · sql-wasm · pdf-lib · jspdf · lucide ·
                          xlsx · chart · html2canvas · zod · minisearch · flatpickr ·
                          fflate · fuse · fuzzball · list.js · papaparse · print
  icon-*.png · logo.jpg   الأيقونات والشعار

فين الحساب:
  hsx7.js → bakLedger(d, saleFileNums, excl) — كل رقم يخرج منها، والنتيجة في
  HSX_COMPUTE.last().totals، وكل الشاشات تقرأ من نفس الكائن.
  قوائم المستبعدين المدمجة: EXCL_SALES · EXCL_PAY_IDS · EXCL_PAY_KEYS ·
  EXCL_BUY_LINES · EXCL_BUY_ITEMS.

ملاحظة: لا يوجد manifest.webmanifest ولا sw.js في هذا المجلد.
