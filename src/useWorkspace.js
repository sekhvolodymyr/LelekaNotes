import { useCallback, useEffect, useRef, useState } from 'react';
import { clone, makeWorkspace, validateWorkspace, commit, isDirty } from '../core/model.mjs';
import { getRemote, syncWorkspace } from '../core/sync.mjs';
import { loadLocal, saveLocal } from './persistence.js';

export function useWorkspace() {
  const [document, setDocument] = useState(null);
  const [error, setError] = useState('');
  const [storage, setStorage] = useState('Завантаження…');
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  const lock = useRef(false);
  const install = useCallback(next => { ref.current = next; setDocument(next); }, []);
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const local = await loadLocal();
        if (local) { validateWorkspace(local.state); if (active) install(local); return; }
        try {
          const remote = await getRemote();
          if (active) install({ state: remote.state, base: clone(remote.state), revision: remote.revision });
        } catch { if (active) install({ state: makeWorkspace(), base: null, revision: 0 }); }
      } catch (e) { if (active) { setError(e.message); setStorage('Локальне сховище недоступне'); } }
    })();
    return () => { active = false; };
  }, [install]);
  useEffect(() => {
    if (!document) return;
    let active = true;
    setStorage('Зберігаємо локально…');
    saveLocal(document).then(() => { if (active) setStorage('Збережено локально'); }).catch(e => { if (active) { setStorage('Помилка збереження'); setError(e.message); } });
    return () => { active = false; };
  }, [document]);
  const update = useCallback(fn => {
    if (!ref.current) return;
    try {
      const next = clone(ref.current);
      fn(next.state);
      install(next);
      return next.state;
    } catch (e) { setError(e.message); return null; }
  }, [install]);
  const replace = useCallback(state => {
    validateWorkspace(state);
    install({ state, base: ref.current?.base ?? null, revision: ref.current?.revision ?? 0 });
  }, [install]);
  const sync = useCallback(async (choices = {}, mode = 'both') => {
    if (lock.current || !ref.current) return null;
    lock.current = true; setBusy(true);
    try {
      const prepared = clone(ref.current);
      for (const j of prepared.state.journals) if (isDirty(j)) commit(j, { message: 'Перед синхронізацією', kind: 'auto', author: prepared.state.profile.name });
      install(prepared);
      await saveLocal(prepared);
      const result = await syncWorkspace({ ...prepared, choices, mode });
      if (result.conflicts || result.foreign) return result;
      // UI is inert during sync; never overwrite programmatic edits made meanwhile.
      if (ref.current !== prepared) throw new Error('Є нові локальні зміни. Повтори синхронізацію.');
      install({ state: result.state, base: result.base, revision: result.revision });
      await saveLocal(ref.current);
      return result;
    } catch (e) { setError(`Синхронізація: ${e.message}`); return null; }
    finally { lock.current = false; setBusy(false); }
  }, [install]);
  const adoptRemote = useCallback(remote => {
    install({ state: remote.state, base: clone(remote.state), revision: remote.revision });
  }, [install]);
  return { state: document?.state, document, update, replace, sync, adoptRemote, storage, busy, error, setError };
}
