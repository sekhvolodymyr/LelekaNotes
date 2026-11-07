import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { makeWorkspace, current } from '../../core/model.mjs';

const screenshots = join(tmpdir(), 'lelekanotes-qa');
const PASSWORD = 'Personal-browser-password-2026';
test.beforeAll(async () => mkdir(screenshots, { recursive: true }));
async function signUp(page, email, name) {
  await page.getByRole('button', { name: 'Зареєструватися', exact: true }).click();
  await page.getByLabel('Ім’я', { exact: true }).fill(name);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Пароль', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Повтори пароль', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Створити акаунт', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Новий запис', exact: true })).toBeVisible();
}
async function writeNote(page, title, body) {
  await page.getByRole('button', { name: 'Новий запис', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Назва', { exact: true }).fill(title);
  await page.getByRole('dialog').getByRole('button', { name: 'Створити запис', exact: true }).click();
  await page.getByLabel('Текст блоку', { exact: true }).fill(body);
  await page.getByRole('button', { name: 'Синхронізувати з сервером' }).click();
  await expect(page.getByText('Зміни синхронізовано з локальним сервером')).toBeVisible();
}
test('email registration, password login, logout and account isolation survive reload', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/'); await expect(page.getByRole('heading', { name: 'Раді бачити знову' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Продовжити з Google' })).toBeDisabled();
  await page.screenshot({ path: join(screenshots, 'auth-login-desktop.png'), fullPage: false });
  await signUp(page, 'alice-browser@example.test', 'Олена');
  await writeNote(page, 'Приватна думка Олени', 'Лише для мого акаунта.');
  await page.getByRole('button', { name: 'Вийти з акаунта', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Раді бачити знову' })).toBeVisible();
  await signUp(page, 'bob-browser@example.test', 'Богдан');
  await expect(page.getByText('Приватна думка Олени', { exact: true })).toHaveCount(0);
  await writeNote(page, 'Приватна думка Богдана', 'Інший простір.');
  await page.getByRole('button', { name: 'Вийти з акаунта', exact: true }).click();
  await page.getByLabel('Email', { exact: true }).fill('alice-browser@example.test');
  await page.getByLabel('Пароль', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Увійти', exact: true }).click();
  await expect(page.getByLabel('Назва запису')).toHaveValue('Приватна думка Олени');
  await expect(page.getByText('Приватна думка Богдана', { exact: true })).toHaveCount(0);
  await page.reload(); await expect(page.getByLabel('Назва запису')).toHaveValue('Приватна думка Олени');
  await page.getByRole('button', { name: 'Вийти з акаунта', exact: true }).click();
  await page.reload(); await expect(page.getByRole('heading', { name: 'Раді бачити знову' })).toBeVisible();
  const denied = await page.request.get('/api/workspace'); expect(denied.status()).toBe(401);
  expect(errors).toEqual([]);
});
test('registration validates repeated password and works on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto('/');
  await page.getByRole('button', { name: 'Зареєструватися', exact: true }).click();
  await page.getByLabel('Ім’я', { exact: true }).fill('Марія');
  await page.getByLabel('Email', { exact: true }).fill('mobile-signup@example.test');
  await page.getByLabel('Пароль', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Повтори пароль', { exact: true }).fill('Different-password-2026');
  await page.getByRole('button', { name: 'Створити акаунт', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Паролі не збігаються.');
  await page.getByLabel('Повтори пароль', { exact: true }).fill(PASSWORD);
  await page.screenshot({ path: join(screenshots, 'auth-register-mobile.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.getByRole('button', { name: 'Створити акаунт', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Новий запис', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Вийти з акаунта', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Раді бачити знову' })).toBeVisible();
});
for (const mobile of [false, true]) test(`duplicate email offers login and preserves email on ${mobile ? 'mobile' : 'desktop'}`, async ({ page }) => {
  if (mobile) await page.setViewportSize({ width: 390, height: 844 });
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  const email = `duplicate-${mobile ? 'mobile' : 'desktop'}@example.test`;
  await signUp(page, email, 'Перевірка');
  await page.getByRole('button', { name: 'Вийти з акаунта', exact: true }).click();
  await page.getByRole('button', { name: 'Зареєструватися', exact: true }).click();
  await page.getByLabel('Ім’я', { exact: true }).fill('Повторна реєстрація');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Пароль', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Повтори пароль', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Створити акаунт', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Для цього email уже є акаунт.');
  await page.screenshot({ path: join(screenshots, `signup-duplicate-${mobile ? 'mobile' : 'desktop'}.png`), fullPage: true });
  await page.getByRole('button', { name: 'Увійти з цим email', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Раді бачити знову' })).toBeVisible();
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue(email);
  await expect(page.getByLabel('Пароль', { exact: true })).toHaveValue('');
  await page.getByLabel('Пароль', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Увійти', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Новий запис', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('signed-in account can reopen its own local notes offline', async ({ page, context }) => {
  await page.goto('/'); await signUp(page, 'offline-account@example.test', 'Офлайн');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload(); await expect(page.getByRole('button', { name: 'Новий запис', exact: true })).toBeVisible();
  await writeNote(page, 'Моя офлайн-нотатка', 'Дані залишаються в моєму локальному просторі.');
  await expect(page.getByText('Збережено локально', { exact: true })).toBeVisible();
  await context.setOffline(true); await page.reload();
  await expect(page.getByLabel('Назва запису')).toHaveValue('Моя офлайн-нотатка');
  await expect(page.getByLabel('Текст блоку', { exact: true })).toHaveValue('Дані залишаються в моєму локальному просторі.');
  await context.setOffline(false);
});
test('legacy browser notes remain separate until explicitly imported into the chosen account', async ({ page }) => {
  const legacy = makeWorkspace(); current(legacy.journals[0]).data.entries[0].title = 'Моя нотатка до реєстрації';
  await page.goto('/'); await expect(page.getByRole('heading', { name: 'Раді бачити знову' })).toBeVisible();
  await page.evaluate(async state => {
    const db = await new Promise((resolve, reject) => { const req = indexedDB.open('leleka-notes-v1', 1); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
    await new Promise((resolve, reject) => { const tx = db.transaction('documents', 'readwrite'); tx.objectStore('documents').put({ state, base: null, revision: 0 }, 'workspace'); tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); }); db.close();
  }, legacy);
  await page.reload(); await expect(page.getByText(/На цьому пристрої збережена копія/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Зберегти старі записи у файл' })).toHaveCount(0);
  await signUp(page, 'legacy-owner@example.test', 'Власник старих записів');
  await expect(page.getByText('Моя нотатка до реєстрації', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Перенести записи', exact: true }).click();
  await page.getByRole('button', { name: 'Зберегти поточне й імпортувати', exact: true }).click();
  await expect(page.getByLabel('Назва запису')).toHaveValue('Моя нотатка до реєстрації');
  await page.getByRole('button', { name: 'Синхронізувати з сервером' }).click();
  await page.getByRole('button', { name: 'Зберегти серверне й перенести локальне', exact: true }).click();
  await expect(page.getByText('Локальну копію перенесено в твій акаунт')).toBeVisible();
  const remote = await (await page.request.get('/api/workspace')).json(); expect(remote.state.id).toBe(legacy.id);
  await page.reload(); await expect(page.getByLabel('Назва запису')).toHaveValue('Моя нотатка до реєстрації');
  await page.getByRole('button', { name: 'Вийти з акаунта', exact: true }).click();
  await signUp(page, 'not-the-legacy-owner@example.test', 'Інший користувач');
  await expect(page.getByRole('button', { name: 'Перенести записи', exact: true })).toHaveCount(0);
  await expect(page.getByText('Моя нотатка до реєстрації', { exact: true })).toHaveCount(0);
});
