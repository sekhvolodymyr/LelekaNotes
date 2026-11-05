import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { once } from 'node:events';
import { createApplication } from '../server/index.mjs';
import { accountKey } from '../server/auth.mjs';
import { makeWorkspace } from '../core/model.mjs';

export const PASSWORD = 'Test-password-2026';
export const cookieFrom = response => response.headers.getSetCookie().map(value => value.split(';')[0]).join('; ');
export async function testApplication(t, { config = {}, googleProvider, samples = true } = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'lelekanotes-auth-test-'));
  const { server, store } = createApplication({ dataDirectory: directory, config: { appUrl: null, googleClientId: '', googleClientSecret: '', ...config }, googleProvider });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(async () => { await new Promise(resolve => server.close(resolve)); const target = resolve(directory); if (target.startsWith(resolve(tmpdir()) + sep)) await rm(target, { recursive: true, force: true }); });
  const url = `http://127.0.0.1:${server.address().port}`;
  const client = cookie => (path, init = {}) => fetch(url + path, { ...init, headers: { 'X-Leleka-Request': '1', Cookie: cookie, ...init.headers } });
  const post = (path, body) => fetch(url + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Leleka-Request': '1' }, body: JSON.stringify(body) });
  async function register(email = 'owner@example.test', name = 'Власник') {
    const response = await post('/api/auth/register', { email, name, password: PASSWORD });
    const data = await response.json(); if (!response.ok) throw new Error(data.error);
    const cookie = cookieFrom(response); return { user: data.user, cookie, request: client(cookie), response };
  }
  const owner = await register();
  if (samples) { const state = makeWorkspace(); store.write(state, 0, accountKey(owner.user.id)); }
  return { directory, server, store, url, ...owner, post, register, client };
}
