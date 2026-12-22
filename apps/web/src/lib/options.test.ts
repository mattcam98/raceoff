import { describe, expect, it, vi } from 'vitest';
import { cleanOptions, options, reducedMotion } from './options';

describe('TV options', () => {
  it('falls back to defaults for anything unknown', () => {
    expect(cleanOptions(null)).toEqual(cleanOptions({ quality: 'best' }));
    expect(cleanOptions({ quality: 'low' }).quality).toBe('low');
  });

  it('keeps volumes between silent and full', () => {
    expect(cleanOptions({ master: 0, music: 0.4, effects: 7, muted: 'yes' })).toMatchObject({ master: 0, music: 0.4, effects: 1, muted: false });
    expect(cleanOptions({ master: NaN }).master).toBe(1);
  });

  it('follows the device on motion until told otherwise', () => {
    expect(reducedMotion(null, true)).toBe(true);
    expect(reducedMotion(null, false)).toBe(false);
    expect(reducedMotion('full', true)).toBe(false);
    expect(reducedMotion('reduced', false)).toBe(true);
  });

  it('tells its listeners', () => {
    const fn = vi.fn();
    const stop = options.subscribe(fn);
    options.set({ quality: 'medium' });
    expect(options.get().quality).toBe('medium');
    stop();
    options.set({ quality: 'auto' });
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
