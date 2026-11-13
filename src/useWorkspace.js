import { t } from "./i18n.js";
import { useCallback, useEffect, useRef, useState } from 'react';
import { clone, makeWorkspace, validateWorkspace, commit, isDirty } from '../core/model.mjs';
import { getRemote, syncWorkspace } from '../core/sync.mjs';
import { loadLocal, saveLocal } from './persistence.js';

export function useWorkspace(userId) {
  const storageKey = `workspace:${userId}`;
  const [document, setDocument] = useState(null);
  const [error, setError] = useState('');
  const [storage, setStorage] = useState(t("Завантаження…"));
  const [busy, setBusy] = useState(false);
  const [syncStatus, setSyncStatus] = useState(t("Очікуємо синхронізацію"));
  const ref = useRef(null);
  const lock = useRef(false);
  const lastEdit = useRef(0);
  const autoPaused = useRef(false);
  const install = useCallback((next) => {ref.current = next;setDocument(next);}, []);
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const local = await loadLocal(storageKey);
        if (local) {validateWorkspace(local.state);if (active) install(local);return;}
        try {
          const remote = await getRemote('', { userId });
          if (active) install({ state: remote.state, base: clone(remote.state), revision: remote.revision });
        } catch (error) {throw new Error(t("Не вдалося завантажити щоденник цього акаунта: {0}", [error.message]));}
      } catch (e) {if (active) {setError(e.message);setStorage(t("Локальне сховище недоступне"));}}
    })();
    return () => {active = false;};
  }, [install, storageKey, userId]);
  useEffect(() => {
    if (!document) return;
    let active = true;
    setStorage(t("Зберігаємо локально…"));
    saveLocal(document, storageKey).then(() => {if (active) setStorage(t("Збережено локально"));}).catch((e) => {if (active) {setStorage(t("Помилка збереження"));setError(e.message);}});
    return () => {active = false;};
  }, [document, storageKey]);
  const update = useCallback((fn) => {
    if (!ref.current) return;
    try {
      const next = clone(ref.current);
      fn(next.state);
      lastEdit.current = Date.now();
      install(next);
      return next.state;
    } catch (e) {setError(e.message);return null;}
  }, [install]);
  const replace = useCallback((state) => {
    validateWorkspace(state);
    lastEdit.current = Date.now();autoPaused.current = true;
    install({ state, base: ref.current?.base ?? null, revision: ref.current?.revision ?? 0 });
  }, [install]);
  const sync = useCallback(async (choices = {}, mode = 'both', background = false) => {
    if (lock.current || !ref.current) return null;
    if (background && (autoPaused.current || !navigator.onLine || Date.now() - lastEdit.current < 6000)) return null;
    lock.current = true;if (!background) setBusy(true);
    setSyncStatus(t("Синхронізуємо…"));
    try {
      const original = ref.current;
      const prepared = clone(ref.current);
      for (const j of prepared.state.journals) if (isDirty(j)) commit(j, { message: t("Перед синхронізацією"), kind: 'auto', author: prepared.state.profile.name });
      // A background request must not freeze the editor or replace a newer draft.
      if (!background) install(prepared);
      await saveLocal(prepared, storageKey);
      const result = await syncWorkspace({ ...prepared, choices, mode, userId });
      if (result.conflicts || result.foreign) {
        autoPaused.current = true;
        setSyncStatus(t("Потрібен вибір версії · натисни синхронізацію"));
        return result;
      }
      // UI is inert during sync; never overwrite programmatic edits made meanwhile.
      if (ref.current !== (background ? original : prepared)) {
        setSyncStatus(t("Нові зміни очікують синхронізації"));
        return null;
      }
      const next = { state: result.state, base: result.base, revision: result.revision };
      if (JSON.stringify(ref.current) !== JSON.stringify(next)) install(next);
      await saveLocal(ref.current, storageKey);
      autoPaused.current = false;setSyncStatus(t("Синхронізовано з хмарою"));
      return result;
    } catch (e) {
      setSyncStatus(navigator.onLine ? t("Немає зв’язку з сервером · повторимо автоматично") : t("Офлайн · зміни збережено на пристрої"));
      if (!background) setError(t("Синхронізація: {0}", [e.message]));
      return null;
    } finally
    {lock.current = false;setBusy(false);}
  }, [install, storageKey, userId]);
  useEffect(() => {
    if (!document) return;
    const timer = setTimeout(() => {void sync({}, 'both', true);}, 6500);
    return () => clearTimeout(timer);
  }, [document, sync]);
  useEffect(() => {
    const run = () => {if (globalThis.document.visibilityState !== 'hidden') void sync({}, 'both', true);};
    const interval = setInterval(run, 10000);
    window.addEventListener('online', run);window.addEventListener('focus', run);
    return () => {clearInterval(interval);window.removeEventListener('online', run);window.removeEventListener('focus', run);};
  }, [sync]);
  const adoptRemote = useCallback((remote) => {
    autoPaused.current = false;
    install({ state: remote.state, base: clone(remote.state), revision: remote.revision });
  }, [install]);
  return { state: document?.state, document, update, replace, sync, adoptRemote, storage, syncStatus, busy, error, setError };
}
