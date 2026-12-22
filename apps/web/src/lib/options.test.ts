import { describe, expect, it, vi } from 'vitest';
import { cleanOptions, options } from './options';

describe('TV options', () => {
  it('falls back to defaults for anything unknown', () => {
    expect(cleanOptions(null)).toEqual(cleanOptions({ quality: 'best' }));
    expect(cleanOptions({ quality: 'low' }).quality).toBe('low');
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
