import { IDLE_STATUS } from '@raceoff/shared';
import { beforeEach, expect, it, vi } from 'vitest';

/** Like socket.io's own socket: what is emitted while offline is kept and sent, all of it, on reconnecting. */
const fake = vi.hoisted(() => ({
  connected: false,
  sent: [] as unknown[][],
  buffer: [] as unknown[][],
  on: {} as Record<string, (...a: unknown[]) => void>,
}));
vi.mock('socket.io-client', () => ({
  io: () => {
    const s = {
      get connected() {
        return fake.connected;
      },
      on: (event: string, fn: () => void) => void (fake.on[event] = fn),
      connect() {},
      disconnect() {},
      emit: (...a: unknown[]) => void (fake.connected ? fake.sent : fake.buffer).push(a),
      get volatile() {
        return s;
      },
    };
    return s;
  },
}));
const { PhoneLink } = await import('./net');

const connect = () => {
  fake.connected = true;
  fake.sent.push(...fake.buffer.splice(0));
  fake.on.connect();
};
beforeEach(() => Object.assign(fake, { connected: false, sent: [], buffer: [] }));

it('drops menu taps and giant moves made while offline', () => {
  const link = new PhoneLink('BCDF', 't', 'p');
  for (let i = 0; i < 3; i++) link.command('next');
  link.giant('butter', 2);
  connect();
  expect(fake.sent).toEqual([]);
  link.command('next');
  expect(fake.sent).toEqual([['p:command', 'next', { phase: 'lobby', raceIndex: 0 }]]);
});

it('sends only the latest pick, ready, name and settings chosen while offline, once', () => {
  const link = new PhoneLink('BCDF', 't', 'p');
  link.pick('zip', 'racer');
  link.pick('bonk', 'truck');
  link.ready(true);
  link.ready(false);
  link.rename('Al');
  link.rename('Alex');
  link.settings({ laps: 1 });
  link.settings({ cc: 150 });
  link.settings({ laps: 5 });
  connect();
  const once = [
    ['p:pick', { character: 'bonk', body: 'truck' }],
    ['p:ready', false],
    ['p:rename', 'Alex'],
    ['p:settings', { laps: 5, cc: 150 }],
  ];
  expect(fake.sent).toEqual(once);
  connect();
  expect(fake.sent).toEqual(once);
});

it('says which screen a menu tap was made on', () => {
  const link = new PhoneLink('BCDF', 't', 'p');
  connect();
  fake.on.status({ ...IDLE_STATUS, phase: 'results', raceIndex: 1 });
  link.command('next');
  expect(fake.sent).toEqual([['p:command', 'next', { phase: 'results', raceIndex: 1 }]]);
});

it('measures the round trip to the TV once a second, ignoring one-off spikes', () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'performance'] });
  Object.assign(globalThis, { window: globalThis, document: { hidden: false } });
  try {
    const link = new PhoneLink('BCDF', 't', 'p');
    link.open();
    connect();
    const pings = () => fake.sent.filter((m) => m[0] === 'p:ping').map((m) => m[1] as { n: number; rtt: number | null });
    /** One beat: a ping, answered after `ms` (never, if null). */
    const beat = (ms: number | null) => {
      vi.advanceTimersByTime(1000 - left);
      left = 0;
      if (ms === null) return;
      vi.advanceTimersByTime(ms);
      left = ms;
      fake.on.pong(pings().at(-1)!.n);
    };
    let left = 0;
    beat(40);
    expect(pings()[0].rtt).toBeNull();
    beat(50);
    beat(900);
    beat(60);
    expect(pings().at(-1)!.rtt).toBe(50);
    expect(link.getSnapshot().weak).toBe(false);
    for (let i = 0; i < 3; i++) beat(200);
    expect(link.getSnapshot().weak).toBe(true);
    for (let i = 0; i < 3; i++) beat(30);
    expect(link.getSnapshot().weak).toBe(false);
    // Unanswered: as bad as it gets.
    for (let i = 0; i < 4; i++) beat(null);
    expect(link.getSnapshot().weak).toBe(true);
    link.close();
    const n = pings().length;
    vi.advanceTimersByTime(5000);
    expect(pings()).toHaveLength(n);
  } finally {
    vi.useRealTimers();
  }
});
