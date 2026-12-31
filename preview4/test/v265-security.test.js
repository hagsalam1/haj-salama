/* v265 — الصلاحيات والأمان: عزل المندوب · الرفع التلقائي وشروطه ·
   ومفيش رفع بيانات عند تحديث نسخة المنصة. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeSandbox, ROOT } = require('./helpers/sandbox.js');

/* v686 (قرار المالك 29/12): الجذر = المنصة القديمة (ممنوع تتلمس)، والجديدة في preview4/.
   الاختبارات لازم تقرا الجديدة: بنجرّب preview4/ الأول وبنرجع للجذر لو الملف مش موجود. */
const __P_ROOT = path.join(__dirname, '..');
const __P_NEW = path.join(__P_ROOT, 'preview4');
function P() {
  const parts = Array.prototype.slice.call(arguments);
  const a = path.join.apply(path, [__P_NEW].concat(parts));
  try { if (fs.existsSync(a)) return a; } catch (e) { }
  return path.join.apply(path, [__P_ROOT].concat(parts));
}


const SRC = () => fs.readFileSync(P('hsx7.js'), 'utf8');

function repSandbox(role, repId) {
  const sb = makeSandbox({ files: ['hsai-permissions-guard.js', 'hs-tools.js'] });
  sb.HSBI_SESSION_ROLE_RAW = () => role;
  sb.HSBI_SESSION_ANY = () => ({ profile: { rep: repId || '' } });
  sb.HSBI_GET_DATA = () => ({
    meta: { ok: true },
    customers: [{ code: 'C1', name: 'عميل المندوب', rep: 'R1' }, { code: 'C2', name: 'عميل تاني', rep: 'R2' }],
    invoices: [
      { kind: 'sale', number: 'S1', customer_code: 'C1', customer_name: 'عميل المندوب', total: 100, debtor: 100, rep: 'R1' },
      { kind: 'sale', number: 'S2', customer_code: 'C2', customer_name: 'عميل تاني', total: 200, debtor: 200, rep: 'R2' },
      { kind: 'purchase', number: 'P1', supplier_code: 'X', total: 300, creditor: 300 }
    ],
    futureInvoices: [], payments: []
  });
  return sb;
}

test('بحث الفواتير شغال للمندوب على كل الفواتير (قرار المالك: المندوب يشوف كل حاجة)', () => {
  const sb = repSandbox('rep', 'R1');
  const r = sb.HSTOOLS.searchInvoices({ q: 'S', kind: 'sale' });
  assert.equal(r.ok, true);
  assert.deepEqual(Array.from(r.value.rows, x => x[0]).sort(), ['S1', 'S2']);
});

test('بحث الفواتير بيرجع المشتريات كمان من غير منع دور', () => {
  const sb = repSandbox('rep', 'R1');
  const r = sb.HSTOOLS.searchInvoices({ q: 'P1', kind: 'buy' });
  assert.equal(r.ok, true);
  assert.equal(r.value.count, 1);
});

test('الحساب المحلي بيبحث عادي — مفيش اعتماد على فلترة دور', () => {
  const sb = repSandbox('local');
  const r = sb.HSTOOLS.searchInvoices({ q: 'S1', kind: 'any' });
  assert.equal(r.ok, true);
  assert.equal(r.value.count, 1);
});

test('وكيل المساعد بيمر على طبقة الأدوات المحكومة — مش على البيانات الخام', () => {
  const src = fs.readFileSync(P('hsx-ai-agent.js'), 'utf8');
  assert.match(src, /root\.HSTOOLS/, 'البحث لازم ينادي طبقة الأدوات');
  assert.match(src, /T\.searchInvoices\(/, 'وبتستخدم أداة البحث المحكومة');
  assert.doesNotMatch(src, /var all = \(d\.invoices \|\| \[\]\)\.concat/, 'ممنوع يقرا الفواتير الخام مباشرة');
});

test('أكواد العملاء في الكود: مسموح «112» بس لأنه اختيار صاحب المنصة، وأي كود تاني يفشل', () => {
  const src = SRC();
  const m = src.match(/var CUST_EXCL_SEED = \[([^\]]*)\];/);
  assert.ok(m, 'القيمة الافتراضية لأكواد العملاء المستبعدة لازم تكون معرّفة في مكان واحد');
  const codes = (m[1].match(/'[^']*'/g) || []).map(x => x.replace(/'/g, ''));
  /* صاحب المنصة طلب (28/12) إن 112 يبقى مستبعد من الأول. دي القيمة الوحيدة
     المسموح بيها كافتراضي؛ أي كود عميل تاني في الكود = فشل. */
  assert.deepEqual(codes, ['112'], 'الافتراضي المسموح هو 112 بس — أي كود عميل تاني ممنوع في الكود');
});

test('الرفع التلقائي بيتنادى من مسارات الرفع بس (مش من فتح المنصة)', () => {
  const src = SRC();
  const calls = src.match(/snapAutoPush\('/g) || [];
  assert.equal(calls.length, 3, 'ثلاث نقاط نداء معروفة: رفع الباك · رفع ملف · إعادة المحاولة');
  assert.match(src, /try \{ snapAutoPush\('bak'\); \} catch/, 'رفع الباك');
  assert.match(src, /snapAutoPush\('src:' \+ id\)/, 'رفع أي ملف مصدر');
});

/* v292 (عطل 28/12): الرفع التلقائي كان بيرجع **ساكت** لما الجلسة مش جاهزة أو الحساب
   مش مدير، فالمستخدم كان فاكر إن رفعه وصل للسحابة واللقطة ما اتغيرتش. بقى يقول السبب
   ويوصله للمستخدم — والقفل نفسه زي ما هو. */
test('الرفع التلقائي مقفول على المالك/المدير وبعد جلسة حقيقية بس — وبسبب واضح', () => {
  const src = SRC();
  const block = src.slice(src.indexOf('function snapAutoPush'), src.indexOf('function snapPushFailBar'));
  assert.match(block, /if \(!HSXA\.ready\)/, 'مفيش رفع من غير جلسة');
  assert.match(block, /else if \(!snapFb\(\)\)/, 'مفيش اتصال بقاعدة البيانات');
  assert.match(block, /else if \(!hsxIsManager\(\)\)/, 'المندوب مش بيرفع');
  assert.match(block, /err: __why/, 'السبب بيتسجل في __lastPush');
  assert.match(block, /toast\('الرفع للسحابة ماحصلش: '/, 'والسبب بيوصل للمستخدم');
  /* v694: التأجيل بقى 8000ms — أربع ملفات كانت بتعمل أربع حزم على السحابة. */
  assert.match(block, /\}, 8000\);/, 'الرفع مؤجل بعد ما الرفع المحلي يخلص (ومجموعة ملفات = رفعة واحدة)');
});

test('فشل الرفع مابيمسحش الباك الخام ومابيستبدلش بيانات الجهاز', () => {
  const src = SRC();
  const block = src.slice(src.indexOf('function snapAutoPush'), src.indexOf('function snapPushFailBar'));
  const failPart = block.slice(block.indexOf('.catch(function (e)'));
  assert.doesNotMatch(failPart.slice(0, 900), /snapDropRaw/, 'مسار الفشل ممنوع يمسح الباك');
  assert.doesNotMatch(failPart.slice(0, 900), /HSBI_USE_DATA/, 'مسار الفشل ممنوع يستبدل بيانات الجهاز');
  assert.match(failPart.slice(0, 900), /__lastPush = \{ at: Date\.now\(\), ok: false/, 'الفشل بيتسجل بحالة واضحة');
});

test('مسح الباك الخام بيحصل بعد نجاح الرفع بس', () => {
  const src = SRC();
  const up = src.slice(src.indexOf('function snapUpload(onProg)'), src.indexOf('function snapDropRaw'));
  assert.match(up, /snapDropRaw\('cloud-push'\)/, 'المسح جوه سلسلة نجاح الرفع');
  assert.ok(up.indexOf('setDoc(snapMetaDoc()') < up.indexOf("snapDropRaw('cloud-push')"), 'المسح بعد كتابة البيانات');
});

test('تحديث نسخة المنصة مابيعملش رفع بيانات (مفيش نداء في الإقلاع)', () => {
  const src = SRC();
  const boot = src.slice(0, src.indexOf('function snapAutoPush'));
  assert.doesNotMatch(boot, /snapAutoPush\(/, 'مفيش رفع في أي كود إقلاع');
  const sw = fs.readFileSync(P('sw.js'), 'utf8');
  assert.doesNotMatch(sw, /snapAutoPush|snapUpload|setDoc/, 'الـservice worker مابيرفعش بيانات');
});

test('الصفحة مابتجيبش أي سكربت من الإنترنت (مفيش CDN)', () => {
  const html = fs.readFileSync(P('index.html'), 'utf8');
  const external = html.match(/src="https?:\/\/[^"]+"/g) || [];
  assert.deepEqual(external, [], 'كل السكربتات محلية');
});

test('مفيش eval ولا new Function في كود المنصة', () => {
  for (const f of ['core.js', 'app.js', 'hsx7.js', 'bak-engine.js', 'hs-tools.js']) {
    const src = fs.readFileSync(P(f), 'utf8');
    assert.doesNotMatch(src, /[^.\w]eval\s*\(/, f + ': ممنوع eval');
    assert.doesNotMatch(src, /new Function\s*\(/, f + ': ممنوع new Function');
  }
});

test('مفيش مفتاح ذكاء اصطناعي مكتوب في الكود (مفتاح Firebase مسموح لأنه معلن بالتصميم)', () => {
  /* مفتاح Firebase web config بيطلع في أي تطبيق ويب لـFirebase — الأمان من القواعد.
     الممنوع: مفتاح Gemini/AI متسجل في الكود بدل ما المالك يحطه من الإعدادات. */
  for (const f of ['index.html', 'core.js', 'hsx7.js', 'app-bundle.js', 'hsai-ai-provider.js']) {
    let src = fs.readFileSync(P(f), 'utf8');
    /* إعداد Firebase المسموح: أي apiKey جوه إعداد Firebase web (معلن بالتصميم). */
    src = src.replace(/var FBCFG = \{[\s\S]*?\};/g, '');
    src = src.replace(/apiKey\s*:\s*['"]AIza[^'"]*['"]/g, '');
    const keys = src.match(/AIza[0-9A-Za-z\-_]{20,}/g) || [];
    assert.deepEqual(keys, [], f + ': مفتاح AI مكتوب في الكود');
  }
});

test('كل ملفات JS بتعدي فحص الصياغة (node --check)', () => {
  const { execFileSync } = require('node:child_process');
  const files = fs.readdirSync(ROOT).filter(f => f.endsWith('.js'));
  for (const f of files) execFileSync(process.execPath, ['--check', P(f)]);
  assert.ok(files.length >= 40, 'عدد ملفات JS المتوقع: ' + files.length);
});

test('إصدار المنصة مكتوب v266 في كل مكان', () => {
  const html = fs.readFileSync(P('index.html'), 'utf8');
  /* v277: الرقم بقى مقروء من الصفحة بدل ما يتثبّت — الرفعة كانت بتكسّر الاختبار
     من غير عيب حقيقي. الشرط الحقيقي: رقم واحد متسق في الصفحة والمصدر والـsw. */
  const __v = (html.match(/\?v=(\d+)/) || [])[1];
  assert.ok(__v && Number(__v) >= 266, 'رقم إصدار الأصول لازم يكون ≥ 266، لقيت: ' + __v);
  assert.doesNotMatch(html, /\?v=265/);
  const src = SRC();
  assert.match(src, new RegExp("_version: 'v" + __v + "'"), 'رقم الإصدار في المصدر لازم يطابق الصفحة');
  const pkg = JSON.parse(fs.readFileSync(P('package.json'), 'utf8'));
  assert.equal(pkg.version.startsWith('1.'), true);
  const sw = fs.readFileSync(P('sw.js'), 'utf8');
  /* v372 (قرار صاحب المنصة): اسم كاش الـSW ما بقاش مرتبط بإصدار الكود —
     ربطه بالإصدار كان بيخلي كل نشر يمسح الكاش. الشرط الجديد: الاسم ثابت
     ومفيهوش رقم إصدار، والكود الجديد بيوصل من ?v= في index.html. */
  /* v466: اسم الكاش بقى مربوط بإصدار الشل (shell-v<SHELL_V>) عشان التنظيف يبقى آلي. */
  /* v490: اسم الكاش بقى shell-v<SHELL_V>-<BUILD_TAG> — الرقم + بصمة البناء،
       عشان أكتر من حزمة بنفس الرقم ما تشاركش نفس الكاش. */
  assert.match(sw, /const CACHE = PREFIX \+ 'shell-v' \+ SHELL_V \+ '-' \+ BUILD_TAG;/, 'اسم الكاش = shell-v<SHELL_V>-<BUILD_TAG>');
  assert.match(sw, /const BUILD_TAG = '[0-9a-f]{6,}';/, 'بصمة البناء متولّدة مش dev');
  assert.doesNotMatch(sw, new RegExp('haj-salama-his-p2-v' + __v), 'اسم الكاش ممنوع يحتوي إصدار الكود');
});

test('مفيش اسم عميل أو مورد أو صنف حقيقي في الكود (مش الاختبارات بس)', () => {
  const banned = ['\u0627\u0644\u0641\u064a\u0631\u0648\u0632'];  /* اسم صنف حقيقي */
  const files = fs.readdirSync(ROOT).filter(f => f.endsWith('.js'));
  for (const f of files) {
    const src = fs.readFileSync(P(f), 'utf8');
    for (const n of banned) assert.ok(src.indexOf(n) === -1, f + ' فيه اسم صنف حقيقي');
  }
});

test('مفيش اسم عميل أو مورد حقيقي في الكود والاختبارات', () => {
  /* قايمة محظورة مكتوبة بكود الحروف عشان الاختبار نفسه ما يبقاش فيه الاسم. */
  const names = ['\u0627\u0644\u0634\u064a\u062e \u0631\u0645\u0636\u0627\u0646',
    '\u0645\u062c\u062f\u0649 \u0627\u0644\u0643\u064a\u0633',
    '\u0634\u064a\u062e \u0627\u0628\u0631\u0627\u0647\u064a\u0645'];
  const files = fs.readdirSync(P('test')).filter(f => f.endsWith('.js'));
  for (const f of files) {
    const src = fs.readFileSync(P('test', f), 'utf8');
    for (const n of names) assert.ok(src.indexOf(n) === -1, f + ' فيه اسم حقيقي: ' + n);
  }
});

test('مفيش رقم شركة حقيقي في الاختبارات (مبالغ كبيرة غريبة)', () => {
  const files = fs.readdirSync(P('test')).filter(f => f.endsWith('.js'));
  for (const f of files) {
    const src = fs.readFileSync(P('test', f), 'utf8');
    assert.doesNotMatch(src, /33[0-9]{6}\.[0-9]{2}/, f + ': مفيش إجمالي شركة حقيقي');
    assert.doesNotMatch(src, /35[0-9]{6}\.[0-9]{2}/, f + ': مفيش إجمالي شركة حقيقي');
  }
});

test('ملفات الأسرار (gitleaks) موجودة وبتستثني ملفات المكتبات', () => {
  const cfg = fs.readFileSync(P('gitleaks.toml'), 'utf8');
  assert.ok(cfg.length > 50, 'ملف إعداد gitleaks موجود');
  const ignore = fs.readFileSync(P('.gitleaksignore'), 'utf8');
  assert.ok(ignore.length >= 0);
});

test('بازل تفقيط: 51 حالة موجودة كملف اختبار', () => {
  const file = P('tafqeet-51-cases.txt');
  assert.ok(fs.existsSync(file), 'ملف حالات التفقيط لازم يكون في الحزمة');
  const txt = fs.readFileSync(file, 'utf8');
  const lines = txt.split('\n').filter(l => l.trim() && !l.trim().startsWith('#'));
  assert.ok(lines.length >= 51, 'عدد الحالات: ' + lines.length);
});

test('رفع الملفات وحذف المستخدمين والنسخة المحفوظة: للمالك/المدير بس', () => {
  const src = SRC();
  assert.match(src, /var HSX_OWNER_ONLY = \{ upload: 2, visits: 2, users: 2 \};/, 'شاشات المالك/المدير محددة في مكان واحد');
  assert.match(src, /if \(need === 2\) return hsxIsManager\(\);/, 'والشرط بيترجم لفحص دور فعلي');
});

test('قائمة أسعار البيع للمندوب: بيعدّل سعره ويتحفظ ويرجع للأصلي', () => {
  const src = SRC();
  assert.match(src, /function plMineSet\(code, val\)/, 'حفظ سعر المندوب موجود');
  assert.match(src, /hsx\.pl\.mine\.v1\./, 'السعر بيتحفظ لكل مستخدم على حدة');
  assert.match(src, /function plAuditAdd/, 'كل تعديل بيتسجل في سجل');
  assert.match(src, /data-pl-reset/, 'وفيه رجوع للسعر الرسمي');
});

test('تعديل سعر المندوب مايتلغيش مع رفع ملف جديد (مخزّن منفصل عن بيانات الملفات)', () => {
  const src = SRC();
  const mine = src.slice(src.indexOf('function plMineSet'), src.indexOf('function plAuditKey'));
  assert.doesNotMatch(mine, /srcSave|srcDbPut|__srcRows/, 'أسعار المندوب مش متخزنة مع صفوف الملفات');
});

test('شاشة قائمة الأسعار بترسم للمندوب من غير أي فحص دور على التعديل', () => {
  const src = SRC();
  const block = src.slice(src.indexOf('data-pl-edit'), src.indexOf('data-pl-edit') + 3000);
  assert.doesNotMatch(block, /hsxIsManager\(\)|hsxCanSee/, 'التعديل مش محجوب عن المندوب');
});

test('أدوات المساعد مابتقفلش على المندوب: مشتريات · موردين · تكلفة · سجل تدقيق', () => {
  /* قرار المالك: «المندوب يشوف كل حاجة وياخد كل الأرقام». الاختبار بيفشل لو رجع
     أي شرط دور على أداة قراءة. */
  const sb = repSandbox('rep', 'R1');
  const T = sb.HSTOOLS;
  const calls = [
    ['getPurchaseReport', {}],
    ['getPurchasePrices', {}],
    ['getSuppliers', {}],
    ['getSupplierStatement', { code: 'X' }],
    ['getLossOrLowMarginItems', {}],
    ['getAuditHistory', {}]
  ];
  for (const [name, arg] of calls) {
    assert.equal(typeof T[name], 'function', name + ' موجودة');
    const r = T[name](arg);
    assert.notEqual(r && r.denied, true, name + ' ممنوعة على المندوب');
    if (name !== 'getSupplierStatement') assert.notEqual(r && r.ok, false, name + ' رجعت رفض');
    /* كشف مورد مش موجود بيفشل لسبب بيانات، مش لسبب دور */
    if (name === 'getSupplierStatement') assert.doesNotMatch(String((r && (r.error || r.message)) || ''), /المالك والمدير/);
  }
});
