import test from 'node:test';
import assert from 'node:assert/strict';
import { makeWorkspace, current, clone, commit, mergeWorkspaces, validateWorkspace, restoreEntry } from '../core/model.mjs';
import { exportSnapshot, exportFilename, spreadsheetRows, pdfDefinition } from '../core/export.mjs';

test('font choice survives history, restore and synchronization with old entries', () => {
  const state = makeWorkspace(); const journal = state.journals[0]; const entry = current(journal).data.entries[0];
  const before = clone(state); entry.fontId = 'plex-mono'; const chosen = commit(journal, { message: 'Мій шрифт' });
  assert.equal(validateWorkspace(state), state);
  const merged = mergeWorkspaces(before, state, before); assert.equal(merged.conflicts.length, 0);
  assert.equal(current(merged.value.journals[0]).data.entries[0].fontId, 'plex-mono');
  entry.fontId = 'pt-sans'; commit(journal, { message: 'Інший шрифт' });
  restoreEntry(journal, chosen.id, entry.id, 'Тест');
  assert.equal(current(journal).data.entries.find(item => item.id === entry.id).fontId, 'plex-mono');
  assert.equal(exportSnapshot(current(before.journals[0]).data.entries[0]).font.id, 'pt-serif');
});

test('exports include only the selected entry and linked data; zero differs from missing', () => {
  const state = makeWorkspace(); const entry = current(state.journals[0]).data.entries[0]; entry.showMetrics = true; entry.fontId = 'pt-sans';
  const tasks = [{ entryId: entry.id, title: 'Моє завдання', done: false }, { entryId: 'other', title: 'Чужий запис', done: true }];
  const snapshot = exportSnapshot(entry, { ...state, tasks, metricValues: [{ metricId: 'sleep', date: entry.date, value: 0 }, { metricId: 'training', date: entry.date, value: 0 }] });
  assert.equal(snapshot.tasks.length, 1); assert.equal(snapshot.metrics[0].value, 0); assert.equal(snapshot.metrics[1].value, 'Не вказано'); assert.equal(snapshot.metrics[2].value, 'Ні');
  assert.equal(snapshot.font.id, 'pt-sans');
  assert.equal(JSON.stringify(pdfDefinition(snapshot)).includes('Чужий запис'), false);
  assert.match(exportFilename('Назва/тест:*?', 'pdf'), /^LelekaNotes-Назва-тест---\.pdf$/);
  assert.deepEqual(Object.keys(spreadsheetRows(snapshot)), ['Запис', 'Завдання', 'Показники', 'Відповіді']);
});

test('XLS splits long text losslessly and treats formula-like diary text as data', () => {
  const state = makeWorkspace(); const entry = current(state.journals[0]).data.entries[0];
  const text = '=HYPERLINK("example")' + ' Українська думка'.repeat(5000);
  entry.blocks = [{ type: 'text', text }];
  const rows = spreadsheetRows(exportSnapshot(entry))['Запис'].slice(7);
  assert.equal(rows.map(row => row[1]).join(''), text);
  assert.ok(rows.every(row => row.every(value => typeof value !== 'string' || value.length <= 30000)));
});
