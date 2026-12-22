import { runAhead } from '../scripts/harness';
import { expect, phase, settings, test } from './fixtures';

test('a cup from the first race to the podium and back to the lobby', async ({ room }) => {
  const { tv } = room;
  const ann = await room.phone('Ann');
  const bob = await room.phone('Bob');
  await settings(tv, { mode: 'gp', cup: 'home', laps: 1 });
  for (const phone of [ann, bob]) await phone.getByRole('button', { name: 'Ready', exact: true }).click();
  await ann.getByRole('button', { name: /^Start/ }).click();
  await tv.evaluate(() => (window.raceoff.director.autopilot = true));

  for (const race of [1, 2, 3]) {
    await expect.poll(() => phase(tv)).toBe('intro');
    await expect(tv.getByText(`Race ${race} of 3`)).toBeVisible();
    expect(await runAhead(tv, { phase: 'results' })).toBe('results');
    await expect(tv.getByText('Winner')).toBeVisible();
    await expect(tv.getByRole('listitem').filter({ hasText: 'Ann' })).toBeVisible();
    await expect(bob.getByText(/^You came/)).toBeVisible();

    // A new screen ignores taps for its first moment, so a double tap does not skip it.
    await tv.waitForTimeout(700);
    await ann.getByRole('button', { name: 'Next' }).click();
    await expect(tv.getByText(`After race ${race} of 3`)).toBeVisible();
    await expect(bob.getByText('Cup standings')).toBeVisible();
    await tv.waitForTimeout(700);
    await ann.getByRole('button', { name: race < 3 ? 'Next' : 'Trophies!' }).click();
  }

  await expect(tv.getByText(/champion|takes the/)).toBeVisible();
  await tv.waitForTimeout(700);
  await tv.getByRole('button', { name: 'Back to lobby' }).click();
  await expect(tv.getByRole('button', { name: /^Start/ })).toBeVisible();
  await expect(ann.getByRole('button', { name: 'Ready', exact: true })).toBeVisible();
});
