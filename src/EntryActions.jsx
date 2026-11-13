import { t } from "./i18n.js";
import { Pencil, Trash2 } from 'lucide-react';
import { Button, prettyDate } from './ui.jsx';
import { toMarkdown } from '../core/model.mjs';

export function EntryActions({ entry, onEdit, onDelete, compact = false }) {
  return <div className={`entry-actions ${compact ? 'compact' : ''}`}>
    <button className={compact ? 'icon-button' : 'entry-action'} title={t("Редагувати запис")} aria-label={compact ? t("Редагувати поточний запис") : t("Редагувати запис «{0}»", [entry.title || t("Без назви")])} onClick={onEdit}><Pencil size={compact ? 17 : 14} />{!compact ? t("Редагувати") : null}</button>
    <button className={compact ? 'icon-button entry-delete' : 'entry-action entry-delete'} title={t("Видалити запис")} aria-label={compact ? t("Видалити поточний запис") : t("Видалити запис «{0}»", [entry.title || t("Без назви")])} onClick={onDelete}><Trash2 size={compact ? 17 : 14} />{!compact ? t("Видалити") : null}</button>
  </div>;
}

export function EntryListItem({ entry, selected, onOpen, onEdit, onDelete }) {
  return <article className={`entry-row ${selected ? 'selected' : ''}`}>
    <button className="entry-open" onClick={onOpen} aria-current={selected ? 'page' : undefined}>
      {entry.parentId ? <span className="subpage">{t("Вкладена сторінка")}</span> : null}
      <strong>{entry.title || t("Без назви")}</strong>
      <time>{prettyDate(entry.date)}</time>
      <p>{entry.blocks.map((b) => b.text).join(' ').slice(0, 105) || t("Чистий простір для нової думки.")}</p>
    </button>
    <EntryActions entry={entry} onEdit={onEdit} onDelete={onDelete} />
  </article>;
}

export function EditEntryForm({ entry, onSave, onCancel }) {
  const markdown = toMarkdown(entry).replace(/^# [^\n]*\n\n/, '').replace(/\n$/, '');
  return <form className="edit-entry-form" onSubmit={(event) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    onSave({ title: String(fields.get('title')), date: String(fields.get('date')), markdown: String(fields.get('markdown')) });
  }}>
    <label>{t("Назва")}<input name="title" defaultValue={entry.title} required pattern=".*\S.*" maxLength={300} autoFocus /></label>
    <label>{t("Дата")}<input name="date" type="date" defaultValue={entry.date} required /></label>
    <label>{t("Текст (Markdown)")}<textarea name="markdown" aria-label={t("Текст (Markdown)")} rows={10} defaultValue={markdown} spellCheck="false" /></label>
    <p className="small muted">{t("Зберігаються зміни лише цього запису. Попередні версії, теги, відповіді та пов’язані завдання залишаються в історії.")}</p>
    <div className="modal-actions"><Button type="button" onClick={onCancel}>{t("Скасувати")}</Button><Button primary type="submit">{t("Зберегти зміни")}</Button></div>
  </form>;
}
