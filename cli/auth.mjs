import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { remoteHeaders } from '../core/sync.mjs';

function normalized(raw) {
  const url = new URL(raw);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('Вкажи адресу сервера без пароля, параметрів або шляху.');
  if (url.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw new Error('Для віддаленого входу потрібен HTTPS.');
  return url.origin;
}
async function prompt(label, secret = false) {
  if (!process.stdin.isTTY) throw new Error(secret ? 'Задай LELEKA_PASSWORD або LELEKA_TOKEN локально, без аргументів командного рядка.' : 'Вкажи --email або LELEKA_EMAIL.');
  let muted = false;
  const output = new Writable({ write(chunk, encoding, callback) { if (!muted) process.stdout.write(chunk); callback(); } });
  const input = createInterface({ input: process.stdin, output, terminal: true });
  try { process.stdout.write(label); muted = secret; return await input.question(''); }
  finally { muted = false; input.close(); if (secret) process.stdout.write('\n'); }
}
export async function cliAuthentication(store, args, overrideUrl) {
  let credentials = store.read('credentials')?.state;
  if (args[0] === 'auth') {
    if (args[1] === 'status') return { handled: true, output: credentials ? `${credentials.user.email} · ${credentials.url}\nСесія до ${new Date(credentials.expiresAt).toISOString()}` : 'Вхід не виконано.' };
    const url = normalized(overrideUrl || credentials?.url || 'http://127.0.0.1:5173');
    if (args[1] === 'logout') {
      if (credentials) {
        if (url !== credentials.url) throw new Error('Сесія належить іншому серверу.');
        const response = await fetch(`${url}/api/auth/logout`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...remoteHeaders({ token: credentials.token }) }, body: '{}', signal: AbortSignal.timeout(10000) });
        if (!response.ok) throw new Error('Не вдалося відкликати сесію на сервері.');
      }
      store.remove('credentials'); return { handled: true, output: 'Сесію CLI завершено. Локальні копії залишилися на диску.' };
    }
    if (args[1] !== 'login') throw new Error('Використай leleka auth login, status або logout.');
    let data;
    if (process.env.LELEKA_TOKEN || args.includes('--token')) {
      const personalToken = process.env.LELEKA_TOKEN || await prompt('Токен CLI: ', true);
      if (credentials && personalToken === credentials.token && url !== credentials.url) throw new Error('Не використовуй токен іншого сервера. Створи окремий токен для цієї адреси.');
      const response = await fetch(`${url}/api/auth/session`, { headers: remoteHeaders({ token: personalToken }), signal: AbortSignal.timeout(10000) });
      data = await response.json(); if (!response.ok || !data.user) throw new Error('Токен недійсний або сесія завершилася.');
      data.token = personalToken;
    } else {
      const at = args.indexOf('--email');
      const email = at >= 0 ? args[at + 1] : process.env.LELEKA_EMAIL || await prompt('Email: ');
      const password = process.env.LELEKA_PASSWORD || await prompt('Пароль: ', true);
      const response = await fetch(`${url}/api/auth/cli/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...remoteHeaders() }, body: JSON.stringify({ email, password }), signal: AbortSignal.timeout(15000) });
      data = await response.json(); if (!response.ok) throw new Error(data.error || 'Не вдалося увійти.');
    }
    credentials = { user: data.user, token: data.token, expiresAt: data.expiresAt, url };
    store.write(credentials, 0, 'credentials');
    return { handled: true, output: `Вхід виконано: ${data.user.email}. Токен збережено лише в локальній базі CLI.` };
  }
  if (!credentials || credentials.expiresAt <= Date.now()) throw new Error('Спочатку виконай leleka auth login --email <email>.');
  const selected = normalized(overrideUrl || (args[0] === 'clone' && args[1] ? args[1] : credentials.url));
  if (selected !== credentials.url) throw new Error('Для цього сервера потрібен окремий вхід через leleka auth login --server <url>.');
  return { handled: false, credentials };
}
