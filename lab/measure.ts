import {appendFile, mkdir, rm} from 'node:fs/promises';
import {setTimeout as sleep} from 'node:timers/promises';
import type {Browser, Frame} from 'playwright-core';
import {inApp, openSetup, send, SETUPS, withBrowser, type Setup} from './browser.ts';
import {tryOut} from './try-out.ts';

// Every run leaves a screenshot here, next to its numbers and what the model wrote.
const OUT = '.lab/measure';
const ALL = [1, 2, 3, 4] as const;

// `retries` holds the compiler's message for every screen the model had to rewrite, and `problem` is the step
// where using the screen failed.
interface Result {setup: Setup; run: number; input: number; output: number; retries: string[]; first: number; complete: number; problem: string}

// What has to be on screen, on the page itself and inside the MCP App. An A2UI screen is complete once
// its Book button shows, and the grid draws itself in one go.
const PARTS: Record<Setup, {page: string[]; app: string[]}> = {
  1: {page: ['a2ui-surface', '.a2ui-button'], app: []},
  2: {page: [], app: ['.slot']},
  3: {page: [], app: ['a2ui-surface', '.a2ui-button']},
  4: {page: ['a2ui-surface', '.a2ui-button'], app: ['.slot']},
};

// Sends the same prompt to every setup, records the tokens the model used and when the screen appeared,
// and then books a room on it. Each run asks for another day, so its bookings don't get in the way of the next.
//   pnpm lab measure --runs 5
export async function run(args: string[]) {
  const model = args.includes('--scripted') ? 'scripted' : 'haiku';
  const runs = Number(args[args.indexOf('--runs') + 1] || 5);
  if (model === 'haiku' && !process.env.ANTHROPIC_API_KEY) throw new Error('Set ANTHROPIC_API_KEY first, or pass --scripted.');
  await rm(OUT, {recursive: true, force: true});
  await mkdir(OUT, {recursive: true});
  const log = (entry: object) => appendFile(`${OUT}/runs.jsonl`, `${JSON.stringify(entry)}\n`);

  const results: Result[] = [];
  const noScreen = {1: 0, 2: 0, 3: 0, 4: 0};
  let trouble = 0;
  await withBrowser(async browser => {
    for (let run = 1; run <= runs; run++) {
      for (const setup of ALL) {
        const label = `run ${String(run).padEnd(2)}  ${SETUPS[setup].name.padEnd(24)}`;
        // An attempt without a screen is counted and repeated, up to five times, so every setup gets the same number of results.
        for (let attempt = 1; attempt <= 5; attempt++) {
          const result = await measure(browser, setup, run);
          if (typeof result !== 'string') {
            results.push(result);
            await log(result);
            console.log(`${label}  ${result.output} tokens out, first ${result.first} s, complete ${result.complete} s, ${result.retries.length} retries, ${result.problem ? `STUCK at "${result.problem}"` : 'works'}`);
            for (const error of result.retries) console.log(`${' '.repeat(label.length)}  retried after: ${error.replace(/\s+/g, ' ').slice(0, 160)}`);
            break;
          }
          if (await isApiTrouble(result)) {
            if (++trouble > 10) throw new Error(`The API kept failing. ${result}`);
            console.log(`${label}  trouble with the API, trying again. ${result}`);
            attempt--;
            continue;
          }
          noScreen[setup]++;
          await log({setup, run, noScreen: result});
          console.log(`${label}  NO SCREEN. ${result.replace(/\s+/g, ' ').slice(0, 300)}`);
        }
      }
    }
  }, {MODEL: model, MODEL_LOG: `${OUT}/answers.jsonl`});

  console.log(`\nMedians, ${model}`);
  console.table(ALL.map(setup => {
    const rows = results.filter(result => result.setup === setup);
    const median = (key: 'input' | 'output' | 'first' | 'complete') => {
      const values = rows.map(row => row[key]).sort((a, b) => a - b);
      const middle = values.length / 2;
      return Number(((values[Math.ceil(middle) - 1] + values[Math.floor(middle)]) / 2).toFixed(2));
    };
    return {
      Setup: SETUPS[setup].name,
      Runs: rows.length,
      Works: rows.filter(row => !row.problem).length,
      'No retry': rows.filter(row => row.retries.length === 0).length,
      'No screen': noScreen[setup],
      'Tokens out': median('output'),
      'Tokens in': median('input'),
      'First piece (s)': median('first'),
      'Complete (s)': median('complete'),
    };
  }));
}

// Stops the lab when the API refuses the key, the account or the request. Waits when it's only busy.
async function isApiTrouble(reply: string): Promise<boolean> {
  if (/(authentication|permission|billing|invalid_request|not_found)_error/.test(reply)) throw new Error(`The API refused the call. ${reply}`);
  if (!/(rate_limit|overloaded|api|timeout)_error|Connection error/.test(reply)) return false;
  await sleep(/rate_limit|overloaded/.test(reply) ? 60_000 : 5000);
  return true;
}

// Returns the numbers, or what the page said when no screen came up.
async function measure(browser: Browser, setup: Setup, run: number): Promise<Result | string> {
  const day = new Date(Date.UTC(2027, 0, 11 + run));
  const page = await openSetup(browser, setup);
  try {
    await page.getByLabel('Prompt').fill(`Book a room for the design review on ${day.toLocaleDateString('en-US', {dateStyle: 'long', timeZone: 'UTC'})}`);
    await page.evaluate(() => document.querySelector('form')!.addEventListener('submit', () => Object.assign(window, {sentAt: performance.timeOrigin + performance.now(), answering: true}), {capture: true}));
    const answer = page.waitForResponse(/\/api\/(agent|host)$/).then(response => response.text());
    const answered = answer.then(() => page.evaluate(() => void Object.assign(window, {answering: false})));
    await send(page);

    const parts = PARTS[setup];
    const onScreen = Promise.all([
      seen(page.mainFrame(), 60_000, parts.page),
      parts.app.length === 0 ? [] : inApp(page, (app, timeout) => seen(app, timeout, parts.app)),
    ]);
    // Once the answer is in, the screen has five more seconds to show up. The whole run gets a minute.
    const times = await Promise.race([onScreen, answered.then(() => page.waitForTimeout(5000))]).catch(error => {
      if (!error.message.includes('Timeout')) throw error;
    });
    if (!times) {
      await page.screenshot({path: `${OUT}/setup-${setup}-run-${run}-failed.png`});
      return (await page.locator('#reply').textContent()) || 'The page stayed empty.';
    }

    const events = (await answer).split('\n\n').filter(Boolean).map(event => JSON.parse(event.slice('data: '.length)));
    const usage = events.filter(event => event.type === 'usage');
    const sum = (key: 'input' | 'output') => usage.reduce((total, event) => total + event[key], 0);
    await page.waitForTimeout(300);
    await page.screenshot({path: `${OUT}/setup-${setup}-run-${run}.png`});
    const sentAt = await page.evaluate(() => (window as any).sentAt as number);
    const seconds = (time: number) => Number(((time - sentAt) / 1000).toFixed(2));
    return {
      setup,
      run,
      input: sum('input'),
      output: sum('output'),
      retries: events.filter(event => event.type === 'retry').map(event => event.error),
      first: seconds(Math.min(...times.flat())),
      complete: seconds(Math.max(...times.flat())),
      problem: await tryOut(page, setup, day.toISOString().slice(0, 10)),
    };
  } finally {
    await page.context().close();
  }
}

// Waits until every part shows up with something in it, looking inside shadow roots too, and returns the times
// on the frame's clock. When the model has to rewrite a screen, the first version goes away and its times with it.
async function seen(frame: Frame, timeout: number, parts: string[]): Promise<number[]> {
  const handle = await frame.waitForFunction(parts => {
    const page = window as any as {answering?: boolean; times?: Record<string, number>};
    const times = (page.times ??= {});
    const find = (root: ParentNode, part: string): boolean =>
      [...root.querySelectorAll<HTMLElement>('*')].some(element =>
        (element.matches(part) && element.offsetHeight > 0 && (part === '.slot' || element.innerText.trim() !== '')) ||
        (element.shadowRoot !== null && find(element.shadowRoot, part)));
    for (const part of parts) {
      if (!find(document, part)) delete times[part];
      else times[part] ??= performance.timeOrigin + performance.now();
    }
    return !page.answering && parts.every(part => part in times) && parts.map(part => times[part]);
  }, parts, {polling: 'raf', timeout});
  return (await handle.jsonValue()) as number[];
}
