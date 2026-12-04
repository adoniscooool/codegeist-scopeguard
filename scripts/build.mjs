import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = new URL('../', import.meta.url);
const path = name => fileURLToPath(new URL(name, root));
const read = filename => readFile(path(filename), 'utf8');
const options = {
  absWorkingDir: path('./'), bundle: true, format: 'iife', target: 'es2022',
  platform: 'browser', write: false, charset: 'utf8',
};

const [template, css, icon, demo, forge] = await Promise.all([
  read('src/frontend/index.html'), read('src/frontend/style.css'), read('src/frontend/icon.svg'),
  build({ ...options, entryPoints: ['src/frontend/demo.js'] }),
  build({ ...options, entryPoints: ['src/frontend/forge.js'], minify: true }),
]);
await mkdir(path('static/scopeguard'), { recursive: true });
const demoHtml = template
  .replace('<!-- styles -->', () => `<style>\n${css}</style>`)
  .replace('<!-- script -->', () => `<script>\n${demo.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')}</script>`);
const forgeHtml = template
  .replace('<!-- styles -->', '<link rel="stylesheet" href="./style.css">')
  .replace('<!-- script -->', '<script src="./app.js" defer></script>');
await Promise.all([
  writeFile(path('demo/index.html'), demoHtml),
  writeFile(path('static/scopeguard/index.html'), forgeHtml),
  writeFile(path('static/scopeguard/style.css'), css),
  writeFile(path('static/scopeguard/icon.svg'), icon),
  writeFile(path('static/scopeguard/app.js'), forge.outputFiles[0].text),
]);
