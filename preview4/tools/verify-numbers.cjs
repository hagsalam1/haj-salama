/* تدقيق أرقام المنصة على نسخة حقيقية: الموردين والعملاء، من دوال المنصة نفسها.
   الاستخدام: node tools/verify-numbers.cjs [ملف الحمولة] */
const fs = require('fs');
const { makeSandbox } = require('../test/helpers/sandbox.js');
const P = process.argv[2] || '/downloads/snapshot-chunks-payload-raw-d2c55923.json';
const p = JSON.parse(fs.readFileSync(P, 'utf8'));
const sb = makeSandbox();
const bak = sb.HSX._hydrateBak(JSON.parse(JSON.stringify(p.bak)));
const raw = {
  meta: bak.meta, customers: bak.customers, items: bak.items,
  invoices: bak.invoices, openings: bak.openings, ext: bak.ext,
  suppliers: bak.suppliers || [], employees: bak.employees || [], payments: []
};
const D = sb.HSBI_DATASET.shape(raw, { filename: p.bak.meta.source });
sb.HSBI_USE_DATA(D, 'local-file');
['sales', 'pay', 'debts', 'stock'].forEach(function (k) {
  try { sb.HSX._srcSet(k, (p.rows && p.rows[k]) || [], (p.lines && p.lines[k]) || []); } catch (e) { console.log('srcSet fail', k, e.message); }
});
const r2 = function (x) { return Math.round((Number(x) || 0) * 100) / 100; };
const sup = sb.HSBI_SUPPLIERS.list();
const fileSup = (p.bak.ext && p.bak.ext.suppliers) || [];
const fileBy = Object.create(null);
fileSup.forEach(function (s) { fileBy[String(s[0])] = { name: s[1], balance: Number(s[2]) || 0, purchases: Number(s[4]) || 0, paid: Number(s[5]) || 0 }; });
let sOk = 0; const sBad = [];
sup.forEach(function (s) {
  const f = fileBy[String(s.code)];
  const d = f ? r2((Number(s.balance) || 0) - f.balance) : null;
  if (d !== null && Math.abs(d) < 0.005) sOk++; else sBad.push({ code: s.code, name: s.name, platform: s.balance, file: f ? f.balance : null, diff: d });
});
console.log('SUPPLIERS list=' + sup.length + ' fileRows=' + fileSup.length + ' match=' + sOk + '/' + fileSup.length);
sBad.slice(0, 12).forEach(function (b) { console.log('  sup diff', JSON.stringify(b)); });
const sd = sb.HSX._supDiff();
console.log('SUPDIFF differing=' + sd.differing + ' totalDiff=' + sd.totalDiff + ' inFile=' + sd.suppliersInFile);
(sd.list || []).slice(0, 12).forEach(function (x) { console.log('  supdiff', JSON.stringify(x)); });
const rc = sb.HSX._reconNow();
console.log('CUSTOMERS matched=' + rc.matched.length + ' missing=' + rc.missing.length + ' ambiguous=' + (rc.ambiguous || []).length + ' absDiff=' + rc.totals.absDiff);
const zero = rc.matched.filter(function (m) { return Math.abs(m.diff) < 0.005; }).length;
console.log('CUSTOMERS zeroDiff=' + zero + '/' + rc.matched.length);
rc.matched.slice().sort(function (a, b) { return Math.abs(b.diff) - Math.abs(a.diff); }).slice(0, 12).forEach(function (m) { console.log('  cust diff', JSON.stringify({ code: m.code, name: m.name, file: m.fileBalance, computed: m.computed, diff: m.diff, dateDiff: m.dateDiff })); });
console.log('DATA openings=' + ((D.openings||[]).length) + ' customers=' + ((D.customers||[]).length) + ' invoices=' + ((D.invoices||[]).length));
const src = {}; (D.customers||[]).forEach(function (c) { const k = String(c.balance_source||'(none)'); src[k] = (src[k]||0)+1; });
console.log('SOURCES', JSON.stringify(src));
let nullBal = 0; (D.customers||[]).forEach(function (c) { const b = sb.HSX._custBal(c); if (b == null) nullBal++; });
console.log('NULL balances=' + nullBal + '/' + (D.customers||[]).length);
const ct = sb.HSX._custTotalsRaw();
console.log('CUSTTOTALS', JSON.stringify(ct && ct.summary ? ct.summary : { fileMatched: ct && ct.fileMatched, bakOnly: ct && ct.bakOnly, net: ct && ct.net }));
console.log('DEBTS rows=' + ((p.rows && p.rows.debts) || []).length + ' PAY rows=' + ((p.rows && p.rows.pay) || []).length);
