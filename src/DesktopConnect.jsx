import { t } from "./i18n.js";
import { useState } from 'react';
import { authRequest } from './auth-context.js';

export function DesktopConnect({ id, email }) {
  const [status, setStatus] = useState('');
  const [pending, setPending] = useState(false);
  const [approved, setApproved] = useState(false);
  return <main className="loading-screen"><span className="brand-mark">L</span><h1>{t("Вхід у LelekaNotes для Windows")}</h1>
    <p>{approved ? t("Готово. Повернися до Windows-застосунку.") : t("Підключити Windows-застосунок до акаунта {0}?", [email])}</p>
    {!approved ? <><p>{t("Підтверджуй лише якщо ти щойно почав вхід у власному Windows-застосунку.")}</p>
      <button className="primary-button" disabled={pending} onClick={async () => {
        setPending(true);setStatus('');
        try {await authRequest('desktop/approve', { id });sessionStorage.removeItem('leleka-desktop-connect');setApproved(true);}
        catch (error) {setStatus(error.message);} finally
        {setPending(false);}
      }}>{pending ? t("Підключаємо…") : t("Підключити Windows-застосунок")}</button></> : null}
    {status ? <p role="alert">{status}</p> : null}<a href="/" onClick={() => sessionStorage.removeItem('leleka-desktop-connect')}>{t("Повернутися до щоденника")}</a>
  </main>;
}
