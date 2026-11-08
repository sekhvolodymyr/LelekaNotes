import { useState } from 'react';
import { ENTRY_TEMPLATES, entryTemplate, templateTasks } from '../core/templates.mjs';
import { newEntry } from '../core/model.mjs';
import { Button } from './ui.jsx';
import './templates.css';

export function NewEntryForm({ onCreate, onCancel }) {
  const [templateId, setTemplateId] = useState('blank');
  const template = entryTemplate(templateId);
  return <form className="new-entry-form" onSubmit={event => {
    event.preventDefault();
    const title = String(new FormData(event.currentTarget).get('title') || '').trim();
    const entry = newEntry(title || (templateId === 'blank' ? 'Без назви' : template.name), templateId);
    onCreate(entry, templateTasks(entry, templateId));
  }}>
    <label>Назва<input name="title" placeholder={templateId === 'blank' ? 'Про що цей запис?' : template.name} maxLength={300} autoFocus /></label>
    <label>Почати з<select aria-label="Шаблон запису" name="template" value={templateId} onChange={event => setTemplateId(event.target.value)}>
      <optgroup label="Щоденник">{ENTRY_TEMPLATES.slice(0, 4).map(item => <option key={item.id} value={item.id}>{item.option}</option>)}</optgroup>
      <optgroup label="Побут і планування">{ENTRY_TEMPLATES.slice(4).map(item => <option key={item.id} value={item.id}>{item.option}</option>)}</optgroup>
    </select></label>
    {templateId !== 'blank' ? <section className="template-preview" aria-label="Попередній перегляд шаблону">
      <strong>{template.name}</strong><p>{template.description}</p>
      <div className="template-outline">{template.blocks.filter(([type]) => type === 'heading').map(([, text]) => <span key={text}>{text}</span>)}</div>
      {template.tasks?.length ? <p className="template-task-note">Буде додано {template.tasks.length} пов’язані завдання на дату запису. Їх можна відзначати тут і в «Мій день».</p> : null}
      <small>Після створення можна змінити весь вміст, кількості, суми та часові блоки.</small>
    </section> : null}
    <div className="modal-actions"><Button onClick={onCancel} type="button">Скасувати</Button><Button primary type="submit">Створити запис</Button></div>
  </form>;
}
