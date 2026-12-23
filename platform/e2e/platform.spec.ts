import { expect, test as base, type Browser, type Page } from '@playwright/test';
import { fakeSupabase } from './fake-supabase.ts';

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

async function demo(page: Page, origin = '') {
  await page.goto(`${origin}/?example`);
  await expect(page.getByRole('heading', { name: 'Components', level: 1 })).toBeVisible();
}

test('add a brand, override a token and export that brand', async ({ page }) => {
  await demo(page);
  await project(page, 'Brands');
  await page.getByLabel('New brand name').fill('Harbour');
  await page.getByRole('button', { name: 'Add brand' }).click();
  await expect(page.getByRole('heading', { name: 'Harbour', level: 2 })).toBeVisible();
  await page.getByLabel('Token', { exact: true }).selectOption({ label: 'color.action.primary' });
  await page.getByLabel('Value for this brand').fill('#0a4f7a');
  await page.getByLabel('Value for this brand').press('Enter');
  await expect(page.getByRole('region', { name: 'Harbour token values' })).toContainText('color.action.primary');
  await shot(page, 'brands');
  await page.setViewportSize({ width: 375, height: 800 });
  await noOverflow(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await project(page, 'Export');
  await page.getByLabel('Brand', { exact: true }).selectOption({ label: 'Harbour' });
  await expect(page.locator('main')).toContainText(/#0a4f7a|harbour/i);
});

test('health separates automated checks from human reviews', async ({ page }) => {
  await demo(page);
  await project(page, 'Health');
  await expect(page.getByRole('heading', { name: 'Automated checks' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Human review by component' })).toContainText('Not reviewed');
  await page.getByRole('button', { name: 'Record a review of Button' }).click();
  await page.getByLabel('Your name').fill('Sam');
  await page.getByRole('button', { name: 'Record review' }).click();
  await expect(page.getByRole('region', { name: 'Human review by component' })).toContainText('Passed');
  await shot(page, 'health');
  await page.setViewportSize({ width: 375, height: 800 });
  await noOverflow(page);
});

test('an AI suggestion changes nothing until approved, and the key is not stored', async ({ page }) => {
  const reply = { name: 'PriceTag', description: 'Shows a price.', category: 'data-display', props: [{ name: 'amount', type: 'number', values: [], description: 'The price.', required: true }], slots: [], events: [], documentation: { summary: 'Shows a price.', whenToUse: [], whenNotToUse: [], do: [], dont: [] }, accessibility: { role: 'group', nameSource: 'The amount.', focus: 'Not focusable.', keyboard: [], requirements: [] }, notes: [] };
  let sent = '';
  await page.route('https://api.groq.com/**', async (route) => {
    sent = route.request().headers().authorization ?? '';
    await route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify({ choices: [{ message: { content: JSON.stringify(reply) }, finish_reason: 'stop' }] }) });
  });
  await demo(page);
  await project(page, 'AI assist');
  await page.getByLabel('Service').selectOption('groq');
  await page.getByLabel('API key').fill('test-key-not-real');
  await page.getByLabel('Task').selectOption('generate');
  await page.getByLabel('Describe the component').fill('A price tag');
  await page.getByRole('button', { name: 'Suggest' }).click();
  await expect(page.getByRole('heading', { name: 'Suggestion' })).toBeVisible();
  expect(sent).toBe('Bearer test-key-not-real');
  const nav = page.getByRole('navigation', { name: 'Project' });
  await expect(nav.getByRole('link', { name: 'PriceTag' })).toHaveCount(0);
  await shot(page, 'assist');
  await page.getByRole('button', { name: 'Approve and apply' }).click();
  await expect(nav.getByRole('link', { name: 'PriceTag' })).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain('test-key-not-real');
});

const cloudApp = 'http://localhost:5182';

test('two people share a project: invite, edit, conflict, approve and publish', async ({ browser }) => {
  test.setTimeout(90_000);
  const fake = await fakeSupabase();
  const open = async (b: Browser) => {
    const context = await b.newContext({ baseURL: cloudApp });
    await fake.attach(context);
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    return { context, page, errors };
  };
  const share = (page: Page) => page.getByRole('link', { name: 'Share', exact: true }).click();
  const signIn = async (page: Page, email: string) => {
    await page.getByLabel('Email address').fill(email);
    await page.getByRole('button', { name: 'Email me a code' }).click();
    await page.getByLabel('Code from the email').fill('123456');
    await page.getByRole('button', { name: 'Sign in' }).click();
  };
  const describe = async (page: Page, text: string) => {
    await project(page, 'Button');
    await page.getByRole('tab', { name: 'Docs' }).click();
    await page.getByLabel('Supplementary notes').fill(text);
    await page.getByLabel('Supplementary notes').press('Tab');
    await expect(page.locator('.save')).toHaveText('Saved');
    await share(page);
  };

  const owner = await open(browser);
  await demo(owner.page, cloudApp);
  await expect(owner.page.locator('.project')).toContainText('Only on this computer');
  // One button: sign in, name the team, share. No second way in beside it.
  await expect(owner.page.getByRole('link', { name: 'Teams' })).toHaveCount(0);
  await share(owner.page);
  await expect(owner.page.getByLabel('Email address')).toBeVisible();
  await shot(owner.page, 'share-signed-out');
  await signIn(owner.page, 'owner@example.test');
  await owner.page.getByLabel('Team name').fill('Acme');
  await owner.page.getByLabel('Your name').fill('Olive');
  await shot(owner.page, 'share-new-team');
  await owner.page.getByRole('button', { name: 'Share project' }).click();
  await expect(owner.page.getByRole('status').filter({ hasText: 'is now shared with Acme' })).toBeVisible();
  await expect(owner.page.locator('.project')).toContainText('Shared with Acme');
  await shot(owner.page, 'share-done');
  await owner.page.setViewportSize({ width: 375, height: 800 });
  await noOverflow(owner.page);
  await expect(owner.page.getByRole('navigation', { name: 'Project' }).getByText('Shared with Acme')).toBeVisible();
  await shot(owner.page, 'share-phone');
  await owner.page.setViewportSize({ width: 1280, height: 800 });

  await owner.page.getByRole('link', { name: 'Invite people' }).click();
  await owner.page.getByLabel('Invite by email').fill('eve@example.test');
  await owner.page.getByRole('button', { name: 'Create invitation' }).click();
  const link = await owner.page.getByLabel('Invitation link').inputValue();
  await owner.page.getByRole('button', { name: 'Close' }).click();
  await shot(owner.page, 'cloud-people');
  await owner.page.getByRole('tab', { name: 'Projects' }).click();
  await expect(owner.page.getByText('To workspace')).toHaveCount(0);
  await shot(owner.page, 'cloud-projects');

  const eve = await open(browser);
  await eve.page.goto(link);
  await signIn(eve.page, 'eve@example.test');
  await eve.page.getByLabel('Your name').fill('Eve');
  await eve.page.getByRole('button', { name: 'Accept invitation' }).click();
  await expect(eve.page.getByRole('heading', { name: 'Acme', level: 1 })).toBeVisible();
  // Shared projects are on the home screen before they are opened.
  await eve.page.goto(`${cloudApp}/#/`);
  await expect(eve.page.getByRole('heading', { name: 'Shared with you' })).toBeVisible();
  await shot(eve.page, 'home-shared');
  await eve.page.getByRole('button', { name: /^Open Meridian/ }).click();
  await expect(eve.page.locator('.project')).toContainText('Shared with Acme');
  await share(eve.page);

  // Both change the same sentence.
  await describe(eve.page, 'Written by Eve.');
  await eve.page.getByRole('button', { name: 'Sync' }).click();
  await expect(eve.page.getByText('Your changes are saved to the cloud.')).toBeVisible();

  await owner.page.goto(`${cloudApp}/#/`);
  await expect(owner.page.locator('.projects')).toContainText('Shared with Acme');
  await shot(owner.page, 'home-owner');
  await owner.page.locator('.projects a').first().click();
  await describe(owner.page, 'Written by Olive.');
  await owner.page.getByRole('button', { name: 'Sync' }).click();
  await expect(owner.page.getByText('1 conflict.')).toBeVisible();
  await shot(owner.page, 'conflict');
  await owner.page.getByRole('radio', { name: /Theirs:/ }).check();
  await owner.page.getByRole('button', { name: 'Sync with these choices' }).click();
  await expect(owner.page.getByRole('status').filter({ hasText: /Brought in|Merged your changes/ })).toBeVisible();

  // Eve saves the next revision, so the owner can approve it and Eve cannot.
  await eve.page.getByRole('button', { name: 'Sync' }).click();
  await describe(eve.page, 'Agreed wording.');
  await eve.page.getByRole('button', { name: 'Sync' }).click();
  await expect(eve.page.getByRole('status').filter({ hasText: /saved/ })).toBeVisible();
  await eve.page.getByLabel(/^Ask for a review/).fill('Summary rewrite');
  await eve.page.getByRole('button', { name: 'Request review' }).click();
  await expect(eve.page.getByRole('button', { name: /^Approve revision/ })).toHaveCount(0);
  await owner.page.reload();
  await expect(owner.page.getByText('This revision has not been approved yet.')).toBeVisible();
  await owner.page.getByRole('button', { name: /^Approve revision/ }).click();
  await owner.page.getByLabel('Version').fill('1.0.0');
  await owner.page.getByRole('button', { name: /^Publish revision/ }).click();
  await expect(owner.page.getByRole('region', { name: 'Cloud releases' })).toContainText('1.0.0');
  await owner.page.getByLabel('Comment', { exact: true }).fill('Shipped.');
  await owner.page.getByRole('button', { name: 'Comment', exact: true }).click();
  await expect(owner.page.getByText('Shipped.')).toBeVisible();
  await shot(owner.page, 'team');
  await owner.page.setViewportSize({ width: 375, height: 800 });
  await noOverflow(owner.page);
  await owner.page.setViewportSize({ width: 1280, height: 800 });
  await owner.page.goto(`${cloudApp}/#/cloud`);
  await owner.page.getByRole('link', { name: /Acme/ }).click();
  await owner.page.getByRole('tab', { name: 'Plan' }).click();
  await expect(owner.page.getByText('No real money is taken.')).toBeVisible();
  await shot(owner.page, 'cloud-plan');

  expect([...owner.errors, ...eve.errors]).toEqual([]);
  await owner.context.close();
  await eve.context.close();
});
