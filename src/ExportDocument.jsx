import { useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from './ui.jsx';
import { exportSnapshot } from '../core/export.mjs';

export function ExportDocument({ entry, state, tasks, onClose }) {
  const [format, setFormat] = useState('pdf');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const snapshot = exportSnapshot(entry, { tasks, metrics: state.metrics, metricValues: state.metricValues, author: state.profile.name });
  return <div className="export-document"><p>Збережи поточну версію запису «{snapshot.title}» на своєму пристрої.</p>
    <div className="export-formats">{[['pdf', 'PDF', 'Готовий до друку документ'], ['docx', 'DOCX', 'Для редагування у Word'], ['xls', 'XLS', 'Окремі аркуші в Excel']].map(([id, name, hint]) => <label key={id} className={format === id ? 'selected' : ''}>
      <input type="radio" name="export-format" value={id} checked={format === id} onChange={() => setFormat(id)} disabled={pending} /><strong>{name}</strong><span>{hint}</span>
    </label>)}</div>
    <p className="small muted">Шрифт: {snapshot.font.name}. У файл увійдуть текст, чеклісти{snapshot.tasks.length ? ', пов’язані завдання' : ''}{snapshot.metrics.length ? ', показники дня' : ''}{snapshot.replies.length ? ' та відповіді' : ''}. Історія комітів залишається у LelekaNotes.</p>
    {format !== 'xls' ? <p className="small muted">Обраний шрифт вбудовується у файл.</p> : null}
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    <div className="modal-actions"><Button onClick={onClose} disabled={pending}>Закрити</Button><Button primary disabled={pending} onClick={async () => {
      setPending(true); setError('');
      try { const { saveDocument } = await import('./export-document.js'); await saveDocument(snapshot, format); }
      catch (error) { setError(error.message || 'Не вдалося створити файл. Спробуй ще раз.'); }
      finally { setPending(false); }
    }}><Download size={16} />{pending ? 'Створюємо файл…' : `Завантажити ${format.toUpperCase()}`}</Button></div>
  </div>;
}
