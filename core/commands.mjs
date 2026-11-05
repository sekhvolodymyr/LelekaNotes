import { clone, current, journalById, newJournal, newEntry, commit, history, isDirty, createBranch, switchBranch, mergeBranch, toMarkdown, fromMarkdown, completeTask, setMetric, today, uid } from './model.mjs';

export function tokenize(line) {
  const tokens = []; let text = ''; let quote = null; let active = false;
  for (const char of line.trim()) {
    if (quote) { if (char === quote) quote = null; else text += char; active = true; }
    else if (char === '"' || char === "'") { quote = char; active = true; }
    else if (/\s/.test(char)) { if (active) tokens.push(text); text = ''; active = false; }
    else { text += char; active = true; }
  }
  if (quote) throw new Error('Закрий лапки в команді.');
  if (active) tokens.push(text);
  return tokens;
}
export const HELP = `LelekaNotes · команди leleka

leleka status                        стан поточного щоденника
leleka journal list                  усі щоденники
leleka journal new "Назва"            новий щоденник
leleka journal use <id або назва>     обрати щоденник
leleka entry list                    список записів
leleka entry new "Назва" --body "..." новий запис
leleka entry show <id>               прочитати Markdown
leleka entry edit <id> --body "..."   змінити текст
leleka commit -m "Опис"               зафіксувати всі зміни
leleka log                           історія поточної гілки
leleka diff                          незакомічені зміни
leleka branch <назва>                створити й обрати гілку
leleka switch <назва>                перемкнутися
leleka merge <назва>                 об’єднати в поточну гілку
leleka task list                     завдання поточної гілки
leleka task add "Назва"              додати на сьогодні
leleka task done <id>                завершити завдання
leleka metric list                   показники
leleka metric set <id> <число>        значення на сьогодні
leleka push / leleka pull            синхронізація з сервером
leleka help                          ця довідка

Системний CLI також підтримує clone, export, import та entry edit у $EDITOR.`;

export function executeCommand(input, line, selectedId) {
  const state = clone(input);
  const args = Array.isArray(line) ? [...line] : tokenize(line);
  if (args[0]?.toLowerCase() === 'leleka') args.shift();
  const [command = 'help', sub, ...rest] = args;
  let journalId = selectedId || state.journals[0]?.id;
  const getJournal = () => journalById(state, journalId);
  let output = ''; let entryId;
  const resolve = (items, id) => {
    const found = items.filter(item => item.id === id || item.id.startsWith(id || '\0'));
    if (found.length !== 1) throw new Error('Вкажи однозначний ID зі списку.');
    return found[0];
  };
  if (command === 'help' || command === '--help') output = HELP;
  else if (command === 'journal') {
    if (sub === 'new') { const j = newJournal(rest.join(' ')); state.journals.push(j); journalId = j.id; output = `Створено ${j.name} (${j.id.slice(0, 8)})`; }
    else if (sub === 'use') { const name = rest.join(' '); const j = state.journals.find(j => j.name === name) ?? resolve(state.journals, name); journalId = j.id; output = `Обрано ${j.name}`; }
    else output = state.journals.map(j => `${j.id.slice(0, 8)}  ${j.name}${j.id === journalId ? ' *' : ''}`).join('\n');
  } else if (command === 'status') {
    const j = getJournal(); output = `${j.name} · ${j.activeBranch}\n${current(j).data.entries.length} записів · ${current(j).data.tasks.length} завдань\n${isDirty(j) ? 'Є незакомічені зміни' : 'Усі зміни закомічено'}\nHEAD ${current(j).head?.slice(0, 8) ?? '—'}`;
  } else if (command === 'entry') {
    const j = getJournal(); const entries = current(j).data.entries;
    if (sub === 'list') output = entries.map(e => `${e.id.slice(0, 8)}  ${e.title}`).join('\n') || 'Записів поки немає.';
    else if (sub === 'new') { const e = newEntry(rest[0] || 'Без назви'); const pos = rest.indexOf('--body'); if (pos >= 0) fromMarkdown(`# ${e.title}\n\n${rest[pos + 1] || ''}`, e); entries.push(e); entryId = e.id; output = `Створено запис ${e.id.slice(0, 8)}. Виконай leleka commit.`; }
    else if (sub === 'show') output = toMarkdown(resolve(entries, rest[0]));
    else if (sub === 'edit') { const e = resolve(entries, rest[0]); const pos = rest.indexOf('--body'); if (pos < 0) throw new Error('Додай --body "Текст". Зовнішній редактор доступний у системному CLI.'); fromMarkdown(`# ${e.title}\n\n${rest[pos + 1] || ''}`, e); entryId = e.id; output = 'Чернетку оновлено. Виконай leleka commit.'; }
    else throw new Error('Використай entry list, new, show або edit.');
  } else if (command === 'commit') {
    const pos = args.indexOf('-m'); const message = pos >= 0 ? args[pos + 1] : 'Ручний коміт';
    const c = commit(getJournal(), { message, author: state.profile.name }); output = c ? `[${c.id.slice(0, 8)}] ${c.message}` : 'Немає нових змін для коміту.';
  } else if (command === 'log') output = history(getJournal()).map(c => `${c.id.slice(0, 8)}  ${c.message}\n  ${c.author} · ${c.time}`).join('\n') || 'Комітів поки немає.';
  else if (command === 'diff') { const j = getJournal(); output = isDirty(j) ? JSON.stringify(current(j).data, null, 2) : 'Незакомічених змін немає.'; }
  else if (command === 'branch') { const j = getJournal(); if (!sub) output = j.branches.map(b => `${b.id === j.activeBranch ? '*' : ' '} ${b.id}`).join('\n'); else { createBranch(j, sub); output = `Створено й обрано гілку ${sub}`; } }
  else if (command === 'switch') { switchBranch(getJournal(), sub); output = `Обрано гілку ${sub}`; }
  else if (command === 'merge') { const result = mergeBranch(getJournal(), sub, { author: state.profile.name }); if (result.conflicts.length) throw new Error(`Конфлікти (${result.conflicts.length}). Розв’яжи їх через інтерфейс.`); output = result.commit.message; }
  else if (command === 'task') {
    const j = getJournal(); const tasks = current(j).data.tasks;
    if (sub === 'add') { const t = { id: uid(), title: rest.join(' ') || 'Нове завдання', done: false, entryId: null, date: today(), repeat: 'none' }; tasks.push(t); commit(j, { taskIds: [t.id], kind: 'auto', message: `Завдання: ${t.title}` }); output = `Додано ${t.id.slice(0, 8)}`; }
    else if (sub === 'done') { const task = resolve(tasks, rest[0]); completeTask(j, task.id, true); output = `Виконано: ${task.title}`; }
    else output = tasks.map(t => `${t.done ? '[x]' : '[ ]'} ${t.id.slice(0, 8)} ${t.title} · ${t.date}`).join('\n') || 'Завдань немає.';
  } else if (command === 'metric') {
    if (sub === 'set') { setMetric(state, rest[0], today(), rest[1]); output = 'Показник збережено.'; }
    else output = state.metrics.map(m => `${m.id}  ${m.name}: ${state.metricValues.find(v => v.metricId === m.id && v.date === today())?.value ?? '—'} ${m.unit}`).join('\n');
  } else if (command === 'push' || command === 'pull') return { state, output: '', sync: command, journalId };
  else throw new Error(`Невідома команда «${command}». Введи leleka help.`);
  return { state, output, journalId, entryId };
}
