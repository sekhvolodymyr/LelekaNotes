// Platform-independent domain model shared by the browser, CLI and server.
export const SCHEMA = 1;
export const clone = (value) => structuredClone(value);
export const uid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const block = (type = 'text', text = '') => ({ id: uid(), type, text, checked: false });
export function current(journal) { return journal.branches.find(b => b.id === journal.activeBranch); }
export function journalById(state, id) {
  const journal = state.journals.find(j => j.id === id);
  if (!journal) throw new Error('Щоденник не знайдено.');
  return journal;
}
export function headData(journal, branch = current(journal)) {
  return journal.commits.find(c => c.id === branch.head)?.data ?? { entries: [], tasks: [] };
}
export function entryById(journal, id) {
  const entry = current(journal).data.entries.find(e => e.id === id);
  if (!entry) throw new Error('Запис не знайдено.');
  return entry;
}
export function newEntry(title = 'Без назви', template = 'blank') {
  const templates = {
    blank: [block()],
    day: [block('heading', 'Мій фокус сьогодні'), block(), block('heading', 'За що я вдячний / вдячна'), block(), block('heading', 'Що я зрозумів / зрозуміла'), block()],
    week: [block('heading', 'Що вдалося цього тижня'), block(), block('heading', 'Що дало мені енергію'), block(), block('heading', 'Один крок на наступний тиждень'), block()],
    learn: [block('heading', 'Головна ідея'), block(), block('heading', 'Як застосувати'), block(), block('heading', 'Питання до себе'), block()],
  };
  return { id: uid(), title, date: today(), createdAt: now(), updatedAt: now(), parentId: null, tags: [], blocks: templates[template] ?? templates.blank, replies: [] };
}
export function newJournal(name) {
  if (!name?.trim()) throw new Error('Вкажи назву щоденника.');
  return { id: uid(), name: name.trim(), activeBranch: 'main', branches: [{ id: 'main', head: null, data: { entries: [], tasks: [] } }], commits: [] };
}
export function makeWorkspace({ samples = true } = {}) {
  const personal = newJournal('Особисте');
  const learning = newJournal('Навчання');
  const state = { schema: SCHEMA, id: uid(), profile: { name: 'Мій простір' }, journals: [personal, learning], metrics: [
    { id: 'sleep', name: 'Сон', unit: 'год', type: 'number', min: 0, max: 24, target: 8 },
    { id: 'reading', name: 'Читання', unit: 'хв', type: 'number', min: 0, max: 1440, target: 20 },
    { id: 'training', name: 'Тренування', unit: '', type: 'boolean', target: 1 },
    { id: 'mood', name: 'Настрій', unit: '/ 10', type: 'number', min: 1, max: 10, target: null },
  ], metricValues: [], metricCommits: [], publications: [] };
  if (samples) {
    const entry = newEntry('Маленькі кроки, великі зміни');
    entry.tags = ['рефлексія', 'розвиток'];
    entry.blocks = [
      block('text', 'Замислився над тим, як сильно наше життя змінюється від маленьких, регулярних дій. Часто здається, що для великих результатів потрібен ривок. Але насправді найсильніші зміни приходять, коли я щодня роблю трішки більше, ніж учора.'),
      block('text', 'Малі звички працюють як відсотки, що накопичуються: 10 хвилин читання, коротка замітка в щоденнику, прогулянка. Окремо це виглядає непомітно, але з часом формує зовсім інший рівень енергії та ясності.'),
      block('text', 'Тому й далі тримаю фокус не на ідеальному результаті, а на процесі. Дозволяю собі рухатися поступово, без зайвого тиску, і пам’ятати: маленькі кроки справді ведуть до великих змін.'),
    ];
    entry.replies = [{ id: uid(), parentId: null, text: 'Важливо не забувати відзначати навіть маленький прогрес — він підтримує мотивацію рухатися далі.', author: 'Мій простір', time: now() }];
    current(personal).data.entries.push(entry);
    for (const title of ['Фокус і увага', 'Про баланс', 'Плани на листопад']) {
      const e = newEntry(title);
      e.blocks = [block('text', title === 'Фокус і увага' ? 'Сьогодні спостерігав, що мені допомагає краще концентруватися. Починаю з одного завдання і прибираю зайве.' : title === 'Про баланс' ? 'Важливо не лише рухатися вперед, а й вчасно зупинятися, щоб відновити сили.' : 'Зібрав думки про те, на чому хочу зосередитися цього місяця: навчання, здоров’я та час для близьких.')];
      current(personal).data.entries.push(e);
    }
    for (const [title, done] of [['Прочитати 20 хвилин', false], ['Зробити коротку прогулянку', false], ['Записати 3 головні думки дня', false]]) {
      current(personal).data.tasks.push({ id: uid(), title, done, entryId: entry.id, date: today(), repeat: 'none' });
    }
    commit(personal, { message: 'Початкові приклади — можна редагувати або видалити', author: state.profile.name });
    const lesson = newEntry('Нотатки, які стають досвідом', 'learn');
    current(learning).data.entries.push(lesson);
    commit(learning, { message: 'Перший запис', author: state.profile.name });
  }
  return state;
}
function applyScope(base, working, selected) {
  const values = new Map(base.filter(item => !selected(item)).map(item => [item.id, clone(item)]));
  working.filter(selected).forEach(item => values.set(item.id, clone(item)));
  const order = [...new Set([...working.map(item => item.id), ...base.map(item => item.id)])];
  return order.filter(id => values.has(id)).map(id => values.get(id));
}
export function commit(journal, { message = 'Автозбереження', author = 'Мій простір', kind = 'manual', entryId, taskIds, parents } = {}) {
  const branch = current(journal);
  let data = clone(branch.data);
  if (entryId || taskIds) {
    data = clone(headData(journal));
    if (entryId) {
      // Preserve working-copy order so committing an entry does not leave a false dirty state.
      data.entries = applyScope(data.entries, branch.data.entries, e => e.id === entryId);
      data.tasks = applyScope(data.tasks, branch.data.tasks, t => t.entryId === entryId);
    }
    if (taskIds) {
      data.tasks = applyScope(data.tasks, branch.data.tasks, t => taskIds.includes(t.id));
    }
  }
  if (equal(data, headData(journal)) && journal.commits.length && !parents && kind === 'auto') return null;
  const c = { id: uid(), parents: parents ?? (branch.head ? [branch.head] : []), message: message.trim() || 'Оновлення', author, kind, time: now(), entryIds: entryId ? [entryId] : data.entries.map(e => e.id), data };
  journal.commits.push(c);
  branch.head = c.id;
  return c;
}
export function isDirty(journal, entryId) {
  const data = current(journal).data;
  const head = headData(journal);
  return entryId
    ? !equal(data.entries.find(e => e.id === entryId), head.entries.find(e => e.id === entryId)) || !equal(data.tasks.filter(t => t.entryId === entryId), head.tasks.filter(t => t.entryId === entryId))
    : !equal(data, head);
}
export function history(journal, entryId) {
  const map = new Map(journal.commits.map(c => [c.id, c]));
  const seen = new Set();
  const visit = id => { if (!id || seen.has(id)) return; seen.add(id); map.get(id)?.parents.forEach(visit); };
  visit(current(journal).head);
  return journal.commits.filter(c => seen.has(c.id)).filter(c => {
    if (!entryId) return true;
    if (c.kind === 'manual' && c.entryIds?.includes(entryId)) return true;
    const previous = map.get(c.parents[0])?.data;
    return !equal(c.data.entries.find(e => e.id === entryId), previous?.entries.find(e => e.id === entryId)) || !equal(c.data.tasks.filter(t => t.entryId === entryId), previous?.tasks.filter(t => t.entryId === entryId));
  }).reverse();
}
export function restoreEntry(journal, commitId, entryId, author) {
  const source = journal.commits.find(c => c.id === commitId);
  const entry = source?.data.entries.find(e => e.id === entryId);
  if (!entry) throw new Error('Ця версія не містить запису.');
  const data = current(journal).data;
  data.entries = data.entries.filter(e => e.id !== entryId);
  data.entries.push(clone(entry));
  data.tasks = data.tasks.filter(t => t.entryId !== entryId);
  data.tasks.push(...clone(source.data.tasks.filter(t => t.entryId === entryId)));
  return commit(journal, { entryId, kind: 'restore', message: `Відновлення: ${source.message}`, author });
}
export function editEntry(journal, entryId, { title, date, markdown }, author) {
  if (!title?.trim()) throw new Error('Вкажи назву запису.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) throw new Error('Вкажи дату запису.');
  const entry = entryById(journal, entryId);
  fromMarkdown(`# ${title.trim()}\n\n${markdown}`, entry);
  entry.date = date;
  return commit(journal, { entryId, kind: 'manual', message: `Редагування: ${entry.title}`, author });
}
export function deleteEntry(journal, entryId, author) {
  const entry = entryById(journal, entryId);
  // Capture this entry's latest draft before deletion, without committing other drafts.
  if (isDirty(journal, entryId)) commit(journal, { entryId, kind: 'auto', message: `Перед видаленням: ${entry.title}`, author });
  const branch = current(journal);
  const working = branch.data;
  const remove = data => {
    data.entries = data.entries.filter(e => e.id !== entryId);
    data.entries.forEach(e => { if (e.parentId === entryId) e.parentId = null; });
    data.tasks = data.tasks.filter(t => t.entryId !== entryId);
  };
  // Apply deletion and child reparenting to the committed version only.
  branch.data = clone(headData(journal));
  let result;
  try {
    remove(branch.data);
    result = commit(journal, { kind: 'delete', message: `Видалено: ${entry.title}`, author });
  } finally { branch.data = working; }
  remove(working);
  return result;
}
export function createBranch(journal, name) {
  if (!/^[\p{L}\p{N}_/-]{1,60}$/u.test(name) || name.includes('..')) throw new Error('Назва гілки: літери, цифри, /, - або _.');
  if (journal.branches.some(b => b.id === name)) throw new Error('Така гілка вже існує.');
  if (isDirty(journal)) throw new Error('Спочатку створи коміт поточних змін.');
  journal.branches.push({ id: name, head: current(journal).head, data: clone(current(journal).data) });
  journal.activeBranch = name;
}
export function switchBranch(journal, name) {
  if (!journal.branches.some(b => b.id === name)) throw new Error('Гілку не знайдено.');
  if (isDirty(journal)) throw new Error('Спочатку створи коміт поточних змін.');
  journal.activeBranch = name;
}
function ancestor(journal, left, right) {
  const map = new Map(journal.commits.map(c => [c.id, c]));
  const seen = new Set();
  const walk = id => { if (!id || seen.has(id)) return; seen.add(id); map.get(id)?.parents.forEach(walk); };
  walk(left);
  const queue = [right]; const visited = new Set();
  while (queue.length) { const id = queue.shift(); if (seen.has(id)) return map.get(id); if (!id || visited.has(id)) continue; visited.add(id); queue.push(...(map.get(id)?.parents ?? [])); }
  return null;
}

// Arrays with stable IDs merge per entity. Primitive edits require an explicit choice.
export function mergeValue(base, local, remote, path = '', choices = {}, conflicts = []) {
  if (equal(local, remote) || equal(remote, base)) return clone(local);
  if (equal(local, base)) return clone(remote);
  if (Array.isArray(local) && Array.isArray(remote) && [...local, ...remote].every(v => v && typeof v === 'object' && typeof v.id === 'string')) {
    const all = [...new Set([...local, ...remote, ...(Array.isArray(base) ? base : [])].map(v => v.id))];
    return all.map(id => mergeValue(base?.find(v => v.id === id), local.find(v => v.id === id), remote.find(v => v.id === id), `${path}[${id}]`, choices, conflicts)).filter(v => v !== undefined);
  }
  if (local && remote && typeof local === 'object' && typeof remote === 'object' && !Array.isArray(local) && !Array.isArray(remote)) {
    const result = {};
    for (const key of new Set([...Object.keys(base ?? {}), ...Object.keys(local), ...Object.keys(remote)])) {
      if (['__proto__', 'constructor', 'prototype'].includes(key)) continue;
      if (key === 'updatedAt') { result[key] = local[key] > remote[key] ? local[key] : remote[key]; continue; }
      if (key === 'activeBranch' || (key === 'head' && path.includes('.branches['))) { result[key] = local[key]; continue; }
      const value = mergeValue(base?.[key], local[key], remote[key], path ? `${path}.${key}` : key, choices, conflicts);
      if (value !== undefined) result[key] = value;
    }
    return result;
  }
  if (!choices[path]) conflicts.push({ path, local: clone(local), remote: clone(remote), base: clone(base) });
  return clone(choices[path] === 'remote' ? remote : local);
}
export function mergeBranch(journal, sourceName, { choices = {}, startDate = null, author = 'Мій простір' } = {}) {
  if (isDirty(journal)) throw new Error('Спочатку створи коміт поточних змін.');
  const target = current(journal);
  const source = journal.branches.find(b => b.id === sourceName);
  if (!source || source.id === target.id) throw new Error('Обери іншу гілку для об’єднання.');
  const base = ancestor(journal, target.head, source.head)?.data ?? { entries: [], tasks: [] };
  const incoming = clone(source.data);
  if (startDate) {
    const baseIds = new Set(base.tasks.map(t => t.id));
    const dates = incoming.tasks.filter(t => !baseIds.has(t.id) && t.date).map(t => t.date).sort();
    if (dates.length) {
      const offset = (Date.parse(startDate + 'T12:00:00Z') - Date.parse(dates[0] + 'T12:00:00Z')) / 86400000;
      for (const task of incoming.tasks) if (!baseIds.has(task.id) && task.date) task.date = new Date(Date.parse(task.date + 'T12:00:00Z') + offset * 86400000).toISOString().slice(0, 10);
    }
  }
  const conflicts = [];
  const data = mergeValue(base, target.data, incoming, 'data', choices, conflicts);
  if (conflicts.length) return { conflicts };
  const parents = [...new Set([target.head, source.head].filter(Boolean))];
  target.data = data;
  const result = commit(journal, { parents, kind: 'merge', message: `Об’єднання ${sourceName} → ${target.id}`, author });
  return { conflicts: [], commit: result };
}
export function mergeWorkspaces(base, local, remote, choices = {}) {
  if (local.id !== remote.id || (base && base.id !== local.id)) throw new Error('Це різні простори. Спочатку виконай pull або імпорт.');
  const conflicts = [];
  const value = mergeValue(base ?? {}, local, remote, '', choices, conflicts);
  if (!conflicts.length) {
    for (const journal of value.journals) {
      for (const branch of journal.branches) {
        const lh = local.journals.find(j => j.id === journal.id)?.branches.find(b => b.id === branch.id)?.head;
        const rh = remote.journals.find(j => j.id === journal.id)?.branches.find(b => b.id === branch.id)?.head;
        if (lh && rh && lh !== rh) {
          const common = ancestor(journal, lh, rh)?.id;
          if (common === lh) { branch.head = rh; continue; }
          if (common === rh) { branch.head = lh; continue; }
          const original = journal.activeBranch;
          journal.activeBranch = branch.id;
          const parents = [...new Set([lh, rh])];
          commit(journal, { parents, kind: 'merge', message: 'Об’єднання змін пристроїв', author: value.profile.name });
          journal.activeBranch = original;
        }
      }
    }
  }
  return { value, conflicts };
}
export function completeTask(journal, taskId, done) {
  const task = current(journal).data.tasks.find(t => t.id === taskId);
  if (!task) throw new Error('Завдання не знайдено.');
  const changed = task.done !== done;
  task.done = done;
  const ids = [taskId];
  if (done && changed && task.repeat !== 'none') {
    const nextDate = new Date(`${task.date || today()}T12:00:00Z`);
    nextDate.setUTCDate(nextDate.getUTCDate() + (task.repeat === 'weekly' ? 7 : 1));
    const occurrence = `${task.seriesId || task.id}:${nextDate.toISOString().slice(0, 10)}`;
    if (!current(journal).data.tasks.some(t => t.occurrence === occurrence)) {
      const next = { ...clone(task), id: uid(), done: false, date: nextDate.toISOString().slice(0, 10), occurrence, seriesId: task.seriesId || task.id };
      current(journal).data.tasks.push(next); ids.push(next.id);
    }
  }
  commit(journal, { taskIds: ids, kind: 'auto', message: done ? `Виконано: ${task.title}` : `Повернуто: ${task.title}` });
}
export function setMetric(state, metricId, date, raw) {
  const metric = state.metrics.find(m => m.id === metricId);
  if (!metric) throw new Error('Показник не знайдено.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) throw new Error('Некоректна дата.');
  const value = raw === '' || raw === null ? null : Number(raw);
  if (value !== null && (!Number.isFinite(value) || (metric.min != null && value < metric.min) || (metric.max != null && value > metric.max) || (metric.type === 'boolean' && ![0, 1].includes(value)) || (metric.id === 'mood' && !Number.isInteger(value)))) throw new Error(`Некоректне значення показника «${metric.name}».`);
  const id = `${metricId}:${date}`;
  const previous = state.metricValues.find(v => v.id === id)?.value ?? null;
  if (previous === value) return;
  state.metricValues = state.metricValues.filter(v => v.id !== id);
  if (value !== null) state.metricValues.push({ id, metricId, date, value });
  state.metricCommits.push({ id: uid(), time: now(), metricId, date, before: previous, after: value });
}
export function toMarkdown(entry) {
  return `# ${entry.title}\n\n${entry.blocks.map(b => b.type === 'heading' ? `## ${b.text}` : b.type === 'check' ? `- [${b.checked ? 'x' : ' '}] ${b.text}` : b.type === 'quote' ? `> ${b.text}` : b.text).join('\n\n')}\n`;
}
export function fromMarkdown(text, entry = newEntry()) {
  const content = text.replace(/\r\n/g, '\n');
  const title = content.match(/^# (.+)(?:\n|$)/);
  if (title) entry.title = title[1].trim();
  const body = title ? content.slice(title[0].length).trim() : content.trim();
  const parts = body.split(/\n\s*\n/).filter(Boolean);
  entry.blocks = parts.length ? parts.map((part, i) => {
    const check = part.match(/^- \[([ xX])\] ([\s\S]*)$/);
    const heading = part.match(/^## (.*)$/s);
    const quote = part.match(/^> (.*)$/s);
    const b = block(check ? 'check' : heading ? 'heading' : quote ? 'quote' : 'text', check ? check[2] : heading ? heading[1] : quote ? quote[1] : part);
    b.checked = !!check && check[1].toLowerCase() === 'x';
    // Preserve identities for unchanged positions, critical for structural merges.
    if (entry.blocks[i]) b.id = entry.blocks[i].id;
    return b;
  }) : [block()];
  entry.updatedAt = now();
  return entry;
}
export function validateWorkspace(value) {
  if (!value || value.schema !== SCHEMA || typeof value.id !== 'string' || !value.profile || typeof value.profile.name !== 'string' || !Array.isArray(value.journals) || !Array.isArray(value.metrics) || !Array.isArray(value.metricValues) || !Array.isArray(value.metricCommits) || !Array.isArray(value.publications)) throw new Error('Непідтримуваний або пошкоджений формат LelekaNotes.');
  const unique = list => { const ids = list.map(x => x.id); if (ids.some(id => typeof id !== 'string') || new Set(ids).size !== ids.length) throw new Error('Повторні або некоректні ID.'); };
  unique(value.journals); unique(value.metrics); unique(value.metricValues);
  const checkData = data => {
    if (!data || !Array.isArray(data.entries) || !Array.isArray(data.tasks)) throw new Error('Некоректна версія записів.');
    unique(data.entries); unique(data.tasks);
    for (const e of data.entries) {
      if (typeof e.title !== 'string' || !Array.isArray(e.blocks) || !Array.isArray(e.replies) || !Array.isArray(e.tags)) throw new Error('Некоректний запис.');
      unique(e.blocks); unique(e.replies);
      for (const b of e.blocks) if (!['text', 'heading', 'check', 'quote'].includes(b.type) || typeof b.text !== 'string') throw new Error('Непідтримуваний блок.');
    }
    for (const t of data.tasks) if (typeof t.title !== 'string' || typeof t.done !== 'boolean' || !['none', 'daily', 'weekly'].includes(t.repeat)) throw new Error('Некоректне завдання.');
  };
  for (const j of value.journals) {
    if (typeof j.name !== 'string' || !Array.isArray(j.branches) || !Array.isArray(j.commits) || !j.branches.some(b => b.id === j.activeBranch)) throw new Error('Некоректний щоденник.');
    unique(j.branches); unique(j.commits);
    const ids = new Set(j.commits.map(c => c.id));
    for (const c of j.commits) { if (!Array.isArray(c.parents) || c.parents.some(p => !ids.has(p)) || typeof c.message !== 'string') throw new Error('Пошкоджена історія комітів.'); checkData(c.data); }
    for (const b of j.branches) { if (b.head !== null && !ids.has(b.head)) throw new Error('Невідома вершина гілки.'); checkData(b.data); }
  }
  return value;
}
