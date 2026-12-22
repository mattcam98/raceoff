import { describe, expect, it } from 'vitest';
import { LEVELS, Quality } from './quality';

/** `seconds` of frames whose length may depend on the level. Returns the levels passed through. */
function run(q: Quality, seconds: number, ms: number | ((q: Quality) => number)) {
  const seen = [q.index];
  for (let t = 0; t < seconds * 1000; ) {
    const f = typeof ms === 'number' ? ms : ms(q);
    t += f;
    if (q.frame(f)) seen.push(q.index);
  }
  return seen;
}
/** A 60 Hz display with vsync: a frame costing `perMp` ms per megapixel waits for the next refresh. */
const vsync = (perMp: number, base = 2) => (q: Quality) => Math.ceil((base + (perMp * q.ratio() ** 2 * 1920 * 1080) / 1e6) / 16.67) * 16.67;
const screen = (w = 1920, h = 1080, dpr = 1) => {
  const q = new Quality();
  q.setScreen(w, h, dpr);
  return q;
};

describe('learning the pace', () => {
  it.each([100, 50, 45])('steady %i ms frames are a slow machine, not a display', (ms) => {
    const q = screen();
    run(q, 60, ms);
    expect(q.index).toBe(LEVELS.length - 1);
    expect(q.refreshMs).toBe(Infinity);
  });

  it.each([33.3, 40])('a %i ms display is tried one level down, then put back for good', (ms) => {
    const q = screen();
    expect(run(q, 60, ms)).toEqual([1, 3, 1]);
    expect(q.refreshMs).toBe(ms);
  });

  it('a machine held to 30 a second that speeds up with fewer pixels stays down', () => {
    const q = screen();
    const seen = run(q, 30, vsync(9));
    expect(seen).toEqual([1, 3]);
    expect(q.refreshMs).toBeCloseTo(16.67);
  });

  it.each([4.2, 8.3, 16.7, 20])('a steady %f ms keeps full quality', (ms) => {
    const q = screen();
    expect(run(q, 30, ms)).toEqual([1]);
  });

  it('ignores single hitches', () => {
    const q = screen();
    let n = 0;
    expect(run(q, 30, () => (n++ % 20 === 0 ? 90 : 16.7))).toEqual([1]);
  });
});

describe('the ladder', () => {
  it('gives up pixels, then effects, and moving shadows last', () => {
    for (let i = 1; i < LEVELS.length; i++) {
      const [a, b] = [LEVELS[i - 1], LEVELS[i]];
      expect(b.pixels).toBeLessThanOrEqual(a.pixels);
      if (b.pixels < a.pixels && i < 4) expect([b.dof, b.msaa, b.shadow]).toEqual([a.dof, a.msaa, a.shadow]);
      expect(b.moving).toBe(i < LEVELS.length - 1);
    }
  });

  it('a slow 4K screen loses pixels before any effect', () => {
    const q = screen(3840, 2160);
    expect(q.ratio() ** 2 * 3840 * 2160).toBeCloseTo(3.7e6, -3);
    run(q, 2, 30.5);
    expect(q.level).toMatchObject({ dof: true, msaa: 4, moving: true, pixels: 2.1e6 });
  });

  it('skips levels that would look the same on a small screen', () => {
    const q = screen(1280, 720);
    run(q, 2.5, 50);
    expect(q.level.dof).toBe(false);
  });
});

describe('recovery', () => {
  it('climbs back at the next race once the machine can keep up, and not before', () => {
    const q = screen();
    run(q, 10, 16.7);
    run(q, 60, 40);
    expect(q.index).toBe(LEVELS.length - 1);
    expect(run(q, 60, 16.7)).toHaveLength(1);
    q.raceStart();
    run(q, 15, 16.7);
    expect(q.ratio()).toBe(1);
  });

  it('is not put off by slow frames from before the race', () => {
    const q = screen();
    run(q, 61, 60);
    q.raceStart();
    run(q, 15, 16.7);
    expect(q.ratio()).toBe(1);
  });

  it('does not ping-pong: a level that keeps being too much is tried less and less', () => {
    const q = screen();
    let tries = 0;
    for (let race = 0; race < 20; race++) {
      q.raceStart();
      const seen = run(q, 60, vsync(9));
      const ups = seen.filter((l, i) => i > 0 && l < seen[i - 1]).length;
      expect(ups).toBeLessThanOrEqual(1);
      tries += ups;
    }
    expect(tries).toBeGreaterThan(0);
    expect(tries).toBeLessThanOrEqual(6);
  });
});

describe('picking a tier', () => {
  it('holds it whatever the pace, until auto', () => {
    const q = screen();
    for (const tier of ['ultra', 'high', 'medium', 'low'] as const) {
      q.setMode(tier);
      run(q, 20, 60);
      expect(q.level.tier).toBe(tier);
    }
    q.setMode('auto');
    expect(q.level.tier).toBe('high');
  });
});
