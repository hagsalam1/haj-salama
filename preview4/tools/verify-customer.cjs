/* رصيد عميل بالاسم على نسخة حقيقية: الكود · الاسم · الرصيد · الأوراق المكوّنة له. */
const fs = require('fs');
const { makeSandbox } = require('../test/helpers/sandbox.js');
const P = process.env.PAYLOAD || '/downloads/snapshot-chunks-payload-raw-d2c55923.json';
const p = JSON.parse(fs.readFileSync(P, 'utf8'));
const sb = makeSandbox();
const bak = sb.HSX._hydrateBak(JSON.parse(JSON.stringify(p.bak)));
const raw = { meta: bak.meta, customers: bak.customers, items: bak.items, invoices: bak.invoices, openings: bak.openings, ext: bak.ext, suppliers: bak.suppliers || [], employees: bak.employees || [], payments: [] };
const D = sb.HSBI_DATASET.shape(raw, { filename: bak.meta.source });
sb.HSBI_USE_DATA(D, 'local-file');
['sales', 'pay', 'debts', 'stock'].forEach(function (k) { sb.HSX._srcSet(k, (p.rows && p.rows[k]) || [], (p.lines && p.lines[k]) || []); });
const q = process.argv.slice(2).join(' ') || 'خوامديه';
const norm = function (s) { return String(s || '').replace(/[\u064B-\u065F]/g, '').replace(/[إأآا]/g, 'ا').replace(/[ىي]/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim(); };
const hit = (D.customers || []).filter(function (c) { return norm(c.name).indexOf(norm(q)) >= 0; });
hit.forEach(function (c) {
  const bal = sb.HSX._custBal(c);
  const sales = (p.rows.sales || []).filter(function (r) { return norm(r.customer) === norm(c.name); });
  const pays = (p.rows.pay || []).filter(function (r) { return norm(r.customer) === norm(c.name); });
  const debts = (p.rows.debts || []).filter(function (r) { return norm(r.customer) === norm(c.name); });
  const sum = function (a, k) { return Math.round(a.reduce(function (t, r) { return t + (Number(r[k]) || 0); }, 0) * 100) / 100; };
  const op = (D.openings || []).filter(function (o) { return String(o.customer_code) === String(c.code); }).reduce(function (t, o) { return t + (Number(o.amount) || 0); }, 0);
  console.log(JSON.stringify({
    code: c.code, name: c.name, balance: bal, source: c.balance_source,
    opening: Math.round(op * 100) / 100,
    salesRows: sales.length, salesSum: sum(sales, 'total'),
    payRows: pays.length, paySum: sum(pays, 'amount'),
    debtRow: debts.length ? debts[0].balance : null,
    computed: Math.round((op + sum(sales, 'total') - sum(pays, 'amount')) * 100) / 100
  }, null, 0));
});
if (!hit.length) console.log('مفيش عميل مطابق لـ: ' + q);
