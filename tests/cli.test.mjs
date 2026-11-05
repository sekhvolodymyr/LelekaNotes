import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { testApplication, PASSWORD } from './helpers.mjs';
import { current } from '../core/model.mjs';
const exec = promisify(execFile);

test('authenticated CLI clone → new → commit → pull → push shares only its own account', async t => {
  const app = await testApplication(t);
  const cli = async (args, env = {}) => (await exec(process.execPath, ['cli/leleka.mjs', '--data-dir', join(app.directory, 'client'), ...args], { encoding: 'utf8', env: { ...process.env, ...env } })).stdout;
  assert.match(await cli(['auth', 'login', '--server', app.url, '--email', app.user.email], { LELEKA_PASSWORD: PASSWORD, LELEKA_TOKEN: '' }), /Вхід виконано/);
  assert.match(await cli(['clone', app.url]), /скопійовано/);
  assert.match(await cli(['entry', 'new', 'Реальний CLI запис', '--body', 'Думка через системний термінал']), /Створено запис/);
  assert.match(await cli(['commit', '-m', 'CLI milestone']), /CLI milestone/);
  await cli(['pull']);
  let remote = await (await app.request('/api/workspace')).json();
  assert.equal(current(remote.state.journals[0]).data.entries.some(e => e.title === 'Реальний CLI запис'), false);
  await cli(['push']); remote = await (await app.request('/api/workspace')).json();
  assert.equal(current(remote.state.journals[0]).data.entries.some(e => e.title === 'Реальний CLI запис'), true);
  assert.match(await cli(['entry', 'list']), /Реальний CLI запис/);
  const other = await app.register('other@example.test');
  assert.equal((await (await other.request('/api/workspace')).json()).state.journals[0].branches[0].data.entries.length, 0);
  await cli(['auth', 'logout']);
  await assert.rejects(cli(['status']), /auth login/);
});
test('CLI accepts a user-generated token without printing it or sending it to a different server', async t => {
  const app = await testApplication(t);
  const { token } = await (await app.request('/api/auth/cli-token', { method: 'POST' })).json();
  const cli = async args => exec(process.execPath, ['cli/leleka.mjs', '--data-dir', join(app.directory, 'client'), ...args], { encoding: 'utf8', env: { ...process.env, LELEKA_TOKEN: token } });
  const result = await cli(['auth', 'login', '--server', app.url]);
  assert.ok(!result.stdout.includes(token));
  assert.match((await cli(['clone'])).stdout, /скопійовано/);
  await assert.rejects(cli(['clone', 'http://127.0.0.1:1']), /окремий вхід/);
});
