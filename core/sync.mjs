import { clone, mergeWorkspaces, validateWorkspace } from './model.mjs';

export function remoteHeaders({ token, userId } = {}) {
  return { 'X-Leleka-Request': '1', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(userId ? { 'X-Leleka-User': userId } : {}) };
}
async function responseError(response) {
  const data = await response.json().catch(() => ({}));
  if ((response.status === 401 || data.code === 'ACCOUNT_CHANGED') && typeof window !== 'undefined') window.dispatchEvent(new Event('leleka-auth-expired'));
  return new Error(data.error || `Сервер недоступний (${response.status}).`);
}
export async function getRemote(url = '', auth = {}) {
  const response = await fetch(`${url}/api/workspace`, { headers: remoteHeaders(auth), cache: 'no-store', signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw await responseError(response);
  const data = await response.json(); validateWorkspace(data.state); return data;
}
export async function syncWorkspace({ state, base, revision, url = '', choices = {}, mode = 'both', token, userId }) {
  const remote = await getRemote(url, { token, userId });
  if (state.id !== remote.state.id || (base && base.id !== state.id)) return { foreign: true, remote };
  const { value, conflicts } = mergeWorkspaces(base ?? remote.state, state, remote.state, choices);
  if (conflicts.length) return { conflicts, remote };
  if (mode === 'pull') return { state: value, base: clone(remote.state), revision: remote.revision };
  if (JSON.stringify(value) === JSON.stringify(remote.state)) return { state: value, base: clone(value), revision: remote.revision };
  const response = await fetch(`${url}/api/workspace`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...remoteHeaders({ token, userId }) }, body: JSON.stringify({ state: value, revision: remote.revision }), signal: AbortSignal.timeout(15000) });
  if (!response.ok && response.status !== 409) throw await responseError(response);
  if (response.status === 409) throw new Error('Сервер змінився під час синхронізації. Повтори дію — локальні зміни збережено.');
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Помилка синхронізації (${response.status}).`);
  return { state: value, base: clone(value), revision: data.revision };
}
