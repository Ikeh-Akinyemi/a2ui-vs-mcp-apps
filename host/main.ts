// A small MCP Apps host for setups 2 and 3. It does what Claude or VS Code does with an app,
// so both setups run and can be measured without either of them.
import {AppBridge, PostMessageTransport} from '@modelcontextprotocol/ext-apps/app-bridge';
import {Client, StreamableHTTPClientTransport, type CallToolResult} from '@modelcontextprotocol/client';
import {onPrompt, post, reply, screen} from '../setups/shared/chat.ts';

const setup = new URLSearchParams(location.search).get('setup') ?? '2';
document.querySelector('h1')!.textContent = setup === '3' ? 'A2UI inside an MCP App' : 'MCP App with a drag grid';

const mcp = new Client({name: 'test-host', version: '1.0.0'});
await mcp.connect(new StreamableHTTPClientTransport(new URL(`/mcp?setup=${setup}`, location.href)));

onPrompt(async prompt => {
  for await (const event of post('/api/host', {prompt, setup})) {
    if (event.type === 'text') reply.textContent += event.text;
    if (event.type === 'app') await open(event);
  }
});

async function open({uri, input, result}: {uri: string; input: Record<string, unknown>; result: CallToolResult}) {
  const {contents} = await mcp.readResource({uri});
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
  frame.src = `http://localhost:${Number(location.port) + 1}/sandbox.html`;
  screen.append(frame);

  const bridge = new AppBridge(mcp, {name: 'Test host', version: '1.0.0'}, {serverTools: {}, updateModelContext: {text: {}}}, {
    hostContext: {theme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'},
  });
  bridge.onupdatemodelcontext = async () => ({});
  bridge.onsizechange = ({height}) => void (height && (frame.style.height = `${height}px`));
  const sandboxReady = new Promise<void>(resolve => (bridge.onsandboxready = () => resolve()));
  const appReady = new Promise<void>(resolve => (bridge.oninitialized = () => resolve()));
  await bridge.connect(new PostMessageTransport(frame.contentWindow!, frame.contentWindow!));

  await sandboxReady;
  await bridge.sendSandboxResourceReady({html: (contents[0] as {text: string}).text});
  await appReady;
  await bridge.sendToolInput({arguments: input});
  await bridge.sendToolResult(result);
}
