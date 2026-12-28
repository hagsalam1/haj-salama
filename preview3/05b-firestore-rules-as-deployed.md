# قواعد أمان Firestore — منصة الحاج سلامة (مشروع `haj-salama-accounts`)

> **نوع المستند:** قراءة فقط (Read-only). اتقرأ من Firebase Console مباشرة، ومفيش أي تغيير اتعمل في الكونسول.
> **تاريخ القراءة:** 27 ديسمبر 2026.
> **المشروع:** `haj-salama-accounts` — authDomain: `haj-salama-accounts.firebaseapp.com`
> **الموقع اللي بيستخدم المشروع ده:** https://hagsalam1.github.io/haj-salama/ (الإعدادات موجودة جوه ملف `hsx7.min.js` في الموقع نفسه)
> **النسخة النشطة من القواعد:** 12 ديسمبر 2026، 2:12 م — وهي النسخة المفتوحة في المحرر، ومفيش تعديلات غير منشورة (مفيش زرار Publish).
> **قاعدة البيانات:** `(default)` — قاعدة واحدة بس في المشروع.

---

## 1) نص القواعد كما هي منشورة (حرفياً)

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {


    function signedIn() {
      return request.auth != null;
    }
    function isAdmin() {
      return signedIn()
        && request.auth.uid == 'frjHQvIvlYWFnkAbEwxOfzxOdOz2';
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


    match /admin/{document=**} {
      allow read, write: if isManager();
    }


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


    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```

---

## 2) شرح كل مسار: مين يقرأ، مين يكتب، ومعناه عملياً

### `users/{userId}` — حسابات المستخدمين
- **القراءة:** صاحب الحساب يقرأ مستنده هو بس، والمالك أو المدير يقرأ أي مستند.
- **الإنشاء:** أي حد مسجل دخول ينشئ مستنده هو بس، وبشروط: الحقول المسموحة `email, name, phone, status, createdAt` فقط، والحالة تبدأ `pending`، والإيميل لازم يطابق إيميل الحساب في Firebase Auth، والاسم نص لحد 80 حرف، والتليفون نص لحد 20 حرف، والتاريخ رقم.
- **التعديل:** المالك يعدل أي مستند. المدير يعدل `status` و `decidedAt` بس، ومش على مستند المالك. صاحب الحساب يعدل `lastSeen` و `visits` بس على مستنده.
- **الحذف:** المالك يحذف أي حد، والمدير يحذف أي حد ما عدا المالك.
- **عملياً:** المندوب الجديد بيسجل نفسه بحالة «قيد الانتظار» ومش قادر يوافق على نفسه ولا يغيّر حالته. ومش قادر يكتب حقل `role` وقت التسجيل، فمفيش حد بيرقّي نفسه لمدير من نفسه.

### `company/{document=**}` — كل بيانات الشركة
- **القراءة:** أي مستخدم «معتمد» (approved) أو المالك.
- **الكتابة:** المدير أو المالك بس.
- **عملياً:** ده المسار اللي تحتـه بيانات الشركة (ملاحظات، سجل دخول، وإعدادات). المندوب بيشوف، والمدير بس بيرفع ويعدل.

### `company/data/notes/{noteId}` — ملاحظات المناديب على حسابات العملاء
- **القراءة:** أي مستخدم معتمد.
- **الإنشاء:** أي مستخدم معتمد، بشرط إن الحقل `by` يساوي UID بتاعه (يعني ميقدرش يكتب ملاحظة باسم حد تاني).
- **التعديل والحذف:** المدير أو المالك بس.
- **عملياً:** المندوب يكتب ملاحظته باسمه، لكن تصحيحها أو حذفها للمدير.

### `company/data/visits/{visitId}` — سجل الدخول (مين دخل وامتى)
- **القراءة:** المدير أو المالك (حسب السطر ده).
- **الإنشاء:** أي مستخدم معتمد، بشرط إن الحقل `uid` يساوي UID بتاعه.
- **التعديل والحذف:** ممنوع (`if false`) في السطر ده.
- **عملياً:** المندوب بيسجل دخوله بس؛ مفيش تعديل ولا حذف للسجل. (لكن شوف الملاحظة رقم 1 تحت — القاعدة العامة بتغيّر النتيجة الفعلية.)

### `admin/{document=**}`
- **القراءة والكتابة:** المدير أو المالك بس.
- **عملياً:** إعدادات إدارية (زي نص التنبيه اللي بيظهر للمناديب). المناديب مش بيشوفوها.

### `match /{document=**}` — آخر سطر في القواعد
- **القراءة والكتابة:** ممنوع تماماً.
- **عملياً:** أي مسار مش مذكور فوق (أي collection جديدة) مقفول على الكل لحد ما تتكتب له قاعدة.

---

## 3) الدوال الأربع اللي القواعد بتعتمد عليها

| الدالة | معناها |
|---|---|
| `signedIn()` | فيه مستخدم مسجل دخول (أي حساب، حتى لو لسه ما اتوافقش عليه). |
| `isAdmin()` | المستخدم هو حساب المالك، بالـ UID المكتوب صريح جوه القواعد: `frjHQvIvlYWFnkAbEwxOfzxOdOz2` — وده حساب `hagsalam1@gmail.com` (اتأكدت منه من صفحة Authentication في نفس المشروع). |
| `isApproved()` | مسجل دخول، وهو إما المالك أو مستنده في `users` حالته `approved`. |
| `isManager()` | المالك، أو مستخدم معتمد ودوره `role == "manager"`. |

- `isApproved` و `isManager` بيقروا مستند المستخدم من الداتابيز (`get` / `exists`) مع كل تقييم — وده بيتحسب «قراءة» في فاتورة Firestore.

---

## 4) ملاحظات دقيقة (مهمة لو هيتم تعديل القواعد)

1. **القواعد بتتجمع بـ OR مش بتتراكم بالمنع:** لو مسار عليه أكتر من قاعدة `allow`، أي واحدة تسمح = مسموح. القاعدة العامة `company/{document=**}` بتدي **كل مستخدم معتمد** قراءة، و**المدير** كتابة، على كل حاجة تحت `company` — بما فيها `notes` و `visits`:
   - سجل الدخول `visits` مكتوب في السطر بتاعه إنه للمدير بس، لكن عملياً أي مستخدم معتمد يقدر يقراه من خلال القاعدة العامة.
   - وتعديل/حذف `visits` مكتوب `if false`، لكن المدير يقدر يحذف منها فعلياً من خلال القاعدة العامة (write للمدير).
   - لو المطلوب إن السجل للمدير بس، الحل تضييق القاعدة العامة أو استثناء `visits` منها.
2. **الحساب اللي لسه pending أو rejected أو disabled (موقوف):** مسجل دخول لكن مش «معتمد»، فمش بيقرأ ولا يكتب أي بيانات شركة. بيقدر بس يقرأ مستنده ويعدل `lastSeen` / `visits`.
3. **الحماية على مستوى الحساب مش الجهاز:** أي حد معاه إيميل وباسورد حساب معتمد يقدر يقرأ البيانات من أي متصفح. مفيش ربط بجهاز معين.
4. **الإيقاف مش بيمنع تسجيل الدخول:** الحساب الموقوف يفضل يقدر يعمل sign-in في Firebase Auth؛ المنع بيحصل في القواعد وفي التطبيق، مش في الـ Auth نفسه.

---

## 5) الأدوار ومسار الموافقة على الحساب (زي ما التطبيق بيفرضها)

- **المالك (owner):** حساب واحد، `hagsalam1@gmail.com`. محمي: مفيش مدير يقدر يعدل مستنده أو يحذفه، وهو الوحيد اللي بيرقّي مدير. الـ UID بتاعه مكتوب جوه القواعد نفسها.
- **المدير (manager):** بيشوف كل حاجة المالك بيشوفها، بيرفع ويعدل بيانات الشركة، وبيوافق/يرفض/يوقف/يحذف أي حساب ما عدا المالك — لكنه مش بيرقّي حد مدير.
- **المندوب (rep):** بيسجل نفسه، بيستنى موافقة، وبعد الموافقة بيشوف الشاشات والبيانات. الرفع والملفات لحساب المدير بس.
- **مسار الموافقة:**
  1. المستخدم يسجل (email + password) في التطبيق.
  2. التطبيق ينشئ مستند `users/{uid}` بحالة `pending` (القواعد بتفرض ده).
  3. المالك أو المدير يوافق → `status = approved` (أو يرفض → `rejected`، أو يوقف → `disabled`)، ومعاها `decidedAt`.
  4. القواعد تفعّل أو تمنع الوصول فوراً بعد كده، من غير أي نشر.
- عدد الحسابات في المشروع حالياً: **19 حساب** (منهم حسابات تجريبية بـ example.com).

---

## 6) أين البيانات: الجهاز مقابل Firestore

- **على الجهاز (المتصفح):** ملفات حساباتي (‎.BAK، المبيعات، المخزون، المديونات) والبيانات المحسوبة منها بتتخزن محلياً في `IndexedDB` / `localStorage` على جهاز اللي رفعها.
- **في Firestore:** `users` (الحسابات والصلاحيات)، `company/data/notes` (الملاحظات)، `company/data/visits` (سجل الدخول)، `admin` (إعدادات إدارية). مفيش بيانات حسابات العملاء ولا الفواتير في Firestore في النسخة الحالية.
- **مزامنة النسخة على Firebase مفتوحة بقرار المالك (v266):** أي رفع ملفات من حساب المدير بيطلق رفع تلقائي للحزمة إلى `company/snapshot/chunks` + الملخص إلى `company/snapshot/summary`، والحسابات التانية بتنزّلها. اللي **مقفول** هو المسار القديم `publishNow`/`shareSnapshot` (`SNAPSHOT_UPLOAD_DISABLED`). (المستند ده كان بيقول «النشر مقفول» — ده كان صح لحد v264 واتغيّر بقرار المالك.)
- **الملفات اليومية وترتيبها:**
  1. ملف الـ ‎.BAK (بيتطلب الأول: «ارفع نسخة .bak الأول»)
  2. ملف المبيعات
  3. ملف المخزون (الجرد)
  4. ملف المديونات
  كل رفع بيستبدل اللي قبله، والبيانات والشاشات بتتحدث لوحدها.

---

## 7) تغيير القواعد

- تعديل القواعد أو نشرها محتاج **موافقة المالك صريحة** — مفيش أي تغيير بيتنشر من غير كده.
- أي تعديل بيتنشر فوراً على كل الأجهزة وكل المستخدمين، ومفيش «تراجع» غير الرجوع لنسخة قديمة من سجل النسخ (History) في الكونسول.
- حساب المالك مكتوب بالـ UID جوه القواعد نفسها؛ لو المالك بقى حساب تاني، السطر ده لازم يتغير في نفس الوقت.
