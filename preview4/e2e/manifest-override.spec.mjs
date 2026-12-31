/* v669: مانيفست الرفعة فيه تحليل مناديب محسوب من الباك (7,383 · 58). لازم مايكسبش
   على صفوف ملف المبيعات الموجودة على الجهاز. */
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
const FIX = 'e2e/fixture-sales-3012.json';

test('v669: صفوف الملف بتكسب على مانيفست الرفعة', async ({ page }) => {
  test.skip(!fs.existsSync(FIX), 'مفيش حمولة 30/12 محلية');
  await page.goto('/e2e/harness.html');
  await page.waitForFunction(() => !!(window.HSX && window.HSX._setSnapMeta), null, { timeout: 60000 });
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
    /* مانيفست فيه أرقام الباك — زي اللي على اللايف */
    window.HSX._setSnapMeta({
      source: '2026-12-30--06_55.bak', day: '2026-12-30',
      reps: { calcVersion: window.HSX._sumFormulaV, period: { from: '', to: '' },
        all: { invoices: 7383, sales: 36278927.27, paid: 28589393.95, remaining: 3202928.3, over: 0 },
        list: [{ name: 'محمد سلامة', invoices: 58, sales: 332345, paid: 331465, returns: null, net: null }] }
    });
    return { rows: live.length, label: window.HSX._srcLabel() };
  });
  console.log('SETUP669', JSON.stringify(setup));
  await page.evaluate(() => { window.HSX.reps(); });
  await page.waitForTimeout(1800);
  await page.evaluate(() => { window.HSX.reps(); });
  await page.waitForTimeout(1800);
  const r = await page.evaluate(() => {
    const v = document.getElementById('view-reps-x');
    const cards = v.querySelectorAll('[data-rep-index]');
    let m = ''; for (let i=0;i<cards.length;i++){ if (/محمد سلامة/.test(cards[i].innerText)) { m = cards[i].innerText; break; } }
    return { card: m, screen: v.innerText.slice(0, 4000) };
  });
  console.log('SCREEN669', JSON.stringify(r));
  expect(r.card).toContain('48');
  expect(r.card).toContain('287,620');
  expect(r.screen).toContain('7408');
  expect(r.screen).toContain('رفعة 30/12');
});
