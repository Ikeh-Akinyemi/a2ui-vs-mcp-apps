import type {Page} from 'playwright-core';
import {openSetup, send, withBrowser} from './browser.ts';

const button = (page: Page) => page.getByRole('button', {name: 'Book room'});
const status = (page: Page) => page.getByText(/ is (free|taken) at /).innerText();
const result = async (page: Page) => (await page.locator('a2ui-surface').nth(1).innerText()).replace(/\s*\n\s*/g, '. ');

async function pick(page: Page, room: string) {
  await page.getByText(`${room}, `).click();
  await page.getByText(`${room} is free`).waitFor();
  await button(page).and(page.locator(':enabled')).waitFor();
}

// What a live check on the screen can miss: an answer that is out of date, and one that hasn't arrived yet.
export async function run() {
  await withBrowser(async browser => {
    const ada = await openSetup(browser, 1);
    const ben = await openSetup(browser, 1);
    for (const page of [ada, ben]) {
      await send(page);
      await button(page).waitFor();
      await pick(page, 'Cedar');
    }
    console.log('Ben sees:              ', await status(ben));

    await button(ada).click();
    console.log('Ada books Cedar:       ', await result(ada));

    // Ben looks at another room and comes back, so his screen needs the answer for Cedar again.
    await pick(ben, 'Atlas');
    await pick(ben, 'Cedar');
    console.log('Ben still sees:        ', await status(ben), '(button enabled)');

    await button(ben).click();
    console.log('The server tells Ben:  ', await result(ben));

    // Cleo is on a slow connection, so her checks take two seconds to come back.
    const cleo = await openSetup(browser, 1);
    await cleo.route('**/api/agent', async route => {
      if (route.request().postDataJSON().message) await new Promise(resolve => setTimeout(resolve, 2000));
      await route.continue();
    });
    await send(cleo);
    await button(cleo).waitFor();
    console.log('Cleo, before the check:', (await button(cleo).isEnabled()) ? 'button enabled' : 'button disabled');
    await cleo.getByText('Borealis is taken').waitFor();
    console.log('Cleo, after the check: ', (await button(cleo).isEnabled()) ? 'button enabled' : 'button disabled');
  });
}
