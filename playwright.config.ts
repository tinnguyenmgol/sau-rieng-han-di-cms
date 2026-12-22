import { defineConfig } from '@playwright/test';
// E2E_TARGET=node (mặc định): bản Node + SQLite + ổ đĩa. E2E_TARGET=cloudflare: bản Workers + D1 + R2 chạy bằng workerd.
const cf = process.env.E2E_TARGET === 'cloudflare';
const port = cf ? 8098 : 8097;
process.env.E2E_PORT = String(port);
export default defineConfig({
  testDir: 'tests/e2e', workers: 1, fullyParallel: false, timeout: 60_000, retries: 0, expect: { timeout: 15_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: `http://localhost:${port}`, trace: 'retain-on-failure', locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh', launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined } },
  webServer: { command: cf ? 'node tests/e2e/server-cloudflare.mjs' : 'node tests/e2e/server-node.mjs', url: `http://localhost:${port}/robots.txt`, timeout: 90_000, stdout: 'pipe' },
});
