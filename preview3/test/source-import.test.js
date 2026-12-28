const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const P = path.join(__dirname, '..');

function elStub() {
  return { style:{}, dataset:{}, classList:{add(){},remove(){},toggle(){},contains(){return false}}, children:[],
    appendChild(c){return c}, insertBefore(c){return c}, removeChild(){}, setAttribute(){}, getAttribute(){return null},
    addEventListener(){}, querySelector(){return null}, querySelectorAll(){return []}, focus(){}, click(){},
    innerHTML:'', textContent:'', value:'', hidden:false, parentNode:null };
}
function makeSandbox() {
  const doc = { getElementById(){return null}, querySelector(){return null}, querySelectorAll(){return []},
    createElement(){return elStub()}, addEventListener(){}, body:elStub(), documentElement:elStub(), head:elStub(),
    readyState:'complete', visibilityState:'visible', title:'' };
  const sb = { console, document:doc, localStorage:{getItem(){return null},setItem(){},removeItem(){}}, indexedDB:null,
    Date, Math, JSON, setTimeout(){return 0}, clearTimeout(){}, setInterval(){return 0}, clearInterval(){},
    requestAnimationFrame(){return 0}, fetch(){return Promise.reject(Error('offline'))}, navigator:{userAgent:'node',onLine:true},
    location:{href:'http://localhost/',hash:''}, addEventListener(){}, dispatchEvent(){return true},
    CustomEvent:function(n){this.type=n}, Event:function(n){this.type=n}, Blob, URL, Promise, Object, Array, String,
    Number, Boolean, Set, Map, RegExp, Error, isFinite, parseInt, parseFloat, encodeURIComponent, decodeURIComponent,
    TextEncoder, TextDecoder, atob, btoa,
    /* v266: Node 18 مفيهوش File عالمي (اتضاف في 20) — بنحط بديل بسيط عشان
       الاختبار يشتغل على 18 و20 و22 زي بعض. */
    File: (typeof File !== 'undefined') ? File : function (parts, name) { this.parts = parts || []; this.name = name || ''; this.size = (this.parts[0] && this.parts[0].length) || 0; } };
  sb.window=sb; sb.self=sb; sb.globalThis=sb; vm.createContext(sb);
  for (const f of ['core.js','bak-engine.js','hsai-permissions-guard.js','hsai-data-adapter.js','hs-tools.js','hsx7.js']) {
    vm.runInContext(fs.readFileSync(path.join(P,f),'utf8'), sb, {filename:f});
  }
  return sb;
}

const sb = makeSandbox();
const HSX = sb.HSX;

test('تقرير المبيعات القياسي بيترفع فعلًا — تحذير سطور الأصناف مش شرط', async () => {
  /* v265: v264 بيحذّر إن ملف المبيعات مفيهوش سطور أصناف (لأنها بتغذي أسعار البيع).
     التحذير مش منع: الاختبار بيثبت إن الملف بيترفع وبيتخزن فعلاً. */
  const rows = [
    [], [], [], [], [],
    ['','','','','','','المدفوع','','','الاجمالي','','','','','','','','اسم البائع','','','','اسم العميل','','','','','التاريخ','','','رقم الفاتورة'],
    ['','','0','','','','2000','','','2000','','','','','','','','اسم مندوب','','','','اسم عميل','','','','','8/5/2024 12:00:00 AM','','','19']
  ];
  assert.deepEqual(Array.from(HSX._blockingMissing('sales', rows)), [], 'مفيش عمود أساسي ناقص');
  assert.deepEqual(Array.from(HSX._missing('sales', rows)), ['سطور أصناف (اسم الصنف + سعر الوحدة)'], 'التحذير الوحيد هو سطور الأصناف');
  HSX._srcSet('sales', []);
  const res = await HSX._srcApplyRows('sales', { name: 'مبيعات-عادية.xlsx' }, rows);
  assert.equal(res.rows, 1, 'الملف اترفع واتخزن صف واحد');
  assert.equal(HSX._srcGet().rows.sales.length, 1, 'الصف موجود في المصدر بعد الرفع');
  assert.equal(HSX._srcGet().rows.sales[0].number, '19');
});

test('تقرير الدفعات القياسي يتعرف على العميل والمبلغ والتاريخ في الأعمدة المتباعدة', () => {
  const header = []; header[3]='التاريخ'; header[9]='المبلغ'; header[14]='اسم العميل';
  const row = []; row[3]='2026/04/07'; row[9]=2600; row[14]='عميل تجريبي';
  const rows = [[],[],[],[],[],header,row];
  assert.deepEqual(Array.from(HSX._missing('pay', rows)), []);
  assert.deepEqual(Array.from(HSX._blockingMissing('pay', rows)), []);
  assert.equal(HSX._srcNorm('pay', rows).length, 1);
});

test('ملف دفعات ناقص التاريخ يُرفض قبل استبدال البيانات السابقة', async () => {
  const header = []; header[9]='المبلغ'; header[14]='اسم العميل';
  const row = []; row[9]=100; row[14]='عميل';
  const rows = [[],[],[],[],[],header,row];
  HSX._srcSet('pay', [{customer:'السجل القديم',amount:500,date:'2026-01-01'}]);
  await assert.rejects(HSX._srcApplyRows('pay', {name:'دفعات-ناقصة.xlsx'}, rows), /ناقص أعمدة أساسية.*التاريخ.*النسخة السابقة لم تتغير/);
  assert.equal(HSX._srcGet().rows.pay[0].customer, 'السجل القديم');
});

test('تقرير المخزون القياسي يتعرف على الترويسة المتأخرة وعمود الباقي', () => {
  const header = []; header[0]='اجمالي السعر'; header[1]='الباقي'; header[2]='صادر'; header[4]='وارد'; header[12]='اسم الصنف'; header[13]='كود الصنف';
  const row = []; row[0]='100'; row[1]='10'; row[2]='5'; row[4]='15'; row[12]='صنف تجريبي'; row[13]='102';
  const rows = [[],[],[],[],[],header,row];
  assert.deepEqual(Array.from(HSX._missing('stock', rows)), []);
  assert.deepEqual(Array.from(HSX._blockingMissing('stock', rows)), []);
});

test('ملف مديونات بلا عمود رصيد لا يُقبل', () => {
  const rows = [[],[],[],[],[],[],['الموبايل','','الهاتف','','','اسم العميل'],['01000000000','','','','','عميل']];
  assert.deepEqual(Array.from(HSX._blockingMissing('debts', rows)), ['عمود «الرصيد»']);
});

test('المشاركة السحابية مقفولة: مفيش رفع ولا تنزيل صامت ولا مسح محلي من غير جلسة', async () => {
  /* v265: قرار المالك إن ملف النسخة ما يترفعش على Firebase، وكل مسارات الرفع
     القديمة مقفولة بـSNAPSHOT_UPLOAD_DISABLED. الاختبار بيتأكد من الخصائص:
     مفيش رفع من غير جلسة، مفيش تنزيل صامت بيستبدل بيانات الجهاز، ومفيش مسح محلي. */
  await assert.rejects(HSX._snapUp(), /تسجيل دخول/);
  await assert.rejects(HSX._snapDown(), /تسجيل دخول/);
  assert.equal(await HSX._snapSilentSync(), null, 'مفيش تنزيل صامت من غير جلسة');
  const migrated = await HSX._snapMigrate();
  assert.equal(migrated.cleared, false, 'الهجرة ممنوعة من غير جلسة ومبتلمسش البيانات المحلية');
  assert.equal(await HSX._maybeMigrate(), null);
  const src = fs.readFileSync(path.join(P, 'hsx7.js'), 'utf8');
  assert.match(src, /var SNAPSHOT_UPLOAD_DISABLED = true;/, 'مفتاح إيقاف رفع النسخة لازم يفضل مقفول');
  assert.match(src, /if \(SNAPSHOT_UPLOAD_DISABLED\) \{[\s\S]{0,200}?رفع النسخة على Firebase مقفول/, 'مسار النشر لازم يرفض بنفس الرسالة');
  /* v278 (طلب المستخدم 28/12): أول مزامنة بعد الدخول بتنزّل التحديث لوحدها مرة واحدة
     في الجلسة، وأي تحديث بعد كده بيرجع للشريط. مفيش رجوع لنسخة أقدم من اللي الجهاز رفعها. */
  assert.match(src, /var __autoPullDone = false;/, 'علامة «مرة واحدة في الجلسة» لازم تكون موجودة');
  const sync = src.slice(src.indexOf('function snapSilentSync'), src.indexOf('function snapMigrate'));
  assert.match(sync, /hasDataInMemory\(\) && !__autoPullDone && !\(Number\(__lastPush\.at\) > Number\(m\.at \|\| 0\)\)/, 'التنزيل التلقائي مرة واحدة ومع شرط عدم الرجوع لنسخة أقدم');
  assert.match(sync, /toast\('اتحدّثت بيانات المنصة'\)/, 'توست التحديث التلقائي');
  assert.match(sync, /showUpdateBar/, 'التحديث اللي بعد كده لازم يفضل بالشريط');
});

test('ملف الدفعات يستبعد سطر إجمالي التقرير الذي لا يمثل سندًا', () => {
  const header = []; header[3]='التاريخ'; header[9]='المبلغ'; header[14]='اسم العميل';
  const row = []; row[3]='2026/04/07'; row[9]=2600; row[14]='عميل';
  const footer = []; footer[9]=999999.99; footer[14]='';
  const rows = [[],[],[],[],[],header,row,footer];
  const parsed = HSX._srcNorm('pay', rows);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].customer, 'عميل');
});

test('مطابقة المديونيات لا تختار عميلاً عشوائيًا عند تكرار الاسم', () => {
  const local = makeSandbox();
  const data = { meta:{ok:true}, customers:[
    {code:'A',name:'اسم مكرر',mobile:'01000000001',balance:5},
    {code:'B',name:'اسم مكرر',mobile:'01000000002',balance:7}
  ], invoices:[], openings:[], payments:[] };
  local.HSBI_GET_DATA = () => data;
  local.HSX._srcSet('debts', [{customer:'اسم مكرر',balance:100,mobile:''}]);
  assert.equal(local.HSX_DEBTS.apply(), 0);
  assert.equal(data.customers[0].balance, 5);
  assert.equal(data.customers[1].balance, 7);
  assert.equal(data.meta.debt_match_review[0].reason, 'duplicate_name');
});

test('مطابقة المديونيات تستخدم رقم الموبايل لحسم الاسم المتكرر', () => {
  const local = makeSandbox();
  const data = { meta:{ok:true}, customers:[
    {code:'A',name:'اسم مكرر',mobile:'01000000001',balance:5},
    {code:'B',name:'اسم مكرر',mobile:'01000000002',balance:7}
  ], invoices:[], openings:[], payments:[] };
  local.HSBI_GET_DATA = () => data;
  local.HSX._srcSet('debts', [{customer:'اسم مكرر',balance:100,mobile:'01000000002'}]);
  assert.equal(local.HSX_DEBTS.apply(), 1);
  assert.equal(data.customers[0].balance, 5);
  assert.equal(data.customers[1].balance, 100);
  assert.equal(data.meta.debt_match_summary.by_mobile, 1);
});

test('ملف المديونات يحفظ الموبايل والهاتف كحقلين منفصلين', () => {
  const header = ['رصيد','الموبايل','','الهاتف','','اسم العميل'];
  const row = [500,'01000000000','','0233333333','','عميل'];
  const parsed = HSX._srcNorm('debts', [[],[],[],[],[],[],header,row]);
  assert.equal(parsed[0].mobile, '01000000000');
  assert.equal(parsed[0].phone, '0233333333');
});

test('الباك الخام مش بيتمسح تلقائيًا من غير رفع ناجح', async () => {
  /* v265: المسح مربوط برفع ناجح. من غير أرشيف ومن غير جلسة: مفيش حذف خالص. */
  const result = await HSX._snapDropRaw('test');
  assert.equal(result.dropped, false, 'مفيش حذف من غير أرشيف');
  assert.equal(result.rawSize, 0);
  assert.notEqual(result.reason, 'dropped');
});
