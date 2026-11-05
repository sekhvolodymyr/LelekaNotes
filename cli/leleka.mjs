#!/usr/bin/env node
import { resolve, join, sep, basename } from 'node:path';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { openStore } from '../server/storage.mjs';
import { executeCommand, HELP } from '../core/commands.mjs';
import { clone, makeWorkspace, validateWorkspace, current, commit, isDirty, fromMarkdown, toMarkdown, now, today } from '../core/model.mjs';
import { getRemote, syncWorkspace, remoteHeaders } from '../core/sync.mjs';
import { cliAuthentication } from './auth.mjs';

const args = process.argv.slice(2);
const dirIndex = args.indexOf('--data-dir');
const directory = resolve(dirIndex >= 0 ? args.splice(dirIndex, 2)[1] : process.env.LELEKA_CLI_DIR || '.leleka');
const urlIndex = args.indexOf('--server');
const overrideUrl = urlIndex >= 0 ? args.splice(urlIndex, 2)[1] : null;
let store;
try {
  if (['--help', 'help'].includes(args[0]) || !args.length) { console.log(`${HELP}\n\nАвторизація: leleka auth login --email <email>\nleleka auth status / logout\nCLI: --data-dir <папка>, --server http://127.0.0.1:5173\nleleka clone <url>\nleleka export <backup.json>\nleleka import <backup.json>\nleleka push --replace  (з резервною копією серверного стану)`); process.exit(0); }
  store = openStore(directory, 'cli.db');
  const authentication = await cliAuthentication(store, args, overrideUrl);
  if (authentication.handled) { console.log(authentication.output); } else {
  const credentials = authentication.credentials;
  const auth = { token: credentials.token, userId: credentials.user.id };
  const localKey = `local:${credentials.user.id}`;
  let document = store.read(localKey)?.state;
  const save = () => store.write(document, 0, localKey);
  if (args[0] === 'clone') {
    if (document) throw new Error('У цій папці вже є локальна копія. Обери іншу через --data-dir.');
    const remoteUrl = new URL(overrideUrl || args[1] || credentials.url).origin;
    if (remoteUrl !== credentials.url) throw new Error('Для цього сервера потрібен окремий вхід.');
    const remote = await getRemote(remoteUrl, auth);
    document = { state: remote.state, base: clone(remote.state), revision: remote.revision, url: remoteUrl, journalId: remote.state.journals[0]?.id };
    save(); console.log(`LelekaNotes: скопійовано ${remote.state.journals.length} щоденники. Дані: ${directory}`);
  } else {
    if (!document) throw new Error('Спочатку виконай leleka clone http://127.0.0.1:5173');
    if (overrideUrl) document.url = overrideUrl.replace(/\/$/, '');
    if (document.url !== credentials.url) throw new Error('Локальна копія належить іншому серверу. Створи окрему clone-копію.');
    if (args[0] === 'export') {
      if (!args[1]) throw new Error('Вкажи шлях до backup.json.');
      await writeFile(resolve(args[1]), JSON.stringify({ format: 'lelekanotes-backup', version: 1, exportedAt: now(), workspace: document.state }, null, 2), { flag: 'wx', mode: 0o600 });
      console.log(`Експортовано: ${resolve(args[1])}`);
    } else if (args[0] === 'import') {
      if (!args[1]) throw new Error('Вкажи шлях до backup.json.');
      const raw = JSON.parse(await readFile(resolve(args[1]), 'utf8')); const state = validateWorkspace(raw.workspace || raw);
      const backup = join(directory, `before-import-${Date.now()}.json`);
      await writeFile(backup, JSON.stringify(document.state), { flag: 'wx', mode: 0o600 });
      document.state = state; document.journalId = state.journals[0]?.id; save();
      console.log(`Імпортовано локально. Попередня копія: ${backup}. Для іншого простору на сервері потрібен push --replace.`);
    } else if (['push', 'pull'].includes(args[0])) {
      for (const j of document.state.journals) if (isDirty(j)) commit(j, { message: 'Перед синхронізацією', kind: 'auto', author: document.state.profile.name });
      save();
      if (args.includes('--replace')) {
        if (args[0] !== 'push') throw new Error('--replace доступний лише для push.');
        const remote = await getRemote(document.url, auth);
        const backup = join(directory, `server-before-replace-${Date.now()}.json`);
        await writeFile(backup, JSON.stringify(remote.state), { flag: 'wx', mode: 0o600 });
        const response = await fetch(`${document.url}/api/workspace`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...remoteHeaders(auth) }, body: JSON.stringify({ state: document.state, revision: remote.revision, replace: true }), signal: AbortSignal.timeout(15000) });
        const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Сервер змінився. Повтори заміну.');
        document.base = clone(document.state); document.revision = result.revision; save();
        console.log(`Серверний простір замінено. Попередня копія: ${backup}`);
      } else {
        const result = await syncWorkspace({ ...document, url: document.url, mode: args[0], ...auth });
        if (result.foreign) throw new Error('На сервері інший простір. Використай іншу папку для clone або явний push --replace.');
        if (result.conflicts?.length) {
          const report = join(directory, `conflicts-${Date.now()}.json`);
          await writeFile(report, JSON.stringify(result.conflicts, null, 2), { flag: 'wx', mode: 0o600 });
          throw new Error(`Конфлікти (${result.conflicts.length}). Локальні дані не замінено. Звіт: ${report}. Узгодь текст із серверною версією та повтори синхронізацію.`);
        }
        Object.assign(document, result); save(); console.log(`Синхронізовано · серверна ревізія ${result.revision}`);
      }
    } else if (args[0] === 'entry' && args[1] === 'edit' && !args.includes('--body')) {
      const j = document.state.journals.find(j => j.id === document.journalId);
      const entries = current(j).data.entries.filter(e => e.id.startsWith(args[2] || '\0'));
      if (entries.length !== 1) throw new Error('Вкажи однозначний ID запису.');
      const entry = entries[0]; const temp = await mkdtemp(join(tmpdir(), 'lelekanotes-'));
      const path = join(temp, 'entry.md');
      try {
        await writeFile(path, toMarkdown(entry), { mode: 0o600 });
        const editor = process.env.VISUAL || process.env.EDITOR || (process.platform === 'win32' ? 'notepad.exe' : 'vi');
        // Execute one explicitly configured binary, never interpolate journal text into a shell.
        const result = spawnSync(editor, [path], { stdio: 'inherit', shell: false });
        if (result.error || result.status !== 0) throw new Error('Редактор не завершив роботу. EDITOR має містити шлях до виконуваного файлу без аргументів.');
        fromMarkdown(await readFile(path, 'utf8'), entry); save();
        console.log('Чернетку збережено локально. Виконай leleka commit -m "Опис".');
      } finally { const target = resolve(temp); if (target.startsWith(resolve(tmpdir()) + sep) && basename(target).startsWith('lelekanotes-')) await rm(target, { recursive: true, force: true }); }
    } else {
      const result = executeCommand(document.state, args, document.journalId);
      document.state = result.state; document.journalId = result.journalId; save(); console.log(result.output);
    }
  }
  }
} catch (error) { console.error(`LelekaNotes: ${error.message}`); process.exitCode = 1; }
finally { store?.close(); }
