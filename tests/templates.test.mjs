import test from 'node:test';
import assert from 'node:assert/strict';
import { ENTRY_TEMPLATES, templateTasks } from '../core/templates.mjs';
import { newEntry, makeWorkspace, current, commit, validateWorkspace, clone, mergeWorkspaces } from '../core/model.mjs';
import { exportSnapshot, pdfDefinition, spreadsheetRows } from '../core/export.mjs';

test('all templates create independent editable blocks with unique IDs and unchecked checklists', () => {
  assert.equal(new Set(ENTRY_TEMPLATES.map(item => item.id)).size, ENTRY_TEMPLATES.length);
  for (const { id } of ENTRY_TEMPLATES) {
    const first = newEntry('Перша копія', id); const second = newEntry('Друга копія', id);
    assert.ok(first.blocks.length); assert.equal(new Set(first.blocks.map(item => item.id)).size, first.blocks.length);
    assert.equal(first.blocks.some(item => second.blocks.some(other => item.id === other.id)), false);
    assert.ok(first.blocks.filter(item => item.type === 'check').every(item => item.checked === false));
    const text = second.blocks[0].text; first.blocks[0].text = 'Власна правка'; assert.equal(second.blocks[0].text, text);
  }
  assert.deepEqual(newEntry('Старий клієнт', 'unknown').blocks.map(item => item.type), ['text']);
});

test('project starter tasks are real linked tasks included in history, sync and export', () => {
  const state = makeWorkspace({ samples: false }); const base = clone(state); const journal = state.journals[0];
  const entry = newEntry('Мій проєкт', 'projects'); const tasks = templateTasks(entry, 'projects');
  assert.equal(tasks.length, 3); assert.ok(tasks.every(task => task.entryId === entry.id && task.date === entry.date && !task.done && task.repeat === 'none'));
  current(journal).data.entries.push(entry); current(journal).data.tasks.push(...tasks); const saved = commit(journal, { entryId: entry.id });
  assert.equal(saved.data.tasks.length, 3); validateWorkspace(state);
  const merged = mergeWorkspaces(base, state, base); assert.equal(merged.conflicts.length, 0); assert.equal(current(merged.value.journals[0]).data.tasks.length, 3);
  const snapshot = exportSnapshot(entry, { tasks }); assert.equal(snapshot.tasks.length, 3);
  assert.ok(JSON.stringify(pdfDefinition(snapshot)).includes(tasks[0].title));
  assert.ok(JSON.stringify(spreadsheetRows(snapshot)).includes(tasks[0].title));
});

test('shopping, budget and TimeBox retain their structure through JSON and export', () => {
  for (const [id, heading] of [['shopping', 'Підготовка до покупок'], ['budget', 'Підсумок бюджету'], ['timebox', 'Часові блоки']]) {
    const entry = JSON.parse(JSON.stringify(newEntry('Шаблон', id)));
    const snapshot = exportSnapshot(entry);
    assert.ok(snapshot.blocks.some(block => block.text === heading));
    assert.ok(JSON.stringify(spreadsheetRows(snapshot)).includes(heading));
  }
});
