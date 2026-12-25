import {appendFile, mkdir, rm} from 'node:fs/promises';
import type {Browser, Frame, Page} from 'playwright-core';
import {appFrame, openSetup, send, SETUPS, withBrowser} from './browser.ts';

// Every run leaves a screenshot here, next to its numbers and what the model wrote.
const OUT = '.lab/measure';

type Setup = keyof typeof SETUPS;
interface Result {setup: Setup; run: number; input: number; output: number; retries: number; first: number; complete: number}

// Sends the same prompt to every setup and records the tokens the model used and when the screen appeared.
//   pnpm lab measure --runs 5
export async function run(args: string[]) {
  const model = args.includes('--scripted') ? 'scripted' : 'haiku';
  const runs = Number(args[args.indexOf('--runs') + 1] || 5);
  if (model === 'haiku' && !process.env.ANTHROPIC_API_KEY) throw new Error('Set ANTHROPIC_API_KEY first, or pass --scripted.');
  await rm(OUT, {recursive: true, force: true});
  await mkdir(OUT, {recursive: true});

  const results: Result[] = [];
  await withBrowser(async browser => {
    for (let run = 1; run <= runs; run++) {
      for (const setup of [1, 2, 3, 4] as const) {
        const result = await untilItWorks(() => measure(browser, setup, run), `run ${run}  ${SETUPS[setup].name.padEnd(26)}`);
        results.push(result);
        await appendFile(`${OUT}/runs.jsonl`, `${JSON.stringify(result)}\n`);
      }
    }
  }, {MODEL: model, MODEL_LOG: `${OUT}/answers.jsonl`});

  console.log(`\nMedians, ${model}`);
  console.table(([1, 2, 3, 4] as const).map(setup => {
    const rows = results.filter(result => result.setup === setup);
    const median = (key: 'input' | 'output' | 'first' | 'complete') => rows.map(row => row[key]).sort((a, b) => a - b)[Math.floor(rows.length / 2)];
    return {
      Setup: SETUPS[setup].name,
      Runs: rows.length,
      'Tokens out': median('output'),
      'Tokens in': median('input'),
      'First piece (s)': median('first'),
      'Complete (s)': median('complete'),
      Retries: rows.reduce((sum, row) => sum + row.retries, 0),
    };
  }));
}

// Repeats a failed run, so every setup ends up with the same number of results. The failures are printed too.
async function untilItWorks(attempt: () => Promise<Result | string>, label: string): Promise<Result> {
  for (let tries = 1; tries <= 3; tries++) {
    const result = await attempt();
    if (typeof result !== 'string') {
      console.log(`${label} ${result.output} tokens out, first ${result.first} s, complete ${result.complete} s, ${result.retries} retries`);
      return result;
    }
    console.log(`${label} FAILED, no screen after 60 s. ${result}`);
  }
  throw new Error('Three failures in a row, so the lab stopped.');
}

// Returns the numbers, or what the page said when no screen came up.
async function measure(browser: Browser, setup: Setup, run: number): Promise<Result | string> {
  const page = await openSetup(browser, setup);
  try {
    const answer = page.waitForResponse(/\/api\/(agent|host)$/);
    await page.evaluate(() => document.querySelector('form')!.addEventListener('submit', () => ((window as any).sentAt = performance.timeOrigin + performance.now()), {capture: true}));
    await send(page);

    // The A2UI screens are complete once their Book button shows. The grid draws itself in one go.
    const main = async () => page.mainFrame();
    const app = () => appFrame(page);
    const times = await Promise.all({
      1: () => [seen(main, 'a2ui-surface'), seen(main, '.a2ui-button')],
      2: () => [seen(app, '.slot')],
      3: () => [seen(app, 'a2ui-surface'), seen(app, '.a2ui-button')],
      4: () => [seen(main, 'a2ui-surface'), seen(main, '.a2ui-button'), seen(app, '.slot')],
    }[setup]());
    const [first, complete] = [Math.min(...times), Math.max(...times)];
    const sentAt = await page.evaluate(() => (window as any).sentAt as number);

    const events = (await (await answer).text()).split('\n\n').filter(Boolean).map(event => JSON.parse(event.slice('data: '.length)));
    const usage = events.filter(event => event.type === 'usage');
    const sum = (key: 'input' | 'output') => usage.reduce((total, event) => total + event[key], 0);
    await page.waitForTimeout(300);
    await page.screenshot({path: `${OUT}/setup-${setup}-run-${run}.png`});
    const seconds = (time: number) => Number(((time - sentAt) / 1000).toFixed(2));
    return {setup, run, input: sum('input'), output: sum('output'), retries: Math.max(0, ...usage.map(event => event.retries ?? 0)), first: seconds(first), complete: seconds(complete)};
  } catch (error) {
    if (!(error as Error).message.includes('Timeout')) throw error;
    await page.screenshot({path: `${OUT}/setup-${setup}-run-${run}-failed.png`});
    return (await page.locator('#reply').textContent()) ?? '';
  } finally {
    await page.context().close();
  }
}

// Waits until an element shows up with something in it, looking inside shadow roots too, and returns the time on the frame's clock.
async function seen(getFrame: () => Promise<Frame>, selector: string): Promise<number> {
  const frame = await getFrame();
  const handle = await frame.waitForFunction(selector => {
    const find = (root: ParentNode): boolean =>
      [...root.querySelectorAll<HTMLElement>('*')].some(element =>
        (element.matches(selector) && element.offsetHeight > 0 && (selector === '.slot' || element.innerText.trim() !== '')) ||
        (element.shadowRoot !== null && find(element.shadowRoot)));
    return find(document) && performance.timeOrigin + performance.now();
  }, selector, {polling: 'raf', timeout: 60_000}).catch(error => {
    // The sandbox swaps its frame when it loads the app, so look again in the new one.
    if (/detached|destroyed/.test(error.message)) return undefined;
    throw error;
  });
  return handle ? ((await handle.jsonValue()) as number) : seen(getFrame, selector);
}
