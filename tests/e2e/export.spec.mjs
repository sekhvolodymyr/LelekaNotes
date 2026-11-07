import { test, expect } from '@playwright/test';
import { mkdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as XLSX from 'xlsx';
import { unzipSync, strFromU8 } from 'fflate';

const output = join(tmpdir(), 'lelekanotes-export-qa');
test('font selection persists, synchronizes and exports actual PDF DOCX XLS including offline', async ({ page, browser }) => {
  test.setTimeout(90000);
  await mkdir(output, { recursive: true });
  const email = 'export-browser@example.test'; const password = 'Export-browser-password-2026';
  const registered = await page.request.post('/api/auth/register', { headers: { 'X-Leleka-Request': '1' }, data: { email, password, name: 'Експорт' } }); expect(registered.ok()).toBeTruthy();
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/'); await page.getByRole('button', { name: 'Новий запис', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Назва', { exact: true }).fill('Український щоденник');
  await page.getByRole('dialog').getByRole('button', { name: 'Створити запис', exact: true }).click();
  await page.getByLabel('Текст блоку', { exact: true }).fill('Мої думки: Ґанок, їжак, Єдність, Україна.\nДругий рядок — збережений.');
  await page.getByLabel('Шрифт запису').selectOption('plex-mono');
  await expect(page.getByLabel('Текст блоку', { exact: true })).toHaveCSS('font-family', /IBM Plex Mono/);
  await page.getByRole('button', { name: 'Синхронізувати з сервером' }).click();
  const other = await browser.newContext();
  await other.request.post('http://127.0.0.1:5191/api/auth/login', { headers: { 'X-Leleka-Request': '1' }, data: { email, password } });
  const otherPage = await other.newPage(); await otherPage.goto('http://127.0.0.1:5191');
  await expect(otherPage.getByLabel('Шрифт запису')).toHaveValue('plex-mono'); await other.close();
  await page.reload(); await expect(page.getByLabel('Шрифт запису')).toHaveValue('plex-mono');
  await page.getByRole('button', { name: 'Зберегти як…', exact: true }).click();
  for (const format of ['pdf', 'docx', 'xls']) {
    await page.getByRole('radio', { name: new RegExp(format.toUpperCase()) }).check();
    const pending = page.waitForEvent('download'); await page.getByRole('button', { name: `Завантажити ${format.toUpperCase()}`, exact: true }).click();
    const download = await pending; expect(download.suggestedFilename()).toMatch(new RegExp(`\\.${format}$`));
    const file = join(output, `entry.${format}`); await download.saveAs(file); const bytes = await readFile(file);
    if (format === 'pdf') expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    if (format === 'docx') { const zip = unzipSync(bytes); const xml = strFromU8(zip['word/document.xml']); expect(xml).toContain('Ґанок'); expect(xml).toContain('<w:br'); expect(Object.keys(zip).some(file => file.endsWith('.odttf'))).toBeTruthy(); expect(strFromU8(zip['word/fontTable.xml'])).toContain('embedBold'); }
    if (format === 'xls') { expect(bytes.subarray(0, 8).toString('hex')).toBe('d0cf11e0a1b11ae1'); const book = XLSX.read(bytes); expect(book.SheetNames).toEqual(['Запис', 'Завдання', 'Показники', 'Відповіді']); expect(JSON.stringify(XLSX.utils.sheet_to_json(book.Sheets['Запис'], { header: 1 }))).toContain('Ґанок'); }
  }
  await page.getByRole('button', { name: 'Закрити', exact: true }).last().click();
  await page.screenshot({ path: join(output, 'fonts-export-desktop.png'), fullPage: false });
  await page.getByLabel('Текст блоку', { exact: true }).fill('Ґанок, їжак, Єдність, Україна.\n\n' + ('Довгий запис для перевірки сторінок і перенесення рядків. Маленькі щоденні кроки допомагають розвиватися.\n\n').repeat(75));
  for (const font of ['pt-serif', 'pt-sans', 'plex-mono']) {
    await page.getByLabel('Шрифт запису').selectOption(font);
    await page.getByRole('button', { name: 'Зберегти як…', exact: true }).click();
    const pending = page.waitForEvent('download'); await page.getByRole('button', { name: 'Завантажити PDF', exact: true }).click();
    await (await pending).saveAs(join(output, `long-${font}.pdf`));
    await page.getByRole('button', { name: 'Закрити', exact: true }).last().click();
  }
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.context().setOffline(true); await page.reload();
  await expect(page.getByLabel('Шрифт запису')).toHaveValue('plex-mono');
  await page.getByRole('button', { name: 'Зберегти як…', exact: true }).click();
  const offlinePdf = page.waitForEvent('download'); await page.getByRole('button', { name: 'Завантажити PDF', exact: true }).click(); await (await offlinePdf).saveAs(join(output, 'entry-offline.pdf'));
  await page.context().setOffline(false); expect(errors).toEqual([]);
});

test('font and export controls fit a mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.request.post('/api/auth/login', { headers: { 'X-Leleka-Request': '1' }, data: { email: 'export-browser@example.test', password: 'Export-browser-password-2026' } });
  await page.goto('/'); await page.getByRole('button', { name: 'Український щоденник', exact: false }).first().click();
  await expect(page.getByLabel('Шрифт запису')).toBeVisible();
  await page.getByRole('button', { name: 'Зберегти як…', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Завантажити PDF', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.screenshot({ path: join(output, 'fonts-export-mobile.png'), fullPage: true });
});
