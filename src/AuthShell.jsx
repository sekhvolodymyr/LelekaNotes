import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Eye, EyeOff, LockKeyhole } from 'lucide-react';
import App from './App.jsx';
import { AuthContext, authRequest } from './auth-context.js';
import { loadLocal } from './persistence.js';
import './auth.css';

const CACHE = 'leleka-account-v1';
const errors = {
  google_state: 'Спроба входу застаріла або не належить цьому браузеру. Спробуй ще раз.',
  google_cancelled: 'Вхід через Google скасовано.',
  google_existing_email: 'Для цього email уже є акаунт. Увійди з паролем і підключи Google в налаштуваннях.',
  google_link: 'Не вдалося підключити Google до цього акаунта. Перевір акаунт і спробуй ще раз.',
  google_failed: 'Не вдалося підтвердити вхід через Google. Спробуй ще раз.',
};
function cachedAccount() { try { const value = JSON.parse(localStorage.getItem(CACHE)); return value?.user?.id && value.expiresAt > Date.now() ? value : null; } catch { return null; } }
function remember(value) { try { if (value?.user) localStorage.setItem(CACHE, JSON.stringify({ user: value.user, expiresAt: value.expiresAt })); else localStorage.removeItem(CACHE); } catch { /* No session tokens are stored here. */ } }

export default function AuthShell() {
  const [account, setAccount] = useState(null);
  const [loading, setLoading] = useState(true);
  const [config, setConfig] = useState({ googleEnabled: false, googleStartUrl: '/api/auth/google/start' });
  const [initialError, setInitialError] = useState('');
  const generation = useRef(0);
  const accept = useCallback(data => { generation.current++; setAccount(data.user ? { user: data.user, expiresAt: data.expiresAt } : null); remember(data); if (data.user) setInitialError(''); setLoading(false); }, []);
  const verify = useCallback(async () => {
    const attempt = ++generation.current;
    if (!navigator.onLine) {
      const cached = cachedAccount(); setAccount(cached); setLoading(false);
      if (!cached) setInitialError('Для першого входу потрібне з’єднання з сервером.');
      return;
    }
    try {
      const response = await fetch('/api/auth/session', { cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(10000) });
      if (attempt !== generation.current) return;
      if (!response.ok) { setInitialError('Сервер входу недоступний. Перевір, що запущено оновлений сервер LelekaNotes.'); setAccount(null); return; }
      const data = await response.json(); if (attempt !== generation.current) return; setConfig({ googleEnabled: data.googleEnabled, googleStartUrl: data.googleStartUrl }); accept(data);
    } catch {
      if (attempt !== generation.current) return;
      const cached = cachedAccount(); setAccount(cached);
      if (!cached) setInitialError('Для входу потрібне з’єднання з сервером. Раніше відкритий акаунт доступний офлайн після входу.');
    } finally { if (attempt === generation.current) setLoading(false); }
  }, [accept]);
  useEffect(() => {
    const url = new URL(location.href); const error = url.searchParams.get('authError');
    if (error) { setInitialError(errors[error] || errors.google_failed); url.searchParams.delete('authError'); history.replaceState(null, '', url.pathname + url.search); }
    verify();
    const expired = () => { accept({ user: null }); setInitialError('Сесія завершилась або акаунт змінився. Увійди знову.'); };
    const storage = event => { if (event.key === CACHE) { setAccount(null); setLoading(true); verify(); } };
    window.addEventListener('leleka-auth-expired', expired); window.addEventListener('storage', storage);
    return () => { window.removeEventListener('leleka-auth-expired', expired); window.removeEventListener('storage', storage); };
  }, [verify, accept]);
  const logout = async () => { await authRequest('logout'); accept({ user: null }); };
  if (loading) return <main className="loading-screen"><span className="brand-mark">L</span><h1>LelekaNotes</h1><p>Перевіряємо вхід…</p></main>;
  return <AuthContext.Provider value={{ ...config, user: account?.user, logout, refreshAccount: verify }}>
    {account ? <App key={account.user.id} /> : <AuthScreen config={config} initialError={initialError} onAuthenticated={accept} />}
  </AuthContext.Provider>;
}

function AuthScreen({ config, initialError, onAuthenticated }) {
  const [register, setRegister] = useState(false);
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const [email, setEmail] = useState('');
  const [pending, setPending] = useState(false);
  const [visible, setVisible] = useState(false);
  const [legacy, setLegacy] = useState(null);
  useEffect(() => { let active = true; loadLocal().then(value => { if (active) setLegacy(value); }).catch(() => {}); return () => { active = false; }; }, []);
  async function submit(event) {
    event.preventDefault(); if (pending) return; const fields = new FormData(event.currentTarget); setError(''); setErrorCode('');
    if (register && fields.get('password') !== fields.get('confirmation')) { setError('Паролі не збігаються.'); return; }
    setPending(true);
    try { const data = await authRequest(register ? 'register' : 'login', { email: String(fields.get('email')), password: String(fields.get('password')), name: String(fields.get('name') || '') }); onAuthenticated(data); }
    catch (e) { setErrorCode(e.code || ''); setError(e.message === 'Failed to fetch' ? 'Не вдалося з’єднатися з сервером. Спробуй ще раз.' : e.message); }
    finally { setPending(false); }
  }
  return <main className="auth-page"><aside className="auth-story"><a className="brand" href="/"><span className="brand-mark">L</span><span>LelekaNotes</span></a><div className="auth-story-copy"><span className="auth-rule" /><h1>Твій простір.<br />Твій ритм.<br />Твоя історія.</h1><p>Думки, маленькі кроки та великі зміни — в одному щоденнику, до якого хочеться повертатися.</p><div className="auth-story-note"><LockKeyhole size={19} /><span>Записи доступні лише у твоєму акаунті,<br />доки ти сам не вирішиш ними поділитися.</span></div></div><span className="auth-story-footer">Залиш місце для себе.</span></aside>
    <section className="auth-form-pane"><div className="auth-mobile-brand"><span className="brand-mark">L</span>LelekaNotes</div><div className="auth-form-content"><h2>{register ? 'Почни свою історію' : 'Раді бачити знову'}</h2><p className="auth-intro">{register ? 'Створи акаунт для своїх думок і щоденних кроків.' : 'Увійди, щоб продовжити з того, на чому зупинився.'}</p>
      {config.googleEnabled ? <a className="google-button" href={config.googleStartUrl}><GoogleMark />Продовжити з Google</a> : <><button type="button" className="google-button" disabled><GoogleMark />Продовжити з Google</button><p className="auth-google-note">Вхід через Google стане доступним після налаштування сервісу.</p></>}
      <div className="auth-divider"><span />або через email<span /></div>
      {(error || initialError) ? <p className="auth-error" role="alert">{error || initialError}</p> : null}
      {register && errorCode === 'EMAIL_IN_USE' ? <p className="auth-switch"><button type="button" onClick={() => { setRegister(false); setError(''); setErrorCode(''); }}>Увійти з цим email</button></p> : null}
      <form onSubmit={submit} key={register ? 'register' : 'login'}>
        {register ? <label>Ім’я<input name="name" autoComplete="name" maxLength={80} required placeholder="Як до тебе звертатися?" /></label> : null}
        <label>Email<input name="email" type="email" autoComplete="email" required maxLength={254} placeholder="you@example.com" value={email} onChange={event => { setEmail(event.target.value); setError(''); setErrorCode(''); }} /></label>
        <label>Пароль<span className="password-field"><input name="password" type={visible ? 'text' : 'password'} autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 10 : 1} maxLength={128} required placeholder={register ? 'Щонайменше 10 символів' : 'Твій пароль'} /><button type="button" className="icon-button" aria-label={visible ? 'Приховати пароль' : 'Показати пароль'} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button></span></label>
        {register ? <label>Повтори пароль<input name="confirmation" type={visible ? 'text' : 'password'} autoComplete="new-password" minLength={10} maxLength={128} required placeholder="Ще раз, щоб не помилитися" /></label> : null}
        <button type="submit" className="primary-button auth-submit" disabled={pending}>{pending ? 'Зачекай…' : register ? 'Створити акаунт' : 'Увійти'}<ArrowRight size={17} /></button>
      </form><p className="auth-switch">{register ? 'Уже маєш акаунт?' : 'Ще немає акаунта?'} <button type="button" disabled={pending} onClick={() => { setRegister(!register); setError(''); setErrorCode(''); }}>{register ? 'Увійти' : 'Зареєструватися'}</button></p>
      {legacy ? <div className="legacy-backup"><p>На цьому пристрої збережена копія попереднього локального MVP. Увійди у свій акаунт, щоб перенести власні записи. Новим акаунтам вони не додаються автоматично.</p></div> : null}
    </div></section></main>;
}
export function GoogleMark() { return <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.8 12.2c0-.7-.1-1.4-.2-2.1H12v4h5.5a4.8 4.8 0 0 1-2 3.1v2.6h3.3c1.9-1.8 3-4.3 3-7.6Z"/><path fill="#34A853" d="M12 22c2.7 0 5-.9 6.8-2.5l-3.3-2.6c-.9.6-2.1 1-3.5 1a6 6 0 0 1-5.7-4.2H2.9v2.7A10.3 10.3 0 0 0 12 22Z"/><path fill="#FBBC05" d="M6.3 13.7a6.1 6.1 0 0 1 0-3.4V7.6H2.9a10 10 0 0 0 0 8.8l3.4-2.7Z"/><path fill="#EA4335" d="M12 6.1c1.5 0 2.8.5 3.8 1.5l2.9-2.8A10 10 0 0 0 2.9 7.6l3.4 2.7A6 6 0 0 1 12 6.1Z"/></svg>; }
