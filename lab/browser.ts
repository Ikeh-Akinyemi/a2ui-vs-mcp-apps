import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {chromium, type Browser, type Frame, type Page} from 'playwright-core';

// The lab runs its own server on other ports, so it doesn't share bookings with `pnpm start`.
const PORT = 3101;

export const SETUPS = {
  1: {name: 'A2UI in our own page', path: '/1-a2ui/'},
  2: {name: 'MCP App with a drag grid', path: '/host/?setup=2'},
  3: {name: 'A2UI inside an MCP App', path: '/host/?setup=3'},
  4: {name: 'MCP App inside A2UI', path: '/4-mcp-app-in-a2ui/'},
};

export type Setup = keyof typeof SETUPS;

// Starts the server and your installed Chrome, hands both to `work`, and stops them afterwards.
export async function withBrowser(work: (browser: Browser) => Promise<void>, env: Record<string, string> = {}) {
  const server = spawn(process.execPath, ['server/index.ts'], {
    cwd: new URL('../', import.meta.url).pathname,
    env: {...process.env, ...env, PORT: String(PORT)},
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  await once(server.stdout, 'data');
  const browser = await chromium.launch({channel: 'chrome'});
  try {
    await work(browser);
  } finally {
    await browser.close();
    server.kill();
  }
}

// Opens a setup in a clean browser context.
export async function openSetup(browser: Browser, setup: Setup) {
  const context = await browser.newContext({viewport: {width: 800, height: 900}});
  const page = await context.newPage();
  await page.goto(`http://localhost:${PORT}${SETUPS[setup].path}`);
  return page;
}

export const send = (page: Page) => page.getByRole('button', {name: 'Send'}).click();

// Runs `work` in the frame that holds the MCP App, two levels below the page. A2UI's sandbox puts an empty
// frame there first and replaces it when the app arrives, so if the frame goes away, this tries the next one.
export async function inApp<T>(page: Page, work: (app: Frame, timeout: number) => Promise<T>): Promise<T> {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    const app = page.frames().find(frame => frame.parentFrame()?.parentFrame() === page.mainFrame());
    try {
      if (app) return await work(app, Math.max(1, deadline - Date.now()));
    } catch (error) {
      if (!app!.isDetached()) throw error;
    }
    await page.waitForTimeout(5);
  }
  throw new Error('Timeout: no MCP App showed up within 60 seconds.');
}
