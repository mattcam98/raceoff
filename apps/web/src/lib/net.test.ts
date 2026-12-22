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
