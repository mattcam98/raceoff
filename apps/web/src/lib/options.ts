/**
 * The TV's own options (picture, camera motion, volume), kept on this device. One store, so the pause menu, the
 * keys and the developer panel all change the same thing: `options.set({ quality: 'low' })`.
 */
import { TIERS, type QualityMode } from '../game3d/quality';
import { prefs } from './storage';

export interface TvOptions {
  quality: QualityMode;
  /** Shake, roll, zoom and blur of the cameras. Null follows the device's own reduced-motion setting. */
  motion: 'full' | 'reduced' | null;
  /** Volumes, 0 to 1. */
  master: number;
  music: number;
  effects: number;
  muted: boolean;
}

const DEFAULTS: TvOptions = { quality: 'auto', motion: null, master: 1, music: 1, effects: 1, muted: false };

/** Whatever was stored, made safe: a value from an older version or a hand edit falls back to the default. */
export function cleanOptions(raw: unknown): TvOptions {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const oneOf = <T>(v: unknown, all: readonly T[], fallback: T) => (all.includes(v as T) ? (v as T) : fallback);
  const volume = (v: unknown, fallback: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : fallback);
  return {
    quality: oneOf<QualityMode>(o.quality, ['auto', ...TIERS], DEFAULTS.quality),
    motion: oneOf<TvOptions['motion']>(o.motion, ['full', 'reduced'], DEFAULTS.motion),
    master: volume(o.master, DEFAULTS.master),
    music: volume(o.music, DEFAULTS.music),
    effects: volume(o.effects, DEFAULTS.effects),
    muted: o.muted === true,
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

const lessMotion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

/** Whether the cameras should hold steady: the choice made here, or else what the device asks for. */
export const reducedMotion = (motion = current.motion, device = !!lessMotion?.matches) => (motion ? motion === 'reduced' : device);
