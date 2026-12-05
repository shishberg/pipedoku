import { defineConfig, devices } from '@playwright/test';
import { E2E_MODE } from './e2e/helpers';

const PORT = 4791;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: `http://localhost:${PORT}`, ...devices['Desktop Chrome'] },
  projects: [{ name: 'chromium' }],
  webServer: {
    command: `pnpm exec vite --port ${PORT} --strictPort --mode ${E2E_MODE}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
  },
});
