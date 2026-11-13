import test from 'node:test';
import assert from 'node:assert/strict';
import { translate, resolveLanguage, languageTag } from '../core/i18n.mjs';
import { EN } from '../core/translations.mjs';
import { appendDictation } from '../core/dictation.mjs';
import { makeWorkspace, clone, mergeWorkspaces } from '../core/model.mjs';

test('interface messages translate both ways with values and safe locale fallbacks', () => {
  assert.equal(resolveLanguage('fr'), 'uk'); assert.equal(languageTag('en'), 'en-US');
  assert.equal(translate('Налаштування', 'en'), 'Settings');
  assert.equal(translate('Settings', 'uk'), 'Налаштування');
  assert.equal(translate('Коміт {0} збережено', 'en', ['abc']), 'Commit abc saved');
  assert.equal(translate('Коміт abc збережено', 'en'), 'Commit abc saved');
  assert.equal(translate('  Скасувати ', 'en'), '  Cancel ');
  assert.equal(translate('My custom entry text', 'en'), 'My custom entry text');
  assert.equal(translate('__proto__', 'en'), '__proto__');
  for (const [key, value] of Object.entries(EN)) {
    assert.ok(value.trim(), key);
    assert.deepEqual([...key.matchAll(/\{\d+\}/g)].map(m => m[0]).sort(), [...value.matchAll(/\{\d+\}/g)].map(m => m[0]).sort(), key);
  }
});
test('language preference merges independently without altering journal text', () => {
  const base = makeWorkspace(), local = clone(base), remote = clone(base);
  local.profile.language = 'en'; remote.profile.theme = 'dawn';
  const result = mergeWorkspaces(base, local, remote);
  assert.equal(result.conflicts.length, 0); assert.equal(result.value.profile.language, 'en');
  assert.equal(result.value.profile.theme, 'dawn'); assert.deepEqual(result.value.journals, base.journals);
});
test('dictation appends confirmed words while preserving manual edits and punctuation', () => {
  assert.equal(appendDictation('Моя думка', '  і продовження '), 'Моя думка і продовження');
  assert.equal(appendDictation('Hello', ','), 'Hello,');
  assert.equal(appendDictation('Hello\n', 'world'), 'Hello\nworld');
  assert.equal(appendDictation('Keep this', ''), 'Keep this');
});
