import { expect, test as base, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';

const test = base.extend<{ errors: string[] }>({
  errors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      // A refused request is logged by the browser itself; the screen reports it.
      page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errors.push(m.text()));
      page.on('pageerror', (e) => errors.push(e.message));
      await use(errors);
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

const fixture = (name: string) => `tests/fixtures/import/${name}`;
const shots = process.env.SHOTS;
const shot = async (page: Page, name: string) => shots && page.screenshot({ path: `${shots}/${name}.png` });

async function openImport(page: Page, starter = false) {
  await page.goto('/');
  await page.getByRole('button', { name: 'New project' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name').fill('Existing system');
  if (!starter) await dialog.getByRole('checkbox').uncheck();
  await dialog.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByRole('heading', { name: 'Components', level: 1 })).toBeVisible();
  const menu = page.getByRole('button', { name: 'Menu' });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('navigation').getByRole('link', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Import', level: 1 })).toBeVisible();
}

async function analyse(page: Page, source: string, files: string[]) {
  await page.getByLabel('Source').selectOption(source);
  await page.locator('input[type="file"]').setInputFiles(files.map(fixture));
  await page.getByRole('button', { name: 'Analyse files' }).click();
}

const zip = async (page: Page, click: () => Promise<void>) => {
  const [download] = await Promise.all([page.waitForEvent('download'), click()]);
  return Object.fromEntries(Object.entries(unzipSync(readFileSync(await download.path()))).map(([k, v]) => [k, strFromU8(v)]));
};

test('review a token import, commit it and undo it', async ({ page }) => {
  await openImport(page);
  await analyse(page, 'dtcg', ['acme.light.tokens.json', 'acme.dark.tokens.json']);
  await expect(page.getByText('Found 0 components and 5 tokens')).toBeVisible();
  await page.getByText('Unresolved references').click();
  await expect(page.getByText('which is not in the source or the project')).toBeVisible();
  await page.getByLabel('Name for space.sm').fill('space.small');
  await shot(page, 'import-review');
  await page.getByRole('button', { name: 'Import 5 tokens' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Imported.' })).toContainText('Added 4 tokens');
  await page.getByRole('navigation').getByRole('link', { name: 'Spacing' }).click();
  await expect(page.getByRole('link', { name: 'space.small', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('link', { name: 'space.small', exact: true })).toHaveCount(0);
});

test('import components from Storybook, then generate React, Vue and AI context', async ({ page }) => {
  await openImport(page, true);
  await analyse(page, 'storybook', ['components.json']);
  await expect(page.getByText('Potential accessibility gaps')).toBeVisible();
  await page.getByRole('button', { name: 'Import 1 component' }).click();
  await page.getByRole('navigation').getByRole('link', { name: 'Button', exact: true }).click();

  await page.getByRole('tab', { name: 'Code' }).click();
  await page.getByLabel('Format').selectOption('react');
  await expect(page.getByLabel('Button as react')).toHaveValue(/export function Button/);
  await page.getByLabel('Format').selectOption('vue');
  await expect(page.getByLabel('Button as vue')).toHaveValue(/<script setup lang="ts">/);

  await page.getByRole('navigation').getByRole('link', { name: 'Export', exact: true }).click();
  await shot(page, 'export');
  const react = await zip(page, () => page.getByRole('button', { name: 'Download React components' }).click());
  expect(Object.keys(react)).toEqual(expect.arrayContaining(['react/Button.tsx', 'react/Button.css', 'react/Button.mapping.md', 'react/tokens.css']));
  const context = await zip(page, () => page.getByRole('button', { name: 'Download AI context' }).click());
  expect(Object.keys(context)).toEqual(expect.arrayContaining(['AGENTS.md', 'DESIGN.md', 'COMPONENTS.md', 'components/button.md', 'spec/project.lattice.json']));
});

test('bad input is explained and changes nothing', async ({ page }) => {
  await openImport(page);
  await page.getByLabel('Source').selectOption('lattice');
  await page.locator('input[type="file"]').setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{') });
  await page.getByRole('button', { name: 'Analyse files' }).click();
  await expect(page.getByRole('alert')).toContainText('broken.json');
  await expect(page.getByRole('button', { name: 'Import nothing' })).toBeDisabled();
});

test('a Figma refusal is explained, and the token is not kept', async ({ page }) => {
  await page.route('https://api.figma.com/**', (route) => route.fulfill({ status: 403, headers: { 'access-control-allow-origin': '*' }, body: '{}' }));
  await openImport(page);
  await page.getByLabel('Source').selectOption('figma');
  await page.getByLabel('File link or key').fill('https://www.figma.com/design/AbC123xyz9/Kit');
  await page.getByLabel('Access token').fill('figd_test_value');
  await shot(page, 'import-figma');
  await page.getByRole('button', { name: 'Read from Figma' }).click();
  await expect(page.getByRole('alert')).toContainText('Figma refused the request');
  await expect(page.getByLabel('Access token')).toHaveValue('');
});

test('the review screen fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openImport(page);
  await analyse(page, 'css', ['theme.css']);
  await expect(page.getByRole('heading', { name: 'Tokens', level: 2 })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await shot(page, 'import-mobile');
});
