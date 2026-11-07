import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { testApplication, PASSWORD, cookieFrom } from './helpers.mjs';
import { accountKey } from '../server/auth.mjs';
import { current } from '../core/model.mjs';

test('private data requires a session; web login uses HttpOnly cookies and salted password hashes', async t => {
  const app = await testApplication(t);
  assert.equal((await fetch(`${app.url}/api/workspace`)).status, 401);
  assert.equal((await fetch(`${app.url}/api/workspace`, { method: 'PUT', headers: { 'X-Leleka-Request': '1', 'Content-Type': 'application/json' }, body: '{}' })).status, 401);
  assert.match(app.response.headers.get('set-cookie'), /HttpOnly/); assert.match(app.response.headers.get('set-cookie'), /SameSite=Lax/);
  const userRow = app.store.database.prepare('SELECT * FROM users WHERE id = ?').get(app.user.id);
  assert.notEqual(userRow.password_hash, PASSWORD); assert.match(userRow.password_hash, /^[a-f0-9]{32}:[a-f0-9]{128}$/);
  const wrong = await app.post('/api/auth/login', { email: app.user.email, password: 'Wrong-password-2026' }); assert.equal(wrong.status, 401);
  const logged = await app.post('/api/auth/login', { email: app.user.email.toUpperCase(), password: PASSWORD });
  assert.equal(logged.status, 200); const body = await logged.json(); assert.equal(body.user.id, app.user.id); assert.equal(body.token, undefined); assert.equal(body.user.password_hash, undefined);
  const rawCookie = cookieFrom(logged).split('=')[1];
  assert.equal(app.store.database.prepare('SELECT count(*) AS n FROM sessions WHERE token_hash = ?').get(rawCookie).n, 0);
});
test('registration validates password/name, duplicate addresses and cross-origin/custom-header writes', async t => {
  const app = await testApplication(t);
  assert.equal((await app.post('/api/auth/register', { name: 'New', email: 'new@example.test', password: 'short' })).status, 400);
  assert.equal((await app.post('/api/auth/register', { name: '', email: 'new@example.test', password: PASSWORD })).status, 400);
  assert.equal((await app.post('/api/auth/register', { name: 'Copy', email: app.user.email.toUpperCase(), password: PASSWORD })).status, 409);
  const init = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: app.user.email, password: PASSWORD }) };
  assert.equal((await fetch(`${app.url}/api/auth/login`, init)).status, 403);
  assert.equal((await fetch(`${app.url}/api/auth/login`, { ...init, headers: { ...init.headers, 'X-Leleka-Request': '1', Origin: 'http://127.0.0.1:6666' } })).status, 403);
});
test('registration distinguishes an existing email from a database failure and handles concurrent signup', async t => {
  const app = await testApplication(t);
  const duplicate = await app.post('/api/auth/register', { email: ` ${app.user.email.toUpperCase()} `, name: 'Duplicate', password: PASSWORD });
  assert.equal(duplicate.status, 409); assert.equal((await duplicate.json()).code, 'EMAIL_IN_USE');
  const originalCreate = app.store.createAccount.bind(app.store);
  app.store.createAccount = () => { throw new Error('Internal database details must stay private'); };
  const failed = await app.post('/api/auth/register', { email: 'retry@example.test', name: 'Retry', password: PASSWORD });
  assert.equal(failed.status, 503);
  const failure = await failed.json(); assert.equal(failure.code, 'REGISTRATION_UNAVAILABLE'); assert.doesNotMatch(failure.error, /Internal database/);
  assert.equal(app.store.database.prepare('SELECT * FROM users WHERE email = ?').get('retry@example.test'), undefined);
  app.store.createAccount = originalCreate;
  assert.equal((await app.post('/api/auth/register', { email: 'retry@example.test', name: 'Retry', password: PASSWORD })).status, 200);
  app.store.createAccount = (values, state, key) => { originalCreate(values, state, key); throw new Error('Concurrent registration won'); };
  const raced = await app.post('/api/auth/register', { email: 'raced@example.test', name: 'Race', password: PASSWORD });
  assert.equal(raced.status, 409); assert.equal((await raced.json()).code, 'EMAIL_IN_USE');
});

test('accounts cannot read, overwrite or claim another account or the legacy workspace', async t => {
  const app = await testApplication(t); const other = await app.register('other@example.test');
  const original = await (await app.request('/api/workspace')).json();
  const second = await (await other.request(`/api/workspace?userId=${app.user.id}`)).json();
  assert.notEqual(second.state.id, original.state.id); assert.equal(current(second.state.journals[0]).data.entries.length, 0);
  const mismatch = await other.request('/api/workspace', { headers: { 'X-Leleka-User': app.user.id } });
  assert.equal(mismatch.status, 409); assert.equal((await mismatch.json()).code, 'ACCOUNT_CHANGED');
  const write = await other.request('/api/workspace', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ state: original.state, revision: 0, userId: app.user.id }) });
  assert.equal(write.status, 409); assert.equal((await write.json()).state.id, second.state.id);
  assert.deepEqual((await (await app.request('/api/workspace')).json()).state, original.state);
  const legacy = app.store.read(); assert.notEqual(legacy.state.id, second.state.id); assert.notEqual(legacy.state.id, original.state.id);
  assert.equal((await fetch(`${app.url}/p/legacy-publication`)).status, 404);
});
test('logout revokes the exact server session and expired sessions cannot access records', async t => {
  const app = await testApplication(t); assert.equal((await app.request('/api/auth/logout', { method: 'POST' })).status, 200);
  assert.equal((await app.request('/api/workspace')).status, 401);
  const response = await app.post('/api/auth/login', { email: app.user.email, password: PASSWORD }); const request = app.client(cookieFrom(response));
  app.store.database.prepare('UPDATE sessions SET expires_at = 0').run(); assert.equal((await request('/api/workspace')).status, 401);
});
test('failed sign-ins are rate-limited', async t => {
  const app = await testApplication(t);
  for (let i = 0; i < 10; i++) assert.equal((await app.post('/api/auth/login', { email: app.user.email, password: 'wrong' })).status, 401);
  assert.equal((await app.post('/api/auth/login', { email: app.user.email, password: PASSWORD })).status, 429);
});
test('Google button configuration never exposes secrets and missing credentials do not fake a login', async t => {
  const app = await testApplication(t); const data = await (await fetch(`${app.url}/api/auth/session`)).json();
  assert.equal(data.googleEnabled, false); assert.equal(data.user, null); assert.ok(!JSON.stringify(data).includes('googleClientSecret'));
  assert.equal((await fetch(`${app.url}/api/auth/google/start`, { redirect: 'manual' })).status, 503);
});
test('production Google authorization URL contains PKCE S256, state and nonce', async t => {
  const app = await testApplication(t, { config: { googleClientId: 'configured-client', googleClientSecret: 'test-only-secret' } });
  const response = await fetch(`${app.url}/api/auth/google/start`, { redirect: 'manual' });
  assert.equal(response.status, 302); const location = new URL(response.headers.get('location'));
  assert.equal(location.origin, 'https://accounts.google.com'); assert.equal(location.searchParams.get('client_id'), 'configured-client');
  assert.equal(location.searchParams.get('redirect_uri'), `${app.url}/api/auth/google/callback`);
  assert.equal(location.searchParams.get('code_challenge_method'), 'S256');
  const pending = app.store.database.prepare('SELECT * FROM oauth_states').get();
  assert.equal(location.searchParams.get('nonce'), pending.nonce);
  assert.equal(createHash('sha256').update(pending.verifier).digest('base64url'), location.searchParams.get('code_challenge'));
  assert.notEqual(location.searchParams.get('state'), pending.state_hash);
});

async function googleApp(t, options = {}) {
  let pending;
  const provider = {
    authorization(input) { pending = input; return `https://accounts.google.com/o/oauth2/v2/auth?state=${input.state}&nonce=${input.nonce}`; },
    async exchange(input) {
      assert.equal(input.code, 'test-code'); assert.equal(input.verifier, pending.verifier);
      if (options.rejectToken) throw new Error('Invalid token');
      return { sub: 'google-verified-subject', email: options.email || 'google@example.test', email_verified: options.verified !== false, name: 'Google User', nonce: options.wrongNonce ? 'wrong' : pending.nonce };
    },
  };
  const app = await testApplication(t, { config: { googleClientId: 'configured-client', googleClientSecret: 'test-only-secret' }, googleProvider: provider });
  async function start(link = false, cookie = '') {
    const response = await fetch(`${app.url}/api/auth/google/start${link ? '?link=1' : ''}`, { headers: { Cookie: cookie }, redirect: 'manual' });
    assert.equal(response.status, 302); assert.ok(pending.verifier.length >= 43); assert.ok(pending.nonce.length >= 43);
    return { state: new URL(response.headers.get('location')).searchParams.get('state'), cookie: cookieFrom(response) };
  }
  const finish = (flow, extraCookie = '') => fetch(`${app.url}/api/auth/google/callback?state=${flow.state}&code=test-code`, { headers: { Cookie: `${flow.cookie}; ${extraCookie}` }, redirect: 'manual' });
  return { ...app, start, finish };
}
test('verified Google flow creates an isolated account, binds to the browser and consumes state once', async t => {
  const app = await googleApp(t); const flow = await app.start();
  const forged = await app.finish({ ...flow, cookie: 'leleka_oauth=wrong' }); assert.match(forged.headers.get('location'), /google_state/);
  const response = await app.finish(flow); assert.equal(response.status, 302); assert.equal(new URL(response.headers.get('location')).search, '');
  const request = app.client(cookieFrom(response)); const session = await (await request('/api/auth/session')).json();
  assert.equal(session.user.email, 'google@example.test'); assert.equal(session.user.googleLinked, true); assert.equal(session.user.emailVerified, true);
  assert.notEqual(session.user.id, app.user.id); assert.ok(app.store.read(accountKey(session.user.id)));
  const replay = await app.finish(flow); assert.match(replay.headers.get('location'), /google_state/);
});
for (const options of [{ wrongNonce: true }, { verified: false }, { rejectToken: true }]) {
  test(`Google rejects untrusted claims: ${Object.keys(options)[0]}`, async t => {
    const app = await googleApp(t, options); const response = await app.finish(await app.start());
    assert.match(response.headers.get('location'), /google_failed/); assert.equal(app.store.database.prepare('SELECT count(*) AS n FROM users').get().n, 1);
  });
}
test('Google cannot silently take over an existing password account; explicit signed-in linking works', async t => {
  const app = await googleApp(t, { email: 'owner@example.test' });
  const denied = await app.finish(await app.start()); assert.match(denied.headers.get('location'), /google_existing_email/);
  const flow = await app.start(true, app.cookie); const linked = await app.finish(flow, app.cookie);
  assert.equal(new URL(linked.headers.get('location')).search, '');
  const session = await (await app.client(cookieFrom(linked))('/api/auth/session')).json(); assert.equal(session.user.id, app.user.id); assert.equal(session.user.googleLinked, true);
});
test('Google linking is rejected if the signed-in account changes before callback', async t => {
  const app = await googleApp(t); const flow = await app.start(true, app.cookie); const other = await app.register('second@example.test');
  const denied = await app.finish(flow, other.cookie); assert.match(denied.headers.get('location'), /google_link/);
  assert.equal(app.store.database.prepare('SELECT google_sub FROM users WHERE id = ?').get(app.user.id).google_sub, null);
});
