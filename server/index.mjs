import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { createAuth, accountKey, HttpError } from './auth.mjs';
import { readFile, stat } from 'node:fs/promises';
import { resolve, join, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openStore } from './storage.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
if (existsSync(join(root, '.env'))) process.loadEnvFile(join(root, '.env'));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
const escape = text => String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function createApplication({ dataDirectory = process.env.LELEKA_DATA_DIR || join(root, '.leleka'), config = {}, googleProvider } = {}) {
  const store = openStore(dataDirectory); store.ensure();
  const authConfig = { appUrl: process.env.APP_URL || null, googleClientId: process.env.GOOGLE_CLIENT_ID || '', googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || '', ...config };
  if (authConfig.appUrl) {
    const canonical = new URL(authConfig.appUrl);
    if (!['http:', 'https:'].includes(canonical.protocol) || canonical.username || canonical.password) throw new Error('APP_URL має бути HTTP(S)-адресою без облікових даних.');
    authConfig.appUrl = canonical.origin;
  }
  const auth = createAuth(store, authConfig, googleProvider);
  const server = createServer(async (req, res) => {
    const json = (status, data) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); };
    try {
      const host = req.headers.host || '';
      if (!/^(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/.test(host) && host !== (authConfig.appUrl ? new URL(authConfig.appUrl).host : '')) return json(403, { error: 'Локальний сервер приймає лише loopback-запити.' });
      const allowedOrigins = new Set([`http://${host}`, ...(authConfig.appUrl ? [new URL(authConfig.appUrl).origin] : ['http://127.0.0.1:5173', 'http://localhost:5173'])]);
      if (req.headers.origin && !allowedOrigins.has(req.headers.origin)) return json(403, { error: 'Недозволене джерело запиту.' });
      if (!['GET', 'HEAD'].includes(req.method) && req.headers['x-leleka-request'] !== '1') return json(403, { error: 'Відсутній захисний заголовок запиту.' });
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Referrer-Policy', 'no-referrer');
      const url = new URL(req.url, `http://${host}`);
      if (url.pathname.startsWith('/api/')) res.setHeader('Cache-Control', 'no-store');
      if (await auth.handle(req, res, url, json)) return;
      if (url.pathname === '/api/health' && req.method === 'GET') return json(200, { name: 'LelekaNotes', mode: 'accounts', schema: 1 });
      if (url.pathname === '/api/workspace' && req.method === 'GET') { const user = auth.requireUser(req); return json(200, store.read(accountKey(user.id))); }
      if (url.pathname === '/api/workspace' && req.method === 'PUT') {
        const user = auth.requireUser(req);
        if (!req.headers['content-type']?.startsWith('application/json')) return json(415, { error: 'Потрібен application/json.' });
        let bytes = 0; const chunks = [];
        for await (const chunk of req) { bytes += chunk.length; if (bytes > 20 * 1024 * 1024) return json(413, { error: 'Ліміт локального MVP — 20 МБ на запит.' }); chunks.push(chunk); }
        let input; try { input = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return json(400, { error: 'Некоректний JSON.' }); }
        if (!Number.isInteger(input.revision)) return json(400, { error: 'Вкажи ревізію для синхронізації.' });
        try { const result = store.compareAndSwap(input.state, input.revision, input.replace === true, accountKey(user.id)); return json(result.ok ? 200 : 409, result); }
        catch (e) { return json(400, { error: e.message }); }
      }
      if (url.pathname.startsWith('/api/')) return json(404, { error: 'API-маршрут не знайдено.' });
      if (!['GET', 'HEAD'].includes(req.method)) return json(405, { error: 'Метод не підтримується.' });
      if (url.pathname.startsWith('/p/')) {
        const segments = url.pathname.split('/').filter(Boolean);
        const publication = segments.length === 3 && /^[a-f0-9-]{36}$/.test(segments[1]) ? store.read(accountKey(segments[1]))?.state.publications.find(p => p.id === segments[2]) : null;
        if (!publication) return json(404, { error: 'Публікацію не знайдено або знято.' });
        const e = publication.entry;
        const blocks = e.blocks.map(b => b.type === 'heading' ? `<h2>${escape(b.text)}</h2>` : b.type === 'quote' ? `<blockquote>${escape(b.text)}</blockquote>` : `<p>${b.type === 'check' ? (b.checked ? '☑ ' : '☐ ') : ''}${escape(b.text)}</p>`).join('');
        const replies = e.replies.map(r => `<article><small>${escape(r.author)}</small><p>${escape(r.text)}</p></article>`).join('');
        const metrics = (publication.metrics || []).map(m => `<li>${escape(m.name)}: ${escape(m.value)} ${escape(m.unit)}</li>`).join('');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'" });
        return res.end(`<!doctype html><html lang="uk"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(e.title)} — LelekaNotes</title><style>body{max-width:740px;margin:60px auto;padding:0 24px;color:#25332d;font:17px/1.8 system-ui;background:#fff}header{color:#245744;font-weight:700;border-bottom:1px solid #e6eae6;padding-bottom:16px}h1{font:700 42px/1.2 Georgia}p{white-space:pre-wrap}small{color:#78877f}article{border-top:1px solid #e6eae6;padding:12px 0}blockquote{border-left:3px solid #245744;padding-left:20px}</style><header>LelekaNotes</header><main><h1>${escape(e.title)}</h1><small>${escape(e.date)} · опублікована версія</small>${blocks}${metrics ? `<ul>${metrics}</ul>` : ''}<h2>Продовження думки</h2>${replies || '<p>Відповідей поки немає.</p>'}</main></html>`);
      }
      const dist = join(root, 'dist');
      let target = resolve(dist, `.${decodeURIComponent(url.pathname)}`);
      if (target !== dist && !target.startsWith(dist + sep)) return json(403, { error: 'Недозволений шлях.' });
      try { if (!(await stat(target)).isFile()) target = join(dist, 'index.html'); }
      catch { if (extname(url.pathname)) return json(404, { error: 'Файл не знайдено.' }); target = join(dist, 'index.html'); }
      try {
        const content = await readFile(target);
        res.writeHead(200, { 'Content-Type': types[extname(target)] || 'application/octet-stream', 'Cache-Control': extname(target) === '.html' || target.endsWith('sw.js') ? 'no-cache' : 'public, max-age=3600' });
        res.end(req.method === 'HEAD' ? undefined : content);
      } catch { json(503, { error: 'Спочатку виконай npm run build або запусти npm run dev.' }); }
    } catch (error) { if (!(error instanceof HttpError)) console.error('Request failed:', error.name); if (!res.headersSent) json(error instanceof HttpError ? error.status : 500, { error: error instanceof HttpError ? error.message : 'Не вдалося виконати запит.', ...(error instanceof HttpError && error.code ? { code: error.code } : {}) }); else res.end(); }
  });
  server.on('close', () => store.close());
  return { server, store };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 5173);
  const { server } = createApplication();
  server.listen(port, '127.0.0.1', () => console.log(`LelekaNotes · http://127.0.0.1:${port} · локальний сервер з акаунтами`));
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
}
