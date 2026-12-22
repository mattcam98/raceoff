import { describe, expect, it } from 'vitest';
import { P, pulse, rate } from './fx';
import { DRIFT } from './fxKart';

describe('rate', () => {
  it('emits whole particles per frame and the fraction by chance, averaging the rate at any frame rate', () => {
    for (const dt of [1 / 144, 1 / 60, 1 / 20, 0.1]) {
      let n = 0;
      const frames = Math.round(200 / dt);
      for (let i = 0; i < frames; i++) n += rate(30, dt);
      expect(n / 200).toBeGreaterThan(28.5);
      expect(n / 200).toBeLessThan(31.5);
    }
    expect(rate(0, 1 / 60)).toBe(0);
  });
});

describe('pulse', () => {
  /** Times it goes from dark to light in ten seconds. */
  const flashes = (hz: number, calm: boolean) => {
    let n = 0;
    let was = pulse(0, hz, calm) > 0.5;
    for (let i = 1; i < 2400; i++) {
      const on = pulse(i / 240, hz, calm) > 0.5;
      if (on && !was) n++;
      was = on;
    }
    return n;
  };
  it('never flashes more than three times a second, whatever it is asked for', () => {
    expect(flashes(1, false)).toBe(10);
    for (const hz of [2.9, 5, 14, 60]) expect(flashes(hz, false)).toBeLessThanOrEqual(30);
  });
  it('is steady with reduced motion', () => {
    expect(flashes(2, true)).toBe(0);
    expect(pulse(0.1, 2, true)).toBe(pulse(0.37, 2, true));
  });
});

describe('drift charge', () => {
  it('has a different shape for every tier, each bigger than the last', () => {
    expect(new Set(DRIFT.map((d) => d.kind.tile)).size).toBe(DRIFT.length);
    for (let i = 1; i < DRIFT.length; i++) expect(DRIFT[i].badge).toBeGreaterThan(DRIFT[i - 1].badge);
  });
});

describe('smoke', () => {
  it('never hides the road for long: every puff is gone within half a second or so, and small', () => {
    expect(P.puff.life * 1.25).toBeLessThanOrEqual(0.6);
    expect(P.puff.size * P.puff.grow).toBeLessThan(1.5);
  });
});
