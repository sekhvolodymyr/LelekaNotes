import { VoiceInput } from './VoiceInput.jsx';
import { appendDictation } from '../core/dictation.mjs';
import { t } from "./i18n.js";
import { useState, useRef } from 'react';
import { CalendarDays, Tag, Plus, Trash2, MessageCircle, Send, CornerDownRight, Check, Heading2, ListTodo, Quote, Type, Download } from 'lucide-react';
import { AutoTextarea, Button, prettyDate, shortTime } from './ui.jsx';
import { block, uid, now, toMarkdown, fromMarkdown } from '../core/model.mjs';
import { DOCUMENT_FONTS, documentFont } from '../core/fonts.mjs';
import './document-tools.css';

function Reply({ reply, replies, onReply, depth = 0 }) {
  return <div className={`reply ${depth ? 'nested' : ''}`}>
    <div className="reply-heading"><span className="avatar">{reply.author.slice(0, 1)}</span><strong>{reply.author}</strong><time>{shortTime(reply.time)}</time><button className="text-button" onClick={() => onReply(reply.id)}><CornerDownRight size={14} />{t(" Відповісти")}</button></div>
    <p>{reply.text}</p>
    {depth < 12 ? replies.filter((r) => r.parentId === reply.id).map((r) => <Reply key={r.id} reply={r} replies={replies} onReply={onReply} depth={depth + 1} />) : null}
  </div>;
}

export function Editor({ entry, tasks, mode, patchEntry, toggleTask, addTask, metrics, metricValues, setMetricValue, showMetricBlock, onDelete, onExport, author }) {
  const documentRef = useRef(null);
  const dictationBlock = useRef(null);
  const [replyText, setReplyText] = useState('');
  const [parentReply, setParentReply] = useState(null);
  const [tagText, setTagText] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const changeBlock = (id, fn) => patchEntry((e) => {const b = e.blocks.find((b) => b.id === id);if (b) fn(b);});
  const submitReply = (event) => {
    event.preventDefault();if (!replyText.trim()) return;
    patchEntry((e) => e.replies.push({ id: uid(), parentId: parentReply, text: replyText.trim(), author: author || t("Мій простір"), time: now() }));
    setReplyText('');setParentReply(null);
  };
  const font = documentFont(entry.fontId);
  return <article ref={documentRef} className="document" key={`${entry.id}:${font.id}`} style={{ '--document-font': font.css }}>
    <div className="document-formatbar"><label>{t("Шрифт")}<select aria-label={t("Шрифт запису")} value={font.id} onChange={(event) => patchEntry((item) => {item.fontId = event.target.value;})}>{[null, 'Google Fonts'].map((source) => <optgroup key={source || 'base'} label={source || t("Базові шрифти")}>{DOCUMENT_FONTS.filter((font) => (font.source || null) === source).map((font) => <option key={font.id} value={font.id}>{font.name} — {t(font.description)}</option>)}</optgroup>)}</select></label><Button onClick={onExport}><Download size={15} />{t("Зберегти як…")}</Button></div>
    <VoiceInput onSessionStart={() => {dictationBlock.current = uid();}} onTranscript={(transcript) => patchEntry((e) => {
      if (!transcript.trim()) return;
      let target = e.blocks.find((item) => item.id === dictationBlock.current);
      if (!target) {target = block();target.id = dictationBlock.current || uid();dictationBlock.current = target.id;e.blocks.push(target);}
      target.text = appendDictation(target.text, transcript);
    })} focusEditor={() => {
      const fields = documentRef.current?.querySelectorAll('.block textarea, .markdown-editor');
      const field = fields?.[fields.length - 1];if (field) {field.focus();field.setSelectionRange(field.value.length, field.value.length);}
    }} />
    <AutoTextarea aria-label={t("Назва запису")} className="document-title" placeholder={t("Без назви")} value={entry.title} onChange={(event) => patchEntry((e) => {e.title = event.target.value;})} />
    <div className="document-meta"><CalendarDays size={16} /><input aria-label={t("Дата запису")} type="date" value={entry.date} onChange={(event) => patchEntry((e) => {e.date = event.target.value;})} /><span className="date-readable">{prettyDate(entry.date)}</span></div>
    <div className="tags"><Tag size={16} />{entry.tags.map((tag) => <button key={tag} title={t("Прибрати тег")} onClick={() => patchEntry((e) => {e.tags = e.tags.filter((t) => t !== tag);})}>{tag}<span>×</span></button>)}<input aria-label={t("Додати тег")} placeholder={t("Додати тег…")} value={tagText} onChange={(e) => setTagText(e.target.value)} onKeyDown={(event) => {if (event.key === 'Enter' && tagText.trim()) {event.preventDefault();patchEntry((e) => {if (!e.tags.includes(tagText.trim())) e.tags.push(tagText.trim());});setTagText('');}}} /></div>
    {mode === 'markdown' ? <AutoTextarea className="markdown-editor" aria-label={t("Markdown запису")} value={toMarkdown(entry)} onChange={(event) => patchEntry((e) => fromMarkdown(event.target.value, e))} /> : <div className="blocks">
      {entry.blocks.map((b) => <div className={`block block-${b.type}`} key={b.id}>
        {b.type === 'check' ? <input aria-label={t("Позначити {0}", [b.text])} type="checkbox" checked={b.checked} onChange={(event) => changeBlock(b.id, (item) => {item.checked = event.target.checked;})} /> : null}
        <AutoTextarea aria-label={b.type === 'heading' ? t("Заголовок блоку") : t("Текст блоку")} placeholder={b.type === 'heading' ? t("Заголовок") : t("Про що ти думаєш?")} value={b.text} className={b.checked ? 'checked' : ''} onChange={(event) => changeBlock(b.id, (item) => {item.text = event.target.value;})} />
        <button className="block-delete icon-button" aria-label={t("Видалити блок")} onClick={() => patchEntry((e) => {e.blocks = e.blocks.filter((item) => item.id !== b.id);if (!e.blocks.length) e.blocks.push(block());})}><Trash2 size={14} /></button>
      </div>)}
      <div className="block-tools" aria-label={t("Додати блок")}>{[[Type, 'text', t("Текст")], [Heading2, 'heading', t("Заголовок")], [ListTodo, 'check', t("Чекліст")], [Quote, 'quote', t("Цитата")]].map(([Icon, type, label]) => <button key={type} onClick={() => patchEntry((e) => e.blocks.push(block(type)))}><Icon size={15} />{label}</button>)}</div>
    </div>}
    <section className="entry-tasks" aria-label={t("Завдання запису")}>
      {tasks.map((task) => <label className="check-row" key={task.id}><input type="checkbox" checked={task.done} onChange={(event) => toggleTask(task.id, event.target.checked)} /><span className={task.done ? 'checked' : ''}>{task.title}</span></label>)}
      <form className="inline-task" onSubmit={(event) => {event.preventDefault();if (taskTitle.trim()) {addTask(taskTitle.trim());setTaskTitle('');}}}><Plus size={16} /><input aria-label={t("Нове завдання в записі")} placeholder={t("Додати завдання…")} value={taskTitle} onChange={(event) => setTaskTitle(event.target.value)} />{taskTitle ? <button type="submit" className="text-button">{t("Додати")}</button> : null}</form>
    </section>
    {showMetricBlock ? <section className="entry-metrics"><h3>{t("Показники дня")}</h3><p className="muted small">{t("Ці значення буде включено, якщо ти опублікуєш запис.")}</p>{metrics.map((metric) => <label key={metric.id} className="metric-inline"><span>{["Сон", "Читання", "Тренування", "Настрій"].includes(metric.name) ? t(metric.name) : metric.name}</span>{metric.type === 'boolean' ? <select aria-label={["Сон", "Читання", "Тренування", "Настрій"].includes(metric.name) ? t(metric.name) : metric.name} value={metricValues.find((v) => v.metricId === metric.id && v.date === entry.date)?.value ?? ''} onChange={(e) => setMetricValue(metric.id, entry.date, e.target.value)}><option value="">{t("Не вказано")}</option><option value="1">{t("Так")}</option><option value="0">{t("Ні")}</option></select> : <input aria-label={["Сон", "Читання", "Тренування", "Настрій"].includes(metric.name) ? t(metric.name) : metric.name} type="number" step="any" min={metric.min} max={metric.max} value={metricValues.find((v) => v.metricId === metric.id && v.date === entry.date)?.value ?? ''} onChange={(e) => setMetricValue(metric.id, entry.date, e.target.value)} />}<span className="muted">{metric.unit}</span></label>)}</section> : null}
    <section className="threads"><h2><MessageCircle size={21} />{t("Продовжити думку ")}<span className="count">{entry.replies.length}</span></h2>
      {entry.replies.filter((r) => !r.parentId).map((reply) => <Reply key={reply.id} reply={reply} replies={entry.replies} onReply={setParentReply} />)}
      {parentReply ? <div className="reply-target">{t("Відповідь на: ")}{entry.replies.find((r) => r.id === parentReply)?.text.slice(0, 55)}<button className="text-button" onClick={() => setParentReply(null)}>{t("Скасувати")}</button></div> : null}
      <form className="reply-form" onSubmit={submitReply}><MessageCircle size={19} /><input aria-label={t("Текст відповіді")} placeholder={t("Додати відповідь…")} value={replyText} onChange={(e) => setReplyText(e.target.value)} /><button className="icon-button" type="submit" disabled={!replyText.trim()} aria-label={t("Надіслати відповідь")}><Send size={19} /></button></form>
    </section>
    <div className="document-end"><Check size={14} /><span>{t("Кожна думка має свою історію.")}</span><Button className="danger-text" onClick={onDelete}><Trash2 size={14} />{t("Видалити запис")}</Button></div>
  </article>;
}
