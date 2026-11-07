import { randomBytes, createHash, scrypt as derive, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { OAuth2Client } from 'google-auth-library';
import { makeWorkspace, uid } from '../core/model.mjs';

const scrypt = promisify(derive);
const token = () => randomBytes(32).toString('base64url');
const digest = value => createHash('sha256').update(value).digest('hex');
const SESSION_MS = 30 * 86400000;
export const accountKey = userId => `workspace:${userId}`;
const cleanEmail = raw => typeof raw === 'string' ? raw.trim().toLowerCase() : '';
const validEmail = email => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
export class HttpError extends Error { constructor(status, message, code) { super(message); this.status = status; this.code = code; } }

export async function readJson(req, limit = 16384) {
  if (!req.headers['content-type']?.startsWith('application/json')) throw new HttpError(415, 'Потрібен application/json.');
  if (req.body !== undefined && req.body !== null) {
    const text = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    if (Buffer.byteLength(text) > limit) throw new HttpError(413, 'Запит перевищує допустимий розмір.');
    try { const value = JSON.parse(text); if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(); return value; }
    catch { throw new HttpError(400, 'Некоректний JSON.'); }
  }
  let bytes = 0; const chunks = [];
  for await (const chunk of req) { bytes += chunk.length; if (bytes > limit) throw new HttpError(413, 'Запит перевищує допустимий розмір.'); chunks.push(chunk); }
  try { const value = JSON.parse(Buffer.concat(chunks).toString('utf8')); if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(); return value; }
  catch { throw new HttpError(400, 'Некоректний JSON.'); }
}
function cookies(req) {
  const result = {};
  for (const part of (req.headers.cookie || '').split(';')) { const index = part.indexOf('='); if (index > 0) { try { result[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1)); } catch { /* Invalid cookie is ignored. */ } } }
  return result;
}
function publicUser(row) { return { id: row.id, name: row.name, email: row.email, emailVerified: !!row.email_verified, googleLinked: !!row.google_sub, passwordSet: !!row.password_hash }; }
async function passwordHash(password, salt = randomBytes(16).toString('hex')) {
  const key = await scrypt(password, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return `${salt}:${key.toString('hex')}`;
}
async function checkPassword(password, stored) {
  const salt = stored?.split(':')[0] || '00000000000000000000000000000000';
  const actual = (await passwordHash(password, salt)).split(':')[1];
  const expected = stored?.split(':')[1] || '0'.repeat(128);
  return timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expected, 'hex')) && !!stored;
}

export function createAuth(store, config = {}, providerOverride) {
  const db = store.database;
  const ready = db.exec(`CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, password_hash TEXT, google_sub TEXT UNIQUE, email_verified INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS oauth_states (state_hash TEXT PRIMARY KEY, binding_hash TEXT NOT NULL, verifier TEXT NOT NULL, nonce TEXT NOT NULL, link_user_id TEXT, expires_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS desktop_flows (id TEXT PRIMARY KEY, challenge TEXT NOT NULL, user_id TEXT, expires_at INTEGER NOT NULL);`);
  const enabled = !!(config.googleClientId && config.googleClientSecret);
  const origin = req => config.appUrl || `http://${req.headers.host}`;
  const cookie = (req, name, value, seconds) => `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${origin(req).startsWith('https://') ? '; Secure' : ''}`;
  const byId = async id => await db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  const byEmail = async email => await db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  const byGoogle = async sub => await db.prepare('SELECT * FROM users WHERE google_sub = ?').get(sub);
  const limits = new Map();
  async function throttle(key, max, window = 900000) {
    if (store.consumeLimit) {
      if (!(await store.consumeLimit(key, max, window))) throw new HttpError(429, 'Забагато спроб. Спробуй пізніше.');
      return;
    }
    const now = Date.now();
    if (limits.size > 2000) for (const [id, v] of limits) if (v.end < now) limits.delete(id);
    const current = limits.get(key);
    if (!current || current.end < now) { limits.set(key, { count: 1, end: now + window }); return; }
    if (current.count >= max) throw new HttpError(429, 'Забагато спроб. Спробуй пізніше.');
    current.count++;
  }
  async function createUser({ email, name, password = null, googleSub = null, verified = false }) {
    const id = uid();
    const state = makeWorkspace({ samples: false }); state.profile.name = name;
    await store.createAccount([id, email, name, password, googleSub, verified ? 1 : 0, Date.now()], state, accountKey(id));
    return await byId(id);
  }
  function existingEmail() {
    return new HttpError(409, 'Для цього email уже є акаунт. Увійди з паролем, який використовував під час реєстрації.', 'EMAIL_IN_USE');
  }
  async function createSession(userId) {
    const raw = token(); const expiresAt = Date.now() + SESSION_MS;
    await db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
    await db.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').run(digest(raw), userId, expiresAt);
    return { token: raw, expiresAt };
  }
  async function authenticate(req) {
    const raw = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : cookies(req).leleka_session;
    if (!raw || !/^[A-Za-z0-9_-]{43}$/.test(raw)) return null;
    const session = await db.prepare('SELECT * FROM sessions WHERE token_hash = ? AND expires_at > ?').get(digest(raw), Date.now());
    if (!session) return null;
    const row = await byId(session.user_id);
    return row ? { user: publicUser(row), expiresAt: session.expires_at, tokenHash: session.token_hash } : null;
  }
  async function requireUser(req) {
    const session = await authenticate(req);
    if (!session) throw new HttpError(401, 'Увійди в акаунт, щоб продовжити.');
    if (req.headers['x-leleka-user'] && req.headers['x-leleka-user'] !== session.user.id) throw new HttpError(409, 'Акаунт змінився в іншій вкладці. Перезавантаж сторінку.', 'ACCOUNT_CHANGED');
    return session.user;
  }
  async function signedIn(req, res, row, json, asCli = false) {
    const session = await createSession(row.id);
    if (!asCli) res.setHeader('Set-Cookie', cookie(req, 'leleka_session', session.token, SESSION_MS / 1000));
    json(200, { user: publicUser(row), expiresAt: session.expiresAt, ...(asCli ? { token: session.token } : {}) });
  }
  const google = providerOverride || {
    authorization({ redirectUri, state, nonce, verifier }) {
      const client = new OAuth2Client(config.googleClientId, config.googleClientSecret, redirectUri);
      return client.generateAuthUrl({ scope: ['openid', 'email', 'profile'], state, nonce, prompt: 'select_account', code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' });
    },
    async exchange({ code, redirectUri, verifier }) {
      const client = new OAuth2Client(config.googleClientId, config.googleClientSecret, redirectUri);
      const { tokens } = await client.getToken({ code, codeVerifier: verifier });
      if (!tokens.id_token) throw new Error('Missing Google ID token');
      const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: config.googleClientId });
      return ticket.getPayload();
    },
  };
  async function handle(req, res, url, json) {
    await ready;
    const path = url.pathname;
    if (!path.startsWith('/api/auth/')) return false;
    if (path === '/api/auth/session' && req.method === 'GET') {
      const session = await authenticate(req);
      json(200, { user: session?.user || null, expiresAt: session?.expiresAt || null, googleEnabled: enabled, googleStartUrl: `${origin(req)}/api/auth/google/start` }); return true;
    }
    if (path.startsWith('/api/auth/desktop/') && req.method === 'POST') {
      const input = await readJson(req);
      const valid = value => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
      if (!valid(input.id)) throw new HttpError(400, 'Некоректний запит входу Windows.');
      if (path === '/api/auth/desktop/start') {
        if (!valid(input.challenge)) throw new HttpError(400, 'Некоректний ключ входу Windows.');
        const ip = config.trustVercelProxy ? req.headers['x-vercel-forwarded-for'] : req.socket.remoteAddress;
        await throttle(`desktop:${ip}`, 30);
        await db.prepare('DELETE FROM desktop_flows WHERE expires_at < ?').run(Date.now());
        await db.prepare('INSERT INTO desktop_flows(id,challenge,expires_at) VALUES(?,?,?)').run(input.id, input.challenge, Date.now() + 300000);
        json(200, { url: `${origin(req)}/?desktopConnect=${input.id}`, expiresIn: 300 }); return true;
      }
      if (path === '/api/auth/desktop/approve') {
        const user = await requireUser(req);
        const row = await db.prepare('UPDATE desktop_flows SET user_id = ? WHERE id = ? AND user_id IS NULL AND expires_at > ? RETURNING id').get(user.id, input.id, Date.now());
        if (!row) throw new HttpError(410, 'Запит входу Windows уже використаний або застарів.');
        json(200, { ok: true }); return true;
      }
      if (path === '/api/auth/desktop/exchange') {
        if (!valid(input.verifier)) throw new HttpError(400, 'Некоректний ключ входу Windows.');
        const challenge = createHash('sha256').update(input.verifier).digest('base64url');
        const pending = await db.prepare('SELECT * FROM desktop_flows WHERE id = ? AND challenge = ? AND expires_at > ?').get(input.id, challenge, Date.now());
        if (!pending) throw new HttpError(410, 'Запит входу Windows застарів. Почни ще раз.');
        if (!pending.user_id) { json(202, { pending: true }); return true; }
        const claimed = await db.prepare('DELETE FROM desktop_flows WHERE id = ? AND challenge = ? AND user_id IS NOT NULL RETURNING user_id').get(input.id, challenge);
        if (!claimed) throw new HttpError(410, 'Запит входу Windows вже використаний.');
        const row = await byId(claimed.user_id);
        if (!row) throw new HttpError(410, 'Акаунт більше недоступний.');
        await signedIn(req, res, row, json, true); return true;
      }
    }
    if (['/api/auth/register', '/api/auth/login', '/api/auth/cli/login'].includes(path) && req.method === 'POST') {
      const input = await readJson(req); const email = cleanEmail(input.email);
      if (!validEmail(email) || typeof input.password !== 'string' || input.password.length > 128 || input.password.length < 1) throw new HttpError(400, 'Вкажи коректний email і пароль.');
      const ip = (config.trustVercelProxy ? req.headers['x-vercel-forwarded-for']?.split(',')[0]?.trim() : req.socket.remoteAddress) || 'local';
      if (path === '/api/auth/register') {
        await throttle(`register:${ip}`, 20, 3600000);
        if (input.password.length < 10) throw new HttpError(400, 'Пароль має містити щонайменше 10 символів.');
        const name = typeof input.name === 'string' ? input.name.trim() : '';
        if (!name || name.length > 80) throw new HttpError(400, 'Вкажи ім’я до 80 символів.');
        const hash = await passwordHash(input.password);
        if (await byEmail(email)) throw existingEmail();
        let row;
        try { row = await createUser({ email, name, password: hash }); }
        catch {
          // A concurrent registration can win after the initial email check.
          if (await byEmail(email)) throw existingEmail();
          throw new HttpError(503, 'Сервіс реєстрації тимчасово недоступний. Спробуй ще раз пізніше.', 'REGISTRATION_UNAVAILABLE');
        }
        await signedIn(req, res, row, json); return true;
      }
      const limitKey = `login:${ip}:${digest(email)}`;
      await throttle(limitKey, 10); await throttle(`login-ip:${ip}`, 100);
      const row = await byEmail(email);
      if (!(await checkPassword(input.password, row?.password_hash))) throw new HttpError(401, 'Неправильний email або пароль.');
      limits.delete(limitKey); if (store.clearLimit) await store.clearLimit(limitKey);
      await signedIn(req, res, row, json, path === '/api/auth/cli/login'); return true;
    }
    if (path === '/api/auth/logout' && req.method === 'POST') {
      const session = await authenticate(req);
      if (session) await db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(session.tokenHash);
      res.setHeader('Set-Cookie', cookie(req, 'leleka_session', '', 0)); json(200, { ok: true }); return true;
    }
    if (path === '/api/auth/cli-token' && req.method === 'POST') {
      const user = await requireUser(req); const session = await createSession(user.id);
      json(200, { token: session.token, expiresAt: session.expiresAt }); return true;
    }
    if (path === '/api/auth/google/start' && req.method === 'GET') {
      if (!enabled) throw new HttpError(503, 'Вхід через Google ще не налаштований на сервері.');
      await throttle(`google:${config.trustVercelProxy ? req.headers['x-vercel-forwarded-for'] : req.socket.remoteAddress}`, 30);
      const linkUserId = url.searchParams.get('link') === '1' ? (await requireUser(req)).id : null;
      const state = token(); const binding = token(); const verifier = token(); const nonce = token();
      await db.prepare('DELETE FROM oauth_states WHERE expires_at < ?').run(Date.now());
      await db.prepare('INSERT INTO oauth_states VALUES(?,?,?,?,?,?)').run(digest(state), digest(binding), verifier, nonce, linkUserId, Date.now() + 600000);
      res.setHeader('Set-Cookie', cookie(req, 'leleka_oauth', binding, 600));
      res.writeHead(302, { Location: google.authorization({ redirectUri: `${origin(req)}/api/auth/google/callback`, state, nonce, verifier }) }); res.end(); return true;
    }
    if (path === '/api/auth/google/callback' && req.method === 'GET') {
      let errorCode = 'google_failed';
      try {
        if (!enabled) throw new Error();
        const raw = url.searchParams.get('state') || ''; const binding = cookies(req).leleka_oauth || '';
        const pending = await db.prepare('DELETE FROM oauth_states WHERE state_hash = ? AND binding_hash = ? RETURNING *').get(digest(raw), digest(binding));
        if (!pending || pending.expires_at < Date.now() || digest(binding) !== pending.binding_hash) { errorCode = 'google_state'; throw new Error(); }
        if (url.searchParams.has('error')) { errorCode = 'google_cancelled'; throw new Error(); }
        const code = url.searchParams.get('code'); if (!code) throw new Error();
        const payload = await google.exchange({ code, redirectUri: `${origin(req)}/api/auth/google/callback`, verifier: pending.verifier });
        if (!payload || typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 255 || payload.nonce !== pending.nonce || payload.email_verified !== true || !validEmail(cleanEmail(payload.email))) throw new Error();
        let row = await byGoogle(payload.sub);
        if (pending.link_user_id) {
          const active = await authenticate(req);
          if (active?.user.id !== pending.link_user_id || (row && row.id !== pending.link_user_id)) { errorCode = 'google_link'; throw new Error(); }
          row = await byId(pending.link_user_id);
          if (row.google_sub && row.google_sub !== payload.sub) { errorCode = 'google_link'; throw new Error(); }
          await db.prepare('UPDATE users SET google_sub = ?, email_verified = CASE WHEN email = ? THEN 1 ELSE email_verified END WHERE id = ?').run(payload.sub, cleanEmail(payload.email), row.id);
          row = await byId(row.id);
        } else if (!row) {
          if (await byEmail(cleanEmail(payload.email))) { errorCode = 'google_existing_email'; throw new Error(); }
          row = await createUser({ email: cleanEmail(payload.email), name: (typeof payload.name === 'string' ? payload.name.trim().slice(0, 80) : '') || cleanEmail(payload.email).split('@')[0], googleSub: payload.sub, verified: true });
        }
        const session = await createSession(row.id);
        res.setHeader('Set-Cookie', [cookie(req, 'leleka_session', session.token, SESSION_MS / 1000), cookie(req, 'leleka_oauth', '', 0)]);
        res.writeHead(302, { Location: `${origin(req)}/` }); res.end(); return true;
      } catch {
        res.setHeader('Set-Cookie', cookie(req, 'leleka_oauth', '', 0));
        res.writeHead(302, { Location: `${origin(req)}/?authError=${errorCode}` }); res.end(); return true;
      }
    }
    throw new HttpError(404, 'Маршрут авторизації не знайдено.');
  }
  return { authenticate, requireUser, handle };
}
