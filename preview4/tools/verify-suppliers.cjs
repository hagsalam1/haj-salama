/* جدول الموردين الكامل على نسخة حقيقية: المعادلة (أول المدة + مشتريات 2026 − مرتجعات 2026
   − مدفوع 2026) لكل مورد، ومقارنتها بالرصيد المخزن في البطاقة، وتفسير الفرق
   بمستندات ما قبل 2026. الاستخدام: node tools/verify-suppliers.cjs */
const fs = require('fs');
const { makeSandbox } = require('../test/helpers/sandbox.js');
const P = process.env.PAYLOAD || '/downloads/snapshot-chunks-payload-raw-d2c55923.json';
const p = JSON.parse(fs.readFileSync(P, 'utf8'));
const sb = makeSandbox();
const bak = sb.HSX._hydrateBak(JSON.parse(JSON.stringify(p.bak)));
const raw = {
  meta: bak.meta, customers: bak.customers, items: bak.items, invoices: bak.invoices,
  openings: bak.openings, ext: bak.ext, suppliers: bak.suppliers || [],
  employees: bak.employees || [], payments: []
};
const D = sb.HSBI_DATASET.shape(raw, { filename: bak.meta.source });
sb.HSBI_USE_DATA(D, 'local-file');
['sales', 'pay', 'debts', 'stock'].forEach(function (k) {
  sb.HSX._srcSet(k, (p.rows && p.rows[k]) || [], (p.lines && p.lines[k]) || []);
});
const r2 = function (x) { return Math.round((Number(x) || 0) * 100) / 100; };
const fmt = function (x) { return (Number(x) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
const sup = sb.HSBI_SUPPLIERS.list();
/* صافي المستندات قبل 2026 لكل مورد من نفس المصدر الخام */
const pre = Object.create(null);
(bak.invoices || []).filter(function (x) { return x && String(x.kind) === 'purchase'; }).forEach(function (b) {
  if (!b) return;
  const d = String(b.date || '');
  const y = (/^(\d{4})-/.exec(d) || [])[1] || (/[\/\-.](\d{4})$/.exec(d) || [])[1] || '';
  if (!y || Number(y) >= 2026) return;
  const k = String(b.supplier_code == null ? '' : b.supplier_code).trim();
  pre[k] = (pre[k] || 0) + (Number(b.creditor) || 0) - (Number(b.debtor) || 0);
});
let eqOk = 0, cardOk = 0, unexplained = 0;
const rows = [];
sup.slice().sort(function (a, b) { return Number(a.code) - Number(b.code); }).forEach(function (s) {
  const open = r2(s.openingUsed);
  const pur = r2(s.purchases), ret = r2(s.returns), paid = r2(s.paid);
  const bal = r2(s.balance), card = s.tableBalance == null ? null : r2(s.tableBalance);
  const eq = r2(open + pur - ret - paid);
  const eqMatch = Math.abs(eq - bal) < 0.005;
  const cardDiff = card == null ? null : r2(card - bal);
  const preNet = r2(pre[String(s.code)] || 0);
  const explained = cardDiff == null ? null : Math.abs(r2(cardDiff - preNet)) < 0.005;
  if (eqMatch) eqOk++;
  if (cardDiff != null && Math.abs(cardDiff) < 0.005) cardOk++;
  if (cardDiff != null && Math.abs(cardDiff) >= 0.005 && !explained) unexplained++;
  rows.push({ code: s.code, name: s.name, open: open, pur: pur, ret: ret, paid: paid, bal: bal, card: card, cardDiff: cardDiff, preNet: preNet, eqMatch: eqMatch, explained: explained });
});
console.log('| كود | الاسم | أول المدة | مشتريات 2026 | مرتجعات 2026 | مدفوع 2026 | الرصيد المحسوب | المخزن في الباك | الفرق | مستندات قبل 2026 |');
console.log('|---|---|---|---|---|---|---|---|---|---|');
rows.forEach(function (r) {
  console.log('| ' + r.code + ' | ' + r.name + ' | ' + fmt(r.open) + ' | ' + fmt(r.pur) + ' | ' + fmt(r.ret) + ' | ' + fmt(r.paid) + ' | **' + fmt(r.bal) + '** | ' + (r.card == null ? 'غير متاح' : fmt(r.card)) + ' | ' + (r.cardDiff == null ? '—' : fmt(r.cardDiff)) + ' | ' + fmt(r.preNet) + ' |');
});
console.log('');
console.log('SUPPLIERS=' + rows.length);
console.log('المعادلة مطابقة (أول المدة + مشتريات − مرتجعات − مدفوع = الرصيد): ' + eqOk + '/' + rows.length);
console.log('الرصيد = المخزن في الباك: ' + cardOk + '/' + rows.length);
console.log('فروق غير مفسّرة بمستندات قبل 2026: ' + unexplained);
rows.filter(function (r) { return !r.eqMatch; }).forEach(function (r) { console.log('EQFAIL ' + JSON.stringify(r)); });
rows.filter(function (r) { return r.cardDiff != null && Math.abs(r.cardDiff) >= 0.005 && !r.explained; }).forEach(function (r) { console.log('UNEXPL ' + JSON.stringify(r)); });
