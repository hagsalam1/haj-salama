/* تفاصيل موردين/عملاء معيّنين على نسخة حقيقية — لتفسير أي فرق بالقرش.
   الاستخدام: node tools/verify-detail.cjs 44 31 679 */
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
const args = process.argv.slice(2);
const sup = sb.HSBI_SUPPLIERS.list();
const rc = sb.HSX._reconNow();
args.forEach(function (code) {
  const s = sup.filter(function (x) { return String(x.code) === String(code); })[0];
  if (s) {
    console.log('SUP ' + code + ' ' + JSON.stringify(s));
    try { console.log('  debug ' + JSON.stringify(sb.HSX._supBalDebug(code))); } catch (e) { console.log('  debug err', e.message); }
    try { const d = sb.HSX._supDocs(code); console.log('  docs count=' + d.count + ' cred=' + d.creditor + ' debt=' + d.debtor + ' bal=' + d.balance); } catch (e) { }
  }
  const m = (rc.matched || []).filter(function (x) { return String(x.code) === String(code); })[0];
  if (m) console.log('CUST ' + code + ' ' + JSON.stringify(m));
  const c = (D.customers || []).filter(function (x) { return String(x.code) === String(code); })[0];
  if (c) {
    const sales = (p.rows.sales || []).filter(function (r) { return String(r.customer || '').trim() === String(c.name || '').trim(); });
    const pays = (p.rows.pay || []).filter(function (r) { return String(r.customer || '').trim() === String(c.name || '').trim(); });
    const sum = function (a, k) { return Math.round(a.reduce(function (t, r) { return t + (Number(r[k]) || 0); }, 0) * 100) / 100; };
    console.log('  custRec ' + JSON.stringify({ code: c.code, name: c.name, balance: c.balance, source: c.balance_source, reason: c.balance_reason, salesRows: sales.length, salesSum: sum(sales, 'total'), payRows: pays.length, paySum: sum(pays, 'amount') }));
  }
});
