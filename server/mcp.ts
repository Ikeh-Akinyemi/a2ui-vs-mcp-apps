import {readFile} from 'node:fs/promises';
import {registerAppResource, registerAppTool, RESOURCE_MIME_TYPE} from '@modelcontextprotocol/ext-apps/server';
import {McpServer} from '@modelcontextprotocol/server';
import {z} from 'zod';
import {addGrid} from './mcp-grid.ts';
import {addScreen} from './mcp-screen.ts';

// Assistants get every tool. The lab asks for one setup at a time.
export function createMcpServer(setup?: string) {
  const server = new McpServer({name: 'room-booking', version: '1.0.0'});
  if (setup !== '3') addGrid(server);
  if (setup !== '2') addScreen(server);
  if (!setup) addSandboxCheck(server);
  return server;
}

export const text = (value: string) => ({content: [{type: 'text' as const, text: value}]});

// Publishes one built HTML file as a ui:// resource.
export function addApp(server: McpServer, uri: string, file: string) {
  registerAppResource(server, uri, uri, {}, async () => ({
    contents: [{uri, mimeType: RESOURCE_MIME_TYPE, text: await readFile(new URL(`../dist/apps/${file}`, import.meta.url), 'utf8')}],
  }));
}

// Shows what the current host's iframe allows, and logs it here.
function addSandboxCheck(server: McpServer) {
  addApp(server, 'ui://booking/sandbox-check.html', 'sandbox-check.html');

  registerAppTool(server, 'check_sandbox', {
    description: 'Shows what this host lets an MCP App do: its origin, browser storage and network access.',
    inputSchema: z.object({}),
    _meta: {ui: {resourceUri: 'ui://booking/sandbox-check.html', visibility: ['model']}},
  }, async () => text('The results are on screen.'));

  server.registerTool('report_sandbox', {
    description: 'Logs the results of check_sandbox on the server.',
    inputSchema: z.looseObject({}),
    _meta: {ui: {visibility: ['app']}},
  }, async results => {
    console.log('sandbox check', JSON.stringify(results));
    return text('logged');
  });
}
