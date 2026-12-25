import {readFile} from 'node:fs/promises';
import {A2uiError, readRendererCapabilities, type AgentToRendererMessage, type ResponsePart, type ResponseStream} from '@a2ui/agent';
import {ABOUT, generator} from './a2ui.ts';
import {ask, type Request} from './model.ts';

const ROLE = `You book meeting rooms. Always answer with one short sentence and one screen. Don't ask for missing details, because the user fills them in on the screen.\n${ABOUT}`;

type Usage = {type: 'usage'; input: number; output: number} | {type: 'retry'; error: string};

// One turn with the model. Its instructions cover only the catalogs this page said it can render.
export async function* answer(prompt: string, metadata: Record<string, unknown>): AsyncGenerator<ResponsePart | Usage> {
  const capabilities = readRendererCapabilities(metadata);
  if (!capabilities) throw new Error('This page did not say which A2UI catalogs it can render.');
  const messages: Request['messages'] = [{role: 'user', content: prompt}];

  for (let retries = 0; ; retries++) {
    const processor = generator.createProcessor(capabilities);
    const reply = ask({system: `${ROLE}\n\n${processor.promptSnippet}`, messages});
    const sent: AgentToRendererMessage[] = [];
    let problem: A2uiError | undefined;
    try {
      for await (const part of compile(processor.openStream(), reply.text)) {
        if (part.type === 'a2ui') sent.push(...part.a2ui);
        yield part;
      }
    } catch (error) {
      if (!(error instanceof A2uiError)) throw error;
      problem = error;
    }
    const {content, usage} = await reply.message();
    yield {type: 'usage', input: usage.input_tokens, output: usage.output_tokens};
    if (!problem) return yield* fillGrid(sent);

    // Remove what already reached the page, then ask again with the compiler's message, twice at most.
    yield* removeSurfaces(sent);
    if (retries === 2) throw problem;
    yield {type: 'retry', error: problem.message};
    messages.push(
      {role: 'assistant', content},
      {role: 'user', content: `That screen didn't compile. ${problem.message} Write the whole screen again, with no other text.`},
    );
  }
}

// Compiles the screen while the model is still writing it.
async function* compile(stream: ResponseStream, text: AsyncIterable<string>) {
  for await (const chunk of text) yield* stream.feed(chunk);
  yield* stream.close();
}

function* removeSurfaces(sent: AgentToRendererMessage[]): Generator<ResponsePart> {
  for (const message of sent) {
    if (!('createSurface' in message)) continue;
    const {surfaceId} = message.createSurface;
    yield {type: 'a2ui', a2ui: [{version: '1.0', deleteSurface: {surfaceId}}]};
  }
}

// Server code hands the grid to the screen that embeds it, so the model never writes its HTML.
async function* fillGrid(sent: AgentToRendererMessage[]): AsyncGenerator<ResponsePart> {
  for (const message of sent) {
    const surface = 'createSurface' in message ? message.createSurface : 'updateComponents' in message ? message.updateComponents : undefined;
    if (!surface?.components?.some(({component}) => component === 'McpApp')) continue;
    const value = await readFile(new URL('../dist/apps/grid.html', import.meta.url), 'utf8');
    yield {type: 'a2ui', a2ui: [{version: '1.0', updateDataModel: {surfaceId: surface.surfaceId, path: '/grid/html', value}}]};
    return;
  }
}
