import { expect, test as base, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

/** Every test fails if the page logs an error. */
const test = base.extend<{ errors: string[] }>({
  errors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
      page.on('pageerror', (e) => errors.push(e.message));
      await use(errors);
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

const saved = (page: Page) => expect(page.locator('.save')).toHaveText('Saved');
const canvas = (page: Page, part: string) => page.locator(`.canvas [data-part="${part}"]`).first();

async function newProject(page: Page, name: string) {
  await page.goto('/');
  await page.getByRole('button', { name: 'New project' }).first().click();
  await page.getByRole('dialog').getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByRole('heading', { name: 'Components', level: 1 })).toBeVisible();
}

async function addTemplate(page: Page, name: string) {
  await page.getByRole('link', { name: /^Components/ }).click();
  await page.getByRole('button', { name: 'Add component' }).click();
  await page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${name}`) }).click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
}

const downloadText = async (page: Page, click: () => Promise<void>) => {
  const [download] = await Promise.all([page.waitForEvent('download'), click()]);
  return { name: download.suggestedFilename(), path: await download.path() };
};

test('create a system, edit a token and a component, reload and lose nothing', async ({ page }) => {
  await newProject(page, 'Orbit UI');
  await addTemplate(page, 'Button');
  await expect(canvas(page, 'container')).toHaveCSS('background-color', 'rgb(65, 82, 217)');

  // Token editor: change the palette value the primary action aliases.
  await page.getByRole('navigation').getByRole('link', { name: 'Colour' }).click();
  await page.getByRole('link', { name: 'color.palette.indigo-600', exact: true }).click();
  const light = page.getByRole('complementary').getByLabel('Light value', { exact: true });
  await light.fill('#1d6b42');
  await light.press('Enter');
  await saved(page);

  // Component editor: the preview follows both the token and a new property.
  await page.getByRole('navigation').getByRole('link', { name: 'Button', exact: true }).click();
  await expect(canvas(page, 'container')).toHaveCSS('background-color', 'rgb(29, 107, 66)');
  const drawer = page.getByRole('complementary', { name: 'Component properties' });
  await drawer.getByLabel('Description').fill('Starts the main action.');
  await drawer.getByLabel('Description').blur();
  await drawer.getByLabel('Editing').selectOption('properties');
  await drawer.getByRole('button', { name: 'Add property' }).click();
  await expect(drawer.getByText('property', { exact: false }).last()).toBeVisible();
  await saved(page);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Button', level: 1 })).toBeVisible();
  await expect(canvas(page, 'container')).toHaveCSS('background-color', 'rgb(29, 107, 66)');
  await expect(drawer.getByLabel('Description')).toHaveValue('Starts the main action.');
});

test('preview controls change variant, size, content, state and theme', async ({ page }) => {
  await page.goto('/?example');
  await page.getByRole('navigation').getByRole('link', { name: 'Button', exact: true }).click();
  const controls = page.locator('.playground');
  await controls.getByLabel('variant').selectOption('secondary');
  await expect(canvas(page, 'container')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await controls.getByLabel('size').selectOption('lg');
  await expect(canvas(page, 'container')).toHaveCSS('min-height', '48px');
  await controls.getByLabel('label (slot)').fill('Publish');
  await expect(canvas(page, 'label')).toHaveText('Publish');
  await expect(controls.getByRole('group', { name: 'Interaction' }).getByRole('radio')).toHaveCount(3);
  await controls.getByRole('radio', { name: 'Focus visible' }).check();
  await expect(canvas(page, 'container')).toHaveCSS('outline-width', '2px');
  await controls.getByRole('radio', { name: 'Dark' }).check();
  await expect(canvas(page, 'container')).toHaveCSS('background-color', 'rgb(26, 27, 34)');
});

test('every demo component renders in the studio', async ({ page }) => {
  await page.goto('/?example');
  await expect(page.getByRole('heading', { name: 'Components', level: 1 })).toBeVisible();
  const links = await page.locator('.side__sub a').evaluateAll((all) => all.map((a) => a.getAttribute('href')!));
  expect(links).toHaveLength(11);
  for (const href of links) {
    await page.goto(`/${href}`);
    await expect(page.locator('.canvas [data-part]').first()).toBeVisible();
    for (const [value] of [['anatomy'], ['properties'], ['variants'], ['states'], ['slots'], ['styles'], ['accessibility'], ['responsive'], ['usage'], ['dependencies'], ['mappings']]) {
      await page.getByLabel('Editing').selectOption(value!);
    }
  }
});

test('code view applies valid JSON and refuses invalid JSON', async ({ page }) => {
  await page.goto('/?example');
  await page.getByRole('navigation').getByRole('link', { name: 'Badge', exact: true }).click();
  await page.getByRole('tab', { name: 'Code' }).click();
  const code = page.getByRole('textbox', { name: 'Badge as json' });
  const original = await code.inputValue();
  await code.fill(original.replace('"draft"', '"finished"'));
  await page.getByRole('button', { name: 'Apply changes' }).click();
  await expect(page.getByRole('alert')).toContainText('/status');
  await code.fill(original.replace('"draft"', '"stable"'));
  await page.getByRole('button', { name: 'Apply changes' }).click();
  await expect(page.locator('.page-head .chip')).toHaveText('stable');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.page-head .chip')).toHaveText('draft');
});

test('export a project and import it again with the same ids', async ({ page }) => {
  await page.goto('/?example');
  await page.getByRole('link', { name: 'Export' }).click();
  const file = await downloadText(page, () => page.getByRole('button', { name: 'Download Complete project' }).click());
  expect(file.name).toBe('meridian-ui-demo.lattice.json');
  const exported = JSON.parse(readFileSync(file.path, 'utf8'));
  const css = await downloadText(page, () => page.getByRole('button', { name: 'Download CSS custom properties' }).click());
  expect(readFileSync(css.path, 'utf8')).toContain('--md-color-action-primary');
  const tokens = await downloadText(page, () => page.getByRole('button', { name: 'Download Design tokens (DTCG)' }).click());
  expect(tokens.name).toMatch(/\.zip$/);

  await page.getByRole('navigation').getByRole('link', { name: 'All projects' }).click();
  await page.locator('input[type=file]').setInputFiles({ name: 'backup.lattice.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(exported)) });
  await page.getByRole('button', { name: 'Import as a copy' }).click();
  await expect(page.locator('.project')).toContainText('(imported)');
  await page.getByRole('link', { name: 'Export' }).click();
  const again = await downloadText(page, () => page.getByRole('button', { name: 'Download Complete project' }).click());
  const round = JSON.parse(readFileSync(again.path, 'utf8'));
  expect(round.components).toEqual(exported.components);
  expect(round.tokenCollections).toEqual(exported.tokenCollections);
});

test('invalid imports are explained and change nothing', async ({ page }) => {
  await page.goto('/');
  const input = page.locator('input[type=file]');
  await input.setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{ nope') });
  await expect(page.getByRole('alert')).toContainText('not valid JSON');
  await input.setInputFiles({ name: 'bad.yaml', mimeType: 'text/yaml', buffer: Buffer.from('schemaVersion: "1.2.0"\nkind: Bundle\n') });
  await expect(page.getByRole('alert')).toContainText('structural problem');
  await expect(page.getByRole('heading', { name: 'Start a design system' })).toBeVisible();
});

test('rename, duplicate and delete projects', async ({ page }) => {
  await newProject(page, 'Alpha');
  await page.getByRole('navigation').getByRole('link', { name: 'All projects' }).click();
  await page.getByRole('button', { name: 'Rename Alpha' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill('Beta');
  await page.getByRole('dialog').getByLabel('Name').press('Enter');
  await page.getByRole('button', { name: 'Duplicate Beta' }).click();
  await expect(page.locator('.projects li')).toHaveCount(2);
  await page.getByRole('button', { name: 'Delete Beta copy' }).click();
  await page.getByRole('button', { name: 'Delete project' }).click();
  await expect(page.locator('.projects li')).toHaveCount(1);
  await page.reload();
  await expect(page.locator('.projects li')).toContainText('Beta');
});

test('a second tab cannot silently overwrite the first', async ({ page, context }) => {
  await newProject(page, 'Shared');
  await page.getByRole('link', { name: 'Settings' }).click();
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(other.getByLabel('Project name')).toHaveValue('Shared');
  await page.getByLabel('Project name').fill('From first');
  await page.getByLabel('Project name').press('Enter');
  await saved(page);
  await other.getByLabel('Project name').fill('From second');
  await other.getByLabel('Project name').press('Enter');
  await expect(other.getByRole('alert')).toContainText('changed in another tab');
  await page.reload();
  await expect(page.getByLabel('Project name')).toHaveValue('From first');
});

test('works on a narrow screen without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?example');
  await expect(page.getByRole('heading', { name: 'Components', level: 1 })).toBeVisible();
  const base = page.url().replace(/\/components.*$/, '');
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('link', { name: 'Colour' }).click();
  await expect(page.getByRole('heading', { name: 'Colour', level: 1 })).toBeVisible();
  for (const path of ['components', 'components/cmp_button', 'components/cmp_dialog/code', 'components/cmp_card/docs', 'foundations/color', 'foundations/color/tok_color-action-primary', 'export', 'settings', 'validation']) {
    await page.goto(`${base}/${path}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
  }
});

test('text still being typed survives going back', async ({ page }) => {
  await newProject(page, 'Drafts');
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByLabel('Description').fill('Typed, then left without tabbing away.');
  await page.goBack();
  await saved(page);
  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByLabel('Description')).toHaveValue('Typed, then left without tabbing away.');
});
