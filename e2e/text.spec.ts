import { joinBySocket, runAhead } from '../scripts/harness';
import { readTv } from '../scripts/tvText';
import { expect, settings, test } from './fixtures';

declare global {
  interface Window {
    chases: { kart: number }[];
  }
}

/** On a 1080-line TV. Less cannot be read from a sofa. */
const SMALLEST = 26;

test('everything on the TV can be read from the sofa, and nothing in a race lies on top of anything', async ({ room, url }) => {
  test.slow();
  const { tv, code } = room;
  const check = async (screen: string) => {
    // As it stands once put down: a message or a card on its way in may cross another for a moment.
    await tv.evaluate(() => document.getAnimations().forEach((a) => a.effect!.getComputedTiming().endTime !== Infinity && a.finish()));
    const { smallest, text, overlaps } = await readTv(tv);
    expect.soft(smallest, `${screen}: "${text}" is the smallest text`).toBeGreaterThanOrEqual(SMALLEST - 0.1);
    expect.soft(overlaps, `${screen}: things on top of each other`).toEqual([]);
  };
  const button = (name: string | RegExp) => tv.getByRole('button', { name, exact: true });

  // A full room, with names as long as they come.
  const sockets = [];
  for (const name of ['Wilhelmina W', 'Maximilian M', 'Bob', 'Christopher', 'Ed', 'Bench Warmer']) sockets.push(await joinBySocket(url, code, name));
  await settings(tv, { mode: 'race', track: 'breakfast', camera: 'split', racers: 8 });
  await expect(tv.getByText('Christopher')).toBeVisible();
  await check('lobby');
  await button('More').click();
  await check('lobby, more settings');
  await button('Records').click();
  await check('lobby, records');
  await button('Records').click();

  await button(/^Start/).click();
  await expect(button('Wait for them')).toBeVisible();
  await check('starting');
  await tv.evaluate(async () => {
    const { director } = window.raceoff;
    director.autopilot = true;
    while (director.getState().phase !== 'intro') await new Promise(requestAnimationFrame);
    // From here the game only moves when it is run ahead.
    director.frame = () => {};
  });
  await check('intro');
  await runAhead(tv, { raceTime: 20 });

  // Each way to share the screen, with the most that can be said at once.
  for (const [camera, views] of [['split', 4], ['split', 3], ['split', 2], ['split', 1], ['shared', 4]] as const) {
    await tv.evaluate(
      ([camera, views]) => {
        const { view, hud, director } = window.raceoff;
        window.chases ??= view.chases;
        view.layout = camera;
        view.chases = window.chases.slice(0, views);
        view.relayout();
        // The race's last seconds are on the clock.
        Object.defineProperty(director.currentRace, 'closingIn', { value: 12, configurable: true });
        hud.feed('<b>Wilhelmina W</b> dropped a gobstopper on Maximilian M', 0, 'bomb');
        for (const { kart } of window.chases) hud.banner(kart, 'GIANT! DODGE THE RING!', 'warn', 60_000);
        const { frame } = Object.getPrototypeOf(director);
        frame.call(director, director.last + 16);
      },
      [camera, views] as const,
    );
    await check(`race, ${camera} ${views}`);
  }
  await tv.evaluate(() => {
    delete window.raceoff.director.currentRace.closingIn;
    window.raceoff.director.command('pause');
  });
  await expect(button('Resume')).toBeVisible();
  await check('paused');
  await button('Resume').click();

  await runAhead(tv, { phase: 'results' });
  await check('results');
  await tv.evaluate(() => {
    const { director } = window.raceoff;
    director.set({ phase: 'standings', standings: director.standings(), autoIn: null });
  });
  await check('standings');
  await tv.evaluate(() => window.raceoff.director.toPodium());
  await tv.waitForTimeout(2000);
  await check('podium');
  for (const s of sockets) s.close();
});
