import { BTN, type PlayerInfo } from '@raceoff/shared';
import { describe, expect, it } from 'vitest';
import { player, stage } from './director.harness';

const GAS = { s: 0, b: BTN.gas, i: 0 };

describe('a phone that goes quiet', () => {
  it('lets a computer finish the race in about normal time, with no records from it', () => {
    const s = stage();
    s.setRoom([player('ann', 0)]);
    s.start();
    expect(s.run(480, () => s.phase === 'results')).toBeLessThan(150);
    expect(s.sent.status.at(-1)!.standings.find((r) => r.id === 'ann')!.time).not.toBeNull();
    expect(s.sent.reports.at(-1)!.results).toEqual([]);
  });

  it('goes neutral first, then hands over, then gives control straight back', () => {
    const s = stage();
    s.setRoom([player('ann', 0)]);
    s.phones.set('ann', GAS);
    s.start();
    s.run(8);
    expect(s.kart('ann').input.gas).toBe(true);
    expect(s.sent.huds.ann.auto).toBeFalsy();

    s.phones.clear();
    s.run(0.4);
    expect(s.kart('ann').input.gas).toBe(true);
    s.run(0.4);
    expect(s.kart('ann').input.gas).toBe(false);
    expect(s.sent.huds.ann.auto).toBeFalsy();
    s.run(3);
    expect(s.sent.huds.ann.auto).toBe(true);
    expect(s.away.get(s.kart('ann').index)).toBe('COMPUTER DRIVING');
    s.run(3);
    expect(s.kart('ann').speed).toBeGreaterThan(5);

    // One input is enough, and it is obeyed on the very next frame.
    s.link.onInput({ pid: 'ann', s: 100, b: BTN.brake, i: 0 });
    s.run(0.02);
    expect(s.kart('ann').input).toMatchObject({ steer: 1, brake: true });
    s.run(0.2);
    expect(s.sent.huds.ann.auto).toBe(false);
    expect(s.away.get(s.kart('ann').index)).toBeNull();
  });

  it('still records a race driven by hand', () => {
    const s = stage();
    s.setRoom([player('ann', 0)]);
    s.phones.set('ann', GAS);
    s.start();
    // Hand-driven as far as the director knows; put over the line by the test.
    s.kart('ann').finished = true;
    s.kart('ann').finishTime = 60;
    s.run(200, () => s.phase === 'results');
    expect(s.sent.reports.at(-1)!.results.map((r) => r.name)).toEqual(['ANN']);
  });

  it('shows a dropped phone at once', () => {
    const s = stage();
    s.setRoom([player('ann', 0)]);
    s.phones.set('ann', GAS);
    s.start();
    s.run(1);
    s.phones.clear();
    s.setRoom([player('ann', 0, { connected: false })]);
    s.run(0.1);
    expect(s.away.get(s.kart('ann').index)).toBe('PHONE DISCONNECTED');
  });
});

describe('menu taps', () => {
  /** A one-lap cup race run to its results. */
  const atResults = () => {
    const s = stage({ mode: 'gp' });
    s.setRoom([player('ann', 0)]);
    s.start();
    s.run(480, () => s.phase === 'results');
    return s;
  };
  const tap = (s: ReturnType<typeof stage>, phase: 'results' | 'standings') => s.link.onCommand({ pid: 'ann', cmd: 'next', when: { phase, raceIndex: 0 } });

  it('does not skip the standings on a double tap of Next', () => {
    const s = atResults();
    s.run(1);
    // Both taps made on the results screen.
    tap(s, 'results');
    s.run(1);
    tap(s, 'results');
    expect(s.phase).toBe('standings');
    // The phone is quick: its second tap lands on the Next button of the standings that have just appeared.
    const quick = atResults();
    quick.run(1);
    tap(quick, 'results');
    quick.run(0.2);
    tap(quick, 'standings');
    expect(quick.phase).toBe('standings');
    quick.run(1);
    tap(quick, 'standings');
    expect(quick.phase).toBe('intro');
  });

  it('counts the pause before a screen takes taps in real seconds, not in pictures drawn', () => {
    const s = atResults();
    s.freeze(1);
    tap(s, 'results');
    expect(s.phase).toBe('standings');
  });
});

describe('who has a kart', () => {
  const four = () => [player('ann', 0), player('bob', 1), player('cat', 2), player('dan', 3)];
  // Picked fields only: a failed assertion on a whole kart would print the whole track.
  const racers = (s: ReturnType<typeof stage>) => s.director.currentRace!.karts.map(({ id, name, character, cpu }) => ({ id, name, character, cpu }));
  const nextRace = (s: ReturnType<typeof stage>) => {
    s.run(480, () => s.phase === 'results');
    s.director.command('next');
    s.director.command('next');
    s.run(6, () => s.phase === 'race');
  };

  it('hands a leaver’s kart to a computer, for the rest of the race and of the cup, under ids of its own', () => {
    const s = stage({ mode: 'gp', racers: 6 });
    s.setRoom(four());
    s.start();
    s.run(5);
    const bob = s.kart('bob');
    s.setRoom(four().filter((p) => p.id !== 'bob'));
    s.run(0.1);
    // At once: there is no phone to wait for.
    expect(s.away.get(bob.index)).toBe('COMPUTER DRIVING');
    const character = bob.character;
    nextRace(s);
    expect(bob.finished).toBe(true);
    const points = s.sent.status.filter((x) => x.phase === 'results')[0].standings.find((x) => x.id === 'bob')!.points;

    expect(racers(s)).toHaveLength(6);
    expect(new Set(racers(s).map((k) => k.id)).size).toBe(6);
    expect(racers(s).filter((k) => !k.cpu).map((k) => k.id).sort()).toEqual(['ann', 'cat', 'dan']);
    expect(racers(s).some((k) => k.name === 'BOB')).toBe(false);
    expect(new Set(racers(s).map((k) => k.character)).size).toBe(6);
    // The computer that has the kart keeps its points, so the cup still adds up.
    s.run(480, () => s.phase === 'results');
    const row = s.sent.status.at(-1)!.standings.find((x) => x.character === character)!;
    expect(row).toMatchObject({ cpu: true, slot: -1, total: points + row.points });
  });

  it('leaves the bench without karts, as giants, and gives them one when the room says so', () => {
    const s = stage({ giants: true, racers: 5 });
    s.setRoom([...four(), player('eve', 4)]);
    s.start();
    expect(racers(s).filter((k) => !k.cpu).map((k) => k.id).sort()).toEqual(['ann', 'bob', 'cat', 'dan']);
    s.run(5);
    expect(s.sent.huds.eve.giant).toBeTruthy();
    s.run(480, () => s.phase === 'results');
    // The server has rotated: eve is in for ann, whose points are not carried into a different line-up.
    s.setRoom([player('eve', 0), ...four().slice(1), player('ann', 4)]);
    s.director.command('again');
    expect(racers(s).filter((k) => !k.cpu).map((k) => k.id).sort()).toEqual(['bob', 'cat', 'dan', 'eve']);
    expect(new Set(racers(s).map((k) => k.id)).size).toBe(5);
    expect(s.sent.status.at(-1)!.racers.sort()).toEqual(['bob', 'cat', 'dan', 'eve']);
  });

  it('goes back to the lobby when the last player leaves', () => {
    const s = stage();
    s.setRoom([player('ann', 0)]);
    s.start();
    s.setRoom([]);
    expect(s.phase).toBe('lobby');
  });
});

describe('starting before everyone is ready', () => {
  const lobby = (bob: Partial<PlayerInfo> = {}) => {
    const s = stage();
    s.setRoom([player('ann', 0, { ready: false }), player('bob', 1, { ready: false, ...bob })]);
    s.link.onCommand({ pid: 'ann', cmd: 'start' });
    return s;
  };

  it('counts five seconds down for everyone to see, then starts', () => {
    const s = lobby();
    expect(s.phase).toBe('lobby');
    expect(s.sent.status.at(-1)!.startIn).toBe(5);
    s.run(2.5);
    expect(s.sent.status.at(-1)!.startIn).toBe(3);
    expect(s.run(5, () => s.phase === 'intro')).toBeCloseTo(2.5, 1);
    expect(s.sent.status.at(-1)!.startIn).toBeNull();
  });

  it('can be called off, and a second tap of Start changes nothing', () => {
    const s = lobby();
    s.run(1.5);
    s.link.onCommand({ pid: 'ann', cmd: 'start' });
    s.run(0.1);
    expect(s.sent.status.at(-1)!.startIn).toBe(4);
    s.link.onCommand({ pid: 'ann', cmd: 'cancel' });
    expect(s.sent.status.at(-1)!.startIn).toBeNull();
    s.run(10);
    expect(s.phase).toBe('lobby');
  });

  it('starts as soon as the last one is ready, the host’s own tap counting as ready', () => {
    const s = lobby();
    s.run(1);
    s.setRoom([player('ann', 0, { ready: false }), player('bob', 1)]);
    expect(s.phase).toBe('intro');
  });

  it('does not wait for a phone that is asleep, or for the bench', () => {
    expect(lobby({ connected: false }).phase).toBe('intro');
    const s = stage();
    s.setRoom([0, 1, 2, 3, 4].map((i) => player(`p${i}`, i, { ready: i < 4 })));
    s.director.command('start');
    expect(s.phase).toBe('intro');
  });
});

it('reports each phone’s round trip, input rate and input age', () => {
  const s = stage();
  s.setRoom([player('ann', 0), player('bob', 1)]);
  expect(s.director.network()).toEqual({ ann: { rttMs: null, hz: 0, ageMs: null }, bob: { rttMs: null, hz: 0, ageMs: null } });
  s.link.onPing({ pid: 'ann', rtt: 48 });
  s.phones.set('ann', GAS);
  s.run(3);
  const { ann, bob } = s.director.network();
  expect(ann.rttMs).toBe(48);
  expect(ann.hz).toBeGreaterThan(8);
  expect(ann.hz).toBeLessThan(12);
  expect(ann.ageMs).toBeLessThan(120);
  expect(bob).toEqual({ rttMs: null, hz: 0, ageMs: null });
  // A phone that has gone quiet is not still sending at its last rate, nor is its old round trip news.
  s.phones.clear();
  s.run(4);
  expect(s.director.network().ann).toMatchObject({ rttMs: null, hz: 0 });
  expect(s.director.network().ann.ageMs).toBeGreaterThan(3900);
});

describe('the developer panel', () => {
  it('runs the race slower or faster, and keeps such a race out of the records', () => {
    const s = stage();
    s.setRoom([player('ann', 0)]);
    s.start();
    s.director.autopilot = true;
    s.director.dev.setSpeed(0.5);
    const t = s.director.currentRace!.time;
    s.run(2);
    expect(s.director.currentRace!.time - t).toBeCloseTo(1, 1);
    s.director.dev.setSpeed(1);
    s.run(480, () => s.phase === 'results');
    expect(s.sent.reports.at(-1)!.results).toEqual([]);
  });

  it('moves a paused race on by single steps', () => {
    const s = stage();
    s.setRoom([player('ann', 0)]);
    s.start();
    s.run(1);
    s.director.setPaused(true);
    s.run(0.1);
    const t = s.director.currentRace!.time;
    s.director.dev.step();
    s.run(0.2);
    expect(s.director.currentRace!.time - t).toBeCloseTo(1 / 60, 3);
  });

  it('leaves the next, untouched race alone', () => {
    const s = stage();
    s.setRoom([player('ann', 0)]);
    s.start();
    s.director.dev.setSpeed(2);
    s.director.dev.setSpeed(1);
    s.director.command('again');
    s.director.setPaused(true);
    s.director.command('again');
    s.run(6, () => s.phase === 'race');
    s.director.autopilot = true;
    s.run(480, () => s.phase === 'results');
    expect(s.sent.reports.at(-1)!.results).toHaveLength(1);
  });
});
