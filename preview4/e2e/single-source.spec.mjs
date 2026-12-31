/* v674: مصدر واحد — نفس مصفوفة HSBI_GET_DATA().invoices بتغذّي المناديب والإجماليات. */
import { test, expect } from '@playwright/test';
test('v674: مصدر واحد للبيع', async ({ page }) => {
  await page.goto('/e2e/harness.html');
  await page.waitForFunction(() => !!(window.HSX && window.HSX._repFileAgg && window.HSX._totals), null, { timeout: 60000 });
  const r = await page.evaluate(async () => {
    try { const uid = window.HSX._adminUid ? window.HSX._adminUid() : ''; window.HSXA.user={uid:uid}; window.HSXA.me={status:'approved'}; window.HSXA.ready=true; window.HSXA.guest=false; } catch(e){}
    const g=document.getElementById('hsxAuthGate'); if(g) g.remove();
    const p = await (await fetch('/e2e/fixture.json')).json();
    const bak = window.HSX._hydrateBak(p.bak);
    const raw = { meta: bak.meta, customers: bak.customers, items: bak.items, invoices: bak.invoices, openings: bak.openings, ext: bak.ext, suppliers: bak.suppliers||[], employees: bak.employees||[], payments: [] };
    const D = window.HSBI_DATASET.shape(raw, { filename: bak.meta.source });
    window.HSBI_USE_DATA(D, 'local-file');
    /* مفيش صفوف ملف مبيعات — زي جهاز المراجع */
    const inv = window.HSBI_GET_DATA().invoices || [];
    const saleN = inv.filter(function (v) { return v && String(v.kind || 'sale') === 'sale'; }).length;
    const agg = window.HSX._repFileAgg();
    const t = window.HSX._totals();
    const m = (agg.list || []).filter(o => o.name === 'محمد سلامة')[0] || null;
    return { invN: inv.length, saleN: saleN, all: agg.all, m: m ? { n: m.invoices, s: Math.round(m.sales*100)/100, p: Math.round(m.paid*100)/100 } : null, totals: { sales: t && t.sales, n: t && t.salesN } };
  });
  console.log('SINGLE_SOURCE', JSON.stringify(r));
  /* شاشة المناديب: من صفوف البيع بس (من غير المرتجعات) */
  expect(r.all.invoices).toBe(r.saleN);
  expect(r.m.n).toBe(48);
  expect(r.m.s).toBe(287620.04);
  expect(r.m.p).toBe(287745);
  /* الأرقام العامة: من حساباتي (الباك) — مصدر مستقل، مش صفوف المناديب */
  expect(r.totals.n).not.toBe(r.all.invoices);
});
