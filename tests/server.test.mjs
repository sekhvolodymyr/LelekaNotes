import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { once } from 'node:events';
import { createApplication } from '../server/index.mjs';
import { clone, current, commit, makeWorkspace } from '../core/model.mjs';

async function app(t) {
  const dir = await mkdtemp(join(tmpdir(), 'lelekanotes-test-'));
  const { server } = createApplication({ dataDirectory: dir }); server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(async () => { await new Promise(resolve => server.close(resolve)); const target = resolve(dir); if (target.startsWith(resolve(tmpdir()) + sep)) await rm(target, { recursive: true, force: true }); });
  return `http://127.0.0.1:${server.address().port}`;
}
test('SQLite persists updates and CAS rejects stale writers without losing the first update', async t => {
  const url = await app(t); const initial = await (await fetch(`${url}/api/workspace`)).json();
  const state = clone(initial.state); current(state.journals[0]).data.entries[0].title = 'Persisted'; commit(state.journals[0]);
  const write = data => fetch(`${url}/api/workspace`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  assert.equal((await write({ state, revision: initial.revision })).status, 200);
  assert.equal((await write({ state: initial.state, revision: initial.revision })).status, 409);
  const saved = await (await fetch(`${url}/api/workspace`)).json(); assert.equal(current(saved.state.journals[0]).data.entries[0].title, 'Persisted');
});
test('foreign workspace requires explicit replace and a current revision', async t => {
  const url = await app(t); const other = makeWorkspace({ samples: false });
  const send = replace => fetch(`${url}/api/workspace`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ state: other, revision: 0, replace }) });
  assert.equal((await send(false)).status, 409); assert.equal((await send(true)).status, 200);
});
test('cross-origin writes and malformed imports are rejected', async t => {
  const url = await app(t);
  assert.equal((await fetch(`${url}/api/workspace`, { method: 'PUT', headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' }, body: '{}' })).status, 403);
  assert.equal((await fetch(`${url}/api/workspace`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: '{' })).status, 400);
});
test('publication is an escaped immutable snapshot, never a full workspace response', async t => {
  const url = await app(t); const initial = await (await fetch(`${url}/api/workspace`)).json();
  const state = initial.state; const source = current(state.journals[0]).data.entries[0];
  const snapshot = clone(source); snapshot.title = '<script>alert(1)</script>'; state.publications.push({ id: 'test', entry: snapshot, metrics: [] });
  source.blocks[0].text = 'PRIVATE_NEW_CONTENT';
  await fetch(`${url}/api/workspace`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ state, revision: initial.revision }) });
  const response = await fetch(`${url}/p/test`); const html = await response.text();
  assert.equal(response.status, 200); assert.ok(html.includes('&lt;script&gt;')); assert.ok(!html.includes('<script>')); assert.ok(!html.includes('PRIVATE_NEW_CONTENT')); assert.ok(!html.includes('commits'));
});
