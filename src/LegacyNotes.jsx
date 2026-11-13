import { t } from "./i18n.js";
import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { loadLocal, saveLocal } from './persistence.js';
import { useAuth } from './auth-context.js';
import { validateWorkspace } from '../core/model.mjs';
import { Button, download } from './ui.jsx';

export function LegacyNotes({ workspaceId, onImport }) {
  const { user } = useAuth();
  const [legacy, setLegacy] = useState(null);const [dismissed, setDismissed] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {let active = true;loadLocal().then((value) => {if (value && active && (!value.claimedBy || value.claimedBy === user.id)) {validateWorkspace(value.state);setLegacy(value);}}).catch(() => {});return () => {active = false;};}, [user.id]);
  async function claim(action) {
    try {const claimed = { ...legacy, claimedBy: user.id };await saveLocal(claimed);setLegacy(claimed);action(claimed.state);}
    catch {setError(t("Не вдалося зберегти прив’язку локальної копії. Спробуй ще раз."));}
  }
  if (!legacy || dismissed || legacy.state.id === workspaceId) return null;
  return <aside className="legacy-notes-banner"><div><strong>{t("На цьому пристрої є записи попереднього MVP")}</strong><p>{error || t("Якщо це твоя копія, перенеси її у свій акаунт або завантаж резервну копію. Ця дія закріпить її за твоїм акаунтом на пристрої.")}</p></div><div className="legacy-notes-actions"><Button onClick={() => claim((state) => download(JSON.stringify({ workspace: state }, null, 2), 'LelekaNotes-legacy-backup.json'))}><Download size={14} />{t("Копія")}</Button><Button primary onClick={() => claim(onImport)}>{t("Перенести записи")}</Button><button className="icon-button" aria-label={t("Відкласти перенесення записів")} onClick={() => setDismissed(true)}><X size={16} /></button></div></aside>;
}
