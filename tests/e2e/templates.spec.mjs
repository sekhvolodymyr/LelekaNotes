import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const screenshots = join(tmpdir(), 'lelekanotes-qa');
const account = { name: 'Шаблони', email: 'templates-browser@example.test', password: 'Templates-browser-password-2026' };
test('new templates create editable checklists and linked project tasks that sync to another client', async ({ page, browser }) => {
  await mkdir(screenshots, { recursive: true });
  const response = await page.request.post('/api/auth/register', { headers: { 'X-Leleka-Request': '1' }, data: account }); expect(response.ok()).toBeTruthy();
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  for (const [id, title, heading] of [['shopping', 'Список продуктів', 'Підготовка до покупок'], ['budget', 'Бюджет', 'Підсумок бюджету'], ['projects', 'Завдання та проєкти', 'Паспорт проєкту'], ['timebox', 'TimeBox', 'Часові блоки']]) {
    await page.getByRole('button', { name: 'Новий запис', exact: true }).click();
    await page.getByRole('combobox', { name: 'Шаблон запису', exact: true }).selectOption(id);
    await expect(page.getByRole('region', { name: 'Попередній перегляд шаблону' })).toContainText(title);
    if (id === 'projects') await page.screenshot({ path: join(screenshots, 'templates-project-preview.png'), fullPage: false });
    await page.getByRole('dialog').getByRole('button', { name: 'Створити запис', exact: true }).click();
    await expect(page.getByLabel('Назва запису')).toHaveValue(title);
    await expect(page.getByLabel('Заголовок блоку', { exact: true }).first()).toBeVisible();
    expect(await page.getByLabel('Заголовок блоку', { exact: true }).evaluateAll(elements => elements.map(element => element.value))).toContain(heading);
    if (id === 'shopping') {
      await page.getByRole('checkbox', { name: 'Позначити Овочі — кількість: …', exact: true }).check();
      await page.getByLabel('Текст блоку', { exact: true }).first().fill('Магазин: мій список\nБюджет: 500');
    }
    if (id === 'projects') {
      await page.getByRole('checkbox', { name: 'Уточнити мету й результат проєкту', exact: true }).check();
      await page.getByRole('button', { name: 'Мій день', exact: true }).click();
      await expect(page.getByLabel('Виконати Уточнити мету й результат проєкту')).toBeChecked();
      await expect(page.getByText('Визначити перший етап і термін', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Щоденник', exact: true }).click();
    }
    if (id === 'timebox') await page.getByRole('checkbox', { name: 'Позначити 09:00–10:30 · Перший фокус-блок: …', exact: true }).check();
  }
  await page.getByRole('button', { name: 'Синхронізувати з сервером', exact: true }).click();
  await expect(page.getByText('Зміни синхронізовано з сервером', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('checkbox', { name: 'Позначити 09:00–10:30 · Перший фокус-блок: …', exact: true })).toBeChecked();
  const context = await browser.newContext();
  await context.request.post('http://127.0.0.1:5191/api/auth/login', { headers: { 'X-Leleka-Request': '1' }, data: account });
  const other = await context.newPage(); await other.goto('http://127.0.0.1:5191');
  await other.getByRole('button', { name: 'Список продуктів', exact: false }).first().click();
  await expect(other.getByRole('checkbox', { name: 'Позначити Овочі — кількість: …', exact: true })).toBeChecked();
  await expect(other.getByLabel('Текст блоку', { exact: true }).first()).toHaveValue('Магазин: мій список\nБюджет: 500');
  await context.close(); expect(errors).toEqual([]);
});

test('template preview and creation fit a mobile screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.request.post('/api/auth/login', { headers: { 'X-Leleka-Request': '1' }, data: account });
  await page.goto('/'); await page.getByRole('button', { name: 'Новий запис', exact: true }).click();
  await page.getByRole('combobox', { name: 'Шаблон запису', exact: true }).selectOption('timebox');
  await page.getByRole('dialog').getByLabel('Назва', { exact: true }).fill('Власний розклад');
  await page.screenshot({ path: join(screenshots, 'templates-mobile.png'), fullPage: false });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.getByRole('dialog').getByRole('button', { name: 'Створити запис', exact: true }).click();
  await expect(page.getByLabel('Назва запису')).toHaveValue('Власний розклад');
});
