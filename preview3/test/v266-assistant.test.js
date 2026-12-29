/* v266 — اختبارات المساعد: المفتاح · الموديل · تعمية الأسماء · رسالة «مفيش مفتاح».
   كل الأسماء والأرقام وهمية. مفيش مفتاح حقيقي في الكود ولا في الاختبارات. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

const ROOT = path.join(__dirname, '..');

/* بيئة فيها ملف المساعد نفسه محمّل فوق باقي المنصة */
function env(over) {
  const sb = makeSandbox();
  const file = path.join(ROOT, 'hsx-ai-agent.js');
  const vm = require('node:vm');
  vm.runInContext(fs.readFileSync(file, 'utf8'), sb, { filename: 'hsx-ai-agent.js' });
  loadData(sb, rawData(over));
  return sb;
}

/* ---------- 1) مفيش مفتاح Gemini في الكود ---------- */
test('مفيش مفتاح Gemini مكتوب في أي ملف من ملفات المنصة', () => {
  const files = fs.readdirSync(ROOT).filter(f => /\.js$/.test(f));
  const hits = [];
  files.forEach(f => {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    /* أي مفتاح من نوع Google: AIza + 35 حرف/رقم */
    const m = src.match(/AIza[0-9A-Za-z_\-]{30,}/g) || [];
    if (m.length) hits.push(f + ' × ' + m.length);
  });
  /* المفتاح الوحيد المسموح هو مفتاح Firebase Web (بيان عام بطبيعته، موجود من v264
     ومنشور على الموقع الرسمي) — وأي مفتاح تاني = فشل. */
  /* ملفات فيها إعدادات Firebase نفسها: المصدر + النسخة المصغّرة + الحزمة اللي بتضمهم */
  const FB_FILES = ['hsx7.js', 'hsx7.min.js', 'app-bundle.js'];
  const others = hits.filter(h => !FB_FILES.some(f => h.indexOf(f + ' × ') === 0));
  assert.deepEqual(others, [], 'مفتاح Google بره إعدادات Firebase: ' + others.join(', '));
  const firebaseKeys = (fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8').match(/AIza[0-9A-Za-z_\-]{30,}/g) || []);
  assert.ok(firebaseKeys.length <= 1, 'أكتر من مفتاح واحد في hsx7.js');
  /* ونفس المفتاح بالظبط في النسخة المصغّرة والحزمة — مفيش مفتاح تاني اتضاف */
  FB_FILES.slice(1).forEach(f => {
    const got = (fs.readFileSync(path.join(ROOT, f), 'utf8').match(/AIza[0-9A-Za-z_\-]{30,}/g) || []);
    if (!got.length) return;   /* الملف مش بيضم إعدادات Firebase أصلاً */
    assert.deepEqual(got, firebaseKeys, 'مفتاح مختلف في ' + f);
  });
  const ai = fs.readFileSync(path.join(ROOT, 'hsx-ai-agent.js'), 'utf8');
  assert.equal(/AIza[0-9A-Za-z_\-]{30,}/.test(ai), false, 'مفتاح Gemini اتكتب في كود المساعد');
});

test('المفتاح مايتطبعش في أي log: مفيش console.log للمفتاح', () => {
  const files = fs.readdirSync(ROOT).filter(f => /\.js$/.test(f));
  const bad = [];
  /* v491 (طلب صاحب المنصة 29/12): تفاصيل خطأ المزوّد بتروح للكونسول. الملفات
     المضغوطة سطر واحد، ففحص «السطر» فيها بيبلّغ غلط على أي console.warn — بنفحصها
     بالمسافة حول console بدل السطر كله، والمصادر العادية بتتفحص سطر سطر زي الأول. */
  const MINI = /\.min\.js$|-bundle\.js$|^app-bundle\.js$|^app-lazy\.js$/;
  files.forEach(f => {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    if (MINI.test(f)) {
      const re = /console\.(log|info|warn|error|debug)[\s\S]{0,80}?(geminiKey|K_KEY|getKey\(\))/g;
      if (re.test(src)) bad.push(f + ':mini');
      return;
    }
    const lines = src.split('\n');
    lines.forEach((l, i) => {
      if (!/console\.(log|info|warn|error|debug)/.test(l)) return;
      if (/geminiKey|K_KEY|getKey\(\)/.test(l)) bad.push(f + ':' + (i + 1));
    });
  });
  assert.deepEqual(bad, [], 'سطور بتطبع المفتاح: ' + bad.join(', '));
});

/* ---------- 2) المفتاح في السحابة للمدير بس ---------- */
test('مسارات Firestore: المفتاح تحت company/ai/settings/main (مسار زوجي)', () => {
  /* v281: المسار القديم كان 3 أجزاء والـSDK بيرفضه — فالحفظ في السحابة كان مستحيل. */
  const sb = env();
  const p = Array.from(sb.HSX_AIKEY.PATH);
  assert.deepEqual(p, ['company', 'ai', 'settings', 'main']);
  assert.equal(p.length % 2, 0, 'مسار المستند لازم يكون عدد أجزاء زوجي');
});

test('الحفظ مرفوض للمندوب ومقبول للمدير — والمفتاح مايرجعش في نص الرسالة', async () => {
  const sb = env();
  const store = {};
  sb.HSXA = { me: { role: '' }, user: { uid: 'u-rep' }, fb: null };
  /* v281: الحفظ بقى بيجرّب المفتاح عند جوجل — بنحاكي رد ناجح. المندوب لازم يترفض
     قبل أي نداء شبكة أصلًا. */
  let netCalls = 0;
  sb.fetch = () => { netCalls++; return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify({ models: [{ name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] }] })) }); };
  let r = await sb.HSX_AIKEY.save('AIzaTESTKEY012345678901234567890123', 'gemini-2.5-flash');
  assert.equal(r.ok, false);
  assert.match(r.text, /المدير/);
  assert.equal(netCalls, 0, 'المندوب ماعملش أي نداء شبكة');
  sb.HSXA.me = { role: 'manager', name: 'مدير أ' };
  r = await sb.HSX_AIKEY.save('AIzaTESTKEY012345678901234567890123', 'gemini-2.5-flash');
  assert.equal(r.ok, true, r.text);
  assert.equal(r.text.indexOf('AIzaTESTKEY'), -1, 'المفتاح اتطبع في الرسالة');
  assert.equal(JSON.stringify(store).indexOf('AIzaTESTKEY'), -1);
  assert.equal(sb.HSX_AIKEY.cachedModel(), 'gemini-2.5-flash');
});

test('المفتاح بيتقرا من Firestore لكل الحسابات (مندوب كمان)', async () => {
  const sb = env();
  const saved = {};
  const F = {
    doc: (db, a, b, c) => ({ path: [a, b, c].join('/') }),
    getDoc: () => Promise.resolve({ data: () => ({ geminiKey: 'AIzaCLOUDKEY012345678901234567890123', model: 'gemini-2.5-pro' }) }),
    setDoc: (ref, data) => { Object.assign(saved, data); return Promise.resolve(); }
  };
  /* v281: القراءة من السحابة بتحصل بعد الدخول بس (قبل كده مفيش قراءة أصلًا). */
  sb.HSXA = { ready: false, me: { role: '' }, user: { uid: 'u-rep' }, fb: { db: {}, F } };
  const noSession = await sb.HSX_AIKEY.load(true);
  assert.equal(noSession.source === 'cloud', false, 'مفيش قراءة سحابة من غير جلسة');
  sb.HSXA.ready = true;
  const r = await sb.HSX_AIKEY.load(true);
  assert.equal(r.source, 'cloud');
  assert.equal(sb.HSX_AIKEY.cachedKey().slice(0, 6), 'AIzaCL');
  assert.equal(sb.HSX_AIKEY.cachedModel(), 'gemini-2.5-pro');
});

test('الموديل مطلوب: حفظ من غير موديل = رفض', async () => {
  const sb = env();
  sb.HSXA = { me: { role: 'manager' }, user: { uid: 'u-m' }, fb: null };
  const r = await sb.HSX_AIKEY.save('AIzaTESTKEY012345678901234567890123', '');
  assert.equal(r.ok, false);
  assert.match(r.text, /الموديل/);
});

/* ---------- 3) تعمية الأسماء قبل الإرسال ---------- */
test('اسم عميل واسم مورد في السؤال بيتحوّلوا توكنات قبل الإرسال', () => {
  const sb = env();
  const q = 'كشف حساب عميل أ ومورد أ كام؟';
  const out = sb.HSX_AIKEY.scrub(q);
  assert.ok(out.hits >= 1, 'مفيش أي اسم اتعمّى');
  assert.equal(out.text.indexOf('عميل أ'), -1, 'اسم العميل طلع زي ما هو');
  assert.equal(out.text.indexOf('مورد أ'), -1, 'اسم المورد طلع زي ما هو');
});

test('سؤال مفيهوش أسماء بيفضل زي ما هو', () => {
  const sb = env();
  const out = sb.HSX_AIKEY.scrub('ايه أكتر شهر فيه مبيعات؟');
  assert.equal(out.text.indexOf('مبيعات') >= 0, true);
  assert.equal(out.hits, 0);
});

/* ---------- 4) مفيش مفتاح + سؤال بره النوايا = توجيه، مش رسالة مفتاح ----------
   اتغير بقرار المراجع 28/12: «المفتاح مش متسجل» كانت بتطلع كإجابة على أي سؤال
   بره النوايا («عدد الدفعات كام؟» · «لون السما ايه؟») فالمنصة تبان معطلة وهي شغالة.
   المفتاح مالوش لازمة إلا لما مزوّد خارجي يكون مطلوب فعلًا. */
test('من غير مفتاح: سؤال بره النوايا بيرجّع توجيه للنوايا مش رسالة المفتاح', async () => {
  const sb = env();
  assert.equal(sb.HSX_AIKEY.cachedKey(), '');
  const r = await sb.HSX_AI.ask('لون السما ايه؟');
  assert.equal(r.ok, false);
  assert.equal(r.kind, 'unknown');
  assert.equal(r.needKey, false);
  assert.match(r.text, /مش فاهم السؤال — جرّب/);
  assert.equal(/المفتاح مش متسجل/.test(String(r.text)), false, 'رسالة المفتاح ممنوعة هنا');
});

/* ---------- 5) النداء بيطلع بالمفتاح والإجابة بترجع كاملة ---------- */
test('transport: النداء بيطلع على موديل جوجل بالمفتاح، والإجابة بترجع كاملة', async () => {
  const sb = env();
  sb.HSXA = { me: { role: 'manager' }, user: { uid: 'u-m' }, fb: null };
  /* v281: لازم رد ناجح من فحص المفتاح وقت الحفظ */
  sb.fetch = () => Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify({ models: [{ name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] }] })) });
  const __save = await sb.HSX_AIKEY.save('AIzaTESTKEY012345678901234567890123', 'gemini-2.5-flash');
  assert.equal(__save.ok, true, __save.text);
  let seen = null;
  sb.fetch = (url, opt) => {
    seen = { url: String(url), body: String((opt && opt.body) || '') };
    return Promise.resolve({ status: 200, json: () => Promise.resolve({ candidates: [{ content: { parts: [{ text: 'إجابة كاملة' }] } }] }) });
  };
  const r = await sb.HSX_AI.transport({ model: 'gemini-2.5-flash', body: { contents: [{ role: 'user', parts: [{ text: 'سؤال' }] }] } });
  assert.equal(r.status, 200);
  assert.match(seen.url, /generativelanguage\.googleapis\.com/);
  assert.match(seen.url, /models\/gemini-2\.5-flash:generateContent/);
  assert.match(seen.url, /key=AIzaTESTKEY/);
  const txt = r.candidates[0].content.parts[0].text;
  assert.equal(txt, 'إجابة كاملة');
});

test('من غير مفتاح: مفيش أي نداء شبكة خالص', async () => {
  const sb = env();
  let called = false;
  sb.fetch = () => { called = true; return Promise.resolve({ status: 200, json: () => Promise.resolve({}) }); };
  await assert.rejects(() => sb.HSX_AI.transport({ model: 'm', body: {} }), /no-key/);
  assert.equal(called, false, 'النداء طلع من غير مفتاح');
});

/* اتغير بقرار المراجع 28/12: الإجابة المحلية بترجع نضيفة من غير تنبيه مفتاح —
   التنبيه كان بيطلع مع كل إجابة محلية فالمستخدم فاكر إن حاجة ناقصة وهي شغالة. */
test('من غير مفتاح: المحرك المحلي بيرد بإجابة نضيفة من غير تنبيه مفتاح', async () => {
  const sb = env();
  /* محرك محلي وهمي بيرد — زي HSAI_ASSIST الحقيقي */
  sb.HSAI_ASSIST = { ask: () => Promise.resolve({ ok: true, text: 'إجابة محلية' }), _localRun: () => ({ ok: true, text: 'إجابة محلية' }) };
  const r = await sb.HSX_AI.ask('ايه أكتر شهر فيه مبيعات؟');
  assert.equal(r.ok, true);
  assert.equal(r.text, 'إجابة محلية');
  assert.equal(r.keyNotice, undefined, 'مفيش تنبيه مفتاح مع إجابة محلية');
});

/* ---------- v279: كشف حساب المورد + تعمية اسم المورد + سؤال «أنهي طرف؟» ---------- */
test('المساعد بيعرف الموردين: كشف حساب المورد · تعمية اسمه · سؤال «أنهي طرف؟» عند التصادم', () => {
  const src = fs.readFileSync(path.join(ROOT, 'hsx-ai-agent.js'), 'utf8');
  /* ١) التوكنة بقت على كل الأطراف (عملاء + موردين) مش العملاء بس */
  assert.match(src, /function aiEntities\(\)/, 'لازم تكون فيه ليستة أطراف موحّدة');
  assert.match(src, /entityType: 'supplier'/, 'الموردين لازم يدخلوا في التوكنة');
  assert.match(src, /var tok = tokenizeEntities\(q\);/, 'سؤال المستخدم لازم يتوكن بأطراف كاملة');
  assert.doesNotMatch(src, /TK\.tokenize\(q, customers\(\)\)/, 'التوكنة القديمة (عملاء بس) لازم تكون اتشالت');
  /* ٢) التصادم: نفس الاسم عميل ومورد → سؤال توضيح قبل أي رقم */
  assert.match(src, /function partyNameCollision\(/, 'لازم يكون فيه كشف تصادم الأسماء');
  assert.match(src, /kind: 'clarify', text: 'الاسم ده موجود كعميل ومورد/, 'رسالة التوضيح لازم تكون واضحة');
  assert.match(src, /type: x\.entityType === 'supplier' \? 'مورد' : 'عميل'/, 'كل مرشح لازم يقول نوعه');
  /* ٣) أداة كشف المورد: تعريف + تنفيذ على طبقة الأدوات عندنا */
  assert.match(src, /name: 'get_supplier_statement'/, 'أداة كشف المورد لازم تكون معرّفة');
  assert.match(src, /get_supplier_statement: function \(a\) \{[\s\S]{0,200}?call\('getSupplierStatement', 'getSupplierStatement'/, 'التنفيذ لازم ينادي طبقة الأدوات');
  const tools = fs.readFileSync(path.join(ROOT, 'hs-tools.js'), 'utf8');
  assert.match(tools, /function getSupplierStatement\(/, 'طبقة الأدوات لازم يكون فيها كشف المورد');
  assert.match(tools, /getSupplierStatement: getSupplierStatement/, 'ولازم تكون مسجّلة في HSX_TOOLS');
});

/* ---------- v281: أي مفتاح بيتقبل شكله، والفحص الحقيقي هو اللي يحكم ---------- */
test('مفتاح بالشكل الجديد (AQ.…) بيتقبل — والرفض بييجي من جوجل بكودها مش من شكل المفتاح', async () => {
  const sb = env();
  sb.HSXA = { me: { role: 'manager', name: 'مدير أ' }, user: { uid: 'u-m' }, fb: null };
  assert.equal(sb.HSX_AIKEY.keyLooks('AQ.Ab8RN6Jxxxxxxxxxxxxxxxxxxxxxxxxxxxx'), true, 'المفتاح الجديد لازم يتقبل شكله');
  assert.equal(sb.HSX_AIKEY.keyLooks('   '), false, 'الفراغ مش مفتاح');
  /* جوجل بترفض: لازم الرسالة تطلع بكودها وسببها */
  sb.fetch = () => Promise.resolve({ ok: false, status: 400, text: () => Promise.resolve(JSON.stringify({ error: { code: 400, status: 'INVALID_ARGUMENT', message: 'API key not valid. Please pass a valid API key.', details: [{ reason: 'API_KEY_INVALID' }] } })) });
  const bad = await sb.HSX_AIKEY.save('AQ.Ab8RN6Jxxxxxxxxxxxxxxxxxxxxxxxxxxxx', 'gemini-2.5-flash');
  assert.equal(bad.ok, false);
  assert.match(bad.text, /INVALID_ARGUMENT/);
  assert.match(bad.text, /API_KEY_INVALID/);
  assert.equal(bad.text.indexOf('AQ.Ab8RN6J'), -1, 'المفتاح اتطبع في الرسالة');
  /* وشغال: بيتحفظ */
  sb.fetch = () => Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify({ models: [{ name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] }] })) });
  const good = await sb.HSX_AIKEY.save('AQ.Ab8RN6Jxxxxxxxxxxxxxxxxxxxxxxxxxxxx', 'gemini-2.5-flash');
  assert.equal(good.ok, true, good.text);
  assert.match(good.text, /شغال/);
  assert.equal(sb.HSX_AIKEY.cachedKey().slice(0, 3), 'AQ.');
});
