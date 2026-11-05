import { defineConfig } from '@playwright/test';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 40000,
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  outputDir: join(tmpdir(), 'lelekanotes-test-results'),
  use: { baseURL: 'http://127.0.0.1:5191', headless: true, viewport: { width: 1536, height: 1024 }, trace: 'retain-on-failure' },
  webServer: { command: 'node scripts/e2e-server.mjs', url: 'http://127.0.0.1:5191/api/health', reuseExistingServer: false, timeout: 15000 },
});
