// 端到端用例（编码计划 §6.5）：对着 AIDH_SERVICE_WEB_URL 运行；缺少变量时立即失败并只说明变量名。
import os from 'node:os';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const REQUIRED = ['AIDH_SERVICE_WEB_URL', 'AIDH_SECRET_E2E_ORGANIZER_USERNAME', 'AIDH_SECRET_E2E_ORGANIZER_PASSWORD', 'AIDH_SECRET_TEST_HOOKS_TOKEN'];
const missing = REQUIRED.filter((n) => !process.env[n]);
if (missing.length) {
  throw new Error('端到端用例缺少环境变量：' + missing.join('、'));
}

const outDir = path.join(process.env.TMPDIR || os.tmpdir(), 'bookclub-e2e');

export default defineConfig({
  testDir: '.',
  testMatch: /.*\.spec\.mjs$/,
  globalSetup: './global-setup.mjs',
  workers: 1,
  retries: 0,
  reporter: 'line',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  outputDir: outDir,
  use: {
    baseURL: process.env.AIDH_SERVICE_WEB_URL.replace(/\/$/, ''),
    locale: 'zh-CN',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    ...devices['Desktop Chrome'],
    viewport: { width: 1366, height: 900 },
  },
});
