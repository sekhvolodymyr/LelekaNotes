import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { DOCUMENT_FONTS } from '../core/fonts.mjs';

test('Google Fonts ship both original TTF weights and their licenses', async () => {
  const sources = JSON.parse(await readFile(new URL('../public/fonts/google-fonts-sources.json', import.meta.url), 'utf8'));
  const fonts = DOCUMENT_FONTS.filter(font => font.source === 'Google Fonts');
  assert.equal(fonts.length, 6);
  for (const font of fonts) {
    const source = sources.find(item => item.family === font.family); assert.ok(source);
    for (const filename of [font.regular, font.bold]) {
      const bytes = await readFile(new URL(`../public/fonts/${filename}`, import.meta.url));
      assert.equal(bytes.readUInt32BE(0), 0x00010000);
      assert.equal(createHash('sha256').update(bytes).digest('hex'), source.files.find(file => file.filename === filename).sha256);
    }
    const license = await readFile(new URL(`../public/fonts/${font.id}-OFL.txt`, import.meta.url), 'utf8');
    assert.match(license, /SIL OPEN FONT LICENSE/i);
  }
});
