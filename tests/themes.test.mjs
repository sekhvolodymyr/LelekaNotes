import test from 'node:test';
import assert from 'node:assert/strict';
import { themes, resolveTheme } from '../core/themes.mjs';
import { makeWorkspace, clone, mergeWorkspaces, validateWorkspace } from '../core/model.mjs';

test('theme catalog has safe fallbacks and readable accents on white', () => {
  assert.equal(new Set(themes.map(theme => theme.id)).size, themes.length);
  for (const invalid of [null, undefined, '', 'url(evil)', {}, '__proto__']) assert.equal(resolveTheme(invalid).id, 'forest');
  for (const theme of themes) {
    const channels = theme.accent.slice(1).match(/../g).map(hex => parseInt(hex, 16) / 255).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
    const luminance = channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
    assert.ok(1.05 / (luminance + .05) >= 4.5, `${theme.id}: white button text contrast`);
  }
});

test('theme settings synchronize without changing journal contents or breaking older profiles', () => {
  const base = makeWorkspace(); validateWorkspace(base);
  const local = clone(base), remote = clone(base);
  local.profile.theme = 'dawn'; remote.profile.name = 'Нове ім’я';
  const { value, conflicts } = mergeWorkspaces(base, local, remote);
  assert.equal(conflicts.length, 0); assert.equal(value.profile.theme, 'dawn');
  assert.equal(value.profile.name, remote.profile.name);
  assert.deepEqual(value.journals, base.journals); validateWorkspace(value);
});
