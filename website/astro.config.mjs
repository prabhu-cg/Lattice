import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import { loadEnv } from 'vite';

const env = { ...loadEnv(process.env.NODE_ENV ?? 'production', process.cwd(), ''), ...process.env };
const vercel = env.VERCEL_PROJECT_PRODUCTION_URL && `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
const site = env.PUBLIC_SITE_URL || vercel || 'http://localhost:4321';
const base = env.BASE_PATH || '/';

if (process.argv.includes('build')) {
  if (site.startsWith('http://localhost')) console.warn('[lattice] PUBLIC_SITE_URL is not set: canonical and sitemap URLs point at localhost.');
}

export default defineConfig({
  site,
  base,
  trailingSlash: 'ignore',
  integrations: [react(), sitemap({ filter: (page) => !page.includes('/404') })],
  devToolbar: { enabled: false },
});
