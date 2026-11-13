const { app, BrowserWindow, Menu, shell, ipcMain, session, dialog } = require('electron');
const { join, basename } = require('node:path');
const { mkdir, writeFile } = require('node:fs/promises');
const { pathToFileURL } = require('node:url');
const { randomBytes, createHash } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const { APP_URL, sameApp, externalUrl } = require('./policy.cjs');
const { startWindowsDictation } = require('./dictation.cjs');

// Local servers are available only to automated tests/development, never a packaged EXE.
const testUrl = !app.isPackaged && process.env.LELEKA_DESKTOP_TEST_URL;
if (testUrl && !/^http:\/\/127\.0\.0\.1:\d+$/.test(testUrl)) throw new Error('Invalid test server');
const origin = testUrl || APP_URL;
if (!app.isPackaged && process.env.LELEKA_DESKTOP_TEST_DATA) app.setPath('userData', process.env.LELEKA_DESKTOP_TEST_DATA);
app.setAppUserModelId('com.lelekanotes.desktop');
app.enableSandbox();
let window;
let signIn;
let lastDictationAt = 0;
const offlineUrl = pathToFileURL(join(__dirname, 'offline.html')).href;

function trusted(event) {
  return window && event.sender === window.webContents && !event.senderFrame.parent &&
    (sameApp(event.senderFrame.url, origin) || event.senderFrame.url === offlineUrl);
}
async function openExternal(url) {
  if (externalUrl(url)) await shell.openExternal(url);
}
async function connectInBrowser() {
  if (signIn) return signIn;
  signIn = (async () => {
    const id = randomBytes(32).toString('base64url');
    const verifier = randomBytes(32).toString('base64url');
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const request = async (path, body) => {
      const response = await fetch(`${origin}/api/auth/desktop/${path}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Leleka-Request': '1' },
        body: JSON.stringify(body), signal: AbortSignal.timeout(12000), redirect: 'error',
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Не вдалося підключити Windows-застосунок.');
      return { response, data };
    };
    const { data } = await request('start', { id, challenge });
    if (!sameApp(data.url, origin)) throw new Error('Invalid sign-in URL');
    await openExternal(data.url);
    const deadline = Date.now() + 300000;
    while (Date.now() < deadline && window && !window.isDestroyed()) {
      await delay(2000);
      const result = await request('exchange', { id, verifier });
      if (result.response.status === 202) continue;
      if (!/^[A-Za-z0-9_-]{43}$/.test(result.data.token)) throw new Error('Invalid session');
      await window.webContents.session.cookies.set({ url: origin, name: 'leleka_session', value: result.data.token,
        httpOnly: true, secure: origin.startsWith('https:'), sameSite: 'lax', path: '/', expirationDate: result.data.expiresAt / 1000 });
      await window.webContents.session.cookies.flushStore();
      await window.loadURL(origin);
      window.show(); window.focus();
      return { ok: true };
    }
    throw new Error('Час входу минув. Спробуй ще раз.');
  })().finally(() => { signIn = null; });
  return signIn;
}

function createWindow() {
  const partition = 'persist:lelekanotes';
  const profile = session.fromPartition(partition);
  profile.setPermissionRequestHandler((_contents, permission, callback) => callback(permission === 'clipboard-sanitized-write'));
  profile.setPermissionCheckHandler((_contents, permission, requestingOrigin) => permission === 'clipboard-sanitized-write' && sameApp(requestingOrigin, origin));
  window = new BrowserWindow({ width: 1440, height: 960, minWidth: 800, minHeight: 600, title: 'LelekaNotes',
    backgroundColor: '#f8faf8', show: false, icon: join(__dirname, 'icon.ico'),
    webPreferences: { partition, preload: join(__dirname, 'preload.cjs'), sandbox: true, contextIsolation: true,
      nodeIntegration: false, webSecurity: true, allowRunningInsecureContent: false, backgroundThrottling: false } });
  window.once('ready-to-show', () => { if (!testUrl) window.show(); });
  const navigate = (event, url) => {
    if (sameApp(url, origin)) return;
    event.preventDefault(); void openExternal(url).catch(() => {});
  };
  window.webContents.on('will-navigate', navigate);
  window.webContents.on('will-redirect', navigate);
  window.webContents.setWindowOpenHandler(({ url }) => { void openExternal(url).catch(() => {}); return { action: 'deny' }; });
  window.webContents.on('will-attach-webview', event => event.preventDefault());
  window.on('closed', () => { window = null; });
  void window.loadURL(origin).catch(() => { if (window && !window.isDestroyed()) void window.loadFile(join(__dirname, 'offline.html')); });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'LelekaNotes', submenu: [
      { label: 'Відкрити вебверсію', click: () => { void openExternal(APP_URL); } },
      { label: 'Увійти через браузер', click: () => { void connectInBrowser().catch(error => dialog.showErrorBox('Вхід у LelekaNotes', error.message)); } },
      { type: 'separator' }, { role: 'quit', label: 'Вийти' },
    ] },
    { label: 'Редагування', submenu: [{ role: 'undo', label: 'Скасувати' }, { role: 'redo', label: 'Повторити' }, { type: 'separator' }, { role: 'cut', label: 'Вирізати' }, { role: 'copy', label: 'Копіювати' }, { role: 'paste', label: 'Вставити' }, { role: 'selectAll', label: 'Виділити все' }] },
    { label: 'Вигляд', submenu: [{ role: 'reload', label: 'Перезавантажити' }, { role: 'resetZoom', label: 'Масштаб 100%' }, { role: 'zoomIn', label: 'Збільшити' }, { role: 'zoomOut', label: 'Зменшити' }, { role: 'togglefullscreen', label: 'На весь екран' }] },
  ]));
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (window) { if (window.isMinimized()) window.restore(); window.show(); window.focus(); } });
  app.whenReady().then(() => {
    ipcMain.handle('desktop:sign-in', event => { if (!trusted(event)) throw new Error('Untrusted page'); return connectInBrowser(); });
    ipcMain.handle('desktop:reconnect', event => { if (!trusted(event)) throw new Error('Untrusted page'); return window.loadURL(origin); });
    ipcMain.handle('desktop:dictation', async event => {
      if (!trusted(event) || !sameApp(event.senderFrame.url, origin)) throw new Error('Untrusted page');
      if (testUrl) return { ok: true, test: true };
      if (!window.isFocused()) throw new Error('Focus the app first');
      if (Date.now() - lastDictationAt < 2000 || !await event.senderFrame.executeJavaScript('navigator.userActivation.isActive')) throw new Error('Click dictation to start');
      lastDictationAt = Date.now();
      return startWindowsDictation();
    });
    ipcMain.handle('desktop:save-document', async (event, payload) => {
      if (!trusted(event) || !sameApp(event.senderFrame.url, origin)) throw new Error('Untrusted page');
      const filename = typeof payload?.filename === 'string' ? basename(payload.filename).replace(/[<>:"/\\|?*\x00-\x1f]/g, '-') : '';
      const extension = filename.split('.').at(-1)?.toLowerCase();
      if (!['pdf', 'docx', 'xls'].includes(extension) || filename.length > 180 || !ArrayBuffer.isView(payload?.bytes) || payload.bytes.byteLength > 50 * 1024 * 1024) throw new Error('Некоректний файл експорту.');
      const bytes = Buffer.from(payload.bytes.buffer, payload.bytes.byteOffset, payload.bytes.byteLength);
      const signature = { pdf: '%PDF-', docx: '504b0304', xls: 'd0cf11e0a1b11ae1' };
      const valid = extension === 'pdf' ? bytes.subarray(0, 5).toString() === signature.pdf : bytes.subarray(0, extension === 'docx' ? 4 : 8).toString('hex') === signature[extension];
      if (!valid) throw new Error('Вміст файлу не відповідає формату.');
      let target;
      if (testUrl) { const folder = join(app.getPath('userData'), 'exports'); await mkdir(folder, { recursive: true }); target = join(folder, filename); }
      else {
        const result = await dialog.showSaveDialog(window, { title: 'Зберегти документ LelekaNotes', defaultPath: join(app.getPath('downloads'), filename),
          filters: [{ name: extension.toUpperCase(), extensions: [extension] }], properties: ['showOverwriteConfirmation'] });
        if (result.canceled || !result.filePath) return { saved: false };
        target = result.filePath;
      }
      await writeFile(target, bytes);
      return { saved: true };
    });
    createWindow();
  });
  app.on('window-all-closed', () => app.quit());
}
