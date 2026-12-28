import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'

// Optional host settings for headless browsers without system codecs or GPU.
if (existsSync('.env.test.local')) process.loadEnvFile('.env.test.local')

const baseURL = process.env.TEST_URL ?? 'http://127.0.0.1:4729'
export default defineConfig({
  testDir: 'tests/browser',
  timeout: 40_000,
  expect: { timeout: 7_000 },
  use: { baseURL, acceptDownloads: true, screenshot: 'only-on-failure', locale: 'ja-JP' },
  workers: 3,
  webServer: process.env.TEST_URL
    ? undefined
    : { command: 'npm run preview -- --host 127.0.0.1 --port 4729 --strictPort', url: baseURL },
  projects: [
    {
      name: 'chromium',
      use: {
        browserName: 'chromium',
        viewport: { width: 1280, height: 840 },
        launchOptions: { args: ['--enable-unsafe-swiftshader'] },
      },
    },
    {
      name: 'phone-webkit',
      use: {
        browserName: 'webkit',
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 2,
        launchOptions: { executablePath: process.env.PLAYWRIGHT_WEBKIT_PATH },
      },
    },
    { name: 'firefox', use: { browserName: 'firefox', viewport: { width: 1040, height: 760 } } },
  ],
})
