import {appendFile} from 'node:fs/promises';
import Anthropic from '@anthropic-ai/sdk';
import {bookingScreen, dateIn, gridScreen} from './script.ts';

export interface Request {
  system: string;
  messages: Anthropic.MessageParam[];
  tools?: Anthropic.Tool[];
}

export interface Reply {
  text: AsyncIterable<string>;
  message(): Promise<{content: Anthropic.ContentBlockParam[]; usage: {input_tokens: number; output_tokens: number}}>;
}

// MODEL=haiku calls Claude Haiku 5.5. Anything else gets the scripted answers.
export const ask = (request: Request): Reply => (process.env.MODEL === 'haiku' ? askClaude(request) : askScript(request));

function askClaude({system, messages, tools}: Request): Reply {
  // The lab repeats a run that hits a rate limit instead of waiting it out, so waits never end up in its timings.
  const inLab = Boolean(process.env.MODEL_LOG);
  const stream = new Anthropic({maxRetries: inLab ? 0 : 2}).messages.stream({
    model: 'claude-haiku-5-5',
    max_tokens: 4096,
    thinking: {type: 'disabled'},
    system,
    messages,
    tools,
  });
  // The text goes through a pipe, so a reader that stops early doesn't cancel the model's answer.
  const {readable, writable} = new TransformStream<string, string>();
  const writer = writable.getWriter();
  stream.on('text', chunk => void writer.write(chunk).catch(() => {}));
  stream.on('end', () => void writer.close().catch(() => {}));
  stream.on('error', error => void writer.abort(error).catch(() => {}));
  if (inLab) {
    // The lab also keeps what the model wrote.
    void stream.finalMessage().then(({content, usage}) => appendFile(process.env.MODEL_LOG!, `${JSON.stringify({content, usage})}\n`), () => {});
  }
  return {text: readable, message: () => stream.finalMessage()};
}

function askScript({system, messages, tools}: Request): Reply {
  const turn = messages.filter(message => message.role === 'assistant').length;
  const date = dateIn(String(messages[0].content));
  const say = (text: string) => ({type: 'text' as const, text});
  const call = (name: string, input: object) => ({type: 'tool_use' as const, id: `call_${turn}`, name, input});

  const answers = !tools
    ? [say(system.includes('McpApp') ? gridScreen(date) : bookingScreen(date))]
    : tools.some(tool => tool.name === 'open_booking_grid')
      ? [call('open_booking_grid', {date: date ?? '2027-01-12'}), say('Drag across a free time to pick it, then book.')]
      : [call('get_screen_guide', {}), call('show_booking_screen', {ui: bookingScreen(date)}), say('Pick a room and a time, then book.')];
  const answer = answers[Math.min(turn, answers.length - 1)];

  async function* text() {
    if (answer.type !== 'text') return;
    for (let i = 0; i < answer.text.length; i += 24) {
      yield answer.text.slice(i, i + 24);
      await new Promise(resolve => setTimeout(resolve, 5));
    }
  }
  return {text: text(), message: async () => ({content: [answer], usage: {input_tokens: 0, output_tokens: 0}})};
}
