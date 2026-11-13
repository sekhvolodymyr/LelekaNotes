import { useLocale, setLanguage } from './i18n.js';
import { LanguageSettings } from './LanguageSettings.jsx';
import { t } from "./i18n.js";
import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, CalendarDays, ChartNoAxesColumnIncreasing, Terminal, Folder, Plus, Search, GitBranch, GitMerge, GitCommitHorizontal, History, Settings, ChevronRight, ChevronLeft, Menu, X, RefreshCw, Code2, PanelsTopLeft, Share2, Download, Upload, Moon, Check, AlertCircle, WifiOff, ArrowLeft } from 'lucide-react';
import { useWorkspace } from './useWorkspace.js';
import { useAuth } from './auth-context.js';
import { AccountSettings } from './AccountSettings.jsx';
import { ThemeSettings } from './ThemeSettings.jsx';
import { resolveTheme, themeVariables } from '../core/themes.mjs';
import { ExportDocument } from './ExportDocument.jsx';
import { NewEntryForm } from './NewEntryForm.jsx';
import { LegacyNotes } from './LegacyNotes.jsx';
import { remoteHeaders } from '../core/sync.mjs';
import { Editor } from './Editor.jsx';
import { EntryActions, EntryListItem, EditEntryForm } from './EntryActions.jsx';
import { DayView, MetricsView, TerminalView, MetricIcon } from './Panels.jsx';
import { Modal, Button, prettyDate, shortTime, download } from './ui.jsx';
import { clone, current, journalById, newJournal, newEntry, commit, history, isDirty, restoreEntry, editEntry, deleteEntry, createBranch, switchBranch, mergeBranch, completeTask, setMetric, toMarkdown, fromMarkdown, validateWorkspace, uid, now, today } from '../core/model.mjs';

const nav = [{ id: 'journal', label: "Щоденник", icon: BookOpen }, { id: 'day', label: "Мій день", icon: CalendarDays }, { id: 'metrics', label: "Показники", icon: ChartNoAxesColumnIncreasing }, { id: 'terminal', label: "Термінал", icon: Terminal }];
const stored = (key) => {try {return localStorage.getItem(key);} catch {return null;}};

export default function App() {
  useLocale();
  const { user, logout } = useAuth();
  const workspace = useWorkspace(user.id);
  const { state, update, sync, storage, syncStatus, error, setError, busy } = workspace;
  useEffect(() => {if (state) setLanguage(state.profile.language);}, [state?.profile.language, !!state]);
  const themeId = resolveTheme(state?.profile.theme).id;
  useEffect(() => {
    const root = document.documentElement;
    const variables = themeVariables(resolveTheme(themeId));
    root.dataset.theme = themeId;
    for (const [name, value] of Object.entries(variables)) root.style.setProperty(name, value);
    return () => {
      delete root.dataset.theme;
      for (const name of Object.keys(variables)) root.style.removeProperty(name);
    };
  }, [themeId]);
  const [view, setView] = useState('journal');
  const [journalId, setJournalId] = useState(() => stored('leleka-journal'));
  const [entryId, setEntryId] = useState(() => stored('leleka-entry'));
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [mode, setMode] = useState('blocks');
  const [modal, setModal] = useState(null);
  const [sidebar, setSidebar] = useState(false);
  const [mobileDocument, setMobileDocument] = useState(false);
  const [inspector, setInspector] = useState(false);
  const [inspectorTab, setInspectorTab] = useState('history');
  const [toast, setToast] = useState('');
  const [online, setOnline] = useState(navigator.onLine);
  const stateRef = useRef(state);
  stateRef.current = state;
  const journal = state?.journals.find((j) => j.id === journalId) ?? state?.journals[0];
  const branch = journal ? current(journal) : null;
  const entry = branch?.data.entries.find((e) => e.id === entryId) ?? branch?.data.entries[0];
  const selectedJournalId = journal?.id;
  const selectedEntryId = entry?.id;
  useEffect(() => {
    try {if (selectedJournalId) localStorage.setItem('leleka-journal', selectedJournalId);if (selectedEntryId) localStorage.setItem('leleka-entry', selectedEntryId);} catch {/* IndexedDB remains the data store. */}
  }, [selectedJournalId, selectedEntryId]);
  useEffect(() => {if (!toast) return;const timer = setTimeout(() => setToast(''), 4200);return () => clearTimeout(timer);}, [toast]);
  useEffect(() => {const on = () => setOnline(navigator.onLine);window.addEventListener('online', on);window.addEventListener('offline', on);return () => {window.removeEventListener('online', on);window.removeEventListener('offline', on);};}, []);
  const flushEntry = useCallback(() => {
    if (!selectedJournalId || !selectedEntryId || busy) return;
    const j = stateRef.current?.journals.find((j) => j.id === selectedJournalId);
    if (j && isDirty(j, selectedEntryId)) update((s) => commit(journalById(s, selectedJournalId), { entryId: selectedEntryId, kind: 'auto', author: s.profile.name }));
  }, [selectedJournalId, selectedEntryId, update, busy]);
  useEffect(() => {
    if (!journal || !entry || !isDirty(journal, entry.id) || busy) return;
    const timer = setTimeout(flushEntry, 5000);
    return () => clearTimeout(timer);
  }, [state, journal, entry, flushEntry, busy]);
  useEffect(() => {
    const handle = (event) => {if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {event.preventDefault();if (stateRef.current && !busy) setModal({ type: 'commit' });}};
    window.addEventListener('keydown', handle);return () => window.removeEventListener('keydown', handle);
  }, [busy]);
  function notify(message) {setToast(message);}
  function selectEntry(id) {flushEntry();setEntryId(id);setMobileDocument(true);}
  function selectJournal(id) {flushEntry();setJournalId(id);setEntryId(null);setView('journal');setSearch('');setDateFilter('');setSidebar(false);setMobileDocument(false);}
  function patchEntry(fn) {update((s) => {const e = current(journalById(s, selectedJournalId)).data.entries.find((e) => e.id === selectedEntryId);if (!e) return;fn(e);e.updatedAt = now();});}
  function toggleTask(jid, tid, done, branchName) {update((s) => {const j = journalById(s, jid);const original = j.activeBranch;if (branchName) j.activeBranch = branchName;completeTask(j, tid, done);j.activeBranch = original;});}
  function addTask(jid, title, date, repeat = 'none', linkedEntry = null, main = false) {
    update((s) => {const j = journalById(s, jid);const original = j.activeBranch;if (main) j.activeBranch = 'main';const task = { id: uid(), title, date, repeat, done: false, entryId: linkedEntry };current(j).data.tasks.push(task);commit(j, { taskIds: [task.id], kind: 'auto', message: t("Завдання: {0}", [title]), author: s.profile.name });j.activeBranch = original;});
  }
  function changeMetric(id, date, value) {update((s) => setMetric(s, id, date, value));}
  async function doSync(choices = {}, direction = 'both') {
    const result = await sync(choices, direction);
    if (result?.foreign) {setModal({ type: 'foreign', remote: result.remote });return false;}
    if (result?.conflicts?.length) {setModal({ type: 'conflicts', conflicts: result.conflicts, source: 'sync' });return false;}
    if (result) {notify(t("Зміни синхронізовано з сервером"));return true;}
    return false;
  }
  function exportWorkspace() {download(JSON.stringify({ format: 'lelekanotes-backup', version: 1, exportedAt: now(), workspace: state }, null, 2), `LelekaNotes-${today()}.json`);}
  function chooseBranch(name) {flushEntry();const success = update((s) => switchBranch(journalById(s, selectedJournalId), name));if (success) {setEntryId(null);notify(t("Гілка: {0}", [name]));}}
  function previewMerge(source, startDate, choices = {}) {
    const copy = clone(state);const j = journalById(copy, selectedJournalId);
    try {
      const result = mergeBranch(j, source, { startDate: startDate || null, choices, author: state.profile.name });
      if (result.conflicts.length) {setModal({ type: 'conflicts', conflicts: result.conflicts, source: 'branch', branchName: source, startDate });return;}
      workspace.replace(copy);setModal(null);notify(t("Гілки об’єднано новим комітом"));
    } catch (e) {setError(e.message);}
  }
  if (!state) return <div className="loading-screen"><div className="brand-mark">L</div><h1>LelekaNotes</h1><p>{error || t("Відкриваємо твій простір…")}</p>{error ? <Button onClick={() => location.reload()}>{t("Спробувати знову")}</Button> : null}</div>;
  const entries = (branch?.data.entries ?? []).filter((e) => (!search || `${e.title} ${e.tags.join(' ')} ${e.blocks.map((b) => b.text).join(' ')}`.toLocaleLowerCase('uk').includes(search.toLocaleLowerCase('uk'))) && (!dateFilter || e.date === dateFilter));
  const commits = journal ? history(journal, selectedEntryId) : [];
  return <>
    <div className={`app ${sidebar ? 'sidebar-open' : ''} ${mobileDocument ? 'mobile-document' : ''}`} inert={busy || undefined}>
      {sidebar ? <button className="sidebar-scrim" aria-label={t("Закрити навігацію")} onClick={() => setSidebar(false)} /> : null}
      <aside className="sidebar"><a className="brand" href="#" onClick={(e) => {e.preventDefault();setView('journal');}}><span className="brand-mark">L</span><span>LelekaNotes</span></a><button className="mobile-close icon-button" aria-label={t("Закрити меню")} onClick={() => setSidebar(false)}><X size={20} /></button>
        <nav aria-label={t("Головна навігація")}>{nav.map((item) => <button key={item.id} className={view === item.id ? 'active' : ''} onClick={() => {flushEntry();setView(item.id);setSidebar(false);}}><item.icon size={19} strokeWidth={1.7} />{t(item.label)}</button>)}</nav>
        <div className="sidebar-section"><span>{t("Щоденники")}</span><button className="icon-button" aria-label={t("Створити щоденник")} onClick={() => setModal({ type: 'journal' })}><Plus size={16} /></button></div>
        <div className="journal-navigation">{state.journals.map((j) => <button key={j.id} className={j.id === selectedJournalId ? 'active' : ''} onClick={() => selectJournal(j.id)}><Folder size={19} strokeWidth={1.6} /><span>{j.name}</span></button>)}</div>
        <div className="sidebar-bottom"><button onClick={() => setModal({ type: 'settings' })}><span className="avatar">{state.profile.name.slice(0, 1)}</span><span>{state.profile.name}</span><Settings size={17} /></button><small>LelekaNotes · Web + Windows</small></div>
      </aside>
      <div className="app-content"><header className="topbar"><button className="mobile-menu icon-button" aria-label={t("Відкрити меню")} onClick={() => setSidebar(true)}><Menu size={21} /></button><div className="breadcrumb"><Folder size={17} /><span>{journal?.name || t("Мій простір")}</span><span className="slash">/</span><span>{view === 'journal' ? journal?.activeBranch : nav.find((n) => n.id === view)?.label}</span></div><div className="topbar-actions"><button className="account-logout text-button" aria-label={t("Вийти з акаунта")} title={user.email} onClick={async () => {try {await logout();} catch {setError(t("Не вдалося завершити сесію. Перевір з’єднання із сервером."));}}}>{t("Вийти")}</button>{!online ? <span className="offline"><WifiOff size={15} />{t("Офлайн")}</span> : null}<button className="icon-button" aria-label={t("Синхронізувати з сервером")} title={t("Синхронізувати з сервером")} onClick={() => doSync()}><RefreshCw size={17} /></button><button className="icon-button" aria-label={t("Налаштування")} onClick={() => setModal({ type: 'settings' })}><Settings size={17} /></button></div></header>
      <LegacyNotes workspaceId={state.id} onImport={(imported) => setModal({ type: 'import', imported })} />
      {view === 'journal' ? <div className={`journal-layout ${inspector ? 'inspector-open' : ''}`}>
        <aside className="entries-pane"><div className="entries-heading"><h1>{t("Записи")}</h1><button className="icon-button" aria-label={t("Фільтр за датою")} onClick={() => setDateFilter(dateFilter ? '' : today())}><CalendarDays size={18} /></button></div><Button primary className="new-entry" onClick={() => setModal({ type: 'entry' })}><Plus size={19} />{t("Новий запис")}</Button><label className="search-field"><Search size={17} /><input aria-label={t("Пошук записів")} placeholder={t("Пошук у записах…")} value={search} onChange={(e) => setSearch(e.target.value)} /></label>{dateFilter ? <div className="date-filter"><input aria-label={t("Фільтр дати записів")} type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} /><button className="icon-button" aria-label={t("Скинути дату")} onClick={() => setDateFilter('')}><X size={14} /></button></div> : null}
          <div className="entries-list">{entries.map((e) => <EntryListItem key={e.id} entry={e} selected={e.id === selectedEntryId} onOpen={() => selectEntry(e.id)} onEdit={() => setModal({ type: 'edit', entryId: e.id })} onDelete={() => setModal({ type: 'delete', entryId: e.id })} />)}{!entries.length ? <div className="list-empty">{search || dateFilter ? t("За цим запитом записів немає.") : t("Тут почнеться твоя історія.")}</div> : null}</div><div className="entries-count">{branch?.data.entries.length || 0}{t(" записів ")}<span>{journal?.activeBranch}</span></div>
        </aside>
        <main className="editor-pane"><div className="editor-toolbar"><div className="toolbar-left"><button className="back-list icon-button" aria-label={t("Назад до записів")} onClick={() => {flushEntry();setMobileDocument(false);}}><ArrowLeft size={18} /></button><button className={`icon-button ${mode === 'blocks' ? 'selected-control' : ''}`} aria-label={t("Блоковий редактор")} title={t("Блоковий редактор")} onClick={() => setMode('blocks')}><PanelsTopLeft size={17} /></button><button className={`icon-button ${mode === 'markdown' ? 'selected-control' : ''}`} aria-label={t("Редактор Markdown")} title="Markdown" onClick={() => setMode('markdown')}><Code2 size={18} /></button><span className="toolbar-divider" />{entry ? <EntryActions compact entry={entry} onEdit={() => setModal({ type: 'edit', entryId: entry.id })} onDelete={() => setModal({ type: 'delete', entryId: entry.id })} /> : null}<button className="icon-button" aria-label={t("Експорт запису Markdown")} title={t("Експорт Markdown")} disabled={!entry} onClick={() => download(toMarkdown(entry), `${entry.title.replace(/[<>:"/\\|?*]/g, '-')}.md`, 'text/markdown;charset=utf-8')}><Download size={17} /></button><button className="icon-button" aria-label={t("Публікація запису")} title={t("Локальна публікація")} disabled={!entry} onClick={() => setModal({ type: 'publish' })}><Share2 size={16} /></button></div><div className="toolbar-right"><label className="branch-select"><GitBranch size={15} /><select aria-label={t("Поточна гілка")} value={journal?.activeBranch || ''} onChange={(e) => chooseBranch(e.target.value)}>{journal?.branches.map((b) => <option key={b.id} value={b.id}>{b.id}</option>)}</select></label><button className="icon-button" aria-label={t("Керування гілками")} title={t("Гілки та об’єднання")} onClick={() => {flushEntry();setModal({ type: 'branches' });}}><GitMerge size={17} /></button><Button className="commit-button" onClick={() => setModal({ type: 'commit' })}><GitCommitHorizontal size={16} /><span>{t("Зберегти коміт")}</span></Button><button className="inspector-toggle icon-button" aria-label={t("Відкрити історію")} onClick={() => setInspector(!inspector)}><History size={18} /></button></div></div>
          <div className="document-scroll">{entry ? <Editor key={`${journal.id}:${journal.activeBranch}:${entry.id}`} entry={entry} tasks={branch.data.tasks.filter((t) => t.entryId === entry.id)} mode={mode} patchEntry={patchEntry} toggleTask={(id, done) => toggleTask(journal.id, id, done)} addTask={(title) => addTask(journal.id, title, entry.date, 'none', entry.id)} metrics={state.metrics} metricValues={state.metricValues} setMetricValue={changeMetric} showMetricBlock={entry.showMetrics} onExport={() => setModal({ type: 'export' })} author={state.profile.name} onDelete={() => setModal({ type: 'delete', entryId: entry.id })} /> : <div className="empty-state document-empty"><BookOpen size={42} strokeWidth={1.1} /><h2>{t("Почни з однієї думки")}</h2><p>{t("Запис не мусить бути ідеальним. Він має бути твоїм.")}</p><Button primary onClick={() => setModal({ type: 'entry' })}><Plus size={17} />{t("Створити запис")}</Button></div>}</div>
        </main>
        <aside className="inspector"><div className="inspector-tabs"><button className={inspectorTab === 'history' ? 'active' : ''} onClick={() => setInspectorTab('history')}>{t("Історія")}</button><button className={inspectorTab === 'details' ? 'active' : ''} onClick={() => setInspectorTab('details')}>{t("Деталі")}</button><button className="inspector-close icon-button" aria-label={t("Закрити історію")} onClick={() => setInspector(false)}><X size={16} /></button></div>
          {inspectorTab === 'history' ? <div className="timeline">{entry && isDirty(journal, entry.id) ? <div className="timeline-pending"><span />{t("Чернетка · коміт через 5 с паузи")}</div> : null}{commits.slice(0, 20).map((c, index) => <button className={`timeline-item ${index === 0 ? 'latest' : ''}`} key={c.id} onClick={() => setModal({ type: 'history', commitId: c.id })}><span className="timeline-node" /><div><strong>{c.message}</strong><time>{prettyDate(c.time, { day: 'numeric', month: 'short' })}, {shortTime(c.time)}</time><small>{c.author}</small></div><code>{c.id.slice(0, 7)}</code></button>)}{!commits.length ? <p className="muted small">{t("Перша зміна створить початок історії.")}</p> : null}</div> : <div className="details-panel">{entry ? <><label>{t("Дата")}<input type="date" value={entry.date} onChange={(e) => patchEntry((item) => {item.date = e.target.value;})} /></label><label>{t("Батьківська сторінка")}<select value={entry.parentId || ''} onChange={(e) => patchEntry((item) => {item.parentId = e.target.value || null;})}><option value="">{t("Без батьківської сторінки")}</option>{branch.data.entries.filter((e) => {if (e.id === entry.id) return false;let p = e;const visited = new Set();while (p?.parentId) {if (p.parentId === entry.id || visited.has(p.parentId)) return false;visited.add(p.parentId);p = branch.data.entries.find((v) => v.id === p.parentId);}return true;}).map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}</select></label><label className="check-row"><input type="checkbox" checked={!!entry.showMetrics} onChange={(e) => patchEntry((item) => {item.showMetrics = e.target.checked;})} />{t("Показники дня в записі")}</label><p className="muted small">{t("ID запису")}</p><code className="entry-id">{entry.id}</code><p className="muted small">{entry.blocks.reduce((sum, b) => sum + b.text.trim().split(/\s+/).filter(Boolean).length, 0)}{t(" слів · ")}{entry.replies.length}{t(" відповідей")}</p></> : null}</div>}
          <div className="today-metrics"><h2>{t("Сьогодні")}</h2>{state.metrics.slice(0, 4).map((m) => {const value = state.metricValues.find((v) => v.metricId === m.id && v.date === today())?.value;return <button key={m.id} onClick={() => {flushEntry();setView('metrics');}}><MetricIcon id={m.id} /><span>{["Сон", "Читання", "Тренування", "Настрій"].includes(m.name) ? t(m.name) : m.name}</span><strong>{value === undefined ? '—' : m.type === 'boolean' ? value ? t("Так") : t("Ні") : `${value} ${m.unit}`}</strong></button>;})}</div>
        </aside>
      </div> : <main className="page-scroll">{view === 'day' ? <DayView state={state} onAdd={(jid, title, date, repeat) => addTask(jid, title, date, repeat, null, true)} onToggle={toggleTask} onOpen={(jid, eid) => {selectJournal(jid);const j = state.journals.find((j) => j.id === jid);if (j.activeBranch !== 'main') update((s) => {journalById(s, jid).activeBranch = 'main';});setEntryId(eid);setMobileDocument(true);}} /> : view === 'metrics' ? <MetricsView state={state} onChange={changeMetric} onNew={() => setModal({ type: 'metric' })} /> : <TerminalView state={state} journalId={selectedJournalId} onResult={(result) => {workspace.replace(result.state);if (result.journalId) setJournalId(result.journalId);if (result.entryId) setEntryId(result.entryId);}} onSync={(direction) => doSync({}, direction)} />}</main>}
      <footer className="statusbar"><span><i className={storage.includes(t("Помилка")) ? 'error-dot' : ''} />{t(storage)}</span><span className="status-detail">{busy ? t("Синхронізуємо…") : t(syncStatus)}</span></footer></div>
    </div>
    {busy ? <div className="sync-overlay" role="status"><RefreshCw size={24} className="spinning" /><span>{t("Синхронізуємо зміни…")}</span></div> : null}
    {toast ? <div className="toast" role="status"><Check size={17} />{t(toast)}</div> : null}
    {error ? <div className="error-toast" role="alert"><AlertCircle size={18} /><span>{t(error)}</span><button className="icon-button" aria-label={t("Закрити помилку")} onClick={() => setError('')}><X size={17} /></button></div> : null}
    {modal ? <Modal title={{ entry: t("Новий запис"), export: t("Зберегти документ"), edit: t("Редагувати запис"), journal: t("Новий щоденник"), commit: t("Зафіксувати момент"), branches: t("Гілки версій"), history: t("Перегляд версії"), delete: t("Видалити запис?"), settings: t("Мій простір"), metric: t("Власний показник"), publish: t("Опублікована версія"), conflicts: t("Об’єднати зміни"), foreign: t("Інший простір на сервері"), import: t("Імпорт резервної копії") }[modal.type]} wide={['history', 'conflicts', 'settings'].includes(modal.type)} onClose={() => setModal(null)}>
      <ModalContent modal={modal} state={state} journal={journal} entry={entry} workspace={workspace} setModal={setModal} setJournalId={setJournalId} setEntryId={setEntryId} setMobileDocument={setMobileDocument} notify={notify} doSync={doSync} previewMerge={previewMerge} exportWorkspace={exportWorkspace} />
    </Modal> : null}
  </>;
}

function ModalContent({ modal, state, journal, entry, workspace, setModal, setJournalId, setEntryId, setMobileDocument, notify, doSync, previewMerge, exportWorkspace }) {
  const { update, setError } = workspace;
  const [choices, setChoices] = useState({});
  const [publishedUrl, setPublishedUrl] = useState('');
  const [publishing, setPublishing] = useState(false);
  const close = () => setModal(null);
  const { user } = useAuth();
  const targetEntry = modal.entryId ? current(journal).data.entries.find((e) => e.id === modal.entryId) : entry;
  if (modal.type === 'export') return entry ? <ExportDocument entry={entry} state={state} tasks={current(journal).data.tasks} onClose={close} /> : <p>{t("Спочатку обери запис.")}</p>;
  if (modal.type === 'edit') return targetEntry ? <EditEntryForm key={targetEntry.id} entry={targetEntry} onCancel={close} onSave={(values) => {
    const saved = update((s) => editEntry(journalById(s, journal.id), targetEntry.id, values, s.profile.name));
    if (saved) {close();notify(t("Зміни запису збережено новим комітом"));}
  }} /> : <p>{t("Запис уже видалено.")}</p>;
  if (modal.type === 'entry') return <NewEntryForm onCancel={close} onCreate={(entry, tasks) => {
    const saved = update((state) => {
      const journalData = journalById(state, journal.id);
      current(journalData).data.entries.unshift(entry);
      current(journalData).data.tasks.push(...tasks);
      commit(journalData, { entryId: entry.id, kind: 'auto', message: t("Новий запис: {0}", [entry.title]), author: state.profile.name });
    });
    if (saved) {setEntryId(entry.id);setMobileDocument(true);close();}
  }} />;
  if (modal.type === 'journal') return <form onSubmit={(event) => {event.preventDefault();const name = new FormData(event.currentTarget).get('name');try {const j = newJournal(String(name));update((s) => s.journals.push(j));setJournalId(j.id);setEntryId(null);close();} catch (e) {setError(e.message);}}}><p className="muted">{t("Окремий простір зі своєю історією та гілками.")}</p><label>{t("Назва")}<input name="name" required autoFocus placeholder={t("Наприклад, Робота")} maxLength={100} /></label><div className="modal-actions"><Button primary>{t("Створити щоденник")}</Button></div></form>;
  if (modal.type === 'commit') return <form onSubmit={(event) => {event.preventDefault();const f = new FormData(event.currentTarget);let created;const success = update((s) => {created = commit(journalById(s, journal.id), { message: String(f.get('message')), author: s.profile.name, ...(f.get('scope') === 'entry' && entry ? { entryId: entry.id } : {}) });});if (success) {notify(created ? t("Коміт {0} збережено", [created.id.slice(0, 7)]) : t("Усі зміни вже закомічено"));close();}}}><p className="muted">{t("Автоматичні коміти захищають зміни. Ручний коміт допомагає назвати важливий момент.")}</p><label>{t("Опис")}<input name="message" autoFocus required placeholder={t("Що змінилося або стало зрозумілішим?")} maxLength={300} /></label><label>{t("Включити")}<select name="scope"><option value="all">{t("Усі поточні зміни щоденника")}</option>{entry ? <option value="entry">{t("Лише цей запис і його завдання")}</option> : null}</select></label><p className="small muted">{t("Можна позначити важливий стан власним комітом навіть без нових правок.")}</p><div className="modal-actions"><Button type="button" onClick={close}>{t("Скасувати")}</Button><Button primary>{t("Зберегти коміт")}</Button></div></form>;
  if (modal.type === 'branches') return <><p className="muted">{t("Підготуй альтернативний план. Завдання з нього залишаться чернетками до об’єднання з main.")}</p><div className="branch-list">{journal.branches.map((b) => <div key={b.id}><GitBranch size={17} /><strong>{b.id}</strong><span>{b.id === journal.activeBranch ? t("Поточна") : ''}</span><code>{b.head?.slice(0, 7) || '—'}</code></div>)}</div><form onSubmit={(event) => {event.preventDefault();const name = String(new FormData(event.currentTarget).get('name'));const done = update((s) => createBranch(journalById(s, journal.id), name));if (done) {notify(t("Створено гілку {0}", [name]));close();}}}><label>{t("Нова гілка")}<input name="name" required placeholder={t("новий-розпорядок")} pattern="[^ ]+" /></label><Button type="submit"><Plus size={15} />{t("Створити й перейти")}</Button></form>{journal.branches.length > 1 ? <form className="merge-form" onSubmit={(event) => {event.preventDefault();const f = new FormData(event.currentTarget);previewMerge(String(f.get('source')), String(f.get('date') || ''));}}><h3>{t("Об’єднати в ")}{journal.activeBranch}</h3><label>{t("З гілки")}<select name="source">{journal.branches.filter((b) => b.id !== journal.activeBranch).map((b) => <option key={b.id}>{b.id}</option>)}</select></label><label>{t("Початок нового плану (необов’язково)")}<input name="date" type="date" /></label><p className="small muted">{t("Порожня дата зберігає наявні дати. Вибрана дата переносить нові завдання від першого дня плану.")}</p><Button primary><GitMerge size={16} />{t("Перевірити й об’єднати")}</Button></form> : null}</>;
  if (modal.type === 'history') {
    const c = journal.commits.find((c) => c.id === modal.commitId);const old = c?.data.entries.find((e) => e.id === entry?.id);
    return <><div className="version-meta"><GitCommitHorizontal size={18} /><strong>{c?.message}</strong><code>{c?.id.slice(0, 8)}</code></div><p className="small muted">{c?.author} · {c && prettyDate(c.time)} · {c && shortTime(c.time)}</p><div className="version-comparison"><section><h3>{t("Ця версія")}</h3><pre>{old ? toMarkdown(old) : t("Запис відсутній у цій версії.")}</pre><h4>{t("Пов’язані завдання")}</h4>{c?.data.tasks.filter((t) => t.entryId === entry?.id).map((t) => <p key={t.id}>{t.done ? '☑' : '☐'} {t.title} · {t.date}</p>)}</section><section><h3>{t("Поточний стан")}</h3><pre>{entry ? toMarkdown(entry) : '—'}</pre></section></div><p className="warning-note">{t("Відновлення поверне текст і стани пов’язаних завдань. Поточна чернетка цього запису буде замінена. Історія залишиться, відновлення створить новий коміт.")}</p><div className="modal-actions"><Button onClick={close}>{t("Закрити")}</Button><Button primary disabled={!old} onClick={() => {const done = update((s) => restoreEntry(journalById(s, journal.id), c.id, entry.id, s.profile.name));if (done) {notify(t("Версію відновлено новим комітом"));close();}}}>{t("Відновити цю версію")}</Button></div></>;
  }
  if (modal.type === 'delete') return targetEntry ? <><p>{t("Видалити запис «")}{targetEntry.title}{t("» та його завдання з поточної гілки?")}</p><p className="small muted">{t("Попередні версії та остання чернетка залишаться в історії. Вкладені сторінки стануть самостійними. Інші записи, гілки та вже опубліковані знімки не видаляються.")}</p><div className="modal-actions"><Button onClick={close}>{t("Скасувати")}</Button><Button className="danger-button" onClick={() => {
        const deleted = update((s) => deleteEntry(journalById(s, journal.id), targetEntry.id, s.profile.name));
        if (deleted) {if (targetEntry.id === entry?.id) setEntryId(null);close();notify(t("Запис видалено. Попередні версії збережено в історії"));}
      }}>{t("Видалити")}</Button></div></> : <p>{t("Запис уже видалено.")}</p>;
  if (modal.type === 'metric') return <form onSubmit={(event) => {event.preventDefault();const f = new FormData(event.currentTarget);update((s) => s.metrics.push({ id: uid(), name: String(f.get('name')).trim(), unit: String(f.get('unit') || ''), type: String(f.get('type')), target: f.get('target') ? Number(f.get('target')) : null, min: 0, max: null }));close();notify(t("Показник додано"));}}><label>{t("Назва")}<input name="name" required autoFocus placeholder={t("Наприклад, Прогулянка")} maxLength={80} /></label><label>{t("Тип")}<select name="type"><option value="number">{t("Число")}</option><option value="boolean">{t("Так / Ні")}</option></select></label><label>{t("Одиниця")}<input name="unit" placeholder={t("км, хв, сторінок…")} maxLength={20} /></label><label>{t("Ціль (необов’язково)")}<input name="target" type="number" min="0" step="any" /></label><div className="modal-actions"><Button primary>{t("Додати показник")}</Button></div></form>;
  if (modal.type === 'settings') return <><LanguageSettings onChange={(language) => update((s) => {s.profile.language = language;})} /><AccountSettings /><ThemeSettings value={state.profile.theme} onChange={(theme) => update((s) => {s.profile.theme = theme;})} /><form onSubmit={(event) => {event.preventDefault();const name = String(new FormData(event.currentTarget).get('name')).trim();if (name) {update((s) => {s.profile.name = name;});notify(t("Ім’я оновлено"));}}}><label>{t("Ім’я автора")}<input name="name" defaultValue={state.profile.name} required maxLength={80} /></label><Button>{t("Зберегти ім’я")}</Button></form><hr /><h3>{t("Дані та синхронізація")}</h3><p className="muted small">{t("Робоча копія зберігається на цьому пристрої. За наявності інтернету зміни синхронізуються автоматично; кнопка синхронізації дозволяє зробити це одразу.")}</p><div className="settings-actions"><Button onClick={() => {close();doSync();}}><RefreshCw size={16} />{t("Синхронізувати")}</Button><Button onClick={exportWorkspace}><Download size={16} />{t("Повна резервна копія")}</Button><label className="button file-button"><Upload size={16} />{t("Імпорт JSON")}<input type="file" accept=".json" onChange={async (e) => {const file = e.target.files?.[0];if (!file) return;try {if (file.size > 20 * 1024 * 1024) throw new Error(t("Файл перевищує 20 МБ."));const raw = JSON.parse(await file.text());const imported = validateWorkspace(raw.workspace || raw);setModal({ type: 'import', imported });} catch (err) {setError(err.message);}}} /></label><label className="button file-button"><Upload size={16} />{t("Імпорт Markdown")}<input type="file" accept=".md,.markdown,.txt" onChange={async (e) => {const file = e.target.files?.[0];if (!file) return;try {if (file.size > 1024 * 1024) throw new Error(t("Ліміт Markdown — 1 МБ."));const entry = fromMarkdown(await file.text(), newEntry(file.name.replace(/\.[^.]+$/, '')));update((s) => {const j = journalById(s, journal.id);current(j).data.entries.unshift(entry);commit(j, { entryId: entry.id, message: t("Імпорт: {0}", [entry.title]), author: s.profile.name });});setEntryId(entry.id);close();notify(t("Markdown імпортовано як новий запис"));} catch (err) {setError(err.message);}}} /></label></div><hr /><h3>{t("Межі цього MVP")}</h3><p className="muted small">{t("Кожен акаунт має окремі записи й локальну копію. Спільні ролі, платежі, зовнішній AI та фонові push-нагадування ще не реалізовані. Локальні публікації доступні лише на цьому комп’ютері. Не відкривай сервер у зовнішню мережу.")}</p><p className="small muted">{t("Автокоміт — після 5 секунд паузи або переходу між записами. Публікація не оновлюється від подальших правок. Видалення запису не очищає його історію.")}</p></>;
  if (modal.type === 'import') return <><p>{t("Копія містить ")}{modal.imported.journals.length}{t(" щоденників. Вона замінить поточну браузерну копію. Перед застосуванням буде завантажено резервну копію поточного стану.")}</p><div className="modal-actions"><Button onClick={close}>{t("Скасувати")}</Button><Button primary onClick={() => {exportWorkspace();workspace.replace(clone(modal.imported));setJournalId(null);setEntryId(null);close();notify(t("Копію імпортовано локально"));}}>{t("Зберегти поточне й імпортувати")}</Button></div></>;
  if (modal.type === 'foreign') return <><p>{t("Локальна копія та сервер містять різні простори. Обери, яку версію використати. Дані інших акаунтів не змінюються.")}</p><div className="modal-actions"><Button onClick={exportWorkspace}>{t("Експортувати локальне")}</Button><Button onClick={() => {exportWorkspace();workspace.adoptRemote(modal.remote);setJournalId(null);setEntryId(null);close();notify(t("Прийнято серверну копію"));}}>{t("Зберегти локальне й прийняти серверне")}</Button><Button primary disabled={publishing} onClick={async () => {
        setPublishing(true);
        try {
          download(JSON.stringify({ workspace: modal.remote.state }, null, 2), 'LelekaNotes-before-replace.json');
          const response = await fetch('/api/workspace', { method: 'PUT', headers: { 'Content-Type': 'application/json', ...remoteHeaders({ userId: user.id }) }, body: JSON.stringify({ state, revision: modal.remote.revision, replace: true }) });
          const result = await response.json();if (!response.ok) throw new Error(result.error || t("Не вдалося замінити простір."));
          workspace.adoptRemote({ state: result.state, revision: result.revision });close();notify(t("Локальну копію перенесено в твій акаунт"));
        } catch (error) {setError(error.message);} finally {setPublishing(false);}
      }}>{t("Зберегти серверне й перенести локальне")}</Button></div></>;
  if (modal.type === 'conflicts') return <><p className="muted">{t("Сумісні зміни буде об’єднано. Для кожної суперечності обери значення; до підтвердження твої дані залишаються без змін.")}</p><div className="conflicts">{modal.conflicts.map((c) => <div key={c.path}><code>{c.path}</code><div className="conflict-options">{[['local', t("Локальне"), c.local], ['remote', modal.source === 'sync' ? t("Серверне") : t("З іншої гілки"), c.remote]].map(([side, label, value]) => <label key={side}><input type="radio" name={c.path} checked={choices[c.path] === side} onChange={() => setChoices((old) => ({ ...old, [c.path]: side }))} /><strong>{label}</strong><pre>{value === undefined ? t("(видалено)") : typeof value === 'string' ? value : JSON.stringify(value, null, 2)}</pre></label>)}</div></div>)}</div><div className="modal-actions"><Button onClick={close}>{t("Скасувати")}</Button><Button primary disabled={modal.conflicts.some((c) => !choices[c.path])} onClick={async () => {if (modal.source === 'branch') previewMerge(modal.branchName, modal.startDate, choices);else {close();await doSync(choices);}}}>{t("Підтвердити об’єднання")}</Button></div></>;
  if (modal.type === 'publish') {
    const existing = state.publications.find((p) => p.sourceEntryId === entry.id && p.journalId === journal.id);
    return <><p>{t("Створюється знімок запису разом із поточними ланцюжками")}{entry.showMetrics ? t(" та показниками цього дня") : ''}{t(". Подальші правки залишаться приватними до повторної публікації.")}</p><div className="warning-note">{t("У цьому MVP посилання працює лише на локальному сервері. Реєстрація читачів і модерація ще не реалізовані.")}</div>{journal.activeBranch !== 'main' ? <p className="warning-note">{t("Публікація доступна лише з основної гілки main.")}</p> : null}{publishedUrl ? <a className="publication-link" href={publishedUrl} target="_blank" rel="noreferrer">{publishedUrl}</a> : null}<div className="modal-actions">{existing ? <Button onClick={() => {update((s) => {s.publications = s.publications.filter((p) => p.id !== existing.id);});notify(t("Знято локально. Синхронізуй, щоб прибрати на сервері."));close();}}>{t("Зняти публікацію")}</Button> : null}<Button primary disabled={publishing || journal.activeBranch !== 'main'} onClick={async () => {
          const id = existing?.id || uid();
          update((s) => {const j = journalById(s, journal.id);const e = current(j).data.entries.find((e) => e.id === entry.id);const snapshot = { id, sourceEntryId: e.id, journalId: j.id, time: now(), entry: clone(e), metrics: e.showMetrics ? s.metrics.map((m) => ({ ...m, value: s.metricValues.find((v) => v.metricId === m.id && v.date === e.date)?.value })).filter((m) => m.value !== undefined) : [] };s.publications = s.publications.filter((p) => p.id !== id);s.publications.push(snapshot);});
          setPublishing(true);const result = await workspace.sync();setPublishing(false);
          if (result?.state) {setPublishedUrl(`${location.origin}/p/${user.id}/${id}`);notify(t("Локальну опубліковану версію збережено"));} else
          if (result?.conflicts || result?.foreign) setError(t("Знімок збережено локально. Спочатку розв’яжи синхронізацію через кнопку у верхній панелі."));
        }}>{publishing ? t("Зберігаємо…") : existing ? t("Повторно опублікувати локально") : t("Створити локальне посилання")}</Button></div></>;
  }
  return null;
}
