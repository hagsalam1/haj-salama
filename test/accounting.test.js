const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), vm = require('vm'), path = require('path');
const P = (function () { const r = path.join(__dirname, '..'); return fs.existsSync(path.join(r, 'core.js')) ? r : path.join(r, 'preview2'); })();
function elStub(){return {style:{},dataset:{},classList:{add(){},remove(){},toggle(){},contains(){return false}},children:[],appendChild(c){return c},insertBefore(c){return c},removeChild(){},setAttribute(){},getAttribute(){return null},addEventListener(){},querySelector(){return null},querySelectorAll(){return []},focus(){},click(){},innerHTML:'',textContent:'',value:'',hidden:false};}
function sandbox(){
  const doc={getElementById(){return null},querySelector(){return null},querySelectorAll(){return []},createElement(){return elStub()},addEventListener(){},body:elStub(),documentElement:elStub(),head:elStub(),readyState:'complete',visibilityState:'visible',title:''};
  const sb={console,document:doc,localStorage:{getItem(){return null},setItem(){},removeItem(){}},indexedDB:null,Date,Math,JSON,setTimeout(){return 0},clearTimeout(){},setInterval(){return 0},clearInterval(){},requestAnimationFrame(){return 0},fetch(){return Promise.reject(Error('x'))},navigator:{userAgent:'node',onLine:true},location:{href:'http://x/',hash:''},addEventListener(){},dispatchEvent(){return true},CustomEvent:function(n){this.type=n},Event:function(n){this.type=n},Blob:function(){},URL:{createObjectURL(){return ''},revokeObjectURL(){}},Promise,Object,Array,String,Number,Boolean,Set,Map,RegExp,Error,isFinite,parseInt,parseFloat,encodeURIComponent,decodeURIComponent,TextEncoder,TextDecoder};
  sb.window=sb;sb.self=sb;sb.globalThis=sb;vm.createContext(sb);
  for (const f of ['core.js','bak-engine.js','hsai-v169-fixes.js']) vm.runInContext(fs.readFileSync(path.join(P,f),'utf8'),sb,{filename:f});
  return sb;
}
const sb = sandbox();
const SHAPE = sb.HSBI_DATASET.shape, ACC = sb.HSBI_ACCOUNTS;

test('رصيد العميل: فاتورة 10,000 مدفوع 4,000 → 6,000', () => {
  const raw={meta:{source:'t.bak',period_from:'2026-01-01',period_to:'2026-03-31'},customers:[{code:'1',name:'عميل'}],openings:[{customer_code:'1',amount:0}],
    invoices:[{kind:'sale',number:'1',customer_code:'1',date:'2026-01-05',total:10000,debtor:10000,creditor:4000,lines:[]}],
    payments:[{voucher_no:'p',customer_code:'1',date:'2026-01-05',amount:4000,source:'invoice_creditor',invoice_number:'1'}]};
  const D=SHAPE(raw,{filename:'t.bak'});
  assert.strictEqual(ACC.account(D,'1').closing,6000);
});

test('الافتتاحي: 5,000+3,000+1,000 لعميل واحد = 9,000', () => {
  const raw={meta:{source:'t.bak'},customers:[{code:'1',name:'ع'}],openings:[{customer_code:'1',amount:5000},{customer_code:'1',amount:3000},{customer_code:'1',amount:1000}],invoices:[],payments:[]};
  const D=SHAPE(raw,{filename:'t.bak'});
  assert.strictEqual(ACC.account(D,'1').closing,9000);
});

test('مرتجع مستقل: 10,000 − 1,000 = 9,000', () => {
  const raw={meta:{source:'t.bak',period_from:'2026-01-01',period_to:'2026-12-31'},customers:[{code:'1',name:'ع'}],openings:[{customer_code:'1',amount:0}],
    invoices:[{kind:'sale',number:'1',customer_code:'1',date:'2026-01-05',total:10000,debtor:10000,creditor:0,lines:[]},
              {kind:'saleback',number:'2',customer_code:'1',date:'2026-01-06',total:1000,debtor:0,creditor:1000,lines:[]}],payments:[]};
  const D=SHAPE(raw,{filename:'t.bak'});
  assert.strictEqual(ACC.account(D,'1').closing,9000);
});

test('المخزون من الحركة: افتتاحي 10 + شراء 5 − بيع 3 = 12 لصنف واحد', () => {
  /* v265: من غير ملف جرد، محرك الحركة لازم يطلّع رصيد الصنف نفسه = 12
     (افتتاحي + مشتريات − مبيعات)، مش رقم مخترع ولا صفر. */
  const raw={meta:{source:'t.bak'},customers:[],openings:[],invoices:[],payments:[],
    inventory_opening:[{item_code:'9',qty:10}],
    ext:{item_prices:[{code:'9',name:'صنف',unit1:'قطعة',opening:0,buy_piece:10,sell_piece:15}],
         invoice_lines:{sale:[{item_code:'9',qty:3,qty_base:3,date:'2026-01-02',total:45}],
                        buy:[{item_code:'9',qty:5,qty_base:5,date:'2026-01-01',total:50}],returns:[],
                        opening:[{item_code:'9',qty:10,qty_base:10,date:'2026-01-01'}]}}};
  const D=SHAPE(raw,{filename:'t.bak'});
  sb.HSBI_USE_DATA(D,'local-file');
  assert.ok(sb.HSBI_STOCK && typeof sb.HSBI_STOCK.balances === 'function', 'محرك المخزون لازم يكون محمّل');
  const bal = sb.HSBI_STOCK.balances();
  const item = (bal.rows || []).filter(r => String(r.code) === '9')[0];
  assert.ok(item, 'الصنف لازم يظهر في أرصدة الحركة');
  assert.strictEqual(item.qty, 12, 'الرصيد = 10 افتتاحي + 5 شراء − 3 بيع');
  assert.strictEqual(item.opening, 10);
  assert.strictEqual(item.buy, 5);
  assert.strictEqual(item.sale, -3, 'المبيعات متسجلة بالسالب في دفتر الحركة (بتحسم من الرصيد)');
  assert.strictEqual(item.cost, 10, 'سعر شراء الوحدة من بطاقة الصنف');
  assert.strictEqual(item.value, 120, 'قيمة الصنف = الرصيد × سعر الشراء');
});

test('التحصيل: صفوف «سداد نقدي» مش داخلة في التحصيل', () => {
  const raw={meta:{source:'t.bak'},customers:[{code:'1',name:'ع'}],openings:[{customer_code:'1',amount:0}],
    invoices:[{kind:'sale',number:'5',customer_code:'1',date:'2026-01-05',total:0,debtor:0,creditor:700,statement:'سداد نقدي',lines:[]},
              {kind:'sale',number:'6',customer_code:'1',date:'2026-01-06',total:1000,debtor:1000,creditor:300,statement:'فاتورة بيع رقم 6',lines:[]}],
    payments:[{customer_code:'1',date:'2026-01-05',amount:700,source:'invoice_creditor',invoice_number:'5'},
              {customer_code:'1',date:'2026-01-06',amount:300,source:'invoice_creditor',invoice_number:'6'}]};
  const D=SHAPE(raw,{filename:'t.bak'});
  const cash=new Set(D.invoices.filter(v=>String(v.statement||'').trim()==='سداد نقدي').map(v=>String(v.number)));
  const receipts=(D.allPayments||[]).reduce((a,p)=>cash.has(String(p.invoice_number))?a:a+(Number(p.amount)||0),0);
  assert.strictEqual(receipts,300);
  assert.strictEqual(ACC.account(D,'1').closing,0); /* الرصيد لسه شامل السداد */
});

test('كشف الحساب: مابيرميش ReferenceError ويرجّع سطور ومدين/دائن', () => {
  const raw={meta:{source:'t.bak',period_from:'2026-01-01',period_to:'2026-12-31'},customers:[{code:'444',name:'عميل'}],openings:[],
    invoices:[{kind:'sale',number:'1',customer_code:'444',date:'2026-01-05',total:1000,debtor:1000,creditor:300,lines:[]},
              {kind:'sale',number:'2',customer_code:'444',date:'2026-02-05',total:500,debtor:500,creditor:0,lines:[]}],payments:[]};
  const D=SHAPE(raw,{filename:'t.bak'});
  const st=ACC.statement(D,'444');
  assert.strictEqual(st.valid,true);
  assert.ok(st.lines.length>=3);
  assert.strictEqual(st.closing,1200);
});

test('ملاحظة الفاتورة: nots من رأس البيع بتوصل للحركة في كشف الحساب', () => {
  const raw={meta:{source:'t.bak'},customers:[{code:'7',name:'ع'}],openings:[],
    invoices:[{kind:'sale',number:'19167',customer_code:'7',date:'2026-01-05',total:4230,debtor:4230,creditor:4700,lines:[],statement:'فاتورة بيع رقم 19167'}],
    ext:{sale_invoices:[{number:'19167',date:'2026-01-05',notes:'بعد 20992'}]},payments:[]};
  const D=SHAPE(raw,{filename:'t.bak'});
  const v=D.invoices.filter(x=>String(x.number)==='19167')[0];
  assert.strictEqual(String(v.notes||'').trim(),'بعد 20992');
});

test('ملاحظة الفاتورة: نص حقيقي بيتحفظ زي ما هو', () => {
  const raw={meta:{source:'t.bak'},customers:[{code:'1',name:'ع'}],openings:[],
    invoices:[{kind:'sale',number:'19500',customer_code:'1',date:'2026-12-20',total:100,debtor:100,creditor:0,lines:[],statement:'فاتورة بيع رقم 19500'}],
    ext:{sale_invoices:[{number:'19500',date:'2026/12/20',statement:'فاتورة بيع رقم 19500',type:'sale',slots:['2026/12/20','1','فاتورة بيع رقم 19500','sale','باقي الشيك يوم 25']}]},payments:[]};
  const D=SHAPE(raw,{filename:'t.bak'});
  const v=D.invoices.filter(x=>String(x.number)==='19500')[0];
  assert.strictEqual(String(v.notes||'').trim(),'باقي الشيك يوم 25');
});

test('فاتورة الشراء: قيمة = creditor · مدفوع = debtor (زي كشف حساباتي)', () => {
  const raw={meta:{source:'t.bak'},customers:[],openings:[],invoices:[],payments:[],
    ext:{suppliers:[{code:'5',name:'ملوكي',opening:0}],
         buy_invoices:[{number:'2610',supplier_code:'5',supplier_name:'ملوكي',date:'2026-12-01',total:210000,creditor:210000,debtor:100000,statement:'فاتورة شراء رقم 2610'}]}};
  const D=SHAPE(raw,{filename:'t.bak'});
  sb.HSBI_LAST_RAW=raw;
  sb.HSBI_USE_DATA(D,'local-file');
  const rows=sb.HSBI_SUPPLIERS.statement('5','ملوكي');
  const inv=rows.filter(r=>String(r.number)==='2610')[0];
  assert.strictEqual(inv.credit,210000);
  assert.strictEqual(inv.debit,100000);
});

test('كشف الحساب = الكارت: المدين من debtor مش total (فرق الخصم)', () => {
  const raw={meta:{source:'t.bak',period_from:'2026-01-01',period_to:'2026-12-31'},customers:[{code:'9',name:'ع'}],openings:[],
    invoices:[{kind:'sale',number:'1',customer_code:'9',date:'2026-01-05',total:4230,debtor:4230,creditor:4700,lines:[]},
              {kind:'sale',number:'2',customer_code:'9',date:'2026-01-06',total:5000,debtor:4642.06,creditor:0,lines:[]}],payments:[]};
  const D=SHAPE(raw,{filename:'t.bak'});
  const st=ACC.statement(D,'9');
  assert.strictEqual(st.closing, ACC.account(D,'9').closing);
});

test('ملاحظة الفاتورة: نص حر في سلوتات صف ext يوصل كـnotes', () => {
  const raw={meta:{source:'t.bak'},customers:[{code:'1',name:'ع'}],openings:[],
    invoices:[{kind:'sale',number:'19384',customer_code:'1',date:'2026-12-19',total:100,debtor:100,creditor:0,lines:[],statement:'فاتورة بيع رقم 19384'}],
    ext:{sale_invoices:[{number:'19384',date:'2026/12/19',statement:'فاتورة بيع رقم 19384',type:'sale',slots:['2026/12/19','1','فاتورة بيع رقم 19384','sale','بعد 20992']}]},payments:[]};
  const D=SHAPE(raw,{filename:'t.bak'});
  const v=D.invoices.filter(x=>String(x.number)==='19384')[0];
  assert.strictEqual(String(v.notes||'').trim(),'بعد 20992');
});

test('ملاحظة الفاتورة: «بعد X» بتتعرض زي ما هي (عادة المستخدم)', () => {
  const raw={meta:{source:'t.bak'},customers:[{code:'1',name:'ع'}],openings:[],
    invoices:[{kind:'sale',number:'19384',customer_code:'1',date:'2026-12-19',total:100,debtor:100,creditor:0,lines:[],statement:'فاتورة بيع رقم 19384'}],
    ext:{sale_invoices:[{number:'19384',date:'2026/12/19',statement:'فاتورة بيع رقم 19384',type:'sale',slots:['2026/12/19','1','فاتورة بيع رقم 19384','sale','بعد 20992','الرصيد بعد 67215']}]},payments:[]};
  const D=SHAPE(raw,{filename:'t.bak'});
  const v=D.invoices.filter(x=>String(x.number)==='19384')[0];
  assert.strictEqual(String(v.notes||'').trim(),'بعد 20992');
});

test('ملاحظة الفاتورة: نص الجدول الخام أولى من slots المشوّه', () => {
  const raw={meta:{source:'t.bak'},customers:[{code:'1',name:'ع'}],openings:[],
    invoices:[{kind:'sale',number:'19384',customer_code:'1',date:'2026-12-19',total:100,debtor:100,creditor:0,lines:[],statement:'فاتورة بيع رقم 19384'}],
    ext:{sale_invoices:[{number:'19384',date:'2026/12/19',statement:'فاتورة بيع رقم 19384',type:'sale',slots:['2026/12/19','1','فاتورة بيع رقم 19384','sale','','','','','(9/ 20992']}],
         tables:{invoice_sale:[['2026/12/19','1','فاتورة بيع رقم 19384','sale','بعد 20992']]}},payments:[]};
  const D=SHAPE(raw,{filename:'t.bak'});
  const v=D.invoices.filter(x=>String(x.number)==='19384')[0];
  assert.strictEqual(String(v.notes||'').trim(),'بعد 20992');
});
