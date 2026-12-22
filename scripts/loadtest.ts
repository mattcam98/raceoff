/**
 * Full rooms all driving at once, to see how the server's relay holds up: what share of the phones' inputs reach
 * their TV, and how long each takes. Phones, TVs and server share this machine, so there is no network in it.
 *
 *   npm run loadtest -- [--rooms 10] [--phones 8] [--rate 60] [--seconds 20]
 */
import { Agent, request } from 'node:http';
import { parseArgs } from 'node:util';
import { BTN, MAX_PLAYERS, type CreateRoomResponse, type Hud, type JoinResponse, type RelayedInput } from '@raceoff/shared';
import { io, type Socket } from 'socket.io-client';
import { startServer } from './harness';

const { values } = parseArgs({
  options: {
    rooms: { type: 'string', default: '10' }, phones: { type: 'string', default: String(MAX_PLAYERS) },
    rate: { type: 'string', default: '60' }, seconds: { type: 'string', default: '20' },
  },
});
const [rooms, phones, rate, seconds] = [values.rooms, values.phones, values.rate, values.seconds].map(Number);
if (!(rooms >= 1 && rooms <= 250 && phones >= 1 && phones <= MAX_PLAYERS && rate > 0 && seconds > 0)) {
  throw new Error(`Rooms go from 1 to 250 and phones from 1 to ${MAX_PLAYERS}; the rate and the seconds must be above 0.`);
}

const server = await startServer();
const port = Number(new URL(server.url).port);
const sockets: Socket[] = [];

/** Each room calls from an address of its own, as homes do: the server limits joins and connections by address. */
// shortcut: needs all of 127.0.0.0/8 on the loopback, which macOS lacks; alias the addresses there to run it.
const agentFor = (room: number) => new Agent({ localAddress: `127.0.1.${room + 1}` });

function post<T>(path: string, agent: Agent, body: unknown = {}): Promise<T> {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method: 'POST', agent, headers: { 'content-type': 'application/json' } }, (res) => {
      let text = '';
      res.on('data', (d) => (text += d));
      res.on('end', () => (res.statusCode === 200 ? resolve(JSON.parse(text) as T) : reject(new Error(`${path}: ${res.statusCode} ${text}`))));
    });
    req.on('error', reject).end(JSON.stringify(body));
  });
}
function connect(agent: Agent, auth: Record<string, string>): Promise<Socket> {
  // The browser's type for `agent` is a flag; in Node it is a real one.
  const s = io(`http://127.0.0.1:${port}`, { transports: ['websocket'], forceNew: true, auth, agent: agent as never });
  sockets.push(s);
  return new Promise((resolve, reject) => s.once('connect', () => resolve(s)).once('connect_error', reject));
}

try {
  const delays: number[] = [];
  let sent = 0;
  let huds = 0;
  let hudsHeard = 0;
  const players: { socket: Socket; id: string; sentAt: number[] }[] = [];
  const tvs: { socket: Socket; ids: string[] }[] = [];
  for (let r = 0; r < rooms; r++) {
    const agent = agentFor(r);
    const { code, key } = await post<CreateRoomResponse>('/api/rooms', agent);
    const tv = await connect(agent, { role: 'tv', code, key });
    const mine = new Map<string, number[]>();
    for (let p = 0; p < phones; p++) {
      const { token, playerId } = await post<JoinResponse>(`/api/rooms/${code}/join`, agent, { name: `P${p + 1}` });
      const socket = await connect(agent, { role: 'player', code, token });
      const sentAt: number[] = [];
      socket.on('hud', () => hudsHeard++);
      mine.set(playerId, sentAt);
      players.push({ socket, id: playerId, sentAt });
    }
    // The item counter numbers the inputs, so each one that arrives can be matched to when it left.
    tv.on('input', (i: RelayedInput) => delays.push(performance.now() - mine.get(i.pid)![i.i]));
    tvs.push({ socket: tv, ids: [...mine.keys()] });
  }
  console.log(`${rooms} rooms of ${phones} phones, ${rate} inputs a second each, for ${seconds} s…`);

  // Spread out like real thumbs, and timed by a busy loop: timers here can be 15 ms late, more than what is measured.
  const start = performance.now();
  const next = players.map((_, i) => start + ((i / players.length) * 1000) / rate);
  const nextHud = tvs.map((_, i) => start + (i / tvs.length) * 100);
  const end = start + seconds * 1000;
  for (let now = start; now < end; now = performance.now()) {
    players.forEach((p, i) => {
      if (now < next[i]) return;
      next[i] += 1000 / rate;
      const n = p.sentAt.push(performance.now()) - 1;
      // As the phone sends it (PhoneLink.input), dropped if the last one is still going out.
      p.socket.volatile.emit('p:input', { s: (n % 201) - 100, b: BTN.gas, i: n });
      sent++;
    });
    tvs.forEach((tv, i) => {
      if (now < nextHud[i]) return;
      nextHud[i] += 100;
      const hud: Hud = {
        place: 1, racers: 8, lap: 1, laps: 3, item: null, count: 0, rolling: false, finished: false, time: null,
        charge: 0, stage: 'go', stunned: false, wrongWay: false, incoming: null, giant: null,
      };
      tv.socket.emit('tv:hud', Object.fromEntries(tv.ids.map((id) => [id, hud])));
      huds += tv.ids.length;
    });
    await new Promise(setImmediate);
  }
  await new Promise((r) => setTimeout(r, 1000));

  delays.sort((a, b) => a - b);
  const p = (f: number) => `${(delays[Math.min(delays.length - 1, Math.floor(delays.length * f))] ?? NaN).toFixed(2)} ms`;
  const share = delays.length / sent;
  console.log(`Inputs      ${delays.length} of ${sent} delivered (${(share * 100).toFixed(2)}%), ${Math.round(sent / seconds)} a second`);
  console.log(`Relay delay p50 ${p(0.5)}   p95 ${p(0.95)}   p99 ${p(0.99)}   worst ${p(1)}`);
  console.log(`Dashboards  ${hudsHeard} of ${huds} delivered`);
  if (share < 0.99) {
    console.error('More than one input in a hundred was lost.');
    process.exitCode = 1;
  }
} finally {
  for (const s of sockets) s.disconnect();
  await server.stop();
}
