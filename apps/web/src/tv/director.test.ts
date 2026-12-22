import { BTN } from '@raceoff/shared';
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
});
