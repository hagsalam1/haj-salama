/* v660 (شرط التسليم): إثبات DOM على الحمولة الحقيقية — الشاشات بتترسم بأرقام،
   مش «بيتحسب…» ولا «غير متاح». */
import { test, expect } from '@playwright/test';

async function bootWithData(page) {
  await page.goto('/e2e/harness.html');
  await page.waitForFunction(() => !!(window.HSX && window.HSX._renderCustomers), null, { timeout: 60000 });
  const info = await page.evaluate(async () => {
    const p = await (await fetch('/e2e/fixture.json')).json();
    const bak = window.HSX._hydrateBak(p.bak);
    const raw = { meta: bak.meta, customers: bak.customers, items: bak.items, invoices: bak.invoices,
      openings: bak.openings, ext: bak.ext, suppliers: bak.suppliers || [], employees: bak.employees || [], payments: [] };
    const D = window.HSBI_DATASET.shape(raw, { filename: bak.meta.source });
    window.HSBI_USE_DATA(D, 'local-file');
    ['sales', 'pay', 'debts', 'stock'].forEach(function (k) { window.HSX._srcSet(k, (p.rows && p.rows[k]) || [], []); });
    return { customers: (D.customers || []).length, invoices: (D.invoices || []).length };
  });
  return info;
}

test('v660: شاشة العملاء بترسم بأرقام — عليهم/لهم/الصافي + تحصيل داخل الفواتير', async ({ page }) => {
  const info = await bootWithData(page);
  const r = await page.evaluate(() => {
    const out = window.HSX._renderCustomers();
    const txt = document.body.innerText;
    return { out: out, txt: txt, len: txt.length };
  });
  console.log('DATA', JSON.stringify(info), 'RENDER', JSON.stringify(r.out), 'TEXT_LEN', r.len);
  expect(r.out).toBe(true);
  const t = r.txt;
  expect(t).toContain('عليهم');
  expect(t).toContain('لهم');
  expect(t).toContain('الصافي');
  expect(t).not.toContain('بيتحسب…');
  /* «تحصيل داخل الفواتير» وسداد نقدي لازم يكونوا بأرقام */
  const m = t.match(/تحصيل داخل الفواتير:\s*([\d,\.]+)/);
  console.log('تحصيل داخل الفواتير =', m ? m[1] : 'MISSING');
  expect(m, 'سطر «تحصيل داخل الفواتير» بأرقام').toBeTruthy();
  await page.screenshot({ path: 'test-results/dom-customers.png', fullPage: true });
});

test('v660: شاشة المخزون بترسم «الصافي» برقم', async ({ page }) => {
  await bootWithData(page);
  const r = await page.evaluate(() => {
    const out = window.HSX._renderStock();
    return { out: out, txt: document.body.innerText };
  });
  console.log('STOCK_RENDER', JSON.stringify(r.out), 'LEN', r.txt.length);
  expect(r.out).toBe(true);
  const m = r.txt.match(/الصافي[\s\S]{0,80}?([\d,]{4,})/);
  console.log('الصافي في المخزون =', m ? m[1] : 'MISSING');
  expect(m, 'رقم «الصافي» في المخزون').toBeTruthy();
  await page.screenshot({ path: 'test-results/dom-stock.png', fullPage: true });
});
