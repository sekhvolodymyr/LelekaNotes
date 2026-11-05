import { useState } from 'react';
import { Plus, CalendarDays, CheckCheck, Circle, Moon, BookOpen, Smile, Activity, Terminal, ArrowUpRight, GitCommitHorizontal } from 'lucide-react';
import { Button, prettyDate } from './ui.jsx';
import { current, today } from '../core/model.mjs';
import { executeCommand, HELP } from '../core/commands.mjs';

export const MetricIcon = ({ id, size = 21 }) => { const Icon = ({ sleep: Moon, reading: BookOpen, mood: Smile, training: Activity })[id] || Activity; return <Icon size={size} strokeWidth={1.6} />; };

export function DayView({ state, onAdd, onToggle, onOpen }) {
  const [date, setDate] = useState(today());
  const [title, setTitle] = useState('');
  const [journalId, setJournalId] = useState(state.journals[0]?.id || '');
  const [repeat, setRepeat] = useState('none');
  const tasks = state.journals.flatMap(j => (j.branches.find(b => b.id === 'main')?.data.tasks ?? []).filter(t => t.date === date || (!t.done && t.date < date)).map(t => ({ ...t, journal: j })));
  const completed = tasks.filter(t => t.done).length;
  return <div className="workspace-page">
    <div className="page-title"><div><h1>Мій день</h1><p>Залиш місце для того, що має значення.</p></div><CalendarDays size={28} strokeWidth={1.3} /></div>
    <div className="day-heading"><input aria-label="День планування" type="date" value={date} onChange={e => setDate(e.target.value)} /><span>{completed} з {tasks.length} виконано</span></div>
    <div className="progress-track"><div style={{ width: `${tasks.length ? completed / tasks.length * 100 : 0}%` }} /></div>
    <form className="task-create" onSubmit={e => { e.preventDefault(); if (title.trim() && journalId) { onAdd(journalId, title.trim(), date, repeat); setTitle(''); } }}><input aria-label="Назва нового завдання" placeholder="Який наступний маленький крок?" value={title} onChange={e => setTitle(e.target.value)} required /><div><select aria-label="Щоденник завдання" value={journalId} onChange={e => setJournalId(e.target.value)}>{state.journals.map(j => <option key={j.id} value={j.id}>{j.name}</option>)}</select><select aria-label="Повторення завдання" value={repeat} onChange={e => setRepeat(e.target.value)}><option value="none">Без повторення</option><option value="daily">Щодня</option><option value="weekly">Щотижня</option></select><Button primary type="submit"><Plus size={16} />Додати</Button></div></form>
    <div className="task-list">{tasks.length ? tasks.sort((a, b) => Number(a.done) - Number(b.done)).map(task => <div className="task-item" key={`${task.journal.id}:${task.id}`}><input aria-label={`Виконати ${task.title}`} type="checkbox" checked={task.done} onChange={e => onToggle(task.journal.id, task.id, e.target.checked, 'main')} /><div><strong className={task.done ? 'checked' : ''}>{task.title}</strong><span>{task.journal.name}{task.date < date && !task.done ? ` · прострочено: ${prettyDate(task.date)}` : ''}{task.repeat !== 'none' ? ` · ${task.repeat === 'daily' ? 'щодня' : 'щотижня'}` : ''}</span></div>{task.entryId ? <button className="icon-button" title="Відкрити запис" aria-label="Відкрити пов’язаний запис" onClick={() => onOpen(task.journal.id, task.entryId)}><ArrowUpRight size={18} /></button> : null}</div>) : <div className="empty-state"><CheckCheck size={34} strokeWidth={1.2} /><h3>День починається з одного кроку</h3><p>Додай завдання або залиш цей день для відпочинку.</p></div>}</div>
  </div>;
}

export function MetricsView({ state, onChange, onNew }) {
  const [date, setDate] = useState(today());
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - 6 + i); return d.toISOString().slice(0, 10); });
  return <div className="workspace-page"><div className="page-title"><div><h1>Показники</h1><p>Помічай закономірності, а не вимагай ідеальності.</p></div><Button onClick={onNew}><Plus size={16} />Свій показник</Button></div>
    <div className="day-heading"><input type="date" aria-label="Дата показників" value={date} onChange={e => setDate(e.target.value)} /><span>Особисті дані · не спільні</span></div>
    <div className="metric-form">{state.metrics.map(m => { const value = state.metricValues.find(v => v.metricId === m.id && v.date === date)?.value ?? ''; return <label className="metric-field" key={m.id}><MetricIcon id={m.id} size={25} /><div><strong>{m.name}</strong><span>{m.target ? `Орієнтир: ${m.target} ${m.unit}` : 'Без заданої цілі'}</span></div>{m.type === 'boolean' ? <select aria-label={`Значення ${m.name}`} value={value} onChange={e => onChange(m.id, date, e.target.value)}><option value="">—</option><option value="1">Так</option><option value="0">Ні</option></select> : <input aria-label={`Значення ${m.name}`} type="number" step={m.id === 'mood' ? '1' : 'any'} min={m.min} max={m.max} placeholder="—" value={value} onChange={e => onChange(m.id, date, e.target.value)} />}<span>{m.unit}</span></label>; })}</div>
    <h2 className="section-heading">Останні 7 днів</h2><div className="metrics-table-wrap"><table className="metrics-table"><thead><tr><th>Показник</th>{days.map(d => <th key={d}>{new Date(`${d}T12:00:00`).toLocaleDateString('uk-UA', { day: 'numeric', month: 'short' })}</th>)}<th>Середнє</th></tr></thead><tbody>{state.metrics.map(m => { const values = days.map(d => state.metricValues.find(v => v.metricId === m.id && v.date === d)?.value); const present = values.filter(v => v !== undefined); return <tr key={m.id}><th>{m.name}</th>{values.map((v, i) => <td key={days[i]} className={v === undefined ? 'missing' : ''}>{v === undefined ? '—' : m.type === 'boolean' ? v ? 'Так' : 'Ні' : v}</td>)}<td>{present.length ? m.type === 'boolean' ? `${present.filter(Boolean).length}/${present.length}` : (present.reduce((a, b) => a + b, 0) / present.length).toFixed(1) : '—'}</td></tr>; })}</tbody></table></div><p className="small muted">Середнє враховує лише заповнені дні. Для так/ні показано кількість виконань.</p>
  </div>;
}

export function TerminalView({ state, journalId, onResult, onSync }) {
  const [line, setLine] = useState('');
  const [lines, setLines] = useState([{ type: 'output', text: 'LelekaNotes · вбудований термінал\nТі самі записи, інший спосіб думати. Введи leleka help.' }]);
  const [past, setPast] = useState([]);
  const [index, setIndex] = useState(-1);
  async function run(event) {
    event.preventDefault(); if (!line.trim()) return;
    const input = line; setLine(''); setPast(p => [input, ...p]); setIndex(-1);
    let text; let error = false;
    try {
      const result = executeCommand(state, input, journalId);
      if (result.sync) { const done = await onSync(result.sync); text = done ? 'Синхронізацію завершено.' : 'Синхронізація не завершена. Перевір повідомлення.'; }
      else { onResult(result); text = result.output; }
    } catch (e) { text = e.message; error = true; }
    setLines(previous => [...previous, { type: 'input', text: input }, { type: error ? 'error' : 'output', text }]);
  }
  return <div className="workspace-page terminal-page"><div className="page-title"><div><h1>Термінал</h1><p>Твій щоденник говорить мовою команд.</p></div><Terminal size={26} strokeWidth={1.4} /></div><div className="terminal-window"><div className="terminal-top"><span className="terminal-light" />leleka — {state.journals.find(j => j.id === journalId)?.name}</div><div className="terminal-output" role="log">{lines.map((l, i) => <pre key={i} className={l.type}>{l.type === 'input' ? '$ ' : ''}{l.text}</pre>)}</div><form onSubmit={run}><span>❯</span><input aria-label="Команда Leleka" autoComplete="off" spellCheck="false" value={line} placeholder="leleka status" onChange={e => setLine(e.target.value)} onKeyDown={e => { if (e.key === 'ArrowUp') { e.preventDefault(); const next = Math.min(index + 1, past.length - 1); if (next >= 0) { setIndex(next); setLine(past[next]); } } if (e.key === 'ArrowDown') { e.preventDefault(); const next = Math.max(index - 1, -1); setIndex(next); setLine(past[next] || ''); } }} /><Button type="submit">Виконати</Button></form></div><details className="command-help"><summary>Довідка команд</summary><pre>{HELP}</pre></details></div>;
}
