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

const [template, css, icon, demo, forge, workbench, workbenchCss, sandboxTemplate, sandbox] = await Promise.all([
  read('src/frontend/index.html'), read('src/frontend/style.css'), read('src/frontend/icon.svg'),
  build({ ...options, entryPoints: ['src/frontend/demo.js'] }),
  build({ ...options, entryPoints: ['src/frontend/forge.js'], minify: true }),
  read('src/frontend/workbench.html'), read('src/frontend/workbench.css'), read('src/frontend/sandbox.html'),
  build({ ...options, entryPoints: ['src/frontend/sandbox.js'], minify: true }),
]);
await Promise.all(['static/scopeguard', 'dist'].map(dir => mkdir(path(dir), { recursive: true })));
const fullCss = css + '\n' + workbenchCss;
const sandboxHtml = sandboxTemplate
  .replace('<!-- workbench -->', () => workbench)
  .replace('<!-- styles -->', () => `<style>\n${fullCss}</style>`)
  .replace('<!-- script -->', () => `<script>\n${sandbox.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')}</script>`);
const demoHtml = template
  .replace('<!-- styles -->', () => `<style>\n${css}</style>`)
  .replace('<!-- script -->', () => `<script>\n${demo.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')}</script>`);
const forgeHtml = template
  .replace('<!-- epic-workbench -->', () => `<details class="forge-epic"><summary>Open Epic Rollup Dashboard</summary>${workbench}</details>`)
  .replace('<!-- styles -->', '<link rel="stylesheet" href="./style.css">')
  .replace('<!-- script -->', '<script src="./app.js" defer></script>');
await Promise.all([
  writeFile(path('demo/index.html'), demoHtml),
  writeFile(path('dist/ScopeGuardDemo.html'), sandboxHtml),
  writeFile(path('static/scopeguard/index.html'), forgeHtml),
  writeFile(path('static/scopeguard/style.css'), fullCss),
  writeFile(path('static/scopeguard/icon.svg'), icon),
  writeFile(path('static/scopeguard/app.js'), forge.outputFiles[0].text),
]);
