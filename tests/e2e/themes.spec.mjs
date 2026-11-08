import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const account = { name: 'Теми', email: 'themes-browser@example.test', password: 'Themes-browser-password-2026' };
const headers = { 'X-Leleka-Request': '1' };
test('themes preview immediately, persist and sync to another device, and reset after logout', async ({ page, browser }) => {
  expect((await page.request.post('/api/auth/register', { headers, data: account })).ok()).toBeTruthy();
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Налаштування', exact: true }).click();
  await expect(page.getByRole('radio')).toHaveCount(8);
  await page.getByRole('radio', { name: 'Океан', exact: true }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'ocean');
  await page.getByRole('radio', { name: 'Світанок', exact: true }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dawn');
  expect(await page.locator('.sidebar').evaluate(el => getComputedStyle(el).backgroundImage)).toContain('linear-gradient');
  await mkdir(join(tmpdir(), 'lelekanotes-qa'), { recursive: true });
  await page.screenshot({ path: join(tmpdir(), 'lelekanotes-qa/themes-settings.png') });
  await page.getByLabel('Закрити', { exact: true }).click();
  await page.getByRole('button', { name: 'Синхронізувати з сервером', exact: true }).click();
  await expect(page.getByText('Зміни синхронізовано з сервером', { exact: true })).toBeVisible();
  await page.reload(); await expect(page.locator('html')).toHaveAttribute('data-theme', 'dawn');
  const otherContext = await browser.newContext();
  try {
    await otherContext.request.post('http://127.0.0.1:5191/api/auth/login', { headers, data: account });
    const other = await otherContext.newPage(); await other.goto('http://127.0.0.1:5191');
    await expect(other.locator('html')).toHaveAttribute('data-theme', 'dawn');
    await other.getByRole('button', { name: 'Налаштування', exact: true }).click();
    await other.getByRole('dialog').getByRole('button', { name: 'Вийти з акаунта', exact: true }).click();
    await expect(other.locator('html')).not.toHaveAttribute('data-theme');
    expect((await other.request.post('/api/auth/register', { headers, data: { ...account, email: 'themes-another@example.test' } })).ok()).toBeTruthy();
    await other.reload(); await expect(other.locator('html')).toHaveAttribute('data-theme', 'forest');
  } finally { await otherContext.close(); }
  expect(errors).toEqual([]);
});

test('theme controls work with a keyboard and fit mobile settings', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.request.post('/api/auth/login', { headers, data: account });
  await page.goto('/'); await page.getByRole('button', { name: 'Налаштування', exact: true }).click();
  const lagoon = page.getByRole('radio', { name: 'Лагуна', exact: true });
  await lagoon.focus(); await lagoon.press('Space');
  await expect(lagoon).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'lagoon');
  await lagoon.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Аврора', exact: true })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'aurora');
  await page.screenshot({ path: join(tmpdir(), 'lelekanotes-qa/themes-mobile.png') });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});
