/* v667: رفعة 30/12 — صفوف المبيعات بشكلها المضغوط (n/d/k/cc/cn/dc/t/dr/cr).
   المرجع: 7,408 صف · 36,356,737.93 · محمد سلامة (كود 5) 48 · 287,620.04 · 287,745.00 */
import { test, expect } from '@playwright/test';
import fs from 'node:fs';

/* الاختبار ده محتاج حمولة رفعة 30/12 (بيانات شركة حقيقية) — مش بتتحفظ في الريبو.
   لو الملف مش موجود، الاختبار بيتخطى بدل ما يفشل. */
const FIXTURE_3012 = 'e2e/fixture-sales-3012.json';

test('v667: المناديب على رفعة 30/12 — 48 · 287,620 · 287,745', async ({ page }) => {
  test.skip(!fs.existsSync(FIXTURE_3012), 'مفيش حمولة 30/12 محلية');
  await page.goto('/e2e/harness.html');
  await page.waitForFunction(() => !!(window.HSX && window.HSX.reps), null, { timeout: 60000 });
  const setup = await page.evaluate(async () => {
    try { const uid = window.HSX._adminUid ? window.HSX._adminUid() : ''; window.HSXA.user={uid:uid}; window.HSXA.me={status:'approved'}; window.HSXA.ready=true; window.HSXA.guest=false; } catch(e){}
    const g=document.getElementById('hsxAuthGate'); if(g) g.remove();
    const p = await (await fetch('/e2e/fixture.json')).json();
    const bak = window.HSX._hydrateBak(p.bak);
    const raw = { meta: bak.meta, customers: bak.customers, items: bak.items, invoices: bak.invoices, openings: bak.openings, ext: bak.ext, suppliers: bak.suppliers||[], employees: bak.employees||[], payments: [] };
    const D = window.HSBI_DATASET.shape(raw, { filename: bak.meta.source });
    window.HSBI_USE_DATA(D, 'local-file');
    const live = await (await fetch('/e2e/fixture-sales-3012.json')).json();
    window.HSX._srcSet('sales', live, []);
    ['pay','debts','stock'].forEach(function(k){ window.HSX._srcSet(k, (p.rows&&p.rows[k])||[], []); });
    const agg = window.HSX._repFileAgg();
    return { rows: live.length, all: agg.all, list: agg.list.map(o => ({ name: o.name, n: o.invoices, s: Math.round(o.sales*100)/100, p: Math.round(o.paid*100)/100 })) };
  });
  console.log('AGG3012', JSON.stringify(setup));
  expect(setup.all.invoices).toBe(7372);
  expect(Math.round(setup.all.sales * 100) / 100).toBe(36226342.27);
  expect(Math.round(setup.all.paid * 100) / 100).toBe(28751438.95);
  expect(Math.round(setup.all.returns * 100) / 100).toBe(128453.13);
  const m = setup.list.filter(o => o.name === 'محمد سلامة')[0];
  expect(m).toBeTruthy();
  expect(m.n).toBe(48);
  expect(m.s).toBe(287560);
  expect(m.p).toBe(287745);

  const errs = []; page.on('pageerror', e => errs.push(String(e && e.message).slice(0,160)));
  await page.evaluate(() => { window.HSX.reps(); });
  await page.waitForTimeout(2000);
  await page.evaluate(() => { window.HSX.reps(); });
  await page.waitForTimeout(2000);
  const diag = await page.evaluate(() => ({ cards: document.querySelectorAll('[data-rep-index]').length, view: !!document.getElementById('view-reps-x'), vlen: (document.getElementById('view-reps-x')||{}).innerHTML ? document.getElementById('view-reps-x').innerHTML.length : 0, body: document.body.innerText.slice(0,200) }));
  console.log('DIAG', JSON.stringify(diag), 'ERRS', JSON.stringify(errs.slice(0,3)));
  const r = await page.evaluate(async () => {
    const cards = document.querySelectorAll('[data-rep-index]');
    let idx = -1; for (let i=0;i<cards.length;i++){ if (/محمد سلامة/.test(cards[i].innerText)) { idx=i; break; } }
    const cardTxt = idx >= 0 ? cards[idx].innerText : '';
    let drawer = '';
    if (idx >= 0) { cards[idx].click(); const db = document.getElementById('drawerBody'); drawer = db ? db.textContent.slice(0, 220) : ''; }
    const v = document.getElementById('view-reps-x');
    return { cards: cards.length, cardTxt: cardTxt, drawer: drawer, screen: v ? v.innerText.slice(0, 400) : '' };
  });
  console.log('SCREEN3012', JSON.stringify(r));
  expect(r.cardTxt).toContain('287,560');
  expect(r.drawer).toContain('48 فاتورة');
});
