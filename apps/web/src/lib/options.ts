/**
 * The TV's own options (picture, camera motion, volume), kept on this device. One store, so the pause menu, the
 * keys and the developer panel all change the same thing: `options.set({ quality: 'low' })`.
 */
import { TIERS, type QualityMode } from '../game3d/quality';
import { prefs } from './storage';

export interface TvOptions {
  quality: QualityMode;
}

const DEFAULTS: TvOptions = { quality: 'auto' };

/** Whatever was stored, made safe: a value from an older version or a hand edit falls back to the default. */
export function cleanOptions(raw: unknown): TvOptions {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const oneOf = <T>(v: unknown, all: readonly T[], fallback: T) => (all.includes(v as T) ? (v as T) : fallback);
  return {
    quality: oneOf<QualityMode>(o.quality, ['auto', ...TIERS], DEFAULTS.quality),
  };
}

let current = cleanOptions(prefs.get<unknown>('tv', null));
const listeners = new Set<() => void>();

export const options = {
  get: () => current,
  set(patch: Partial<TvOptions>) {
    current = cleanOptions({ ...current, ...patch });
    prefs.set('tv', current);
    listeners.forEach((fn) => fn());
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => void listeners.delete(fn);
  },
};
