/* v666: تحليل المناديب لازم يقرا من ملف المبيعات حتى لو مفيش بصمة ملف في srcState.
   كان بيرجع للباك (7,383 فاتورة) وكروته ملهاش data-rep-index. */
import { test, expect } from '@playwright/test';

async function boot(page) {
  await page.goto('/e2e/harness.html');
  await page.waitForFunction(() => !!(window.HSX && window.HSX.reps), null, { timeout: 60000 });
  return await page.evaluate(async () => {
    try {
      const uid = window.HSX._adminUid ? window.HSX._adminUid() : '';
      window.HSXA.user = { uid: uid }; window.HSXA.me = { status: 'approved' };
      window.HSXA.ready = true; window.HSXA.guest = false;
    } catch (e) {}
    const g = document.getElementById('hsxAuthGate'); if (g) g.remove();
    const p = await (await fetch('/e2e/fixture.json')).json();
    const bak = window.HSX._hydrateBak(p.bak);
    const raw = { meta: bak.meta, customers: bak.customers, items: bak.items, invoices: bak.invoices,
      openings: bak.openings, ext: bak.ext, suppliers: bak.suppliers || [], employees: bak.employees || [], payments: [] };
    const D = window.HSBI_DATASET.shape(raw, { filename: bak.meta.source });
    window.HSBI_USE_DATA(D, 'local-file');
    ['sales', 'pay', 'debts', 'stock'].forEach(function (k) { window.HSX._srcSet(k, (p.rows && p.rows[k]) || [], []); });
    return { state: window.HSX._srcStateLive ? window.HSX._srcStateLive().sales : null };
  });
}

test('v666: شاشة المناديب من ملف المبيعات — 48 فاتورة لمحمد سلامة', async ({ page }) => {
  const info = await boot(page);
  const r = await page.evaluate(async () => {
    window.HSX.reps();
    await new Promise(function (r2) { setTimeout(r2, 1200); });
    window.HSX.reps();
    const v = document.getElementById('view-reps-x');
    const txt = v ? v.innerText : '';
    const cards = v ? v.querySelectorAll('[data-rep-index]').length : 0;
    const idx = Array.prototype.findIndex.call(v ? v.querySelectorAll('[data-rep-index]') : [], function (c) {
      return /محمد سلامة/.test(c.innerText);
    });
    let cardTxt = '';
    if (idx >= 0) { v.querySelectorAll('[data-rep-index]')[idx].click();  const d = document.getElementById('drawer'); cardTxt = d ? d.innerText.slice(0, 260) : ''; }
    console.log('REPS_TXT', txt.replace(/\n+/g,' | ').slice(0,1200));
    return { len: txt.length, cards: cards, hasReps: /تحليل المناديب/.test(txt), repCard: cardTxt,
      invoices: (txt.match(/7,3\d\d/g) || []).slice(0, 6), mSalama: (txt.match(/محمد سلامة[\s\S]{0,80}/) || [''])[0] };
  });
  console.log('REP_SOURCE', JSON.stringify(r));
  expect(r.hasReps).toBe(true);
  expect(r.cards).toBeGreaterThan(0);
  expect(r.mSalama).toContain('48');
  expect(r.repCard).toContain('48 فاتورة');
});
