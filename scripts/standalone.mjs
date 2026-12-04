import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const folder = path.resolve('dist');
const html = await readFile(path.join(folder, 'index.html'), 'utf8');
const scriptMatch = html.match(/<script type="module"[^>]* src="([^"]+)"[^>]*><\/script>/);
const styleMatch = html.match(/<link rel="stylesheet"[^>]* href="([^"]+)"[^>]*>/);
if (!scriptMatch || !styleMatch) throw new Error('A build estática não contém as referências esperadas.');

async function inlineFile(file, mimeType) {
  const data = await readFile(path.join(folder, file));
  return 'data:' + mimeType + ';base64,' + data.toString('base64');
}
let js = await readFile(path.join(folder, scriptMatch[1]), 'utf8');
let css = await readFile(path.join(folder, styleMatch[1]), 'utf8');
for (const name of ['cinzel', 'inter']) {
  const url = await inlineFile('fontes/' + name + '.woff2', 'font/woff2');
  css = css.replace(new RegExp('(?:\\.\\./|\\./|/)fontes/' + name + '\\.woff2', 'g'), url);
}
const hero = await inlineFile('arte/ruinas.webp', 'image/webp');
css = css.replace(/(?:\.\.\/|\.\/|\/)arte\/ruinas\.webp/g, hero);
for (let i = 0; i < 4; i++) {
  const url = './arte/classe-' + i + '.webp';
  js = js.replaceAll(url, await inlineFile(url, 'image/webp'));
}
await writeFile(path.join(folder, 'vigilia-do-abismo.html'), html
  .replace(scriptMatch[0], '')
  .replace(styleMatch[0], () => '<style>' + css + '</style>')
  .replace('</body>', () => '<script type="module">' + js.replace(/<\/script/gi, '<\\/script') + '</script></body>'));
