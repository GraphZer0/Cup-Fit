import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './e2e', timeout: 120000, globalTimeout: 900000, maxFailures: 0, expect: { timeout: 10000 }, workers: 2, retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { reducedMotion: 'reduce', baseURL: 'http://127.0.0.1:4173', trace: 'retain-on-failure', screenshot: 'only-on-failure', launchOptions: { args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] } },
  projects: [
    { name: 'desktop', use: { browserName: 'chromium', viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1 } },
    { name: 'mobile', use: { browserName: 'chromium', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } },
  ],
  webServer: { command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort', url: 'http://127.0.0.1:4173/Cup-Fit/', reuseExistingServer: !process.env.CI, timeout: 30000, stdout: 'pipe', stderr: 'pipe' },
});
