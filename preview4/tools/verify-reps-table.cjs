/* تحقق من صفوف شاشة المناديب (repTable) مقابل المرجع المستقل — من ملف المبيعات. */
const fs = require('fs');
const { makeSandbox } = require('../test/helpers/sandbox.js');
const P = process.env.PAYLOAD || '/downloads/snapshot-chunks-payload-raw-d2c55923.json';
const p = JSON.parse(fs.readFileSync(P, 'utf8'));
const sb = makeSandbox();
const bak = sb.HSX._hydrateBak(JSON.parse(JSON.stringify(p.bak)));
const raw = { meta: bak.meta, customers: bak.customers, items: bak.items, invoices: bak.invoices, openings: bak.openings, ext: bak.ext, suppliers: bak.suppliers || [], employees: bak.employees || [], payments: [] };
sb.HSBI_USE_DATA(sb.HSBI_DATASET.shape(raw, { filename: bak.meta.source }), 'local-file');
['sales', 'pay', 'debts', 'stock'].forEach(function (k) { sb.HSX._srcSet(k, (p.rows && p.rows[k]) || [], []); });
const rows = sb.HSX._repTable();
const REF = {
  'الشيخ رمضان': [7245, 35673953.27, 28240678.95, 7433274.32],
  'محمد سلامة': [48, 287560, 287745, -185],
  'احمد سلامة': [19, 45101, 15425, 29676],
  'اسلام رمضان': [11, 37378, 34485, 2893],
  'احمد حازم': [4, 10780, 11060, -280]
};
const r2 = function (x) { return Math.round((Number(x) || 0) * 100) / 100; };
let bad = 0;
Object.keys(REF).forEach(function (n) {
  const o = rows.filter(function (x) { return String(x.name).trim() === n; })[0];
  if (!o) { console.log('MISSING ' + n); bad++; return; }
  const rem = r2((Number(o.remaining) || 0) - (Number(o.over) || 0));
  const d = [o.invoices - REF[n][0], r2(o.sales - REF[n][1]), r2(o.paid - REF[n][2]), r2(rem - REF[n][3])];
  const ok = d[0] === 0 && Math.abs(d[1]) < 0.005 && Math.abs(d[2]) < 0.005 && Math.abs(d[3]) < 0.005;
  if (!ok) bad++;
  console.log((ok ? 'OK   ' : 'DIFF ') + n + ' · ' + o.invoices + ' · ' + r2(o.sales) + ' · ' + r2(o.paid) + ' · ' + rem + (ok ? '' : ' · ' + JSON.stringify(d)));
});
console.log('ROWS=' + rows.length + ' · ' + (bad ? 'DIFFS=' + bad : 'REPS_TABLE_ALL_MATCH'));
