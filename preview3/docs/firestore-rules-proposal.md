# مقترح قواعد Firestore — عزل بيانات المناديب (مسودة للمالك، مش مطبّقة)

> **حالة المستند**: مقترح للمراجعة. **مفيش أي تعديل على `firestore.rules` في الحزمة دي**،
> ومفيش نشر. التطبيق محتاج موافقة صاحب المنصة الأول.

---

## ١) القواعد الحالية بالحرف

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    function signedIn() { return request.auth != null; }
    function isAdmin() {
      return signedIn() && request.auth.uid == 'frjHQvIvlYWFnkAbEwxOfzxOdOz2';
    }
    function isApproved() {
      return signedIn() && (isAdmin() ||
        (exists(/databases/$(database)/documents/users/$(request.auth.uid))
         && get(/databases/$(database)/documents/users/$(request.auth.uid)).data.status == 'approved'));
    }
    function isManager() {
      return isAdmin() || (isApproved()
        && get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'manager');
    }

    match /company/{document=**} {
      allow read: if isApproved();
      allow write: if isManager();
    }
    match /company/data/notes/{noteId} {
      allow read: if isApproved();
      allow create: if isApproved() && request.resource.data.by == request.auth.uid;
      allow update, delete: if isManager();
    }
    match /company/data/visits/{visitId} {
      allow read: if isManager();
      allow create: if isApproved() && request.resource.data.uid == request.auth.uid;
      allow update, delete: if false;
    }

    match /admin/{document=**} { allow read, write: if isManager(); }

    match /users/{userId} {
      allow read: if signedIn() && (request.auth.uid == userId || isManager());
      allow create: if signedIn() && request.auth.uid == userId
        && request.resource.data.keys().hasOnly(['email','name','phone','status','createdAt'])
        && request.resource.data.status == 'pending'
        && request.resource.data.email == request.auth.token.email
        && request.resource.data.name is string
        && request.resource.data.name.size() <= 80
        && request.resource.data.phone is string
        && request.resource.data.phone.size() <= 20
        && request.resource.data.createdAt is number;
      allow update: if isAdmin();
      allow update: if isManager()
        && userId != 'frjHQvIvlYWFnkAbEwxOfzxOdOz2'
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status','decidedAt']);
      allow update: if request.auth.uid == userId
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['lastSeen','visits']);
      allow delete: if isAdmin()
        || (isManager() && userId != 'frjHQvIvlYWFnkAbEwxOfzxOdOz2');
    }

    match /{document=**} { allow read, write: if false; }
  }
}
```

### الخلل
`match /company/{document=**} { allow read: if isApproved(); }` — و`isApproved()` معناها «أي حساب
حالته approved» **بأي دور**. يعني مندوب يقدر يقرأ **كل** شجرة `company/` (السنابشوت الكامل،
الفواتير، العملاء، الموردين، الإعدادات، مفتاح المساعد) بتوكنه مباشرة من Firestore — الواجهة
بس هي اللي بتخفي الشاشات، والحجب في العميل مش أمان.

---

## ٢) إيه اللي المندوب محتاجه فعلًا من السحابة (من الكود)

| المسار | مين بيقرا | مين بيكتب | المندوب محتاجه؟ |
|---|---|---|---|
| `company/snapshot/summary` | أي حساب معتمد | المالك/المدير | **آه** — ده اللي بينزّل منه بيانات الشغل |
| `company/snapshot` + `company/snapshot/c0..` | أي حساب معتمد | المالك/المدير | آه (لو الملخص مش كفاية) |
| `company/config/exclusions` | أي حساب معتمد | المالك/المدير | **لأ** — المزامنة للمدير بس |
| `company/data/visits/{id}` | المدير بس (خلاص) | صاحب السجل نفسه (create) | بيكتب سطر دخوله بس |
| `company/data/notes/{id}` | أي حساب معتمد | صاحب الملاحظة (create) | مش أساسي |
| `company/ai/settings/main` | أي حساب معتمد (حاليًا) | المالك/المدير | **لأ** — ده اللي بيخرّب المفتاح |
| `users/{uid}` | صاحبه + المدير | — | آه (ملفه بس) |

**الخلاصة**: اللي المندوب محتاجه فعلًا = **السنابشوت للقراءة** + كتابة سطر زيارته + ملفه.
مش محتاج: الإعدادات، المفتاح، الاستبعادات، ولا شجرة `company/` كلها.

---

## ٣) المقترح

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    function signedIn() { return request.auth != null; }
    function isAdmin() { return signedIn() && request.auth.uid == 'ADMIN_UID'; }
    function me() { return get(/databases/$(database)/documents/users/$(request.auth.uid)).data; }
    function isApproved() {
      return signedIn() && (isAdmin() ||
        (exists(/databases/$(database)/documents/users/$(request.auth.uid))
         && me().status == 'approved'));
    }
    function isManager() { return isAdmin() || (isApproved() && me().role == 'manager'); }

    /* البيانات: قراءة للمدير بس. المندوب بيقرا الملخص اللي بيخصه (تحت). */
    match /company/{document=**} {
      allow read, write: if isManager();
    }

    /* الملخص: المندوب بيقرا نسخة القراءة فقط اللي المدير بينزّلها. */
    match /company/snapshot/summary {
      allow read: if isApproved();
    }
    match /company/snapshot/{doc} {
      allow read: if isManager();
    }

    /* المفتاح والإعدادات: مدير بس. */
    match /company/ai/settings/{doc} {
      allow read, write: if isManager();
    }
    match /company/config/{doc} {
      allow read, write: if isManager();
    }

    /* سجل الدخول: المندوب بيكتب سطره بس، والقراءة للمدير. */
    match /company/data/visits/{visitId} {
      allow read: if isManager();
      allow create: if isApproved() && request.resource.data.uid == request.auth.uid;
      allow update, delete: if false;
    }
    /* ملاحظات: المدير يقرا الكل، أي حساب يكتب ملاحظته ويقرا ملاحظاته. */
    match /company/data/notes/{noteId} {
      allow read: if isManager() || (isApproved() && resource.data.by == request.auth.uid);
      allow create: if isApproved() && request.resource.data.by == request.auth.uid;
      allow update, delete: if isManager();
    }

    match /admin/{document=**} { allow read, write: if isManager(); }

    match /users/{userId} {
      allow read: if signedIn() && (request.auth.uid == userId || isManager());
      /* … نفس شروط التسجيل والتحديث الحالية بدون تغيير … */
    }

    match /{document=**} { allow read, write: if false; }
  }
}
```

### بديل لو المالك عايز عزل أقوى (مستوى تاني)
المندوب ياخد **شريحة** من البيانات بدل الملخص الكامل: مستند
`company/reps/{repId}/summary` فيه عملاء المندوب وأرصدتهم بس، والمدير هو اللي بيولّده.
ده يحتاج كود جديد في المنصة (تقسيم الملخص لكل مندوب) — أكبر من تغيير قاعدة، ومش داخل الحزمة دي.

### إيه اللي يحصل للمندوب اللي مش معاه مفتاح
المساعد بيشتغل بالمحرك المحلي (مفيش نداء خارجي)، والشاشات والتقارير كلها من البيانات المحلية
على الجهاز. يعني المندوب يفضل شغال بالكامل من غير مفتاح — المفتاح بيفتح بس الردود بالذكاء
الاصطناعي السحابي.

---

## ٤) خطوات النشر (بعد موافقة المالك)

1. احفظ نسخة من القواعد الحالية: `firebase firestore:rules:get > rules.backup.json`.
2. حط المقترح في `firestore.rules` (المكان المعتاد في الريبو).
3. `firebase deploy --only firestore:rules`.
4. تحقق بعد النشر:
   - بحساب **مندوب**: قراءة `company/snapshot/summary` تنجح · قراءة `company/ai/settings/main`
     ترفض · قراءة `company/data/notes` لملاحظات غيره ترفض · كتابة زيارة لنفسه تنجح.
   - بحساب **مدير**: كل اللي فوق ينجح (بما فيه قراءة الشجرة كاملة).
   - رفع نسخة جديدة من شاشة «رفع نسخة» + فتحها من جهاز مندوب.
5. راقب سجل الأخطاء (`company/data/visits` والكونسول) ٢٤ ساعة.

## ٥) خطة الرجوع

- القواعد القديمة محفوظة في `rules.backup.json` (خطوة ١). الرجوع = `firebase deploy --only firestore:rules`
  بالملف القديم — العملية ثواني ومش بتلمس البيانات.
- لو مندوب شكا إن البيانات مش بتنزل بعد النشر: رجّع القواعد فورًا، وبعدين نناقش شكله الصح.
- مفيش migration ولا حذف بيانات في أي خطوة — التغيير في الصلاحيات بس.

## ٦) المخاطر والحدود

- **مش هيوقف تسريب كامل**: المندوب هيفضل شايف بيانات الملخص (اللي بيشتغل عليها). لو المالك
  عايز مندوب يشوف عملاءه بس، ده البديل التاني فوق ويحتاج كود.
- أي حساب معتمد لسه بيقدر يقرا ملخص الشغل — الحسابات المعتمدة لازم تكون معروفة ومحدودة.
- القواعد دي مش بتمنع جهاز المدير نفسه من تصدير البيانات (مفيش حل لده في القواعد).
