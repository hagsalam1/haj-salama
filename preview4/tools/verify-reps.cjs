/* شاشة المناديب مقابل المرجع المستقل (ملف المبيعات 28/12).
   التشغيل: node tools/verify-reps.cjs */
const fs = require('fs');
const { makeSandbox } = require('../test/helpers/sandbox.js');
const P = process.env.PAYLOAD || '/downloads/snapshot-chunks-payload-raw-d2c55923.json';
const p = JSON.parse(fs.readFileSync(P, 'utf8'));
const sb = makeSandbox();
const bak = sb.HSX._hydrateBak(JSON.parse(JSON.stringify(p.bak)));
const raw = { meta: bak.meta, customers: bak.customers, items: bak.items, invoices: bak.invoices, openings: bak.openings, ext: bak.ext, suppliers: bak.suppliers || [], employees: bak.employees || [], payments: [] };
sb.HSBI_USE_DATA(sb.HSBI_DATASET.shape(raw, { filename: bak.meta.source }), 'local-file');
['sales', 'pay', 'debts', 'stock'].forEach(function (k) { sb.HSX._srcSet(k, (p.rows && p.rows[k]) || [], (p.lines && p.lines[k]) || []); });
const agg = sb.HSX._repFileAgg();
const REF = {
  'الشيخ رمضان': { invoices: 7245, sales: 35673953.27, paid: 28240678.95, remaining: 7433274.32 },
  'محمد سلامة': { invoices: 48, sales: 287560.00, paid: 287745.00, remaining: -185.00 },
  'احمد سلامة': { invoices: 19, sales: 45101.00, paid: 15425.00, remaining: 29676.00 },
  'اسلام رمضان': { invoices: 11, sales: 37378.00, paid: 34485.00, remaining: 2893.00 },
  'احمد حازم': { invoices: 4, sales: 10780.00, paid: 11060.00, remaining: -280.00 }
};
const r2 = function (x) { return Math.round((Number(x) || 0) * 100) / 100; };
let bad = 0;
Object.keys(REF).forEach(function (name) {
  const o = agg.list.filter(function (x) { return String(x.name).trim() === name; })[0];
  if (!o) { console.log('MISSING ' + name); bad++; return; }
  /* «متبقي» في المرجع = الباقي بالسالب كمان، والشاشة بتفصل السالب في «دفع زيادة» */
  const rem = r2(o.remaining - (o.over || 0));
  const d = { invoices: o.invoices - REF[name].invoices, sales: r2(o.sales - REF[name].sales), paid: r2(o.paid - REF[name].paid), remaining: r2(rem - REF[name].remaining) };
  const ok = d.invoices === 0 && Math.abs(d.sales) < 0.005 && Math.abs(d.paid) < 0.005 && Math.abs(d.remaining) < 0.005;
  if (!ok) bad++;
  console.log((ok ? 'OK   ' : 'DIFF ') + name + ' · فواتير ' + o.invoices + ' · مبيعات ' + r2(o.sales) + ' · مدفوع ' + r2(o.paid) + ' · متبقي ' + rem + (ok ? '' : ' · فرق ' + JSON.stringify(d)));
});
console.log('--- مرتجعات وصافي كل مندوب:');
agg.list.filter(function (o) { return o.invoices > 0; }).forEach(function (o) {
  console.log('  ' + o.name + ' · مرتجعات ' + r2(o.returns || 0) + ' · صافي ' + r2(o.net || 0));
});
console.log('REPS total invoices=' + agg.all.invoices + ' sales=' + r2(agg.all.sales) + ' paid=' + r2(agg.all.paid) + ' (المرجع 7327 / 36054772.27)');
const emps = (raw.employees || []).map(function (e) { return String(e && e.name || '').trim(); }).filter(Boolean);
const noInv = emps.filter(function (n) { return !agg.list.some(function (o) { return String(o.name).trim() === n; }); });
console.log('موظفين بلا فواتير (' + noInv.length + '): ' + noInv.join(' · '));
console.log(bad === 0 ? 'REPS_ALL_MATCH' : 'REPS_DIFFS=' + bad);
