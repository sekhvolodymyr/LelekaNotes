import { documentFont } from './fonts.mjs';

export function exportSnapshot(entry, { tasks = [], metrics = [], metricValues = [], author = '' } = {}) {
  return {
    title: entry.title || 'Без назви', date: entry.date || '', tags: [...entry.tags],
    font: documentFont(entry.fontId), author,
    blocks: entry.blocks.map(({ type, text, checked }) => ({ type, text, checked: !!checked })),
    tasks: tasks.filter(task => task.entryId === entry.id).map(({ title, done, date }) => ({ title, done, date })),
    metrics: entry.showMetrics ? metrics.map(metric => {
      const raw = metricValues.find(value => value.metricId === metric.id && value.date === entry.date)?.value;
      return { name: metric.name, value: raw === undefined || raw === null || raw === '' ? 'Не вказано' : metric.type === 'boolean' ? (Number(raw) ? 'Так' : 'Ні') : raw, unit: metric.unit };
    }) : [],
    replies: entry.replies.map(({ id, parentId, author, text, time }) => ({ id, parentId, author, text, time })),
  };
}
export function exportFilename(title, format) {
  const safe = String(title || 'Запис').replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').replace(/[. ]+$/g, '').slice(0, 100).trim() || 'Запис';
  return `LelekaNotes-${safe}.${format}`;
}
export const blockText = block => block.type === 'check' ? `${block.checked ? '[x]' : '[ ]'} ${block.text}` : block.text;

export function pdfDefinition(snapshot) {
  const content = [
    { text: snapshot.title, style: 'title' },
    { text: [snapshot.date, snapshot.author, snapshot.tags.map(tag => `#${tag}`).join(' ')].filter(Boolean).join(' · '), style: 'meta' },
    ...snapshot.blocks.map(block => ({ text: blockText(block) || ' ', ...(block.type === 'heading' ? { style: 'heading' } : block.type === 'quote' ? { margin: [16, 6, 0, 10], color: '#506556' } : { margin: [0, 0, 0, 10] }) })),
  ];
  if (snapshot.tasks.length) content.push({ text: 'Завдання', style: 'heading' }, ...snapshot.tasks.map(task => ({ text: `${task.done ? '[x]' : '[ ]'} ${task.title}${task.date ? ` · ${task.date}` : ''}`, margin: [0, 0, 0, 6] })));
  if (snapshot.metrics.length) content.push({ text: 'Показники дня', style: 'heading' }, { table: { headerRows: 1, widths: ['*', 'auto', 'auto'], body: [
    ['Показник', 'Значення', 'Одиниця'].map(text => ({ text, bold: true, fillColor: '#edf3ee' })),
    ...snapshot.metrics.map(metric => [metric.name, String(metric.value), metric.unit || '']),
  ] }, layout: 'lightHorizontalLines' });
  if (snapshot.replies.length) content.push({ text: 'Продовження думки', style: 'heading' }, ...snapshot.replies.flatMap(reply => [
    { text: `${reply.author}${reply.time ? ` · ${reply.time.slice(0, 16).replace('T', ' ')}` : ''}${reply.parentId ? ' · відповідь' : ''}`, bold: true, fontSize: 10, margin: [reply.parentId ? 14 : 0, 8, 0, 4] },
    { text: reply.text || ' ', margin: [reply.parentId ? 14 : 0, 0, 0, 8] },
  ]));
  return { pageSize: 'A4', pageMargins: [52, 48, 52, 48], info: { title: snapshot.title, author: snapshot.author, creator: 'LelekaNotes' },
    defaultStyle: { font: 'DocumentFont', fontSize: 11, lineHeight: 1.35, color: '#25332d' },
    styles: { title: { fontSize: 25, bold: true, color: '#17291f', margin: [0, 0, 0, 12] }, meta: { fontSize: 9, color: '#65776b', margin: [0, 0, 0, 22] }, heading: { fontSize: 15, bold: true, margin: [0, 16, 0, 9] } },
    footer: (current, count) => ({ text: `LelekaNotes · ${current} / ${count}`, alignment: 'right', fontSize: 8, color: '#7a897f', margin: [52, 12, 52, 0] }), content };
}

// BIFF8 limits each cell to 32,767 characters. Split long text without losing it.
function splitRows(rows) {
  return rows.flatMap(row => {
    const count = Math.max(1, ...row.map(value => typeof value === 'string' ? Math.ceil(value.length / 30000) : 1));
    return Array.from({ length: count }, (_, part) => row.map(value => typeof value === 'string' ? value.slice(part * 30000, (part + 1) * 30000) : part === 0 ? value : ''));
  });
}
export function spreadsheetRows(snapshot) {
  return {
    'Запис': splitRows([['Назва', snapshot.title], ['Дата', snapshot.date], ['Автор', snapshot.author], ['Шрифт', snapshot.font.family], ['Теги', snapshot.tags.join(', ')], [], ['Тип', 'Текст', 'Виконано'], ...snapshot.blocks.map(block => [({ text: 'Текст', heading: 'Заголовок', check: 'Чекліст', quote: 'Цитата' })[block.type], block.text, block.type === 'check' ? (block.checked ? 'Так' : 'Ні') : ''])]),
    'Завдання': splitRows([['Завдання', 'Виконано', 'Дата'], ...snapshot.tasks.map(task => [task.title, task.done ? 'Так' : 'Ні', task.date || ''])]),
    'Показники': [['Показник', 'Значення', 'Одиниця'], ...snapshot.metrics.map(metric => [metric.name, metric.value, metric.unit || ''])],
    'Відповіді': splitRows([['Автор', 'Текст', 'Час', 'ID відповіді', 'Батьківська відповідь'], ...snapshot.replies.map(reply => [reply.author, reply.text, reply.time, reply.id, reply.parentId || ''])]),
  };
}
