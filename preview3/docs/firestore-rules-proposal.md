# مقترح قواعد Firestore — عزل بيانات المناديب (مسودة للمالك، **مش مطبّقة**)

> **حالة المستند**: مقترح للمراجعة. **مفيش أي تعديل على `firestore.rules` في الحزمة دي**،
> ومفيش نشر. التطبيق محتاج موافقة صاحب المنصة الأول.

---

## ١) القواعد الحالية — بالحرف

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    function signedIn() { return request.auth != null; }
    function isAdmin() { return signedIn() && request.auth.uid == 'ADMIN_UID'; }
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
    match /company/data/notes/{noteId} { … }
    match /company/data/visits/{visitId} { … }
    match /admin/{document=**} { allow read, write: if isManager(); }
    match /users/{userId} { … }
    match /{document=**} { allow read, write: if false; }
  }
}
```

### الخلل الحقيقي
`match /company/{document=**} { allow read: if isApproved(); }` — و`isApproved()` = «أي حساب
حالته approved» بأي دور. المسارات اللي الكود بيستخدمها فعلًا:

| المسار في الكود | الأجزاء | إيه اللي جواه |
|---|---|---|
| `company/snapshot/chunks/{name}` (`SNAP_DOC_PATH`) | **٤** | **السنابشوت الكامل** — الباك كله وصفوف كل المصادر |
| `company/snapshot/summary/main` (`SUMMARY_DOC`) | **٤** | **ملخص الشركة — وده بيانات الشركة كلها** (التفصيل تحت) |
| `company/config/exclusions` | مستندات الاستبعاد |
| `company/ai/settings/main` | إعدادات المساعد + **المفتاح** |
| `company/data/visits/{id}` | سجل الدخول |
| `company/data/notes/{id}` | ملاحظات |

يعني **مندوب** يقدر يقرأ `company/snapshot/chunks/*` ويفكّها، ويقرأ المفتاح من
`company/ai/settings/main` — الواجهة بس هي اللي بتخفي الشاشات، والحجب في العميل مش أمان.

> ⚠️ **فخ المسارات — لازم تُكتب بأربع أجزاء**:
> `company/snapshot/summary` (٣ أجزاء) و`company/snapshot/{doc}` (٣ أجزاء) **مش** نفس
> `company/snapshot/summary/main` و`company/snapshot/chunks/{name}` (٤ أجزاء). قاعدة مكتوبة
> للمسار الثلاثي مش بتطابق المسار الحقيقي — يعني المندوب هياخد **permission-denied على الملخص
> كمان** (مش بس اللقطة)، والمنصة هتفتح عنده على صفر بيانات. أي قاعدة في المستند ده مكتوبة
> `{document=**}` تحت `company` أو بأربع أجزاء صريحة.

### 🔴 حقيقة الملخص — ممنوع تجميلها
الملخص الحالي اللي بيتولّد من `buildSummary` **هو بيانات الشركة كلها**:
كل العملاء بأسمائهم وأرصدتهم · كل الموردين بمشترياتهم وأرصدتهم · كل الأصناف بمخزونها ·
والإجماليات (مبيعات · مشتريات · مديونيات · مخزون).

**مفيش «نسخة قراءة فقط للمندوب»** — الملخص نسخة واحدة كاملة. فأي قاعدة تسمح للمندوب بقراءة
`company/snapshot/summary/main` = **سماح له بقراءة كل بيانات الشركة**. لحد ما يتعمل تقسيم
لكل مندوب (البديل ب تحت)، القاعدة الآمنة الوحيدة هي: **الملخص للمدير بس**.

---

## ٢) مين بيقرا ويكتب إيه — المطلوب

| المسار | المالك | المدير | المندوب |
|---|---|---|---|
| `company/snapshot/chunks/*` (لقطة الشركة) | قراءة + كتابة | قراءة + كتابة | **ممنوع** |
| `company/snapshot/summary/main` | قراءة + كتابة | قراءة + كتابة | **ممنوع** (بيانات الشركة) |
| `company/snapshot/reps/{repId}/*` (لقطة المندوب) | قراءة + كتابة | قراءة + كتابة | **قراءة لقطته هو بس** |
| `company/config/*` | قراءة + كتابة | قراءة + كتابة | ممنوع |
| `company/ai/settings/*` (فيه المفتاح) | قراءة + كتابة | قراءة + كتابة | **ممنوع** |
| `company/data/visits/{id}` | قراءة + كتابة | قراءة الكل | **كتابة سطره هو بس** (بدون قراءة) |
| `company/data/notes/{id}` | قراءة + كتابة | قراءة الكل | كتابة ملاحظته وقراءة ملاحظاته |
| `users/{uid}` | الكل | الكل | ملفه هو |
| `admin/*` | قراءة + كتابة | قراءة + كتابة | ممنوع |

### إيه اللي المندوب محتاجه فعلًا (من الكود)
1. **بيانات يشتغل عليها.** حاليًا بياخدها من لقطة الشركة الكاملة (`company/snapshot/chunks`)،
   ودي المشكلة. الحل الآمن: **لقطة لكل مندوب** (`company/snapshot/reps/{repId}/…`) فيها
   عملاؤه وفواتيره وأرصدته بس، والمدير هو اللي بيولّدها وينزّلها.
2. **كتابة سطر زيارته** في `company/data/visits` (زي الحالي).
3. **ملفه** في `users/{uid}`.

مش محتاج: لقطة الشركة · الاستبعادات · الإعدادات · المفتاح.

### ⚠️ أثر التغيير على شغل المندوب — لازم قرار من المالك
- **لو المندوب مش محتاج يقرا من السحابة خالص** (بياخد ملف النسخة من المدير على واتساب/فلاشة
  وبيشتغل محلي): القاعدة تصير بسيطة — المندوب مالوش قراءة على `company/**` إلا زيارته،
  والمنصة عنده تشتغل من الملف المحلي. **دي أبسط وأأمن صيغة، ومحتاجة صفر كود جديد.**
- **لو المالك عايز المندوب ينزّل بياناته من السحابة لوحده**: لازم كود جديد يقسّم اللقطة لكل
  مندوب (`company/snapshot/reps/{repId}`). لحد ما الكود ده يتعمل، القاعدة الآمنة بتمنع
  المندوب من السحابة — وده معناه إنه لازم ياخد الملف من المدير.
- **المفتاح**: مقروء للمدير بس. المندوب من غير مفتاح بيفضل شغال بالكامل: الشاشات والتقارير
  والمساعد كله بيشتغل بالمحرك المحلي (مفيش أي نداء خارجي).

---

## ٣) المقترح (بديل أ — الأأمن، صفر كود جديد)

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    function signedIn() { return request.auth != null; }
    function isAdmin() { return signedIn() && request.auth.uid == 'ADMIN_UID'; }
    function meData() { return get(/databases/$(database)/documents/users/$(request.auth.uid)).data; }
    function isApproved() {
      return signedIn() && (isAdmin() ||
        (exists(/databases/$(database)/documents/users/$(request.auth.uid))
         && meData().status == 'approved'));
    }
    function isManager() { return isAdmin() || (isApproved() && meData().role == 'manager'); }

    /* كل شجرة الشركة للمدير/المالك بس — بما فيها السنابشوت والملخص والمفتاح. */
    match /company/{document=**} {
      allow read, write: if isManager();
    }

    /* استثناء واحد بس: سطر الزيارة — المندوب بيكتب سطره، ومحدش غير المدير بيقرا. */
    match /company/data/visits/{visitId} {
      allow read: if isManager();
      allow create: if isApproved() && request.resource.data.uid == request.auth.uid;
      allow update, delete: if false;
    }
    /* ملاحظات: المدير الكل، أي حساب معتمد يكتب ملاحظته ويقرا ملاحظاته بس. */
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

## ٤) المقترح (بديل ب — بعد ما يتعمل كود اللقطة لكل مندوب)

نفس اللي فوق + مسار واحد زيادة، ولقطة الشركة تفضل للمدير بس:

```javascript
    /* لقطة كل مندوب: المدير بيولّدها وينزّلها، والمندوب بيقرا اللي بكوده هو بس. */
    match /company/snapshot/reps/{repCode}/{document=**} {
      allow read: if isManager()
        || (isApproved()
            && meData().repCode is string
            && meData().repCode.size() > 0
            && meData().repCode == repCode);
      allow write: if isManager();      /* المندوب مايكتبش في ملفه — يزوّر أرقامه */
    }
    /* لقطة الشركة والملخص: مدير بس (٤ أجزاء، مفيش قاعدة ثلاثية هنا). */
    match /company/snapshot/{document=**} {
      allow read, write: if isManager();
    }
```

**شروط لازم تتحقق مع البديل ب (وإلا العزل شكلي):**
- **(أ) `repCode` في مستند المستخدم**: مش موجود دلوقتي. لازم يتضاف، والقواعد الحالية تمنع حتى
  المدير من كتابته (تحديث المدير مسموح بـ`status` و`decidedAt` بس). لازم تتوسّع قاعدة تحديث
  المدير كده:

```javascript
      allow update: if isManager()
        && userId != 'ADMIN_UID'
        && request.resource.data.diff(resource.data).affectedKeys()
             .hasOnly(['status', 'decidedAt', 'repCode'])
        && (!('repCode' in request.resource.data)
            || (request.resource.data.repCode is string
                && request.resource.data.repCode.size() <= 20
                && request.resource.data.repCode.matches('^[A-Za-z0-9_-]+$')));
```
- **(ب) شرط القراءة نفسه**: `isApproved() && meData().repCode == repCode` — من غيره أي مندوب
  يقرا لقطة أي مندوب تاني بمجرد ما يعرف الكود. الشرط في القاعدة فوق بيقارن الكود اللي في
  المسار بكود المستخدم نفسه.
- **(ج) الكتابة للمدير بس** (`allow write: if isManager();`) — لو المندوب يكتب في ملفه يبقى
  بيزوّر أرقامه وأرقام غيره.
- **(د) `repCode` فاضي = رفض**: الشرط `size() > 0` بيمنع حساب معتمد من غير كود من قراءة أي
  لقطة (وإلا `'' == ''` كانت هتفتح أول مسار يخبط فيه).
- **(هـ)** كود المندوب اللي بيتولّد لازم يكون من كود المنصة (`repCode`)، مش اسمه — عشان
  المسار مايتخمّنش من الاسم.

---

## ٥) تصحيح مهم عن «Fail closed»
في Firestore القواعد **بتتجمع بـ OR**: لو أكتر من قاعدة طابقت نفس المسار، أي `allow` واحد بيكفي.
يعني سطر `match /company/{document=**} { allow read, write: if false; }` **مش بيلغي** أي `allow`
تاني طابق المسار — هو بس بيسدّ المسارات اللي محدش سمح بيها. عشان كده العزل لازم يكون في
القواعد نفسها (شروط الدور)، مش في قاعدة عامة «رافضة» في الآخر.

---

## ٦) خطوات النشر (بعد موافقة المالك)
1. `firebase firestore:rules:get > rules.backup.json` — نسخة من القواعد الحالية.
2. حط القواعد الجديدة في `firestore.rules` في الريبو (مش في الحزمة دي).
3. `firebase deploy --only firestore:rules`.
4. تحقق بعد النشر:
   - **مندوب**: قراءة `company/snapshot/chunks/{name}` **ترفض** · قراءة `company/ai/settings/main`
     **ترفض** · كتابة زيارة لنفسه **تنجح** · قراءة زيارته **ترفض**.
   - **مدير**: كل المسارات تنجح.
   - رفع نسخة من شاشة «رفع نسخة» + فتحها على جهاز مندوب بالملف.
5. راقب ٢٤ ساعة: أخطاء `permission-denied` في الكونسول.

## ٧) خطة الرجوع
- الرجوع = `firebase deploy --only firestore:rules` بالملف `rules.backup.json` (ثواني، مفيش مساس بالبيانات).
- لو مندوب وقف عن الشغل بعد النشر: رجّع القواعد فورًا، وبعدها نقرر البديل (أ) ولا (ب).
- مفيش migration ولا حذف بيانات في أي خطوة.

## ٨) حدود لازم تُقال للمالك
- البديل (أ) بيمنع المندوب من السحابة خالص — يعني لازم ياخد ملف النسخة من المدير.
- البديل (ب) بيعزل كل مندوب في لقطته، لكنه محتاج كود جديد + حقل `repId` في مستند المستخدم.
- مفيش قاعدة تمنع **جهاز المدير** نفسه من تصدير البيانات — ده خارج نطاق القواعد.
