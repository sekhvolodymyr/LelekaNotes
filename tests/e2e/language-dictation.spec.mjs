import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const account = { name: 'Мова', email: 'language-dictation@example.test', password: 'Language-dictation-2026' };
const headers = { 'X-Leleka-Request': '1' };

test('language switches immediately, synchronizes, preserves drafts and dictation appends only final results', async ({ page, browser }) => {
  await page.addInitScript(() => {
    window.__aborts = 0;
    window.SpeechRecognition = class {
      constructor() { window.__speech = this; }
      start() { this.onstart?.(); }
      stop() { this.onend?.(); }
      abort() { window.__aborts++; this.onend?.(); }
    };
  });
  expect((await page.request.post('/api/auth/register', { headers, data: account })).ok()).toBeTruthy();
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/'); await page.getByRole('button', { name: 'Новий запис', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Назва', { exact: true }).fill('Мій незмінний запис');
  await page.getByRole('dialog').getByRole('button', { name: 'Створити запис', exact: true }).click();
  await page.getByLabel('Текст блоку', { exact: true }).fill('Український текст залишається.');
  await page.getByRole('button', { name: 'Налаштування', exact: true }).click();
  await page.getByLabel('Мова / Language').selectOption('en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { name: 'Language', exact: true })).toBeVisible();
  await page.getByLabel('Close', { exact: true }).click();
  await expect(page.getByLabel('Entry title')).toHaveValue('Мій незмінний запис');
  await expect(page.getByLabel('Block text', { exact: true })).toHaveValue('Український текст залишається.');
  await page.getByRole('button', { name: 'Dictate by voice', exact: true }).click();
  expect(await page.evaluate(() => window.__speech.lang)).toBe('en-US');
  await page.evaluate(() => { window.__speech.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: 'draft words' }], { isFinal: false })] }); });
  await expect(page.getByRole('status').filter({ hasText: 'Listening…' })).toContainText('draft words');
  await expect(page.getByLabel('Block text', { exact: true })).toHaveCount(1);
  await page.evaluate(() => {
    const results = [Object.assign([{ transcript: 'Hello world' }], { isFinal: true })];
    window.__speech.onresult({ resultIndex: 0, results }); window.__speech.onresult({ resultIndex: 0, results });
  });
  await expect(page.getByLabel('Block text', { exact: true }).last()).toHaveValue('Hello world');
  await page.getByLabel('Block text', { exact: true }).last().fill('Hello world, edited');
  await page.evaluate(() => window.__speech.onresult({ resultIndex: 1, results: [Object.assign([{ transcript: 'Hello world' }], { isFinal: true }), Object.assign([{ transcript: 'more words' }], { isFinal: true })] }));
  await expect(page.getByLabel('Block text', { exact: true }).last()).toHaveValue('Hello world, edited more words');
  await page.getByRole('button', { name: 'Stop dictation', exact: true }).click();
  await page.getByRole('button', { name: 'Dictate by voice', exact: true }).click();
  await page.evaluate(() => { window.__speech.onerror({ error: 'not-allowed' }); window.__speech.onend(); });
  await expect(page.getByRole('alert')).toContainText('Microphone access was denied');
  await page.getByRole('button', { name: 'Synchronize with server', exact: true }).click();
  await expect(page.getByText('Changes synchronized with the server', { exact: true })).toBeVisible();
  await page.reload(); await expect(page.getByLabel('Entry title')).toHaveValue('Мій незмінний запис');
  const other = await browser.newContext();
  try {
    await other.request.post('http://127.0.0.1:5191/api/auth/login', { headers, data: account });
    const client = await other.newPage(); await client.goto('http://127.0.0.1:5191');
    await expect(client.locator('html')).toHaveAttribute('lang', 'en');
    await expect(client.getByLabel('Block text', { exact: true }).last()).toHaveValue('Hello world, edited more words');
  } finally { await other.close(); }
  await mkdir(join(tmpdir(), 'lelekanotes-language-qa'), { recursive: true });
  await page.screenshot({ path: join(tmpdir(), 'lelekanotes-language-qa/english.png') });
  await page.getByRole('button', { name: 'Dictate by voice', exact: true }).click();
  await page.evaluate(() => { window.__lateResult = window.__speech.onresult; });
  await page.getByRole('button', { name: 'Settings', exact: true }).click(); await page.getByLabel('Мова / Language').selectOption('uk');
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk');
  await page.getByLabel('Закрити', { exact: true }).click();
  expect(await page.evaluate(() => window.__aborts)).toBeGreaterThan(0);
  await page.evaluate(() => window.__lateResult({ resultIndex: 0, results: [Object.assign([{ transcript: 'Do not append this late result' }], { isFinal: true })] }));
  await expect(page.getByLabel('Текст блоку', { exact: true })).toHaveCount(2);
  await expect(page.getByLabel('Текст блоку', { exact: true }).first()).toHaveValue('Український текст залишається.');
  expect(errors).toEqual([]);
});

test('unsupported speech has a helpful message and mobile language controls fit', async ({ page }) => {
  await page.addInitScript(() => { window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.request.post('/api/auth/login', { headers, data: account }); await page.goto('/');
  await page.getByRole('button', { name: /^(Налаштування|Settings)$/ }).click();
  await page.getByLabel('Мова / Language').selectOption('uk');
  await page.getByLabel('Закрити', { exact: true }).click();
  await page.getByRole('button', { name: 'Мій незмінний запис', exact: false }).first().click();
  await expect(page.getByRole('button', { name: 'Диктувати голосом', exact: true })).toBeDisabled();
  await expect(page.getByText('Цей браузер не підтримує диктування. Спробуй Chrome або Edge.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Налаштування', exact: true }).click();
  await page.getByLabel('Мова / Language').selectOption('en');
  await page.screenshot({ path: join(tmpdir(), 'lelekanotes-language-qa/mobile-settings.png') });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});
