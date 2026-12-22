import { describe, expect, it } from 'vitest';
import { Arena, ARENA, steerToward } from './arena';
import { NO_INPUT, STEP } from './kart';

const CAST = ['zip', 'bonk', 'volt', 'duckie', 'mochi', 'hopper', 'pebble', 'ember'];
const make = (n: number, seed = 1, humans = 0) =>
  new Arena({ seed, racers: CAST.slice(0, n).map((character, i) => ({ character, body: ['racer', 'buggy', 'truck'][i % 3], cpu: i >= humans })) });
const run = (a: Arena, seconds: number) => {
  for (let t = 0; t < seconds && a.phase !== 'over'; t += STEP) a.step();
  return a;
};

describe('arena', () => {
  it('starts everyone on the table with room between them', () => {
    const { karts } = make(8);
    for (const k of karts) expect(Math.hypot(k.x, k.z)).toBeLessThan(ARENA.radius - 3);
    for (const a of karts) for (const b of karts) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(5);
  });

  it('puts out a kart that drives off the edge, and ranks it last', () => {
    const a = make(3, 1, 1);
    // Straight on from the start: across the middle and off the far side, unless somebody is in the way first.
    a.karts[1].x = a.karts[1].z = a.karts[2].x = a.karts[2].z = 0;
    a.karts[1].x = 6;
    a.karts[2].x = 12;
    a.karts[0].place3(0, 0, 20, 0);
    a.setInput(0, { ...NO_INPUT, gas: true });
    run(a, ARENA.countdown + 5);
    expect(a.out).toEqual([[0]]);
    expect(a.placeOf(0)).toBe(3);
  });

  it('always warns before a ring drops', () => {
    // Eight, since two can be done before the first ring goes.
    const a = make(8);
    let radius = a.radius;
    let warned = 0;
    let drops = 0;
    while (a.phase !== 'over') {
      const before = a.nextRadius;
      a.step();
      if (a.radius < radius) {
        drops++;
        expect(a.radius).toBe(before);
        expect(warned).toBeGreaterThanOrEqual(ARENA.warn - STEP * 2);
        radius = a.radius;
        warned = 0;
      }
      if (a.nextRadius < a.radius) warned += STEP;
    }
    expect(drops).toBeGreaterThan(0);
  });

  it('ends within the time limit even if nobody touches a phone', () => {
    const a = make(4, 1, 4);
    run(a, 120);
    expect(a.phase).toBe('over');
    expect(a.time).toBeLessThanOrEqual(ARENA.limit + 0.1);
    expect(a.out.flat().length + a.alive.length).toBe(4);
  });

  it('gives time-up to the kart nearest the middle, alone', () => {
    const a = make(3, 1, 3);
    a.karts[0].place3(0, 0, 6, 0);
    a.karts[1].place3(0, 0, -3, 0);
    a.karts[2].place3(6, 0, 0, 0);
    a.karts[2].z = 1;
    run(a, 120);
    expect(a.placeOf(1)).toBe(1);
    expect(a.karts.filter((k) => a.placeOf(k.index) === 1)).toHaveLength(1);
  });

  it.each([2, 4, 8])('finishes with %i computers, always with a placed first', (n) => {
    for (let seed = 1; seed <= 10; seed++) {
      const a = run(make(n, seed), 120);
      expect(a.phase).toBe('over');
      expect(a.karts.some((k) => a.placeOf(k.index) === 1)).toBe(true);
      expect(a.alive.length).toBeLessThanOrEqual(1);
    }
  });

  it('plays out the same way from the same seed', () => {
    const sum = (a: Arena) => JSON.stringify([a.time, a.out, a.karts.map((k) => [k.x, k.z])]);
    expect(sum(run(make(6, 7), 20))).toBe(sum(run(make(6, 7), 20)));
  });

  it('drives where it is pointed, whichever way the kart faces', () => {
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = make(2, 1, 2);
      a.karts[0].place3(-x * 12, 0, -z * 12, 0.4);
      a.karts[1].place3(z * 14, 0, x * 14, 0);
      for (let t = 0; t < ARENA.countdown + 2.4; t += STEP) {
        a.setInput(0, steerToward(a.karts[0], x, z));
        a.step();
      }
      const k = a.karts[0];
      // Two seconds is enough to come right round from facing the wrong way, and then go straight.
      expect((k.vx * x + k.vz * z) / k.planarSpeed).toBeGreaterThan(0.98);
      expect(k.planarSpeed).toBeGreaterThan(8);
    }
    expect(steerToward(make(2).karts[0], 0, 0).gas).toBe(false);
  });
});
