import {glob, readFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';

const read = (path: string) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

// What each setup sends to the browser, and the files you'd write for it. The rooms, the HTTP
// server and the test host are left out, because every setup shares them.
const A2UI_PAGE = ['setups/shared/a2ui-page.ts'];
const GRID = ['setups/2-mcp-app/main.ts', 'setups/2-mcp-app/index.html', 'setups/2-mcp-app/style.css'];
const setups = [
  {
    name: 'A2UI in our own page',
    bundles: ['dist/pages/1-a2ui/assets/*.js'],
    client: ['setups/1-a2ui/main.ts', ...A2UI_PAGE, 'shared/catalog.ts'],
    server: ['server/a2ui.ts', 'server/agent.ts', 'server/functions.ts'],
  },
  {
    name: 'MCP App with a drag grid',
    bundles: ['dist/apps/grid.html'],
    client: GRID,
    server: ['server/mcp-grid.ts'],
  },
  {
    name: 'A2UI inside an MCP App',
    bundles: ['dist/apps/screen.html'],
    client: ['setups/3-a2ui-in-mcp-app/main.ts', 'setups/3-a2ui-in-mcp-app/index.html', 'setups/3-a2ui-in-mcp-app/style.css', 'shared/catalog.ts'],
    server: ['server/a2ui.ts', 'server/functions.ts', 'server/mcp-screen.ts'],
  },
  {
    name: 'MCP App inside A2UI',
    bundles: ['dist/pages/4-mcp-app-in-a2ui/assets/*.js', 'dist/apps/grid.html'],
    client: ['setups/4-mcp-app-in-a2ui/main.ts', ...A2UI_PAGE, 'shared/grid-catalog.ts', ...GRID],
    server: ['server/a2ui.ts', 'server/agent.ts', 'server/mcp-grid.ts'],
  },
];

// Lines that aren't blank or a comment.
async function lines(paths: string[]) {
  const sources = await Promise.all(paths.map(read));
  return sources.flatMap(source => source.split('\n')).filter(line => line.trim() && !/^\s*(\/\/|\/\*|<!--)/.test(line)).length;
}

export async function run() {
  const table = [];
  for (const {name, bundles, client, server} of setups) {
    let bytes = 0;
    let gzipped = 0;
    for await (const path of glob(bundles, {cwd: new URL('../', import.meta.url).pathname})) {
      const file = await read(path);
      bytes += Buffer.byteLength(file);
      gzipped += gzipSync(file).length;
    }
    table.push({
      Setup: name,
      'Browser code (KB)': Math.round(bytes / 1000),
      'Gzipped (KB)': Math.round(gzipped / 1000),
      'Client lines': await lines(client),
      'Server lines': await lines(server),
    });
  }
  console.table(table);
}
