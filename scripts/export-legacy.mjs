import { resolve, join } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { openStore } from '../server/storage.mjs';
const directory = resolve(process.env.LELEKA_DATA_DIR || '.leleka');
const store = openStore(directory);
try {
  const legacy = store.read();
  if (!legacy) throw new Error('Старий серверний простір не знайдено.');
  const output = resolve(process.argv[2] || join(directory, 'legacy-backup.json'));
  await writeFile(output, JSON.stringify({ format: 'lelekanotes-backup', version: 1, workspace: legacy.state }, null, 2), { flag: 'wx', mode: 0o600 });
  console.log(`Копію старого щоденника збережено: ${output}`);
} catch (error) { console.error(error.message); process.exitCode = 1; }
finally { store.close(); }
