import { test, expect } from '@playwright/test';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { unzipSync, strFromU8 } from 'fflate';
import { DOCUMENT_FONTS } from '../../core/fonts.mjs';

test('Google Fonts render Ukrainian text, embed into PDF and DOCX, and remain available offline', async ({ page, browser }) => {
  test.setTimeout(90000);
  const output = join(tmpdir(), 'lelekanotes-google-fonts-qa'); await mkdir(output, { recursive: true });
  const account = { name: 'Шрифти', email: 'google-fonts@example.test', password: 'Google-fonts-password-2026' };
  const headers = { 'X-Leleka-Request': '1' };
  expect((await page.request.post('/api/auth/register', { headers, data: account })).ok()).toBeTruthy();
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/'); await page.getByRole('button', { name: 'Новий запис', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Назва', { exact: true }).fill('Українські Google Fonts');
  await page.getByRole('dialog').getByRole('button', { name: 'Створити запис', exact: true }).click();
  await page.getByLabel('Текст блоку', { exact: true }).fill('Ґанок, їжак, єдність. Мої думки та плани на день.');
  await expect(page.locator('optgroup[label="Google Fonts"] option')).toHaveCount(6);
  for (const font of DOCUMENT_FONTS.filter(font => font.source === 'Google Fonts')) {
    await page.getByLabel('Шрифт запису').selectOption(font.id);
    expect(await page.evaluate(async family => {
      await document.fonts.load(`400 18px "${family}"`, 'ҐґЄєІіЇї');
      await document.fonts.load(`700 24px "${family}"`, 'ҐґЄєІіЇї');
      return [...document.fonts].filter(face => face.family.replaceAll('"', '') === family).every(face => face.status === 'loaded');
    }, font.family)).toBeTruthy();
    await expect(page.getByLabel('Текст блоку', { exact: true })).toHaveCSS('font-family', new RegExp(font.family));
    await page.getByRole('button', { name: 'Зберегти як…', exact: true }).click();
    for (const format of ['pdf', 'docx']) {
      await page.getByRole('radio', { name: new RegExp(format.toUpperCase()) }).check();
      const download = page.waitForEvent('download');
      await page.getByRole('button', { name: `Завантажити ${format.toUpperCase()}`, exact: true }).click();
      const filename = join(output, `${font.id}.${format}`); await (await download).saveAs(filename);
      const bytes = await readFile(filename);
      if (format === 'pdf') { expect(bytes.subarray(0, 5).toString()).toBe('%PDF-'); expect(bytes.toString('latin1')).toContain('/FontFile2'); }
      else { const zip = unzipSync(bytes); expect(strFromU8(zip['word/fontTable.xml'])).toContain(font.family); expect(strFromU8(zip['word/document.xml'])).toContain('Ґанок'); expect(Object.keys(zip).filter(file => file.endsWith('.odttf'))).toHaveLength(2); }
    }
    await page.getByLabel('Закрити', { exact: true }).click();
  }
  await page.getByRole('button', { name: 'Синхронізувати з сервером', exact: true }).click();
  await expect(page.getByText('Зміни синхронізовано з сервером', { exact: true })).toBeVisible();
  const context = await browser.newContext();
  try {
    await context.request.post('http://127.0.0.1:5191/api/auth/login', { headers, data: account });
    const other = await context.newPage(); await other.goto('http://127.0.0.1:5191');
    await expect(other.getByLabel('Шрифт запису')).toHaveValue('rubik');
  } finally { await context.close(); }
  await page.screenshot({ path: join(output, 'desktop.png') });
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.context().setOffline(true);
  await page.getByLabel('Шрифт запису').selectOption('lora');
  await expect(page.getByText('Збережено локально', { exact: true })).toBeVisible();
  await page.reload(); await expect(page.getByLabel('Шрифт запису')).toHaveValue('lora');
  expect(await page.evaluate(async () => (await document.fonts.load('400 18px "Lora"', 'ҐґЄєІіЇї')).length)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Зберегти як…', exact: true }).click();
  const offline = page.waitForEvent('download'); await page.getByRole('button', { name: 'Завантажити PDF', exact: true }).click();
  await (await offline).saveAs(join(output, 'offline-lora.pdf')); await page.getByLabel('Закрити', { exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Українські Google Fonts', exact: false }).first().click();
  await expect(page.getByLabel('Шрифт запису')).toBeVisible();
  await expect(page.getByLabel('Шрифт запису')).toHaveValue('lora');
  await page.screenshot({ path: join(output, 'mobile.png') });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.context().setOffline(false); expect(errors).toEqual([]);
});
