/* v665: إثبات DOM على الحمولة الحقيقية — الشاشات بتترسم بأرقام في متصفح حقيقي. */
import { test, expect } from '@playwright/test';

async function boot(page) {
  await page.goto('/e2e/harness.html');
  await page.waitForFunction(() => !!(window.HSX && window.HSX._renderCustomers), null, { timeout: 60000 });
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
    return { customers: (D.customers || []).length, invoices: (D.invoices || []).length };
  });
}

test('v665: شاشة العملاء — أرقام حقيقية مش «بيتحسب…»', async ({ page }) => {
  const info = await boot(page);
  const r = await page.evaluate(async () => {
    /* الرسم الأول بيطلع «—» لحد ما فهرس الحسابات يسخن — بنستنى ونعيد الرسم زي
       ما بيحصل على الجهاز بالظبط. */
    window.HSX._renderCustomers();
    await new Promise(function (r2) { setTimeout(r2, 1500); });
    window.HSX._renderCustomers();
    const t = document.body.innerText;
    const grab = (re) => { const m = t.match(re); return m ? m[1] : null; };
    return {
      len: t.length,
      tahsil: grab(/تحصيل داخل الفواتير:\s*([\d,\.]+)/),
      cash: grab(/سداد نقدي:\s*([\d,\.]+)/),
      ali: grab(/عليهم\s*([\d,\.]+)/),
      lahum: grab(/لهم\s*([\d,\.]+)/),
      safi: grab(/الصافي بعد خصم اللي ليهم\s*([\d,\.]+)/),
      total: grab(/إجمالي مديونات العملاء\s*([\d,\.]+)/),
      hasPending: t.indexOf('بيتحسب') >= 0
    };
  });
  console.log('CUSTOMERS', JSON.stringify(info), JSON.stringify(r));
  expect(r.len).toBeGreaterThan(1000);
  expect(r.tahsil, 'تحصيل داخل الفواتير برقم').toBeTruthy();
  expect(r.cash, 'سداد نقدي برقم').toBeTruthy();
  expect(r.ali, 'عليهم').toBeTruthy();
  expect(r.lahum, 'لهم').toBeTruthy();
  expect(r.safi, 'الصافي بعد خصم اللي ليهم').toBeTruthy();
  expect(r.total, 'إجمالي مديونات العملاء').toBeTruthy();
  expect(r.hasPending, 'مفيش «بيتحسب…» على الشاشة').toBe(false);
  await page.screenshot({ path: 'test-results/dom-customers.png', fullPage: true });
});

test('v665: شاشة المخزون — «الصافي» برقم', async ({ page }) => {
  await boot(page);
  const r = await page.evaluate(() => {
    window.HSX._renderStock();
    const t = document.body.innerText;
    const m = t.match(/الصافي[^\d]{0,40}([\d,]{5,})/);
    return { len: t.length, safi: m ? m[1] : null, sample: t.slice(0, 120) };
  });
  console.log('STOCK', JSON.stringify(r));
  expect(r.safi, 'الصافي في المخزون برقم').toBeTruthy();
  await page.screenshot({ path: 'test-results/dom-stock.png', fullPage: true });
});

test('v665: كارت المندوب بيفتح شاشة يومياته بالمرجع', async ({ page }) => {
  await boot(page);
  const r = await page.evaluate(() => {
    const out = window.HSX._openRepDetail('محمد سلامة', '2026-01-01', '2026-12-31');
    const body = document.getElementById('drawerBody');
    const dr = document.getElementById('drawer');
    return { out: out, len: body ? body.innerHTML.length : 0, h: dr ? dr.offsetHeight : 0, txt: body ? body.innerText.slice(0, 200) : '' };
  });
  console.log('REP_SCREEN', JSON.stringify(r).slice(0, 400));
  expect(r.out).toBe(true);
  expect(r.len).toBeGreaterThan(1000);
  expect(r.h).toBeGreaterThan(0);
  expect(r.txt).toContain('فاتورة');
  expect(r.txt).toContain('يوم بيوم');
  await page.screenshot({ path: 'test-results/dom-rep.png', fullPage: true });
});

test('v665: صف الفاتورة بيفتح درج فيه محتوى (مش 0x0)', async ({ page }) => {
  await boot(page);
  const r = await page.evaluate(async () => {
    window.HSX._renderCustomers();
    await new Promise(function (x) { setTimeout(x, 800); });
    /* شاشة المبيعات فيها صفوف الفواتير القابلة للضغط */
    try { window.HSX._ledger('sales'); } catch (e) { return { err: 'ledger: ' + String(e && e.message) }; }
    await new Promise(function (x) { setTimeout(x, 600); });
    const rows = Array.prototype.slice.call(document.querySelectorAll('[data-inv], .hsx-inv-row, tr[data-no], button[data-invoice]'));
    const before = rows.length;
    if (!rows.length) return { err: 'مفيش صفوف فواتير في الشاشة', rows: 0 };
    rows[0].click();
    await new Promise(function (x) { setTimeout(x, 800); });
    const ov = document.getElementById('hsxInvOv');
    const d = (ov && ov.offsetHeight > 0) ? ov : document.getElementById('drawer');
    return { rows: before, drawer: !!d, h: d ? d.offsetHeight : 0, text: d ? d.innerText.slice(0, 160) : '' };
  });
  console.log('INVOICE_DRAWER', JSON.stringify(r));
  expect(r.rows, 'صفوف موجودة').toBeGreaterThan(0);
  expect(r.h, 'ارتفاع الدرج').toBeGreaterThan(0);
});

