import {rename, rm} from 'node:fs/promises';
import {build} from 'vite';
import {viteSingleFile} from 'vite-plugin-singlefile';

const root = new URL('../', import.meta.url).pathname;
await rm(`${root}dist`, {recursive: true, force: true});

// The pages, each built on its own so its size counts only its own code.
const pages = {'1-a2ui': 'setups/1-a2ui', '4-mcp-app-in-a2ui': 'setups/4-mcp-app-in-a2ui', host: 'host'};
for (const [name, source] of Object.entries(pages)) {
  await build({root: root + source, base: `/${name}/`, logLevel: 'warn', build: {outDir: `${root}dist/pages/${name}`, emptyOutDir: true, target: 'esnext', chunkSizeWarningLimit: 2000}});
}
await build({root: `${root}setups`, logLevel: 'warn', build: {outDir: `${root}dist/pages`, emptyOutDir: false, target: 'esnext'}});

// The MCP Apps, each packed into the one HTML file that the server hands to the host.
const apps = {grid: 'setups/2-mcp-app', screen: 'setups/3-a2ui-in-mcp-app', 'sandbox-check': 'setups/sandbox-check'};
for (const [name, source] of Object.entries(apps)) {
  await build({root: root + source, logLevel: 'warn', plugins: [viteSingleFile()], build: {outDir: `${root}dist/apps/${name}`, emptyOutDir: true, target: 'esnext'}});
  await rename(`${root}dist/apps/${name}/index.html`, `${root}dist/apps/${name}.html`);
  await rm(`${root}dist/apps/${name}`, {recursive: true});
}
console.log('Built the pages into dist/pages and the MCP Apps into dist/apps');
