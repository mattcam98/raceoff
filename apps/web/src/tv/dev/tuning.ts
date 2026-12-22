/**
 * The numbers the developer panel can change while a race runs. Kart numbers are multipliers on each kart's own
 * stats, so the differences between karts stay; the rest are the game's shared tables, changed in place and put
 * back by `reset`. Nothing is stored: a reload is a clean game.
 */
import { DRIFT_LEVELS, DRIFT_TURN, SKILLS, STEER_FALLOFF, type Difficulty, type KartParams, type Race } from '@raceoff/game';

export interface Knob {
  id: string;
  group: 'Kart' | 'Steering and drift' | 'Computers';
  label: string;
  hint: string;
  base: number;
  min: number;
  max: number;
  step: number;
}

const PARAMS: [keyof KartParams, string, string][] = [
  ['maxSpeed', 'Top speed', 'Times each kart’s own'],
  ['accel', 'Acceleration', 'How fast it closes on top speed'],
  ['turn', 'Turning', 'Ordinary steering, not drifts'],
  ['grip', 'Grip', 'Higher slides less'],
  ['rough', 'Off-road speed', 'Share of top speed kept'],
  ['charge', 'Drift charge', 'How fast sparks build'],
];

type Table = Record<string | number, number>;
const table = (t: unknown) => t as Table;
const SHARED: { id: string; at: Table; key: string | number; label: string; hint: string; max: number }[] = [
  { id: 'falloff', at: table(STEER_FALLOFF), key: 'grip', label: 'Steering lost at speed', hint: 'Share gone at top speed', max: 0.9 },
  { id: 'driftFalloff', at: table(STEER_FALLOFF), key: 'drift', label: 'Drift turning lost at speed', hint: 'Share gone at top speed', max: 0.9 },
  { id: 'driftWide', at: table(DRIFT_TURN), key: 'wide', label: 'Drift arc, steering out', hint: 'Share of full lock', max: 2 },
  { id: 'driftHands', at: table(DRIFT_TURN), key: 'hands', label: 'Drift arc, hands off', hint: 'Share of full lock', max: 2 },
  { id: 'driftTight', at: table(DRIFT_TURN), key: 'tight', label: 'Drift arc, steering in', hint: 'Share of full lock', max: 3 },
  ...DRIFT_LEVELS.map((_, i) => ({ id: `spark${i + 1}`, at: table(DRIFT_LEVELS), key: i, label: `Charge for spark level ${i + 1}`, hint: 'About seconds of drifting', max: 5 })),
];

const AI: [key: keyof (typeof SKILLS)[Difficulty], label: string, hint: string, max: number][] = [
  ['speed', 'Speed', 'Times top speed', 1.3],
  ['bravery', 'Bravery in corners', 'Times its safe speed', 1.6],
  ['wobble', 'Steering wobble', '0 is perfect', 0.5],
  ['drift', 'Chance to drift', '0 to 1', 1],
  ['bandDown', 'Slows when ahead', 'Share at most', 0.5],
  ['bandUp', 'Speeds up when behind', 'Share at most', 0.5],
];

/** Those whose values the panel changes for one difficulty at a time are named like `normal.speed`. */
const AI_KNOBS = (Object.keys(SKILLS) as Difficulty[]).flatMap((d) => AI.map(([key, label, hint, max]) => ({ id: `${d}.${key}`, at: table(SKILLS[d]), key, label, hint, max })));

const knob = (group: Knob['group']) => (s: (typeof SHARED)[number]): Knob => ({ id: s.id, group, label: s.label, hint: s.hint, base: s.at[s.key], min: 0, max: s.max, step: 0.01 });

export class Tuning {
  readonly knobs: readonly Knob[] = [
    ...PARAMS.map(([id, label, hint]): Knob => ({ id, group: 'Kart', label, hint, base: 1, min: 0.5, max: 2, step: 0.01 })),
    ...SHARED.map(knob('Steering and drift')),
    ...AI_KNOBS.map(knob('Computers')),
  ];
  private readonly values = new Map<string, number>();
  private race: Race | null = null;
  /** Each kart's numbers as built. */
  private own = new WeakMap<KartParams, KartParams>();

  get changed() {
    return this.values.size > 0;
  }

  get(id: string): number {
    return this.values.get(id) ?? this.find(id)!.base;
  }

  set(id: string, value: number) {
    const k = this.find(id);
    if (!k || !Number.isFinite(value)) return;
    const v = Math.min(k.max, Math.max(k.min, value));
    if (v === k.base) this.values.delete(id);
    else this.values.set(id, v);
    this.apply();
  }

  /** A new race's karts take on the values too. */
  attach(race: Race | null) {
    this.race = race;
    this.apply();
  }

  reset() {
    this.values.clear();
    this.apply();
  }

  /** What was changed, to paste into a message or back in here. */
  export() {
    return JSON.stringify(Object.fromEntries(this.values), null, 1);
  }

  import(text: string): boolean {
    try {
      const raw = JSON.parse(text) as unknown;
      if (!raw || typeof raw !== 'object') return false;
      this.values.clear();
      for (const [id, v] of Object.entries(raw)) if (typeof v === 'number') this.set(id, v);
      this.apply();
      return true;
    } catch {
      return false;
    }
  }

  private find(id: string) {
    return this.knobs.find((k) => k.id === id);
  }

  private apply() {
    for (const { id, at, key } of [...SHARED, ...AI_KNOBS]) at[key] = this.get(id);
    for (const { params } of this.race?.karts ?? []) {
      if (!this.own.has(params)) this.own.set(params, { ...params });
      const own = this.own.get(params)!;
      for (const [key] of PARAMS) params[key] = own[key] * this.get(key);
    }
  }
}
