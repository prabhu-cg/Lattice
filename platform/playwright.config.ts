import { defineConfig } from '@playwright/test';

// Runs against the production build, in the Chrome already installed on the machine.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: 'list',
  timeout: 45_000,
  use: { baseURL: 'http://localhost:5181', channel: 'chrome', trace: 'retain-on-failure' },
  webServer: { command: 'npm run build && npx vite preview --port 5181 --strictPort', url: 'http://localhost:5181', reuseExistingServer: false },
});
