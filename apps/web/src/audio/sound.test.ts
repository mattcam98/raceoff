import { describe, expect, it } from 'vitest';
import { gains } from './sound';

const full = { master: 1, music: 1, effects: 1, muted: false };

describe('gains', () => {
  it('silences everything when muted, and one bus on its own', () => {
    expect(gains({ ...full, muted: true }).master).toBe(0);
    const noMusic = gains({ ...full, music: 0 });
    expect(noMusic.music).toBe(0);
    expect(noMusic.sfx).toBe(gains(full).sfx);
  });

  it('rises with the slider', () => {
    expect(gains({ ...full, master: 0.5 }).master).toBeCloseTo(gains(full).master / 4);
  });
});
