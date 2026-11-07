import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { testApplication } from './helpers.mjs';
import policy from '../desktop/policy.cjs';

test('desktop navigation trusts only the exact application origin and HTTP(S) external links', () => {
  assert.equal(policy.sameApp('https://lelekanotes.vercel.app/api/auth/session'), true);
  for (const url of ['https://lelekanotes.vercel.app.evil.test', 'https://attacker@lelekanotes.vercel.app', 'file:///C:/private', 'javascript:alert(1)', 'http://lelekanotes.vercel.app']) assert.equal(policy.sameApp(url), false);
  assert.equal(policy.externalUrl('https://example.com/path'), true);
  assert.equal(policy.externalUrl('javascript:alert(1)'), false);
  assert.equal(policy.externalUrl('file:///C:/private'), false);
});

test('browser-to-desktop sign-in needs approval, PKCE, expiry and one-time consumption', async t => {
  const app = await testApplication(t);
  const id = randomBytes(32).toString('base64url'); const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const post = (path, data) => app.post(`/api/auth/desktop/${path}`, data);
  const start = await post('start', { id, challenge }); assert.equal(start.status, 200);
  assert.equal(new URL((await start.json()).url).searchParams.get('desktopConnect'), id);
  assert.equal((await post('exchange', { id, verifier })).status, 202);
  assert.equal((await post('approve', { id })).status, 401);
  assert.equal((await app.request('/api/auth/desktop/approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) })).status, 200);
  assert.equal((await post('exchange', { id, verifier: randomBytes(32).toString('base64url') })).status, 410);
  const approved = await post('exchange', { id, verifier }); assert.equal(approved.status, 200);
  const session = await approved.json(); assert.equal(session.user.id, app.user.id); assert.match(session.token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal((await post('exchange', { id, verifier })).status, 410);
  const authenticated = await fetch(`${app.url}/api/workspace`, { headers: { Authorization: `Bearer ${session.token}` } }); assert.equal(authenticated.status, 200);
  const expiredId = randomBytes(32).toString('base64url'); await post('start', { id: expiredId, challenge });
  app.store.database.prepare('UPDATE desktop_flows SET expires_at = 0 WHERE id = ?').run(expiredId);
  assert.equal((await post('exchange', { id: expiredId, verifier })).status, 410);
});
