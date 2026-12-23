import { test, expect } from '@playwright/test';
test('every live preview responds like the component it describes', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/?example');
  await expect(page.getByRole('heading', { name: 'Components', level: 1 })).toBeVisible();
  const links = await page.locator('.side__sub a').evaluateAll((all) => all.map((a) => [a.textContent!, a.getAttribute('href')!]));
  const stage = page.locator('.canvas');
  const log = page.locator('.playground__log');
  for (const [name, href] of links) {
    await page.goto(`/${href}`);
    await expect(stage.locator('[data-part]').first()).toBeVisible();
    if (name === 'Button' || name === 'IconButton') { if (name === 'Button') { const box = stage.locator('[data-part="container"]'); await stage.getByRole('button').hover(); await expect(box).toHaveCSS('outline-width', '1px'); await page.mouse.move(0, 0); await expect(box).not.toHaveCSS('box-shadow', /rgb/); } await stage.getByRole('button').click(); await expect(log).toHaveText('press fired'); await page.keyboard.press('Enter'); await expect(log).toContainText('×2'); }
    if (name === 'Checkbox') { const box = stage.getByRole('checkbox'); await box.click(); await expect(box).toHaveAttribute('aria-checked', 'true'); await expect(page.locator('.playground .controls').getByLabel('checked')).toBeChecked(); await box.press(' '); await expect(box).toHaveAttribute('aria-checked', 'false'); }
    if (name === 'Radio') { const r = stage.getByRole('radio'); await r.click(); await expect(r).toHaveAttribute('aria-checked', 'true'); }
    if (name === 'TextInput') { await stage.locator('input').fill('me@example.test'); await expect(page.locator('.playground .controls').getByLabel('value')).toHaveValue('me@example.test'); }
    if (name === 'Select') { await stage.locator('select').selectOption('Option 2'); await expect(stage).toContainText('Option 2'); }
    if (name === 'Tabs') { const tabs = stage.getByRole('tab'); await tabs.nth(1).click(); await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true'); await page.keyboard.press('ArrowRight'); await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true'); await expect(tabs.nth(2)).toBeFocused(); }
    if (name === 'Card') { await stage.getByRole('button').first().click(); await expect(log).toHaveText('press fired'); }
    if (name === 'Dialog') { await stage.getByRole('button').first().click(); await expect(page.getByRole('button', { name: /again/ })).toBeVisible(); await page.getByRole('button', { name: /again/ }).click(); await expect(stage.locator('[data-part]').first()).toBeVisible(); }
    await page.setViewportSize({ width: 375, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), name).toBeLessThanOrEqual(0);
    await page.setViewportSize({ width: 1280, height: 800 });
  }
  expect(errors).toEqual([]);
});
