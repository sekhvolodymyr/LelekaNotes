import { createClient } from '@libsql/client/http';
import { validateWorkspace } from '../core/model.mjs';

// No replicas or local files: every function instance uses the same durable database.
export async function openCloudStore({ url, authToken, client: suppliedClient } = {}) {
  const client = suppliedClient || createClient({ url, authToken });
  await client.batch([
    'CREATE TABLE IF NOT EXISTS documents (key TEXT PRIMARY KEY, value TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0)',
    'CREATE TABLE IF NOT EXISTS rate_limits (key TEXT PRIMARY KEY, count INTEGER NOT NULL, expires_at INTEGER NOT NULL)',
  ], 'write');
  const database = {
    exec: sql => client.executeMultiple(sql),
    prepare: sql => ({
      async get(...args) { return (await client.execute({ sql, args })).rows[0]; },
      async run(...args) { return client.execute({ sql, args }); },
    }),
  };
  return {
    database,
    async read(key = 'workspace') {
      const row = await database.prepare('SELECT value, revision FROM documents WHERE key = ?').get(key);
      return row ? { state: JSON.parse(row.value), revision: Number(row.revision) } : null;
    },
    async createAccount(values, state, key) {
      await client.batch([
        { sql: 'INSERT INTO users(id,email,name,password_hash,google_sub,email_verified,created_at) VALUES(?,?,?,?,?,?,?)', args: values },
        { sql: 'INSERT INTO documents(key,value,revision) VALUES(?,?,0)', args: [key, JSON.stringify(state)] },
      ], 'write');
    },
    async consumeLimit(key, max, window) {
      const now = Date.now();
      const row = await database.prepare(`INSERT INTO rate_limits(key,count,expires_at) VALUES(?,1,?)
        ON CONFLICT(key) DO UPDATE SET count=CASE WHEN expires_at <= ? THEN 1 ELSE count+1 END,
        expires_at=CASE WHEN expires_at <= ? THEN excluded.expires_at ELSE expires_at END RETURNING count`).get(key, now + window, now, now);
      return Number(row.count) <= max;
    },
    async clearLimit(key) { await database.prepare('DELETE FROM rate_limits WHERE key = ?').run(key); },
    async compareAndSwap(state, expected, allowReplace = false, key = 'workspace') {
      validateWorkspace(state);
      const row = await database.prepare(`UPDATE documents SET value = ?, revision = revision + 1
        WHERE key = ? AND revision = ? AND (? = 1 OR json_extract(value, '$.id') = ?) RETURNING revision`)
        .get(JSON.stringify(state), key, expected, allowReplace ? 1 : 0, state.id);
      if (row) return { ok: true, state, revision: Number(row.revision) };
      return { ok: false, ...await this.read(key) };
    },
    close() { client.close(); },
  };
}
