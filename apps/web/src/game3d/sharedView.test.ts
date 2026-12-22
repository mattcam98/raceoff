import { describe, expect, it } from 'vitest';
import { frame, onScreen, SAFE, spread, tagAt, type Point } from './sharedView';

const tanV = Math.tan((25 * Math.PI) / 180);
const tanH = tanV * (16 / 9);
const inside = (p: Point, f: ReturnType<typeof frame>) => {
  const s = onScreen(p, f.look, f.dist, tanV, tanH);
  return Math.hypot(s.x / SAFE.x, s.y / SAFE.y);
};

describe('the shared camera', () => {
  it('keeps everyone out of the corners, and is as close as it can be', () => {
    const groups: Point[][] = [
      [{ x: 0, y: 0, z: 0 }],
      [{ x: -60, y: 0, z: -40 }, { x: 70, y: 0, z: 35 }],
      [{ x: -60, y: 0, z: -50 }, { x: 60, y: 2, z: -50 }, { x: -60, y: 0, z: 50 }, { x: 60, y: 0, z: 50 }],
    ];
    for (const g of groups) {
      const f = frame(g, tanV, tanH);
      const worst = Math.max(...g.map((p) => inside(p, f)));
      expect(worst).toBeLessThan(1.05);
      if (g.length > 1) expect(worst).toBeGreaterThan(0.8);
    }
    expect(frame(groups[0], tanV, tanH).dist).toBeLessThan(45);
  });

  it('points an arrow at a kart out of view, from inside the screen', () => {
    expect(tagAt(0, { x: 0.2, y: 0.2 })).toEqual({ kart: 0, x: 0.6, y: 0.4, away: null });
    const right = tagAt(1, { x: 3, y: 0 });
    expect(right.away).toBeCloseTo(0);
    expect(right.x).toBeCloseTo((1 + SAFE.x) / 2);
    expect(tagAt(2, { x: 0, y: -3 }).away).toBeCloseTo(Math.PI / 2);
  });

  it('pulls overlapping tags apart, also at the top of the screen', () => {
    for (const y of [300, 45]) {
      const out = spread([0, 1, 2, 3].map((i) => ({ x: 500 + i * 10, y: y + i, w: 120, h: 40 })), 30);
      const ys = out.map((b) => b.y).sort((a, b) => a - b);
      for (let i = 1; i < 4; i++) expect(ys[i] - ys[i - 1]).toBeGreaterThanOrEqual(40);
      expect(ys[0]).toBeGreaterThanOrEqual(70);
    }
  });
});
