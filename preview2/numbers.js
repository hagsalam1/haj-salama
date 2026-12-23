/* بوابة ما قبل النشر: تحمّل نسخة preview2 محليًا، تحقن بيانات معروفة، وتتحقق من
   الأرقام المتفق عليها. أي رقم يتغيّر = فشل، ومفيش نشر. */
const http = require('http');
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');

const ROOT = __dirname;
const PORT = 8099;
const SNAP = process.env.SNAP || '/downloads/hs-test-snapshot.json';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };

function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, rq) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      let f = path.join(ROOT, u === '/' ? 'index.html' : u);
      if (!f.startsWith(ROOT)) { rq.writeHead(403); return rq.end(); }
      fs.readFile(f, (e, b) => {
        if (e) { rq.writeHead(404); return rq.end('nf'); }
        rq.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
        rq.end(b);
      });
    });
    srv.listen(PORT, () => res(srv));
  });
}

(async () => {
  const srv = await serve();
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
  await page.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'networkidle2', timeout: 60000 });
  const snap = JSON.parse(fs.readFileSync(SNAP, 'utf8'));
  await page.evaluate((data) => {
    const D = (window.HSBI_DATASET && window.HSBI_DATASET.shape) ? window.HSBI_DATASET.shape(data, { filename: 'numbers.js' }) : data;
    window.HSBI_USE_DATA(D, 'local-file');
  }, snap);
  await new Promise(r => setTimeout(r, 1500));
  const out = await page.evaluate(() => {
    const D = window.HSBI_GET_DATA && window.HSBI_GET_DATA();
    if (!D) return { error: 'no data' };
    const ACC = window.HSBI_ACCOUNTS, CUS = window.HSBI_CUSTOMERS, SUP = window.HSBI_SUPPLIERS;
    try { if (window.HSBI_CUSTOMERS && HSBI_CUSTOMERS.list) HSBI_CUSTOMERS.list(); } catch (e) {}
    const bal = (code) => { try { return ACC.account(D, code).closing; } catch (e) { return 'ERR:' + e.message; } };
    const st = (code) => { try { const r = ACC.statement(D, code); return r && r.valid ? r.closing : 'invalid'; } catch (e) { return 'ERR:' + e.message; } };
    const sup = (code, name) => { try { const rows = SUP.statement(code, name); const l = rows[rows.length - 1]; return l ? l.balance : null; } catch (e) { return 'ERR'; } };
    const inv = D.invoices.filter(v => String(v.number) === '19134')[0] || null;
    const inv2 = D.invoices.filter(v => String(v.number) === '19384')[0] || null;
    const linesOf = (n) => {
      const inv = D.invoices.filter(v => String(v.number) === n)[0];
      if (inv && Array.isArray(inv.lines) && inv.lines.length) return inv.lines;
      const e = (D.ext && D.ext.invoice_lines) || {};
      return [].concat(e.sale || [], e.buy || [], e.returns || []).filter(r => String(r.number || r.num) === n);
    };
    const sum = (n) => linesOf(n).reduce((a, r) => a + (Number(r.qty) * Number(r.price) || 0), 0);
    return {
      c444: bal('444'), s444: st('444'),
      c80: bal('80'), c8: bal('8'),
      net: (D.customers || []).reduce((a, c) => a + (Number(c.balance_current != null ? c.balance_current : c.balance) || 0), 0),
      mismatches: (function () {
        const out = [];
        (D.customers || []).forEach(function (c) {
          let a = null;
          try { a = ACC.account(D, String(c.code)).closing; } catch (e) { a = 'ERR'; }
          const b = c.balance_current;
          if (a != null && b != null && Math.abs(Number(a) - Number(b)) > 0.005) out.push({ code: String(c.code), name: c.name, acct: a, cur: b, diff: Math.round((Number(b) - Number(a)) * 100) / 100 });
        });
        return { count: out.length, sum: Math.round(out.reduce((t, x) => t + x.diff, 0) * 100) / 100, sample: out.slice(0, 8) };
      })(),
      supCount: (function () { try { return (SUP.list() || []).length; } catch (e) { return 'ERR'; } })(),
      supSum: (function () { try { return Math.round((SUP.list() || []).reduce((a, x) => a + (Number(x.balance) || 0), 0) * 100) / 100; } catch (e) { return 'ERR'; } })(),
      supDiag: (function () {
        try {
          const L = SUP.list() || [];
          const pos = L.filter(x => Number(x.balance) > 0.005);
          const neg = L.filter(x => Number(x.balance) < -0.005);
          const rd = (v) => Math.round(v * 100) / 100;
          return {
            count: L.length,
            duePositive: rd(pos.reduce((a, x) => a + Number(x.balance), 0)),
            positiveCount: pos.length,
            dueUs: rd(-neg.reduce((a, x) => a + Number(x.balance), 0)),
            negativeCount: neg.length,
            net: rd(L.reduce((a, x) => a + Number(x.balance), 0)),
            invoiceOnly: (L.invoiceOnly || []).map(x => ({ code: x.code, name: x.name, balance: x.balance })),
            tableCount: ((D.ext && Array.isArray(D.ext.suppliers)) ? D.ext.suppliers.length : 'no-table'),
            notInTable: (function () {
              const t = new Set(((D.ext && D.ext.suppliers) || []).map(s => String(s.code == null ? '' : s.code).trim()));
              return L.filter(x => !t.has(String(x.code).trim())).map(x => ({ code: x.code, name: x.name, balance: x.balance, sources: Object.keys(x.sources || {}) }));
            })(),
            tableCodesMissing: (function () {
              const have = new Set(L.map(x => String(x.code).trim()));
              return ((D.ext && D.ext.suppliers) || []).filter(s => !have.has(String(s.code == null ? '' : s.code).trim())).map(s => ({ code: s.code, name: s.name }));
            })()
          };
        } catch (e) { return 'ERR:' + e.message; }
      })(),
      payDiag: (function () {
        const sum = (a) => Math.round((a || []).reduce((t, p) => t + (Number(p && p.amount) || 0), 0) * 100) / 100;
        return {
          source: (D.sourcePayments || []).length, sourceSum: sum(D.sourcePayments),
          all: (D.allPayments || []).length, allSum: sum(D.allPayments),
          invalidDate: (D.invalidDatePayments || []).length, invalidSum: sum(D.invalidDatePayments),
          future: (D.futurePayments || []).length, futureSum: sum(D.futurePayments),
          pay: (D.payments || []).length, paySum: sum(D.payments)
        };
      })(),
      salesTotal: (function () { try { return Math.round((D.invoices || []).filter(v => v.kind === 'sale').reduce((a, v) => a + (Number(v.total) || 0), 0) * 100) / 100; } catch (e) { return 'ERR'; } })(),
      receipts: (function () { try { return (D.allPayments || D.payments || []).reduce((a, p) => a + (Number(p && p.amount) || 0), 0); } catch (e) { return 'ERR'; } })(),
      list444: (function () { const c = (D.customers || []).filter(x => String(x.code) === '444')[0]; return c ? { raw: c.balance, cur: c.balance_current } : null; })(),
      list80: (function () { const c = (D.customers || []).filter(x => String(x.code) === '80')[0]; return c ? { raw: c.balance, cur: c.balance_current } : null; })(),
      maloki: sup('32', 'ملوكي'),
      inv2610: (function () { const rows = SUP.statement('32', 'ملوكي') || []; const r = rows.filter(x => String(x.number) === '2610')[0]; return r ? { credit: r.credit, debit: r.debit } : null; })(),
      l19134: Math.round(sum('19134') * 100) / 100,
      l19167: Math.round(sum('19167') * 100) / 100,
      n19384: inv2 ? (inv2.notes || '') : null,
      coverage: (D.meta && D.meta.line_coverage) || null,
      has19134: !!inv,
      notes: (function () {
        try {
          const st = ACC.statement(D, '444');
          const rows = (st && st.rows) || [];
          const withNote = rows.filter(r => String(r.note || '').trim()).length;
          const allNotes = (D.invoices || []).filter(v => String(v.notes || '').trim()).length;
          return { st444rows: rows.length, st444notes: withNote, allInvoicesWithNote: allNotes, stats: (D.meta && D.meta.invoice_notes) || null };
        } catch (e) { return 'ERR:' + e.message; }
      })(),
      cost: (function () {
        try {
          const r = window.HSBI_NET_PROFIT.calc();
          return { net: r.net, cost: r.cost, gross: r.gross, cov: r.cov, incomplete: r.incomplete, lines: r.lines, undatedQty: r.undatedQty };
        } catch (e) { return 'ERR:' + e.message; }
      })(),
      diag: { hasExt: !!(D.ext), extKeys: D.ext ? Object.keys(D.ext).join(',') : '', ilSale: (D.ext && D.ext.invoice_lines && (D.ext.invoice_lines.sale || []).length) || 0, supTable: (D.ext && Array.isArray(D.ext.suppliers)) ? D.ext.suppliers.length : -1, rawExt: !!(window.HSBI_LAST_RAW && window.HSBI_LAST_RAW.ext) },
      items: (function () {
        try {
          const r = window.HSBI_ITEMS.analyze({ staleDays: 180 });
          return {
            lines: r.lines, items: r.items, sold: r.soldCount, neverSold: r.neverSold, notInCatalog: r.notInCatalog,
            salesValue: r.salesValue, cost: r.cost, profit: r.profit, margin: r.margin,
            topQty: r.topQty.slice(0, 3).map(x => [x.code, x.name, x.qty, x.unit]),
            topValue: r.topValue.slice(0, 3).map(x => [x.code, x.value]),
            topProfit: r.topProfit.slice(0, 3).map(x => [x.code, x.profit]),
            losers: r.losers.slice(0, 3).map(x => [x.code, x.profit]),
            stagnant: r.stagnantCount, zero: r.zeroStock.length, zeroSold: r.zeroSoldBefore.length,
            negative: r.negative.length, profitSum: r.profitSum, balOk: r.balOk,
            stale90: window.HSBI_ITEMS.analyze({ staleDays: 90 }).stagnantCount,
            stale365: window.HSBI_ITEMS.analyze({ staleDays: 365 }).stagnantCount
          };
        } catch (e) { return 'ERR:' + e.message; }
      })(),
      supCard: { duePositive: null, net: null }
    };
  });
  console.log(JSON.stringify({ out, errs: errs.slice(0, 6) }, null, 1));
  await browser.close();
  srv.close();
})();
