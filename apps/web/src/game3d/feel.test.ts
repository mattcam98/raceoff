import { describe, expect, it } from 'vitest';
import { chaseFeel } from './feel';

describe('chaseFeel', () => {
  it('kicks out on a boost, more on a rocket', () => {
    const cruise = chaseFeel(1, false, false, false);
    const boost = chaseFeel(1, true, false, false);
    const rocket = chaseFeel(1, true, true, false);
    for (const k of ['dist', 'fov', 'blur'] as const) {
      expect(boost[k]).toBeGreaterThan(cruise[k]);
      expect(rocket[k]).toBeGreaterThan(boost[k]);
    }
  });

  it('holds perfectly still in calm, whatever the kart does', () => {
    const still = chaseFeel(0, false, false, true);
    expect(chaseFeel(1.6, true, true, true)).toEqual(still);
    expect([still.blur, still.sway]).toEqual([0, 0]);
  });
});
