import { DRIFT_LEVELS, getTrack, Race, SKILLS, STEER_FALLOFF } from '@raceoff/game';
import { afterEach, describe, expect, it } from 'vitest';
import { Tuning } from './tuning';

const race = () => new Race({ track: getTrack('breakfast'), racers: ['zip', 'bonk'].map((c, i) => ({ id: c, name: c, character: c, body: 'racer', cpu: true, slot: -1 - i * 0 })), laps: 1, cc: 100, items: 'off', difficulty: 'normal', seed: 1 });

describe('Tuning', () => {
  const t = new Tuning();
  afterEach(() => t.reset());

  it('changes every kart in step with its own strengths, at once and in the next race', () => {
    const first = race();
    const own = first.karts.map((k) => k.params.maxSpeed);
    t.attach(first);
    t.set('maxSpeed', 1.5);
    t.set('maxSpeed', 1.2);
    first.karts.forEach((k, i) => expect(k.params.maxSpeed).toBeCloseTo(own[i] * 1.2));
    const second = race();
    t.attach(second);
    second.karts.forEach((k, i) => expect(k.params.maxSpeed).toBeCloseTo(own[i] * 1.2));
  });

  it('puts everything back exactly', () => {
    const r = race();
    const before = JSON.stringify([r.karts.map((k) => k.params), STEER_FALLOFF, DRIFT_LEVELS, SKILLS]);
    t.attach(r);
    for (const k of t.knobs) t.set(k.id, k.max);
    expect(t.changed).toBe(true);
    expect(JSON.stringify([r.karts.map((k) => k.params), STEER_FALLOFF, DRIFT_LEVELS, SKILLS])).not.toBe(before);
    t.reset();
    expect(t.changed).toBe(false);
    expect(JSON.stringify([r.karts.map((k) => k.params), STEER_FALLOFF, DRIFT_LEVELS, SKILLS])).toBe(before);
  });

  it('copies only what was changed, and reads it back with bad values left out or brought into range', () => {
    t.set('turn', 1.3);
    expect(JSON.parse(t.export())).toEqual({ turn: 1.3 });
    t.reset();
    expect(t.import('{"turn":99,"grip":"x","nonsense":1}')).toBe(true);
    expect(t.get('turn')).toBe(t.knobs.find((k) => k.id === 'turn')!.max);
    expect(t.get('grip')).toBe(1);
    expect(t.import('not json')).toBe(false);
  });
});
