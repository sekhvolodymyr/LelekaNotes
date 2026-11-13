import { setLanguage, useLocale } from './i18n.js';
export function LanguageSettings({ onChange }) {
  const language = useLocale();
  return <section className="language-settings"><h3>{language === 'en' ? 'Language' : "Мова"}</h3>
    <label>{language === 'en' ? 'Interface language' : "Мова інтерфейсу"}<select aria-label="Мова / Language" value={language} onChange={(event) => {setLanguage(event.target.value);onChange(event.target.value);}}>
      <option value="uk">Українська</option><option value="en">English</option>
    </select></label>
    <p className="small muted">{language === 'en' ? 'Saved to your account and synchronized between devices. Your entries are not translated.' : "Зберігається в акаунті та синхронізується між пристроями. Тексти записів не перекладаються."}</p><hr />
  </section>;
}
