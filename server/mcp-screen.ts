import type {AgentToRendererMessage} from '@a2ui/agent';
import {registerAppTool} from '@modelcontextprotocol/ext-apps/server';
import type {McpServer} from '@modelcontextprotocol/server';
import {z} from 'zod';
import {bookingCatalog} from '../shared/catalog.ts';
import {ABOUT, generator, handleMessage} from './a2ui.ts';
import {addApp, text} from './mcp.ts';

// The app reads A2UI messages from here. Unlike the text, they stay out of the model's context.
const withScreen = (value: string, messages: AgentToRendererMessage[]) => ({
  ...text(value),
  _meta: {'org.a2ui/ui': {messages}},
});

const NEXT_STEP = 'Now write one screen and pass it to show_booking_screen. The <a2ui> block goes only into that call, not into your reply.';

const processor = () => generator.createProcessor({'1.0': {supportedCatalogIds: [bookingCatalog.id]}});

// Setup 3: a screen that the assistant's own model writes in A2UI, so this server needs no model.
export function addScreen(server: McpServer) {
  addApp(server, 'ui://booking/screen.html', 'screen.html');

  server.registerTool('get_screen_guide', {
    description: 'Explains how to write the screen for show_booking_screen. Call it once, before show_booking_screen.',
    inputSchema: z.object({}),
  }, async () => text(`${ABOUT}\n\n${processor().promptSnippet}\n\n${NEXT_STEP}`));

  registerAppTool(server, 'show_booking_screen', {
    description: 'Shows a screen for booking a meeting room, written as get_screen_guide explains.',
    inputSchema: z.object({ui: z.string().describe('One <a2ui> block')}),
    _meta: {ui: {resourceUri: 'ui://booking/screen.html', visibility: ['model']}},
  }, async ({ui}) => {
    try {
      const parts = processor().parseResponse(ui);
      const messages = parts.flatMap(part => (part.type === 'a2ui' ? part.a2ui : []));
      return withScreen('The booking screen is showing. The user books the room there.', messages);
    } catch (error) {
      return {...text(`That screen didn't compile. ${(error as Error).message}`), isError: true};
    }
  });

  // The app forwards what its screen sends to these tools, whose names A2UI reserves.
  for (const [name, kind] of [['a2ui_action', 'action'], ['a2ui_call_function', 'callAgentFunction'], ['a2ui_error', 'error']]) {
    server.registerTool(name, {
      description: `Receives A2UI ${kind} messages.`,
      inputSchema: z.looseObject({}),
      _meta: {ui: {visibility: ['app']}, 'org.a2ui/ui': {visibility: ['app']}},
    }, async args => withScreen('ok', await handleMessage({version: '1.0', [kind]: args})));
  }
}
