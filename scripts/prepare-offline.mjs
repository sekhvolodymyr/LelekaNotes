import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const assets = (await readdir('dist/assets')).filter(file => /\.(js|css)$/.test(file)).map(file => `/assets/${file}`);
const fonts = (await readdir('dist/fonts')).filter(file => file.endsWith('.ttf')).map(file => `/fonts/${file}`);
const paths = ['/', '/favicon.svg', ...assets, ...fonts];
const version = createHash('sha256').update(paths.join('|')).digest('hex').slice(0, 12);
const source = (await readFile('public/sw.js', 'utf8')).replace("'lelekanotes-shell-v1'", `'lelekanotes-shell-${version}'`).replace("['/', '/favicon.svg']", JSON.stringify(paths));
await writeFile('dist/sw.js', source);
console.log(`Offline cache: ${paths.length} application, font and export assets`);
