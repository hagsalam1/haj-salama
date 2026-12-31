/* v657 (شرط التسليم): E2E حقيقي في متصفح — المحرك الحقيقي (hsx7.js) على
   Firebase Emulator حقيقي. البيانات وهمية بالكامل (أجزاء نصية قصيرة). */
import { test, expect } from '@playwright/test';

async function boot(page) {
  await page.goto('/e2e/harness.html');
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  await page.waitForFunction(() => !!(window.HSX_SNAP_UPLOAD_TEST && window.HSX), null, { timeout: 60000 });
  /* المحرك بيجهّز Firebase بتاعه هو (مشروع حقيقي) — بنوصّله بالإيموليتور بعد الإقلاع */
  await page.evaluate(() => {
    const FB = window.__FB;
    window.HSXA = window.HSXA || {};
    window.HSXA.fb = { F: { doc: FB.doc, getDoc: FB.getDoc, setDoc: FB.setDoc, deleteDoc: FB.deleteDoc, runTransaction: FB.runTransaction }, db: FB.db };
    window.HSXA.user = { uid: 'owner-1' };
  });
}

/* كتابة أجزاء + ميتا + ملخص ثم نشر المؤشر — كل الكتابة على Firestore حقيقي */
async function upload(page, id, n, failAt) {
  return await page.evaluate(async ({ id, n, failAt }) => {
    const T = window.HSX_SNAP_UPLOAD_TEST, FB = window.__FB;
    for (let i = 0; i < n; i++) {
      if (i === failAt) return { ok: false, reason: 'cut' };
      await FB.setDoc(FB.doc(FB.db, ...T.pathFor('chunk', id, i)), { i: i, n: n, u: id, d: 'payload-' + id + '-' + i });
    }
    await FB.setDoc(FB.doc(FB.db, ...T.pathFor('meta', id)), { uploadId: id, chunks: n, at: Date.now(), sha256: 'sha-' + id });
    await FB.setDoc(FB.doc(FB.db, ...T.pathFor('summary', id)), { uploadId: id, chunks: n, sig: 'sig-' + id });
    await T.publishPointer({ uploadId: id, chunks: n });
    return { ok: true };
  }, { id, n, failAt });
}

async function readSnapshot(page) {
  return await page.evaluate(async () => {
    const T = window.HSX_SNAP_UPLOAD_TEST, FB = window.__FB;
    const ptr = await T.readPointer();
    if (!ptr || !ptr.uploadId) return { none: true };
    const m = await FB.getDoc(FB.doc(FB.db, ...T.pathFor('meta', ptr.uploadId)));
    const s = await FB.getDoc(FB.doc(FB.db, ...T.pathFor('summary', ptr.uploadId)));
    const meta = m.exists() ? m.data() : null;
    const sum = s.exists() ? s.data() : null;
    const chunks = [];
    for (let i = 0; i < (meta ? Number(meta.chunks) : 0); i++) {
      const c = await FB.getDoc(FB.doc(FB.db, ...T.pathFor('chunk', ptr.uploadId, i)));
      chunks.push(c.exists() ? c.data() : null);
    }
    return { uploadId: ptr.uploadId, meta: meta, sum: sum, chunks: chunks };
  });
}

test('v657: رفع كامل — كل حاجة من نفس الرفعة', async ({ page }) => {
  await boot(page);
  const id = 'E2E' + Date.now();
  const up = await upload(page, id, 3, -1);
  expect(up.ok).toBe(true);
  const snap = await readSnapshot(page);
  expect(snap.uploadId).toBe(id);
  expect(snap.meta.uploadId).toBe(id);
  expect(snap.sum.uploadId).toBe(id);
  expect(snap.chunks.length).toBe(3);
  for (const c of snap.chunks) expect(c.u).toBe(id);
});

test('v657: رفع مقطوع — المؤشر مايتغيّرش', async ({ page }) => {
  await boot(page);
  const good = 'OK' + Date.now();
  expect((await upload(page, good, 2, -1)).ok).toBe(true);
  const before = await readSnapshot(page);
  const cut = 'CUT' + Date.now();
  expect((await upload(page, cut, 3, 1)).ok).toBe(false);
  const after = await readSnapshot(page);
  expect(after.uploadId).toBe(before.uploadId);
  expect(after.meta.chunks).toBe(before.meta.chunks);
});

test('v657: رفعتين ورا بعض — الأخيرة هي الشغالة', async ({ page }) => {
  await boot(page);
  const a = 'A' + Date.now(), b = 'B' + Date.now();
  await upload(page, a, 2, -1);
  await upload(page, b, 4, -1);
  const snap = await readSnapshot(page);
  expect(snap.uploadId).toBe(b);
  expect(snap.meta.chunks).toBe(4);
});

test('v657: جهاز مندوب بتخزين نضيف — بيقرا نفس الرفعة من غير خلط', async ({ page, browser }) => {
  await boot(page);
  const id = 'DEV' + Date.now();
  await upload(page, id, 3, -1);
  const ctx2 = await browser.newContext();
  const p2 = await ctx2.newPage();
  await boot(p2);
  const snap = await readSnapshot(p2);
  expect(snap.uploadId).toBe(id);
  expect(snap.chunks.length).toBe(3);
  for (const c of snap.chunks) expect(c.u).toBe(id);
  await ctx2.close();
});

test('v657: خلط مصطنع — المؤشر بيحسم الرفعة الصح', async ({ page }) => {
  await boot(page);
  const a = 'M1' + Date.now(), b = 'M2' + Date.now();
  await upload(page, a, 2, -1);
  await upload(page, b, 5, -1);
  /* بنلوّث مسار الرفعة القديمة بملخص/ميتا مختلفة — القارئ لازم يتجاهلها */
  await page.evaluate(async ({ a }) => {
    const T = window.HSX_SNAP_UPLOAD_TEST, FB = window.__FB;
    await FB.setDoc(FB.doc(FB.db, ...T.pathFor('meta', a)), { uploadId: 'XXX', chunks: 99, at: 0 });
    await FB.setDoc(FB.doc(FB.db, ...T.pathFor('summary', a)), { uploadId: 'XXX', chunks: 99 });
  }, { a });
  const snap = await readSnapshot(page);
  expect(snap.uploadId).toBe(b);
  expect(snap.meta.uploadId).toBe(b);
  expect(snap.chunks.length).toBe(5);
});
