import { t } from "./i18n.js";
import { useState } from 'react';
import { LogOut, KeyRound, Copy } from 'lucide-react';
import { useAuth, authRequest } from './auth-context.js';
import { Button } from './ui.jsx';

export function AccountSettings() {
  const { user, logout, googleEnabled, googleStartUrl } = useAuth();
  const [error, setError] = useState('');const [token, setToken] = useState('');const [busy, setBusy] = useState(false);
  return <section className="account-settings"><h3>{t("Акаунт")}</h3><p className="account-email">{user.email}</p><p className="small muted">{user.googleLinked ? t("Google підключено") : t("Google ще не підключено")}{user.passwordSet ? t(" · вхід із паролем") : ''}</p><div className="settings-actions">{googleEnabled && !user.googleLinked ? <a className="button" href={`${googleStartUrl}?link=1`}>{t("Підключити Google")}</a> : null}<Button onClick={async () => {try {await logout();} catch {setError(t("Не вдалося завершити сесію. Перевір з’єднання із сервером."));}}}><LogOut size={15} />{t("Вийти з акаунта")}</Button><Button disabled={busy} onClick={async () => {setBusy(true);setError('');try {setToken((await authRequest('cli-token')).token);} catch (e) {setError(e.message);} finally {setBusy(false);}}}><KeyRound size={15} />{t("Токен для CLI")}</Button></div>{token ? <div className="cli-token"><label>{t("Особистий токен CLI")}<input aria-label={t("Особистий токен CLI")} type="password" value={token} readOnly onFocus={(e) => e.target.select()} /></label><Button onClick={async () => {try {await navigator.clipboard.writeText(token);} catch {setError(t("Виділи та скопіюй токен вручну."));}}}><Copy size={14} />{t("Скопіювати")}</Button><p className="small muted">{t("Використай локально для leleka auth login. Не публікуй і не надсилай токен у чат. Він діє 30 днів.")}</p></div> : null}{error ? <p className="auth-error" role="alert">{t(error)}</p> : null}<hr /></section>;
}
