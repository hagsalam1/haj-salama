/* firebase-config.test.js — إعدادات مشروع الاختبار فقط (haj-salama-erp-test).
   مشروع الإنتاج ما يتلمسش: الكود بيقرأ من الملف ده لو موجود، ولو مش موجود
   أو القيم فاضية المنصة بتشتغل محلي زي دلوقتي بالحرف.
   املأ القيم من Firebase Console → Project settings → Your apps → Web app. */
window.HSBI_FIREBASE_TEST = {
  enabled: false,
  label: 'نسخة اختبار',
  projectId: 'haj-salama-erp-test',
  config: {
    apiKey: '',
    authDomain: 'haj-salama-erp-test.firebaseapp.com',
    projectId: 'haj-salama-erp-test',
    storageBucket: 'haj-salama-erp-test.appspot.com',
    messagingSenderId: '',
    appId: ''
  }
};
