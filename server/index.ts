import {NodeStreamableHTTPServerTransport} from '@modelcontextprotocol/node';
import express, {type Response} from 'express';
import {handleMessage} from './a2ui.ts';
import {answer} from './agent.ts';
import {chat} from './host.ts';
import {createMcpServer} from './mcp.ts';

const PORT = Number(process.env.PORT ?? 3001);
const path = (relative: string) => new URL(`../${relative}`, import.meta.url).pathname;

const app = express();
app.use(express.json({limit: '1mb'}));
app.use(express.static(path('dist/pages')));
// A2UI's own sandbox page, for the MCP App in setup 4.
app.use('/a2ui-sandbox', express.static(path('node_modules/@a2ui/sandbox/sandbox')));

// The A2UI agent. A page posts a prompt, or a message from one of its screens.
app.post('/api/agent', async (req, res) => {
  const {prompt, message, metadata} = req.body;
  if (prompt) await stream(res, answer(prompt, metadata));
  else await stream(res, [{type: 'a2ui', a2ui: await handleMessage(message)}]);
});

// The test host's model loop, for setups 2 and 3.
app.post('/api/host', async (req, res) => {
  const {prompt, setup} = req.body;
  await stream(res, chat(prompt, new URL(`http://localhost:${PORT}/mcp?setup=${setup}`)));
});

// The MCP server for both apps. It keeps no sessions, so every request gets a fresh one.
app.post('/mcp', async (req, res) => {
  const server = createMcpServer(req.query.setup as string | undefined);
  const transport = new NodeStreamableHTTPServerTransport({sessionIdGenerator: undefined, enableJsonResponse: true});
  res.on('close', () => void server.close());
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});
app.all('/mcp', (_req, res) => void res.sendStatus(405));

app.listen(PORT, () => console.log(`Setups:     http://localhost:${PORT}\nMCP server: http://localhost:${PORT}/mcp`));

// The test host runs apps on a second origin, under the policy that the MCP Apps spec
// applies when an app declares no domains.
const CSP = [
  "default-src 'none'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "media-src 'self' data:",
  "connect-src 'none'",
  "object-src 'none'",
].join('; ');

express()
  .get('/sandbox.html', (_req, res) => void res.set('Content-Security-Policy', CSP).sendFile(path('host/sandbox.html')))
  .listen(PORT + 1);

async function stream(res: Response, events: AsyncIterable<object> | Iterable<object>) {
  res.set('Content-Type', 'text/event-stream');
  try {
    for await (const event of events) {
      // Stop asking the model once the page has gone.
      if (res.destroyed) break;
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    }
  } catch (error) {
    console.error(String(error));
    res.write(`data: ${JSON.stringify({type: 'text', text: String(error)})}\n\n`);
  }
  res.end();
}
