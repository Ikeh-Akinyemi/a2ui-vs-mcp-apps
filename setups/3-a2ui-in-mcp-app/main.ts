import '@a2ui/lit';
import {renderMarkdown} from '@a2ui/markdown-it';
import {injectBasicCatalogStyles, MessageProcessor, setMarkdownRenderer} from '@a2ui/web_core/v1_0';
import {App, applyDocumentTheme, applyHostStyleVariables, type McpUiHostContext} from '@modelcontextprotocol/ext-apps';
import type {CallToolResult} from '@modelcontextprotocol/client';
import {html, render} from 'lit';
import {bookingCatalog} from '../../shared/catalog.ts';

injectBasicCatalogStyles();
setMarkdownRenderer(renderMarkdown);

const app = new App({name: 'booking-screen', version: '1.0.0'});

// Every message the screen sends goes to the MCP server through the host, as a call to one of A2UI's reserved tools.
const TOOLS = {action: 'a2ui_action', callAgentFunction: 'a2ui_call_function', error: 'a2ui_error'};

const processor = new MessageProcessor([bookingCatalog], undefined, {
  unifiedOutbound: true,
  outboundListener: async (message: Record<string, any>) => {
    for (const [kind, name] of Object.entries(TOOLS)) {
      if (kind in message) draw(await app.callServerTool({name, arguments: message[kind]}));
    }
  },
});

function draw(result: Pick<CallToolResult, '_meta'>) {
  const screen = result._meta?.['org.a2ui/ui'] as {messages: any[]} | undefined;
  if (screen) processor.processMessages(screen.messages);
  render(
    [...processor.getSurfaces().values()].map(surface => html`<a2ui-surface .surface=${surface}></a2ui-surface>`),
    document.getElementById('surfaces')!,
  );
}

app.ontoolresult = draw;
app.onhostcontextchanged = applyTheme;
await app.connect();
applyTheme(app.getHostContext());

function applyTheme(context?: McpUiHostContext) {
  if (context?.theme) applyDocumentTheme(context.theme);
  if (context?.styles?.variables) applyHostStyleVariables(context.styles.variables);
}
