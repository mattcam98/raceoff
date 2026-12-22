import { test as base, devices, expect, type Browser, type Page } from '@playwright/test';
import { software, startServer, tvStorage } from '../scripts/harness';

export { expect };

type Room = { tv: Page; code: string; phone: (name: string) => Promise<Page>; rejoin: (phone: Page) => Promise<Page> };

/** `room` is a TV showing a new lobby, and phones to join it. The test fails if any page logs an error (but for being taken offline). */
export const test = base.extend<{ room: Room }, { url: string }>({
  url: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const server = await startServer();
      await use(server.url);
      await server.stop();
    },
    { scope: 'worker' },
  ],
  room: async ({ browser, url }, use) => {
    const errors: string[] = [];
    const watch = (page: Page, who: string) => {
      page.on('console', (m) => m.type() === 'error' && !m.text().includes('ERR_INTERNET_DISCONNECTED') && errors.push(`${who}: ${m.text()}`));
      page.on('pageerror', (e) => errors.push(`${who}: ${e.stack ?? e}`));
      return page;
    };
    const open = async (b: Browser, options: Parameters<Browser['newContext']>[0]) => (await b.newContext(options)).newPage();

    const tv = watch(await open(browser, { viewport: { width: 1280, height: 720 } }), 'TV');
    await tv.addInitScript(tvStorage, software ? 'quality=low&pr=0.25' : 'quality=high');
    await tv.goto(`${url}/tv`);
    await tv.waitForURL(/\/tv\/[A-Z]{4}$/);
    const code = tv.url().slice(-4);
    await tv.waitForFunction(() => window.raceoff?.link.getSnapshot().room);
    if (software) {
      // Drawn on the processor, a frame takes a good part of a second: a few are enough to show that it works.
      await tv.evaluate(() => {
        const { view } = window.raceoff;
        const render = view.render;
        let last = 0;
        view.render = (...args: unknown[]) => {
          if (performance.now() - last < 2000) return;
          render.apply(view, args);
          last = performance.now();
        };
      });
    }

    await use({
      tv,
      code,
      phone: async (name) => {
        const page = watch(await open(browser, devices['Pixel 7']), name);
        await page.goto(url);
        await page.getByLabel('Room code').fill(code);
        await page.getByRole('button', { name: 'Join', exact: true }).click();
        await page.getByPlaceholder('Your name').fill(name);
        await page.getByRole('button', { name: 'Join race' }).click();
        await expect(page.getByRole('button', { name: 'Ready', exact: true })).toBeVisible();
        return page;
      },
      /** The same phone after its browser was closed: a new page with the old one's storage. */
      rejoin: async (phone) => {
        const page = watch(await phone.context().newPage(), 'phone back again');
        await page.goto(`${url}/join/${code}`);
        return page;
      },
    });
    await Promise.all(browser.contexts().map((c) => c.close()));
    expect(errors, 'errors logged by the pages').toEqual([]);
  },
});

/** Players as the TV sees them. */
export const players = (tv: Page): Promise<{ id: string; name: string; slot: number; connected: boolean }[]> =>
  tv.evaluate(() => window.raceoff.link.getSnapshot().room.players);

export const phase = (tv: Page): Promise<string> => tv.evaluate(() => window.raceoff.director.getState().phase);

/** Change the race settings as the lobby does, without depending on how the lobby lays them out. */
export async function settings(tv: Page, patch: Record<string, unknown>) {
  await tv.evaluate((p) => window.raceoff.link.settings(p), patch);
  await tv.waitForFunction((p) => {
    const now = window.raceoff.link.getSnapshot().room.settings;
    return Object.entries(p).every(([k, v]) => now[k] === v);
  }, patch);
}

/** A thumb on a phone's screen, as real touch events. Positions are fractions of the screen. */
export async function thumb(phone: Page) {
  const cdp = await phone.context().newCDPSession(phone);
  const { width, height } = phone.viewportSize()!;
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: [number, number]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0] * width, y: at[1] * height, id: 1 }] : [] });
  return { down: (x: number, y: number) => send('touchStart', [x, y]), move: (x: number, y: number) => send('touchMove', [x, y]), up: () => send('touchEnd') };
}
