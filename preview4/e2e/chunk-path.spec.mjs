/* v679: مسار الأجزاء — الرفع والتنزيل لازم يقروا نفس المكان.
   العيب اللي كان بيحصل: الرفع يكتب company/up_<id>/chunks/<i> والتنزيل يقرا
   company/snapshot/chunks/u<id>_<i>، فكل جهاز تاني يفشل بـ«جزء ناقص». */
import { test, expect } from '@playwright/test';

test('v679: قارئ الأجزاء بيقرا نفس مسار الرفع (ومعه fallback للقديم)', async ({ page }) => {
  await page.goto('/e2e/harness.html');
  await page.waitForFunction(() => !!(window.HSX && window.HSX._chunkRefs && window.HSX._chunkWriteRef), null, { timeout: 60000 });
  const r = await page.evaluate(() => {
    const id = 'abc123';
    const refs = window.HSX._chunkRefs(id, 3);
    const write = window.HSX._chunkWriteRef(id, 3);
    return { refs: refs, write: write };
  });
  console.log('CHUNK_REFS', JSON.stringify(r));
  expect(r.write).toContain('up_' + 'abc123');
  expect(r.refs.length).toBe(2);
  expect(r.refs[0]).toBe(r.write);
  expect(r.refs[1]).toContain('snapshot/chunks');
});
