/* v670: بعد رفع ملف مبيعات جديد، أرقام المبيعات على الشاشات لازم تتبع الملف مش الباك. */
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
const FIX = 'e2e/fixture-sales-3012.json';

test('v670: رفع ملف مبيعات بيغيّر رقم المبيعات', async ({ page }) => {
  test.skip(!fs.existsSync(FIX), 'مفيش حمولة 30/12 محلية');
  await page.goto('/e2e/harness.html');
  await page.waitForFunction(() => !!(window.HSX && window.HSX._totals && window.HSX._srcSet), null, { timeout: 60000 });
  const r = await page.evaluate(async () => {
    try { const uid = window.HSX._adminUid ? window.HSX._adminUid() : ''; window.HSXA.user={uid:uid}; window.HSXA.me={status:'approved'}; window.HSXA.ready=true; window.HSXA.guest=false; } catch(e){}
    const g=document.getElementById('hsxAuthGate'); if(g) g.remove();
    const p = await (await fetch('/e2e/fixture.json')).json();
    const bak = window.HSX._hydrateBak(p.bak);
    const raw = { meta: bak.meta, customers: bak.customers, items: bak.items, invoices: bak.invoices, openings: bak.openings, ext: bak.ext, suppliers: bak.suppliers||[], employees: bak.employees||[], payments: [] };
    const D = window.HSBI_DATASET.shape(raw, { filename: bak.meta.source });
    window.HSBI_USE_DATA(D, 'local-file');
    const live = await (await fetch('/e2e/fixture-sales-3012.json')).json();
    window.HSX._srcSet('sales', live, []);
    const t1 = window.HSX._totals();
    /* رفع ملف جديد: 7,281 صف */
    const next = live.slice(0, 7281);
    let sum = 0; next.forEach(function (x) { sum += Number(x.t) || 0; });
    window.HSX._srcSet('sales', next, []);
    const t2 = window.HSX._totals();
    return { before: { sales: t1 && t1.sales, n: t1 && t1.salesN }, after: { sales: t2 && t2.sales, n: t2 && t2.salesN }, expectAfter: Math.round(sum * 100) / 100 };
  });
  console.log('UPLOAD_TOTALS', JSON.stringify(r));
  expect(r.before.n).toBe(7408);
  expect(r.before.sales).toBe(36356737.93);
  expect(r.after.n).toBe(7281);
  expect(r.after.sales).toBe(r.expectAfter);
});
