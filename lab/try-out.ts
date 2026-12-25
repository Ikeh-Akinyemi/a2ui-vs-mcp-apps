import type {Frame, Page} from 'playwright-core';
import {inApp, type Setup} from './browser.ts';

const wait = {timeout: 5000};

// Books a room on the screen that came up, because a screen can compile and still not work.
// Returns the step that failed, or an empty string. Every setup books another room or time.
export async function tryOut(page: Page, setup: Setup, date: string): Promise<string> {
  const steps = {
    1: () => useInputs(page.mainFrame(), 'Cedar', '13:00', date),
    2: () => inApp(page, app => useGrid(page, app, 1)),
    3: () => inApp(page, app => useInputs(app, 'Atlas', '14:00', date)),
    4: () => inApp(page, app => useGridOnPage(page, app, date)),
  };
  for (const [step, run] of Object.entries(await steps[setup]())) {
    try {
      await run();
    } catch {
      return step;
    }
  }
  return '';
}

type Steps = Record<string, () => Promise<unknown>>;
const bookButton = (ui: Frame) => ui.getByRole('button', {name: /book/i}).last();

// The screens with inputs. The button has to go off for a taken time and back on for a free one.
async function useInputs(ui: Frame, room: string, taken: string, date: string): Promise<Steps> {
  const start = ui.locator('input[type=time]').first();
  return {
    'pick a room': () => ui.getByText(new RegExp(`^\\s*${room}\\b`)).first().click(wait),
    'pick a length': () => ui.getByText(/^\s*30\b/).first().click(wait),
    'set the start time': () => start.fill(taken, wait),
    'see that the room is taken': () => ui.getByText(`${room} is taken at ${taken}`).waitFor(wait),
    'have the button off': () => bookButton(ui).and(ui.locator(':disabled')).waitFor(wait),
    'pick a free time': () => start.fill('15:00', wait),
    'see that the room is free': () => ui.getByText(`${room} is free at 15:00`).waitFor(wait),
    'have the button on': () => bookButton(ui).and(ui.locator(':enabled')).waitFor(wait),
    'press Book': () => bookButton(ui).click(wait),
    'get the booking': () => ui.getByText(`${date}, 15:00 to`).waitFor(wait),
  };
}

// The grid, with its own Book button.
async function useGrid(page: Page, app: Frame, room: number): Promise<Steps> {
  return {
    'drag across a free time': () => drag(page, app, room),
    'press Book': () => app.locator('#book').click(wait),
    'get the booking': () => app.getByText('is booked, 12:00 to 13:30').waitFor(wait),
  };
}

// The grid on an A2UI screen, where the screen's own button books what was picked on the grid.
async function useGridOnPage(page: Page, app: Frame, date: string): Promise<Steps> {
  const ui = page.mainFrame();
  return {
    'have the button off': () => bookButton(ui).and(ui.locator(':disabled')).waitFor(wait),
    'drag across a free time': () => drag(page, app, 0),
    'see the pick': () => ui.getByText('Atlas, 12:00 to 13:30').waitFor(wait),
    'have the button on': () => bookButton(ui).and(ui.locator(':enabled')).waitFor(wait),
    'press Book': () => bookButton(ui).click(wait),
    'get the booking': () => ui.getByText(`${date}, 12:00 to 13:30`).waitFor(wait),
  };
}

// From 12:00 to 13:30, which is free in the first two rows. The grid redraws itself on every move,
// so this moves the mouse by position instead of looking for the next slot.
async function drag(page: Page, app: Frame, room: number) {
  const middle = async (index: number) => {
    const box = (await app.locator(`[data-room="${room}"][data-slot="${index}"]`).boundingBox(wait))!;
    return [box.x + box.width / 2, box.y + box.height / 2] as const;
  };
  const [from, to] = [await middle(6), await middle(8)];
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, {steps: 5});
  await page.mouse.up();
}
