import { clone, mergeWorkspaces, validateWorkspace } from './model.mjs';

export async function getRemote(url = '') {
  const response = await fetch(`${url}/api/workspace`, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`Сервер недоступний (${response.status}).`);
  const data = await response.json(); validateWorkspace(data.state); return data;
}
export async function syncWorkspace({ state, base, revision, url = '', choices = {}, mode = 'both' }) {
  const remote = await getRemote(url);
  if (!base && state.id !== remote.state.id) return { foreign: true, remote };
  const { value, conflicts } = mergeWorkspaces(base ?? remote.state, state, remote.state, choices);
  if (conflicts.length) return { conflicts, remote };
  if (mode === 'pull') return { state: value, base: clone(remote.state), revision: remote.revision };
  if (JSON.stringify(value) === JSON.stringify(remote.state)) return { state: value, base: clone(value), revision: remote.revision };
  const response = await fetch(`${url}/api/workspace`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ state: value, revision: remote.revision }), signal: AbortSignal.timeout(15000) });
  if (response.status === 409) throw new Error('Сервер змінився під час синхронізації. Повтори дію — локальні зміни збережено.');
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Помилка синхронізації (${response.status}).`);
  return { state: value, base: clone(value), revision: data.revision };
}
