import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@libsql/client';
import { openCloudStore } from '../server/cloud-storage.mjs';
import { createApplication } from '../server/index.mjs';
import { accountKey } from '../server/auth.mjs';

test('cloud adapter supports account transactions, durable sessions and concurrent revision checks', async t => {
  const client = createClient({ url: 'file::memory:' });
  const storage = await openCloudStore({ client });
  const { server } = createApplication({ storage });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}`;
  const response = await fetch(`${url}/api/auth/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Leleka-Request': '1' },
    body: JSON.stringify({ name: 'Cloud test', email: 'cloud@example.test', password: 'Test-cloud-password-2026' }),
  });
  assert.equal(response.status, 200);
  const { user } = await response.json();
  const cookie = response.headers.get('set-cookie').split(';')[0];
  const workspace = await storage.read(accountKey(user.id));
  assert.ok(workspace.state);
  const writes = await Promise.all([storage.compareAndSwap(workspace.state, 0, false, accountKey(user.id)), storage.compareAndSwap(workspace.state, 0, false, accountKey(user.id))]);
  assert.equal(writes.filter(result => result.ok).length, 1);
  assert.equal((await storage.read(accountKey(user.id))).revision, 1);
  const session = await fetch(`${url}/api/auth/session`, { headers: { Cookie: cookie } });
  assert.equal((await session.json()).user.id, user.id);
  assert.equal((await fetch(`${url}/api/workspace`)).status, 401);
  await assert.rejects(storage.createAccount([user.id, 'duplicate@example.test', 'duplicate', null, null, 0, Date.now()], workspace.state, 'orphan'));
  assert.equal(await storage.read('orphan'), null);
  assert.equal(await storage.consumeLimit('test', 1, 60000), true);
  assert.equal(await storage.consumeLimit('test', 1, 60000), false);
  await storage.clearLimit('test');
  assert.equal(await storage.consumeLimit('test', 1, 60000), true);
});
