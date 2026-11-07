import { useState } from 'react';
import { authRequest } from './auth-context.js';

export function DesktopConnect({ id, email }) {
  const [status, setStatus] = useState('');
  const [pending, setPending] = useState(false);
  const [approved, setApproved] = useState(false);
  return <main className="loading-screen"><span className="brand-mark">L</span><h1>Вхід у LelekaNotes для Windows</h1>
    <p>{approved ? 'Готово. Повернися до Windows-застосунку.' : `Підключити Windows-застосунок до акаунта ${email}?`}</p>
    {!approved ? <><p>Підтверджуй лише якщо ти щойно почав вхід у власному Windows-застосунку.</p>
      <button className="primary-button" disabled={pending} onClick={async () => {
        setPending(true); setStatus('');
        try { await authRequest('desktop/approve', { id }); sessionStorage.removeItem('leleka-desktop-connect'); setApproved(true); }
        catch (error) { setStatus(error.message); }
        finally { setPending(false); }
      }}>{pending ? 'Підключаємо…' : 'Підключити Windows-застосунок'}</button></> : null}
    {status ? <p role="alert">{status}</p> : null}<a href="/" onClick={() => sessionStorage.removeItem('leleka-desktop-connect')}>Повернутися до щоденника</a>
  </main>;
}
