import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { t, useLocale } from './i18n.js';
import { languageTag } from '../core/i18n.mjs';
import './voice-input.css';

const speechErrors = {
  'not-allowed': "Доступ до мікрофона заборонено. Дозволь його в налаштуваннях браузера.",
  'service-not-allowed': "Сервіс розпізнавання недоступний у цьому браузері. Спробуй Chrome або Edge.",
  'audio-capture': "Мікрофон не знайдено або він зайнятий іншою програмою.",
  network: "Сервіс розпізнавання недоступний. Перевір інтернет і спробуй знову.",
  'no-speech': "Мовлення не виявлено. Спробуй ще раз.",
  'language-not-supported': "Ця мова диктування недоступна в браузері."
};

export function VoiceInput({ onTranscript, onSessionStart, focusEditor }) {
  const locale = useLocale();
  const [language, setSpeechLanguage] = useState(languageTag(locale));
  const [phase, setPhase] = useState('idle');
  const [interim, setInterim] = useState('');
  const [error, setError] = useState('');
  const recognition = useRef(null);
  const callbacks = useRef({ onTranscript, onSessionStart });
  callbacks.current = { onTranscript, onSessionStart };
  const desktop = window.lelekaDesktop?.platform === 'windows';
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  function discard() {
    const current = recognition.current;recognition.current = null;
    if (current) {current.onresult = current.onerror = current.onend = current.onstart = null;try {current.abort();} catch {/* Already ended. */}}
  }
  useEffect(() => {
    discard();setPhase('idle');setInterim('');setSpeechLanguage(languageTag(locale));
  }, [locale]);
  useEffect(() => {
    const hidden = () => {if (document.hidden) {discard();setPhase('idle');setInterim('');}};
    document.addEventListener('visibilitychange', hidden);
    return () => {document.removeEventListener('visibilitychange', hidden);discard();};
  }, []);
  async function start() {
    setError('');
    if (desktop) {
      focusEditor();
      if (!window.lelekaDesktop.startDictation) {setError("Натисни Win+H, щоб почати системне диктування у вибраному полі.");return;}
      try {await window.lelekaDesktop.startDictation();} catch {setError("Не вдалося відкрити диктування Windows. Натисни Win+H у текстовому полі.");}
      return;
    }
    if (recognition.current) {try {recognition.current.stop();} catch {discard();setPhase('idle');}return;}
    if (!Recognition) return;
    let session;
    try { session = new Recognition(); } catch { setError('Не вдалося розпізнати мовлення. Спробуй ще раз.'); return; }
    const finalized = new Set();
    session.lang = language;session.continuous = true;session.interimResults = true;session.maxAlternatives = 1;
    recognition.current = session;setPhase('starting');setInterim('');callbacks.current.onSessionStart();
    session.onstart = () => {if (recognition.current === session) setPhase('listening');};
    session.onresult = (event) => {
      if (recognition.current !== session) return;
      const draft = [];
      for (let index = 0; index < event.results.length; index++) {
        const result = event.results[index];
        if (result.isFinal && !finalized.has(index)) {finalized.add(index);callbacks.current.onTranscript(result[0].transcript);} else
        if (!result.isFinal) draft.push(result[0].transcript);
      }
      setInterim(draft.join(' '));
    };
    session.onerror = (event) => {if (recognition.current === session && event.error !== 'aborted') setError(speechErrors[event.error] || "Не вдалося розпізнати мовлення. Спробуй ще раз.");};
    session.onend = () => {if (recognition.current === session) {recognition.current = null;setPhase('idle');setInterim('');}};
    try {session.start();} catch {discard();setPhase('idle');setError("Не вдалося розпізнати мовлення. Спробуй ще раз.");}
  }
  const active = phase !== 'idle';
  return <section className="voice-input" aria-label={t("Голосове диктування")}>
    <div className="voice-controls"><button type="button" className={`button ${active ? 'voice-active' : ''}`} onClick={start} disabled={!desktop && !Recognition} aria-pressed={active}>
      {active ? <Square size={15} /> : <Mic size={16} />}{t(active ? "Зупинити диктування" : "Диктувати голосом")}
    </button>{!desktop ? <label>{t("Мова диктування")}<select aria-label={t("Мова диктування")} value={language} disabled={active} onChange={(event) => setSpeechLanguage(event.target.value)}><option value="uk-UA">Українська</option><option value="en-US">English</option></select></label> : null}</div>
    <p className="small muted">{t(desktop ? "Диктування Windows (Win+H) вводить текст у вибране поле. Мова й обробка голосу визначаються налаштуваннями Windows." : !Recognition ? "Цей браузер не підтримує диктування. Спробуй Chrome або Edge." : "Підтверджені слова додаються в новий текстовий блок. Браузер може передавати аудіо своєму сервісу розпізнавання; зазвичай потрібен інтернет.")}</p>
    <div role="status" aria-live="polite">{active ? <span>{t(phase === 'starting' ? "Підключаємо мікрофон…" : "Слухаю…")}{interim ? ` ${interim}` : ''}</span> : null}</div>
    {error ? <p role="alert">{t(error)}</p> : null}
  </section>;
}
