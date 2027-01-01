/* v657: E2E حقيقي — المنصة بتشتغل في متصفح حقيقي على Firebase Emulator ببيانات وهمية. */
import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './e2e',
  timeout: 120000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:8321', headless: true }
});
