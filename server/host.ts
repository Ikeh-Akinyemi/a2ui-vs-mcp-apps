import {Client, StreamableHTTPClientTransport} from '@modelcontextprotocol/client';
import {ask, type Request} from './model.ts';

// The model's side of the test host. It offers the server's tools to the model, runs the calls,
// and tells the page to open an app whenever a tool comes with one.
export async function* chat(prompt: string, mcpUrl: URL) {
  const client = new Client({name: 'test-host', version: '1.0.0'});
  await client.connect(new StreamableHTTPClientTransport(mcpUrl));
  const {tools} = await client.listTools();
  const uiOf = (name: string) => tools.find(tool => tool.name === name)?._meta?.ui as {resourceUri?: string; visibility?: string[]} | undefined;
  const offered = tools.filter(({name}) => uiOf(name)?.visibility?.includes('model') ?? true);
  const messages: Request['messages'] = [{role: 'user', content: prompt}];

  let retries = 0;
  for (let turn = 1; turn <= 8; turn++) {
    const reply = ask({
      system: 'You are a helpful assistant. Use the tools when they help. Keep your answers to one or two sentences.',
      messages,
      tools: offered.map(({name, description, inputSchema}) => ({name, description, input_schema: inputSchema as {type: 'object'}})),
    });
    for await (const text of reply.text) yield {type: 'text', text};
    const {content, usage} = await reply.message();
    yield {type: 'usage', input: usage.input_tokens, output: usage.output_tokens, retries};

    const calls = content.filter(block => block.type === 'tool_use');
    if (calls.length === 0) break;
    messages.push({role: 'assistant', content}, {role: 'user', content: []});
    for (const {id, name, input} of calls) {
      const result = await client.callTool({name, arguments: input as Record<string, unknown>});
      if (result.isError) retries++;
      const uri = uiOf(name)?.resourceUri;
      if (uri && !result.isError) yield {type: 'app', uri, input, result};
      const text = result.content.map(block => (block.type === 'text' ? block.text : '')).join('\n');
      (messages.at(-1)!.content as object[]).push({type: 'tool_result', tool_use_id: id, content: text, is_error: result.isError ?? false});
    }
  }
  await client.close();
}
