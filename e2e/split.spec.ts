import { runAhead } from '../scripts/harness';
import { expect, settings, test } from './fixtures';

test('four phones share the screen, and every quarter is drawn', async ({ room }) => {
  const { tv } = room;
  const phones = [];
  for (const name of ['Ann', 'Bob', 'Cat', 'Dan']) phones.push(await room.phone(name));
  await settings(tv, { mode: 'race', track: 'breakfast', camera: 'split' });
  for (const phone of phones) await phone.getByRole('button', { name: 'Ready', exact: true }).click();
  await phones[0].getByRole('button', { name: /^Start/ }).click();
  await expect(phones[3].getByRole('button', { name: /^Drift/ })).toBeVisible();
  await tv.evaluate(() => (window.raceoff.director.autopilot = true));
  await runAhead(tv, { raceTime: 8 });

  const quarters = await tv.evaluate(() => {
    const { director, view } = window.raceoff;
    // Without the fixture's skipping of frames in software. The drawing is only readable in the task that drew it.
    delete view.render;
    director.frame(director.last + 16);
    const small = Object.assign(document.createElement('canvas'), { width: 320, height: 180 });
    const g = small.getContext('2d')!;
    g.drawImage(view.renderer.domElement, 0, 0, 320, 180);
    return [[0, 0], [160, 0], [0, 90], [160, 90]].map(([x, y]) => {
      const { data } = g.getImageData(x, y, 160, 90);
      const colours = new Set<number>();
      let black = 0;
      for (let i = 0; i < data.length; i += 4) {
        colours.add(((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4));
        if (data[i] + data[i + 1] + data[i + 2] < 6) black++;
      }
      return { colours: colours.size, black: black / (160 * 90) };
    });
  });
  expect(quarters).toHaveLength(4);
  for (const q of quarters) {
    expect(q.colours).toBeGreaterThan(60);
    expect(q.black).toBeLessThan(0.1);
  }
  expect(await tv.evaluate(() => window.__RACEOFF_DIAG__().viewports)).toBe(4);
});
