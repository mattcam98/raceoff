import { runAhead } from '../scripts/harness';
import { expect, players, settings, test } from './fixtures';

test('a phone that drops out mid-race comes back to the same seat', async ({ room }) => {
  const { tv } = room;
  const ann = await room.phone('Ann');
  const bob = await room.phone('Bob');
  await settings(tv, { mode: 'race', track: 'breakfast' });
  for (const phone of [ann, bob]) await phone.getByRole('button', { name: 'Ready', exact: true }).click();
  await ann.getByRole('button', { name: /^Start/ }).click();
  await expect(bob.getByRole('button', { name: /^Drift/ })).toBeVisible();
  await runAhead(tv, { raceTime: 1 });

  // The network goes and comes back under the open page.
  const seat = (await players(tv)).find((p) => p.name === 'Bob')!;
  const gone = () => expect.poll(() => players(tv), { timeout: 30_000 }).toContainEqual(expect.objectContaining({ id: seat.id, connected: false }));
  await bob.context().setOffline(true);
  await gone();
  await expect(bob.getByText('Reconnecting…')).toBeVisible();
  await bob.context().setOffline(false);
  await expect.poll(() => players(tv)).toContainEqual(expect.objectContaining({ id: seat.id, slot: seat.slot, connected: true }));

  // The browser is closed and opened again.
  await bob.close();
  await gone();

  const back = await room.rejoin(bob);
  await expect(back.getByRole('button', { name: /^Drift/ })).toBeVisible();
  await expect.poll(() => players(tv)).toContainEqual(expect.objectContaining({ id: seat.id, slot: seat.slot, name: 'Bob', connected: true }));
  expect(await players(tv)).toHaveLength(2);
});
