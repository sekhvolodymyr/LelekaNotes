import { t } from "./i18n.js";
import { themes, resolveTheme } from '../core/themes.mjs';

export function ThemeSettings({ value, onChange }) {
  const selected = resolveTheme(value).id;
  return <section className="theme-settings" aria-labelledby="theme-settings-title">
    <h3 id="theme-settings-title">{t("Оформлення")}</h3>
    <p className="small muted">{t("Обери настрій свого простору. Тема застосовується одразу, зберігається в акаунті та синхронізується між пристроями після підключення до інтернету.")}</p>
    {['solid', 'gradient'].map((kind) => <fieldset className="theme-group" key={kind}>
      <legend>{kind === 'solid' ? t("Кольорові теми") : t("Градієнтні теми")}</legend>
      <div className="theme-grid">{themes.filter((theme) => theme.kind === kind).map((theme) => <label className="theme-option" key={theme.id} style={{ '--preview-background': theme.background, '--preview-accent': theme.accent, '--preview-selected': theme.selected }}>
        <input type="radio" name="appearance-theme" value={theme.id} checked={selected === theme.id} onChange={() => onChange(theme.id)} />
        <span className="theme-swatch" aria-hidden="true"><span /><i /><i /></span>
        <span className="theme-name">{t(theme.name)}</span>
      </label>)}</div>
    </fieldset>)}
    <hr />
  </section>;
}
