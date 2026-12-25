import type {Frame} from 'playwright-core';
import {inApp, openSetup, send, withBrowser} from './browser.ts';

// Runs the same three checks inside an MCP App in both places it can end up.
export async function run() {
  await withBrowser(async browser => {
    const host = await openSetup(browser, 2);
    await send(host);
    const page = await openSetup(browser, 4);
    await send(page);
    console.table({
      'MCP Apps test host': await inApp(host, check),
      "A2UI's McpApp component": await inApp(page, check),
    });
  });
}

async function check(app: Frame, timeout: number) {
  await app.locator('.slot').first().waitFor({timeout});
  return app.evaluate(async () => {
    const attempt = async (check: () => unknown) => {
      try {
        return String(await check());
      } catch (error) {
        return (error as Error).name;
      }
    };
    return {
      origin: self.origin,
      localStorage: await attempt(() => (localStorage.setItem('check', 'works'), localStorage.getItem('check'))),
      'undeclared request': await attempt(() => fetch('https://api.github.com/zen').then(() => 'allowed')),
    };
  });
}
