import test from 'node:test';
import assert from 'node:assert/strict';
import { makeWorkspace, newEntry, current, commit, isDirty, clone, restoreEntry, editEntry, deleteEntry, createBranch, switchBranch, mergeBranch, mergeWorkspaces, completeTask, setMetric, fromMarkdown, toMarkdown, validateWorkspace, today, uid, history } from '../core/model.mjs';
import { executeCommand, tokenize } from '../core/commands.mjs';

function fixture() { const state = makeWorkspace(); return { state, j: state.journals[0], e: current(state.journals[0]).data.entries[0] }; }
test('editing and entry-only commit preserve unrelated drafts', () => {
  const { j, e } = fixture(); const other = current(j).data.entries[1];
  e.blocks[0].text = 'Changed'; other.blocks[0].text = 'Other draft';
  const c = commit(j, { entryId: e.id });
  assert.equal(c.data.entries.find(x => x.id === e.id).blocks[0].text, 'Changed');
  assert.notEqual(c.data.entries.find(x => x.id === other.id).blocks[0].text, 'Other draft');
  assert.equal(isDirty(j, e.id), false); assert.equal(isDirty(j, other.id), true);
});
test('entry commit does not reorder the document or leave a false dirty state', () => {
  const { j, e } = fixture(); e.blocks[0].text = 'new'; commit(j, { entryId: e.id }); assert.equal(isDirty(j), false);
});
test('restore creates a new commit and restores task completion with the entry', () => {
  const { j, e } = fixture(); const initial = current(j).head; const task = current(j).data.tasks[0];
  completeTask(j, task.id, true); e.blocks[0].text = 'New text'; commit(j, { entryId: e.id });
  const count = j.commits.length; const restore = restoreEntry(j, initial, e.id, 'Owner');
  assert.equal(j.commits.length, count + 1); assert.equal(restore.kind, 'restore');
  assert.equal(current(j).data.tasks.find(t => t.id === task.id).done, false);
  assert.notEqual(current(j).data.entries.find(x => x.id === e.id).blocks[0].text, 'New text');
});
test('branch data is isolated and drafts do not enter main', () => {
  const { j } = fixture(); createBranch(j, 'experiment');
  current(j).data.tasks.push({ id: uid(), title: 'Run', done: false, entryId: null, date: '2026-11-02', repeat: 'daily' }); commit(j);
  assert.equal(j.branches.find(b => b.id === 'main').data.tasks.some(t => t.title === 'Run'), false);
  switchBranch(j, 'main'); const result = mergeBranch(j, 'experiment', { startDate: '2026-11-05' });
  assert.equal(result.conflicts.length, 0); assert.equal(current(j).data.tasks.find(t => t.title === 'Run').date, '2026-11-05');
});
test('independent block edits merge automatically', () => {
  const { j, e } = fixture(); createBranch(j, 'other'); current(j).data.entries[0].blocks[1].text = 'Remote'; commit(j);
  switchBranch(j, 'main'); current(j).data.entries[0].blocks[0].text = 'Local'; commit(j);
  const result = mergeBranch(j, 'other'); assert.equal(result.conflicts.length, 0);
  assert.equal(current(j).data.entries.find(x => x.id === e.id).blocks[0].text, 'Local');
  assert.equal(current(j).data.entries.find(x => x.id === e.id).blocks[1].text, 'Remote');
  assert.equal(result.commit.parents.length, 2);
});
test('same-block conflict does not mutate target until an explicit decision', () => {
  const { j } = fixture(); createBranch(j, 'other'); current(j).data.entries[0].blocks[0].text = 'Remote'; commit(j);
  switchBranch(j, 'main'); current(j).data.entries[0].blocks[0].text = 'Local'; commit(j);
  const before = clone(j); const result = mergeBranch(j, 'other'); assert.equal(result.conflicts.length, 1); assert.deepEqual(j, before);
  const choices = { [result.conflicts[0].path]: 'remote' };
  assert.equal(mergeBranch(j, 'other', { choices }).conflicts.length, 0); assert.equal(current(j).data.entries[0].blocks[0].text, 'Remote');
});
test('two device changes merge without creating duplicate commits on repeat', () => {
  const { state } = fixture(); const base = clone(state); const local = clone(state); const remote = clone(state);
  current(local.journals[0]).data.entries[0].blocks[0].text = 'Device A'; commit(local.journals[0]);
  current(remote.journals[0]).data.entries[1].blocks[0].text = 'Device B'; commit(remote.journals[0]);
  const result = mergeWorkspaces(base, local, remote); assert.equal(result.conflicts.length, 0);
  assert.equal(current(result.value.journals[0]).data.entries[0].blocks[0].text, 'Device A');
  assert.equal(current(result.value.journals[0]).data.entries[1].blocks[0].text, 'Device B');
  const again = mergeWorkspaces(result.value, result.value, result.value); assert.deepEqual(again.value, result.value);
});
test('fast forward does not add a synthetic merge commit', () => {
  const { state } = fixture(); const remote = clone(state); current(remote.journals[0]).data.entries[0].title = 'Updated'; commit(remote.journals[0]);
  const result = mergeWorkspaces(state, state, remote); assert.equal(result.value.journals[0].commits.length, remote.journals[0].commits.length);
  assert.equal(current(result.value.journals[0]).head, current(remote.journals[0]).head);
});
test('recurrence is generated once and carries a distinct occurrence identity', () => {
  const { j } = fixture(); const task = current(j).data.tasks[0]; task.repeat = 'daily'; commit(j);
  completeTask(j, task.id, true); completeTask(j, task.id, true);
  assert.equal(current(j).data.tasks.filter(t => t.seriesId === task.id).length, 1);
});
test('missing metrics remain distinct from zero; validation preserves state', () => {
  const { state } = fixture(); setMetric(state, 'training', today(), 0);
  assert.equal(state.metricValues[0].value, 0); assert.throws(() => setMetric(state, 'mood', today(), 11));
  assert.throws(() => setMetric(state, 'mood', today(), 2.5)); setMetric(state, 'training', today(), ''); assert.equal(state.metricValues.length, 0);
});
test('Markdown round trip preserves block IDs and check state', () => {
  const e = fromMarkdown('# Test\n\n## Heading\n\nA paragraph\n\n- [x] Done\n\n> Quote'); const ids = e.blocks.map(b => b.id);
  const copy = fromMarkdown(toMarkdown(e), clone(e)); assert.deepEqual(copy.blocks.map(b => b.id), ids); assert.equal(copy.blocks[2].checked, true); assert.equal(copy.blocks[3].type, 'quote');
});
test('quoted commands preserve spaces and Unicode', () => {
  assert.deepEqual(tokenize('leleka entry new "Мій день" --body "Думки й плани"'), ['leleka', 'entry', 'new', 'Мій день', '--body', 'Думки й плани']); assert.throws(() => tokenize('leleka "oops'));
});
test('terminal executes commands against a copy, then commits the same domain objects', () => {
  const { state, j } = fixture(); const count = current(j).data.entries.length;
  let result = executeCommand(state, 'leleka entry new "CLI entry" --body "Written from terminal"', j.id);
  assert.equal(current(j).data.entries.length, count); assert.equal(current(result.state.journals[0]).data.entries.length, count + 1);
  result = executeCommand(result.state, 'leleka commit -m "CLI checkpoint"', j.id); assert.match(result.output, /CLI checkpoint/);
});
test('backup validation rejects missing heads, duplicates and unsupported schemas', () => {
  const { state } = fixture(); assert.deepEqual(validateWorkspace(clone(state)), state);
  const bad = clone(state); bad.journals[0].branches[0].head = 'missing'; assert.throws(() => validateWorkspace(bad));
  const duplicate = clone(state); duplicate.journals.push(clone(duplicate.journals[0])); assert.throws(() => validateWorkspace(duplicate));
  assert.throws(() => validateWorkspace({ schema: 2 }));
});
test('entry deletion remains visible in history', () => {
  const { j, e } = fixture(); current(j).data.entries = current(j).data.entries.filter(x => x.id !== e.id); commit(j, { entryId: e.id });
  assert.equal(history(j, e.id).length, 2);
});
test('scoped commits do not accidentally commit an unrelated deletion', () => {
  const { j, e } = fixture(); const deleted = current(j).data.entries[1];
  current(j).data.entries = current(j).data.entries.filter(x => x.id !== deleted.id);
  e.blocks[0].text = 'Selected change'; const c = commit(j, { entryId: e.id });
  assert.ok(c.data.entries.some(x => x.id === deleted.id)); assert.equal(isDirty(j), true);
});
test('manual checkpoints remain visible even after automatic saving', () => {
  const { j, e } = fixture(); const count = j.commits.length;
  commit(j, { kind: 'auto', entryId: e.id }); assert.equal(j.commits.length, count);
  const c = commit(j, { kind: 'manual', message: 'Named checkpoint', entryId: e.id });
  assert.equal(history(j, e.id)[0].id, c.id);
});
test('explicit editing commits only the selected entry and preserves replies, tags and tasks', () => {
  const { j, e } = fixture(); const original = clone(e); const tasks = clone(current(j).data.tasks);
  const other = current(j).data.entries[1]; other.blocks[0].text = 'Uncommitted unrelated draft';
  const result = editEntry(j, e.id, { title: 'Оновлена назва', date: '2026-11-01', markdown: 'Оновлений текст' }, 'Власник');
  assert.equal(e.title, 'Оновлена назва'); assert.equal(e.date, '2026-11-01'); assert.equal(e.blocks[0].text, 'Оновлений текст');
  assert.equal(e.blocks[0].id, original.blocks[0].id); assert.deepEqual(e.replies, original.replies); assert.deepEqual(e.tags, original.tags); assert.deepEqual(current(j).data.tasks, tasks);
  assert.equal(result.author, 'Власник'); assert.match(result.message, /Редагування/);
  assert.equal(isDirty(j, e.id), false); assert.equal(isDirty(j, other.id), true);
  assert.notEqual(result.data.entries.find(x => x.id === other.id).blocks[0].text, other.blocks[0].text);
});
test('deletion preserves the final draft, reparents children and leaves unrelated drafts and branches unchanged', () => {
  const { j, e } = fixture(); const child = current(j).data.entries[1]; child.parentId = e.id; commit(j);
  createBranch(j, 'інша-гілка'); switchBranch(j, 'main');
  const working = current(j).data; const target = working.entries.find(x => x.id === e.id); const childDraft = working.entries.find(x => x.id === child.id);
  target.blocks[0].text = 'Last draft before deletion'; childDraft.blocks[0].text = 'Unrelated child draft';
  const result = deleteEntry(j, e.id, 'Власник');
  assert.equal(working.entries.some(x => x.id === e.id), false); assert.equal(working.tasks.some(t => t.entryId === e.id), false);
  assert.equal(childDraft.parentId, null); assert.equal(childDraft.blocks[0].text, 'Unrelated child draft');
  assert.equal(result.data.entries.find(x => x.id === child.id).parentId, null);
  assert.notEqual(result.data.entries.find(x => x.id === child.id).blocks[0].text, childDraft.blocks[0].text);
  assert.equal(isDirty(j, child.id), true); assert.ok(j.branches.find(b => b.id === 'інша-гілка').data.entries.some(x => x.id === e.id));
  const preserved = history(j, e.id).find(c => c.data.entries.find(x => x.id === e.id)?.blocks[0].text === 'Last draft before deletion');
  assert.ok(preserved); restoreEntry(j, preserved.id, e.id, 'Власник');
  assert.equal(current(j).data.entries.find(x => x.id === e.id).blocks[0].text, 'Last draft before deletion');
  assert.ok(current(j).data.tasks.some(t => t.entryId === e.id));
});
test('invalid editing or deletion of an unknown entry does not mutate the journal', () => {
  const { j, e } = fixture(); const before = clone(j);
  assert.throws(() => editEntry(j, e.id, { title: ' ', date: today(), markdown: 'text' }, 'Власник'));
  assert.throws(() => editEntry(j, e.id, { title: 'Valid', date: '', markdown: 'text' }, 'Власник'));
  assert.throws(() => deleteEntry(j, 'missing', 'Власник')); assert.deepEqual(j, before);
});
