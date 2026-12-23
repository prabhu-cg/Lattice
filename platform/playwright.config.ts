import { defineConfig } from '@playwright/test';

// Runs against the production build, in the Chrome already installed on the machine.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: 'list',
  timeout: 45_000,
  use: { baseURL: 'http://localhost:5181', channel: 'chrome', trace: 'retain-on-failure' },
  // The second copy is built with a cloud configured, pointing at a stand-in the tests provide.
  webServer: [
    { command: 'npm run build && npx vite preview --port 5181 --strictPort', url: 'http://localhost:5181', reuseExistingServer: false, env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' } },
    { command: 'npx vite build --outDir dist-cloud && npx vite preview --outDir dist-cloud --port 5182 --strictPort --bypass-lock', url: 'http://localhost:5182', reuseExistingServer: false, env: { VITE_SUPABASE_URL: 'https://cloud.test', VITE_SUPABASE_ANON_KEY: 'sb_publishable_test' } },
  ],
});
