/** Builds one deployable site in website/dist, with the app under /app/. */
import { execSync } from 'node:child_process';
import { cpSync, rmSync } from 'node:fs';

const base = (process.env.BASE_PATH || '/').replace(/\/+$/, '');
const app = `${base}/app/`;
const run = (workspace, env) => execSync(`npm run build -w ${workspace}`, { stdio: 'inherit', env: { ...process.env, ...env } });

// Same-origin paths, so local .env addresses never reach a production build.
run('website', { PUBLIC_APP_URL: process.env.PUBLIC_APP_URL || app });
run('platform', { BASE_PATH: app, VITE_SITE_URL: process.env.VITE_SITE_URL || `${base}/` });

rmSync('website/dist/app', { recursive: true, force: true });
cpSync('platform/dist', 'website/dist/app', { recursive: true });
console.log(`Built website/dist (app at ${app})`);
