import { expect, test as base, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { strFromU8, unzipSync } from 'fflate';

const test = base.extend<{ errors: string[] }>({
  errors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errors.push(m.text()));
      page.on('pageerror', (e) => errors.push(e.message));
      await use(errors);
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

const shots = process.env.SHOTS;
const shot = async (page: Page, name: string) => shots && page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const project = (page: Page, section: string) => page.getByRole('navigation', { name: 'Project' }).getByRole('link', { name: section, exact: true }).click();

async function demo(page: Page) {
  await page.goto('/?example');
  await expect(page.getByRole('heading', { name: 'Components', level: 1 })).toBeVisible();
}

async function publishFirst(page: Page) {
  await demo(page);
  await project(page, 'Publish');
  await page.getByRole('button', { name: 'Create registry' }).click();
  await page.getByRole('button', { name: /^Publish \d/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText(/^Published \d/)).toBeVisible();
}

test('publish, change, publish a breaking version, compare and deprecate', async ({ page }) => {
  await publishFirst(page);
  await expect(page.getByText('Nothing has changed since the last release.')).toBeVisible();

  // A new CSS prefix renames every variable, so it has to be a major release.
  await project(page, 'Settings');
  await page.getByLabel(/CSS.*prefix/i).fill('next');
  await page.getByLabel(/CSS.*prefix/i).press('Enter');
  await project(page, 'Publish');
  await expect(page.getByText('Breaking release.')).toBeVisible();
  await page.getByLabel('Version', { exact: true }).fill('1.0.1');
  await expect(page.getByText(/These changes need 2\.0\.0/)).toBeVisible();
  await expect(page.getByRole('button', { name: /^Publish/ })).toBeDisabled();
  await page.getByLabel('Version', { exact: true }).fill('2.0.0');
  await page.getByLabel('Migration notes').fill('Rename your CSS variables.');
  await shot(page, 'publish');
  await page.getByRole('button', { name: 'Publish 2.0.0' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Publish' }).click();
  await page.getByRole('link', { name: 'Open the registry' }).click();

  await page.getByLabel('Search').fill('butt');
  await expect(page.getByRole('button', { name: 'Deprecate Button' })).toBeVisible();
  await page.getByLabel('Search').fill('');
  await page.getByRole('button', { name: 'Deprecate Badge' }).click();
  await page.getByRole('dialog').getByLabel('Reason').fill('Use a chip instead.');
  await page.getByRole('dialog').getByRole('button', { name: 'Deprecate' }).click();
  await expect(page.getByText('Deprecated: Use a chip instead.')).toBeVisible();
  await shot(page, 'registry-components');

  await page.getByRole('tab', { name: 'Releases' }).click();
  await expect(page.getByText('Rename your CSS variables.')).toBeVisible();
  await shot(page, 'registry-releases');
  await page.getByRole('tab', { name: 'Compare' }).click();
  await expect(page.getByText(/CSS prefix changed/)).toBeVisible();

  await page.getByRole('tab', { name: 'Download' }).click();
  await shot(page, 'registry-download');
  const waiting = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download Complete design system' }).click();
  const zip = unzipSync(readFileSync(await (await waiting).path()));
  const manifest = JSON.parse(strFromU8(zip['lattice-manifest.json']!));
  expect(manifest.version).toBe('2.0.0');
  expect(manifest.files.length).toBe(Object.keys(zip).length - 1);

  // Releases and notices survive a reload, and the registry file opens again.
  await page.reload();
  await expect(page.getByText('Deprecated: Use a chip instead.')).toBeVisible();
  await page.setViewportSize({ width: 375, height: 800 });
  await noOverflow(page);
  await shot(page, 'registry-phone');
  await page.getByRole('button', { name: 'Dark theme' }).click();
  await shot(page, 'registry-phone-dark');
});

test('the downloaded documentation site works and searches', async ({ page }) => {
  await publishFirst(page);
  await page.getByRole('link', { name: 'Open the registry' }).click();
  await page.getByRole('tab', { name: 'Download' }).click();
  const waiting = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download site' }).click();
  const zip = unzipSync(readFileSync(await (await waiting).path()));
  const types: Record<string, string> = { html: 'text/html', css: 'text/css', js: 'text/javascript', md: 'text/markdown', txt: 'text/plain' };
  await page.route('http://docs.test/**', (route) => {
    const name = new URL(route.request().url()).pathname.slice(1);
    const body = zip[name];
    return body ? route.fulfill({ contentType: types[name.split('.').at(-1)!]!, body: Buffer.from(body) }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://docs.test/latest/index.html');
  await shot(page, 'docs-overview');
  await page.getByLabel('Search').fill('button');
  await page.getByRole('link', { name: 'Component: Button', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Button', level: 1 })).toBeVisible();
  await shot(page, 'docs-component');
  await page.getByRole('navigation').getByRole('link', { name: 'Tokens' }).click();
  // The swatches come from the stylesheet, so the page's content security policy has to allow it.
  expect(await page.locator('.swatch').first().evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
  await shot(page, 'docs-tokens');
  await page.setViewportSize({ width: 375, height: 800 });
  await noOverflow(page);
});

test('GitHub export shows the plan first and keeps edited files', async ({ page }) => {
  const writes: { path: string; body: { tree?: { path: string }[] } }[] = [];
  await page.route('https://api.github.com/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace('/repos/me/design', '');
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (request.method() !== 'GET') writes.push({ path, body: request.postDataJSON() });
    const answers: Record<string, unknown> = {
      '': { default_branch: 'main', private: true, permissions: { push: true } },
      '/git/ref/heads/main': { object: { sha: 'head' } },
      '/git/commits/head': { tree: { sha: 'tree' } },
      '/git/trees/tree': { truncated: false, tree: [{ path: 'design-system/design-system-demo.lattice.json', type: 'blob', sha: 'edited-by-someone' }] },
      '/git/trees': { sha: 'tree2' },
      '/git/commits': { sha: 'commit12345', html_url: 'https://github.com/me/design/commit/c' },
      '/git/refs': {},
      '/pulls': { html_url: 'https://github.com/me/design/pull/1' },
    };
    return route.fulfill({ json: answers[path] ?? {}, status: path in answers ? 200 : 404, headers: { 'access-control-allow-origin': '*' } });
  });

  await demo(page);
  await project(page, 'GitHub');
  await page.getByRole('textbox', { name: 'Repository', exact: true }).fill('me/design');
  await page.getByLabel('Access token').fill('not-a-real-token');
  await page.getByRole('button', { name: 'Connect' }).click();
  await page.getByRole('button', { name: 'Review changes' }).click();
  await expect(page.getByText(/to write,/)).toBeVisible();
  expect(writes).toEqual([]);
  await shot(page, 'github-plan');
  const conflicts = await page.getByText('Edited there').count();
  await page.getByRole('button', { name: 'Open pull request' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Open pull request' }).click();
  await expect(page.getByRole('link', { name: 'View on GitHub' })).toBeVisible();
  const paths = writes.find((w) => w.path === '/git/trees')!.body.tree!.map((f) => f.path);
  expect(paths).toContain('design-system/lattice-manifest.json');
  if (conflicts) expect(paths).not.toContain('design-system/design-system-demo.lattice.json');

  // The token is not kept anywhere.
  const stored = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, location.href]));
  expect(stored).not.toContain('not-a-real-token');
});
