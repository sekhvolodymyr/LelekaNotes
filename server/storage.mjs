import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { makeWorkspace, validateWorkspace } from '../core/model.mjs';

export function openStore(directory, filename = 'server.db') {
  mkdirSync(directory, { recursive: true });
  const db = new DatabaseSync(join(directory, filename));
  db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS documents (key TEXT PRIMARY KEY, value TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0)');
  const select = db.prepare('SELECT value, revision FROM documents WHERE key = ?');
  const upsert = db.prepare('INSERT INTO documents(key,value,revision) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, revision=excluded.revision');
  return {
    database: db,
    createAccount(values, state, key) {
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare('INSERT INTO users(id,email,name,password_hash,google_sub,email_verified,created_at) VALUES(?,?,?,?,?,?,?)').run(...values);
        this.write(state, 0, key);
        db.exec('COMMIT');
      } catch (error) { db.exec('ROLLBACK'); throw error; }
    },
    read(key = 'workspace') { const row = select.get(key); return row ? { state: JSON.parse(row.value), revision: row.revision } : null; },
    write(state, revision, key = 'workspace') { upsert.run(key, JSON.stringify(state), revision); },
    remove(key) { db.prepare('DELETE FROM documents WHERE key = ?').run(key); },
    ensure() { if (!this.read()) this.write(makeWorkspace(), 0); return this.read(); },
    compareAndSwap(state, expected, allowReplace = false, key = 'workspace') {
      validateWorkspace(state);
      db.exec('BEGIN IMMEDIATE');
      try {
        const current = this.read(key);
        if (!current || current.revision !== expected || (!allowReplace && current.state.id !== state.id)) { db.exec('ROLLBACK'); return { ok: false, ...current }; }
        this.write(state, expected + 1, key); db.exec('COMMIT');
        return { ok: true, revision: expected + 1, state };
      } catch (error) { db.exec('ROLLBACK'); throw error; }
    },
    close() { db.close(); },
  };
}
