import { t } from "./i18n.js";
import { useState } from 'react';
import { ENTRY_TEMPLATES, entryTemplate, templateTasks } from '../core/templates.mjs';
import { newEntry } from '../core/model.mjs';
import { Button } from './ui.jsx';
import './templates.css';

export function NewEntryForm({ onCreate, onCancel }) {
  const [templateId, setTemplateId] = useState('blank');
  const template = entryTemplate(templateId);
  return <form className="new-entry-form" onSubmit={(event) => {
    event.preventDefault();
    const title = String(new FormData(event.currentTarget).get('title') || '').trim();
    const entry = newEntry(title || (templateId === 'blank' ? t("Без назви") : t(template.name)), templateId);
    entry.blocks.forEach((block) => {block.text = t(block.text);});
    onCreate(entry, templateTasks(entry, templateId).map((task) => ({ ...task, title: t(task.title) })));
  }}>
    <label>{t("Назва")}<input name="title" placeholder={templateId === 'blank' ? t("Про що цей запис?") : t(template.name)} maxLength={300} autoFocus /></label>
    <label>{t("Почати з")}<select aria-label={t("Шаблон запису")} name="template" value={templateId} onChange={(event) => setTemplateId(event.target.value)}>
      <optgroup label={t("Щоденник")}>{ENTRY_TEMPLATES.slice(0, 4).map((item) => <option key={item.id} value={item.id}>{t(item.option)}</option>)}</optgroup>
      <optgroup label={t("Побут і планування")}>{ENTRY_TEMPLATES.slice(4).map((item) => <option key={item.id} value={item.id}>{t(item.option)}</option>)}</optgroup>
    </select></label>
    {templateId !== 'blank' ? <section className="template-preview" aria-label={t("Попередній перегляд шаблону")}>
      <strong>{t(template.name)}</strong><p>{t(template.description)}</p>
      <div className="template-outline">{template.blocks.filter(([type]) => type === 'heading').map(([, text]) => <span key={t(text)}>{t(text)}</span>)}</div>
      {template.tasks?.length ? <p className="template-task-note">{t("Буде додано ")}{template.tasks.length}{t(" пов’язані завдання на дату запису. Їх можна відзначати тут і в «Мій день».")}</p> : null}
      <small>{t("Після створення можна змінити весь вміст, кількості, суми та часові блоки.")}</small>
    </section> : null}
    <div className="modal-actions"><Button onClick={onCancel} type="button">{t("Скасувати")}</Button><Button primary type="submit">{t("Створити запис")}</Button></div>
  </form>;
}
