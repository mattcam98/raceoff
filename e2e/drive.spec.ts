import { runAhead } from '../scripts/harness';
import { expect, phase, players, settings, test, thumb } from './fixtures';

test('two phones join by code, pick, ready up and drive', async ({ room }) => {
  const { tv } = room;
  const ann = await room.phone('Ann');
  const bob = await room.phone('Bob');
  await expect(tv.getByText('Ann', { exact: true })).toBeVisible();
  await expect(tv.getByText('Bob', { exact: true })).toBeVisible();

  await ann.getByRole('radio', { name: 'Mochi' }).click();
  await ann.getByRole('radio', { name: 'Buggy' }).click();
  await expect(ann.getByRole('radio', { name: 'Mochi' })).toBeChecked();
  await expect.poll(() => players(tv)).toContainEqual(expect.objectContaining({ name: 'Ann', character: 'mochi', body: 'buggy' }));

  // Only the two of them, so nobody else can shove a kart while its steering is measured.
  await settings(tv, { racers: 2, items: 'off' });
  for (const phone of [ann, bob]) await phone.getByRole('button', { name: 'Ready', exact: true }).click();
  await ann.getByRole('button', { name: /^Start/ }).click();
  await expect.poll(() => phase(tv)).toBe('intro');
  await runAhead(tv, { raceTime: 0 });
  await expect(ann.getByRole('button', { name: /^Drift/ })).toBeVisible();

  // From here in real time: Ann slides a thumb right, Bob left.
  const karts = () =>
    tv.evaluate(() => Object.fromEntries(window.raceoff.director.currentRace.karts.map((k: { name: string; h: number; speed: number; input: { steer: number } }) => [k.name, { h: k.h, speed: k.speed, steer: k.input.steer }])));
  await expect.poll(async () => Math.min((await karts()).Ann.speed, (await karts()).Bob.speed)).toBeGreaterThan(5);
  const before = await karts();
  const [right, left] = [await thumb(ann), await thumb(bob)];
  await Promise.all([right.down(0.2, 0.7), left.down(0.3, 0.7)]);
  await Promise.all([right.move(0.45, 0.7), left.move(0.05, 0.7)]);
  await expect.poll(async () => (await karts()).Ann.steer).toBeGreaterThan(0.8);
  await expect.poll(async () => (await karts()).Bob.steer).toBeLessThan(-0.8);
  const turned = async (name: string) => (await karts())[name].h - before[name].h;
  await expect.poll(async () => Math.abs(await turned('Ann'))).toBeGreaterThan(0.15);
  await expect.poll(async () => Math.abs(await turned('Bob'))).toBeGreaterThan(0.15);
  expect(Math.sign(await turned('Ann'))).toBe(-Math.sign(await turned('Bob')));

  await Promise.all([right.up(), left.up()]);
  await expect.poll(async () => (await karts()).Ann.steer).toBeCloseTo(0);
});
