import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { createApplication } from '../server/index.mjs';
const directory = await mkdtemp(join(tmpdir(), 'lelekanotes-e2e-'));
const { server } = createApplication({ dataDirectory: directory, config: { appUrl: null, googleClientId: '', googleClientSecret: '' } });
server.listen(5191, '127.0.0.1', () => console.log('LelekaNotes isolated test server: 5191'));
async function close() { server.close(async () => { const target = resolve(directory); if (target.startsWith(resolve(tmpdir()) + sep)) await rm(target, { recursive: true, force: true }); process.exit(0); }); }
process.on('SIGTERM', close); process.on('SIGINT', close);
