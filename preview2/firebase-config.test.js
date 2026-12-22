/* firebase-config.test.js — إعدادات مشروع الاختبار فقط (haj-salama-erp-test).
   مشروع الإنتاج ما يتلمسش: الكود بيقرأ من الملف ده لو موجود، ولو مش موجود
   أو القيم فاضية المنصة بتشتغل محلي زي دلوقتي بالحرف.
   المصدر: Firebase Console → Project settings → Your apps → Web app (مشروع الاختبار). */
window.HSBI_FIREBASE_TEST = {
  enabled: true,
  label: 'نسخة اختبار',
  projectId: 'haj-salama-erp-test',
  config: {
    apiKey: 'AIzaSyAt-EfZ3uPv4utBxpESzCv_P1AK4eIcP6w',
    authDomain: 'haj-salama-erp-test.firebaseapp.com',
    projectId: 'haj-salama-erp-test',
    storageBucket: 'haj-salama-erp-test.firebasestorage.app',
    messagingSenderId: '47249490056',
    appId: '1:47249490056:web:0ae418ee4d9266dcaa1f3d'
  }
};
