/**
 * Races thousands of computer-driven karts and reports how fair the game is:
 * bodies, characters, grid slots, solo pace, comebacks and item draws.
 *
 *   npx tsx scripts/balance.ts                         # everything, about a minute on 16 cores
 *   npx tsx scripts/balance.ts --races 40 --sections races --drivers hard --cc 100 --items normal
 *   npx tsx scripts/balance.ts --set racer.accel=-1    # try a number without editing roster.ts
 *
 * The same options always give the same report. Characters, bodies and grid
 * slots are shuffled separately in every race, so none stands in for another.
 * Every share is printed with a 95% interval that treats a race, not a kart,
 * as one observation: karts in the same race are not independent.
 */
import { availableParallelism } from 'node:os';
import { parseArgs } from 'node:util';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { AiDriver, clamp, getTrack, NO_INPUT, Race, rng, SKILLS, STEP, SURF, type ItemMode, type KartInput, type Rng, type Skill } from '@raceoff/game';
import { BODIES, CHARACTERS, ITEMS, TRACKS, type ItemId } from '@raceoff/shared';

const DRIVERS = ['hard', 'normal', 'easy', 'sloppy'] as const;
type Driver = (typeof DRIVERS)[number];
type CC = 50 | 100 | 150;

/** Someone on a phone who is no expert: drives the computers' line, but late, unevenly and rarely drifting. */
const SLOPPY: Skill = { ...SKILLS.normal, bravery: 0.95, drift: 0.15, driftLevel: 1, react: 1.2, start: 0.3, awareness: 0.5 };
const SLOPPY_DELAY = 12; // steps: 200 ms
const SLOPPY_NOISE = 0.22; // spread of the steering error, as a share of full lock

type Trouble = 'none' | 'mistake1' | 'mistake3' | 'slow3' | 'slow6';
interface Job {
  kind: 'race' | 'solo' | 'comeback';
  track: string;
  cc: CC;
  items: ItemMode;
  driver: Driver;
  seed: number;
  /** Solo: who drives what. */
  character?: string;
  body?: string;
  /** Comeback: what goes wrong for the one sloppy human. */
  trouble?: Trouble;
}
interface KartRow {
  character: string;
  body: string;
  slot: number;
  place: number;
  time: number;
  lap1: number;
  lap2: number;
  hits: number;
  walls: number;
  falls: number;
  bumps: number;
  drifts: number;
  rough: number;
  /** Seconds behind the leader at the end of laps 1 and 2. */
  gap1: number;
  gap2: number;
}
interface Result {
  job: Job;
  karts: KartRow[];
  leadChanges: number;
  /** Seconds between first and second, and first and last. */
  margin: number;
  spread: number;
  draws: [place: number, item: ItemId][];
  /** Comeback: the human's kart. */
  humanAt: number;
}

// ---------------------------------------------------------------- one race

/** Drives a kart the race treats as a human's. */
function sloppyDriver(race: Race, index: number, rand: Rng) {
  const k = race.karts[index];
  const ai = new AiDriver(race, k, SLOPPY, rand);
  const start = ai.startTiming();
  const queue: KartInput[] = [];
  let noise = 0;
  let held = false;
  let heldFor = 0;
  return (): KartInput => {
    if (race.time < 0) return { ...NO_INPUT, gas: true, drift: race.time >= start && race.time < start + 0.1 };
    // A wandering error, not a buzz: it holds for about a third of a second.
    noise += -noise * 0.05 + (rand() * 2 - 1) * SLOPPY_NOISE * 0.55;
    const want = ai.decide(STEP);
    // People know what their thumb has just done: steering already on its way is taken off what they do next.
    // Without this a late driver weaves off every road (2.6 is how hard the computers steer per radian).
    const coming = queue.reduce((a, q) => a + q.steer, 0) * k.params.turn * 0.65 * STEP * 2.6;
    queue.push({ ...want, steer: clamp(want.steer - coming + noise, -1, 1) });
    if (queue.length <= SLOPPY_DELAY) return { ...NO_INPUT, gas: true };
    const now = queue.shift()!;
    // The computers' first DRIFT press lasts one step and is kept up once they see the hop; 200 ms later that
    // would be a tap. Hold it until the drift should end, or half a second if none began.
    if (now.drift && !held) ((held = true), (heldFor = 0));
    heldFor += STEP;
    if (held && (k.driftDir ? !want.drift : heldFor > 0.5)) held = false;
    return { ...now, drift: held };
  };
}

function shuffled<T>(list: readonly T[], rand: Rng): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function run(job: Job): Result {
  const rand = rng(job.seed * 7919 + 17);
  const solo = job.kind === 'solo';
  const characters = solo ? [job.character!] : shuffled(CHARACTERS.map((c) => c.id as string), rand);
  // 3, 3 and 2 of the bodies, the short one in turn.
  const bodies = solo ? [job.body!] : shuffled(characters.map((_, i) => BODIES[(i + job.seed) % BODIES.length].id as string), rand);
  const humanAt = job.kind === 'comeback' ? Math.floor(rand() * 8) : -1;
  const human = (i: number) => job.driver === 'sloppy' || i === humanAt;
  const race = new Race({
    track: getTrack(job.track), laps: 3, cc: job.cc, items: job.items, seed: job.seed,
    difficulty: job.driver === 'sloppy' ? 'normal' : job.driver,
    racers: characters.map((character, i) => ({ id: `k${i}`, name: character, character, body: bodies[i], cpu: !human(i), slot: human(i) ? 0 : -1 })),
  });
  const drivers = race.karts.map((k) => (k.cpu ? null : sloppyDriver(race, k.index, rng(job.seed * 131 + k.index))));
  const rows: KartRow[] = race.karts.map((k) => ({
    character: k.character, body: k.body, slot: k.index, place: 0, time: 0, lap1: 0, lap2: 0, gap1: 0, gap2: 0,
    hits: 0, walls: 0, falls: 0, bumps: 0, drifts: 0, rough: 0,
  }));
  const draws: Result['draws'] = [];
  const lapFirst: number[] = [];
  const lapCount: number[] = [];
  let leader = -1;
  let rival = -1;
  let rivalFor = 0;
  let leadChanges = 0;

  // One human's race goes wrong: a fall and three seconds to gather themselves, or simply being slower.
  const victim = race.karts[humanAt];
  const L = race.track.length;
  let mistakeAt = job.trouble === 'mistake1' ? 0.5 * L : job.trouble === 'mistake3' ? 2.5 * L : Infinity;
  let dazed = 0;
  if (job.trouble === 'slow3') victim.params.maxSpeed *= 0.97;
  if (job.trouble === 'slow6') victim.params.maxSpeed *= 0.94;

  while (!race.over && !race.karts.every((k) => k.finished)) {
    if (victim && victim.dist > mistakeAt && victim.grounded) {
      race['fall'](victim, false);
      mistakeAt = Infinity;
      dazed = 60 * 4;
    }
    race.step(drivers.map((d, i) => {
      if (!d) return undefined;
      const input = d();
      return i === humanAt && dazed-- > 0 ? NO_INPUT : input;
    }));
    for (const e of race.events) {
      if (e.t === 'hit') rows[e.k].hits++;
      else if (e.t === 'wall') rows[e.k].walls++;
      else if (e.t === 'fall') rows[e.k].falls++;
      else if (e.t === 'bump') (rows[e.a].bumps++, rows[e.b].bumps++);
      else if (e.t === 'boost' && e.kind === 'drift') rows[e.k].drifts++;
      else if (e.t === 'got') draws.push([race.karts[e.k].place, e.item]);
      else if (e.t === 'lap') {
        const n = e.lap - 1;
        lapFirst[n] ??= race.time;
        lapCount[n] = (lapCount[n] ?? 0) + 1;
        rows[e.k][n === 1 ? 'lap1' : 'lap2'] = lapCount[n];
        rows[e.k][n === 1 ? 'gap1' : 'gap2'] = race.time - lapFirst[n];
      }
    }
    race.events.length = 0;
    if (race.racing) {
      for (const k of race.karts) if (k.surface === SURF.rough && k.grounded) rows[k.index].rough += STEP;
      // A new leader counts once it has held the lead for half a second: two karts nose to nose are not ten changes.
      const first = race.karts.find((k) => k.place === 1)!.index;
      if (first === leader) rivalFor = 0;
      else if (first !== rival) ((rival = first), (rivalFor = 0));
      else if (++rivalFor >= 30) {
        if (leader >= 0 && race.time > 5) leadChanges++;
        leader = first;
        rivalFor = 0;
      }
    }
  }
  for (const k of race.karts) {
    rows[k.index].place = k.place;
    rows[k.index].time = k.finishTime ?? NaN;
  }
  const times = rows.map((r) => r.time).filter(Number.isFinite).sort((a, b) => a - b);
  return { job, karts: rows, leadChanges, margin: times[1] - times[0], spread: times[times.length - 1] - times[0], draws, humanAt };
}

// ---------------------------------------------------------------- statistics

/**
 * Ratio of two totals over races, with its 95% half-width: the spread of each race's own departure from the
 * ratio. Right for shares and averages whether a race holds one kart of a kind or three.
 */
function ratio(pairs: [num: number, den: number][]) {
  let num = 0;
  let den = 0;
  for (const [a, b] of pairs) ((num += a), (den += b));
  const mean = num / den;
  let ss = 0;
  for (const [a, b] of pairs) ss += (a - mean * b) ** 2;
  const n = pairs.length;
  return { mean, half: (1.96 * Math.sqrt((ss * n) / Math.max(1, n - 1))) / den, den };
}
const pct = (r: { mean: number; half: number }) => `${(r.mean * 100).toFixed(1)}% ±${(r.half * 100).toFixed(1)}`;
const num = (r: { mean: number; half: number }, d = 2) => `${r.mean.toFixed(d)} ±${r.half.toFixed(d)}`;

/** Of the karts a race holds that match `who`, the total of `value` and how many. */
const perKart = (rs: Result[], who: (k: KartRow) => boolean, value: (k: KartRow) => number) =>
  ratio(rs.map((r) => {
    const ks = r.karts.filter(who);
    return [ks.reduce((a, k) => a + value(k), 0), ks.length];
  }));
const win = (k: KartRow) => (k.place === 1 ? 1 : 0);

function table(title: string, head: string[], rows: string[][]) {
  console.log(`\n**${title}**\n`);
  console.log(`| ${head.join(' | ')} |`);
  console.log(`|${head.map(() => '---').join('|')}|`);
  for (const r of rows) console.log(`| ${r.join(' | ')} |`);
}

// ---------------------------------------------------------------- reports

function reportRaces(rs: Result[]) {
  const by = <K extends string | number>(key: (j: Job) => K) => [...new Set(rs.map((r) => key(r.job)))].map((v) => [v, rs.filter((r) => key(r.job) === v)] as const);
  const summary = (title: string, ids: (string | number)[], names: string[], is: (k: KartRow, id: string | number) => boolean) =>
    table(`${title}: even is 12.5% and 4.50 (${rs.length} races)`, ['', 'Wins', 'Average place', 'Starts', 'Hits taken', 'Walls', 'Falls', 'Drift boosts', 'Off-road s'],
      ids.map((id, i) => {
        const f = (k: KartRow) => is(k, id);
        const w = perKart(rs, f, win);
        const one = (v: (k: KartRow) => number, d = 1) => perKart(rs, f, v).mean.toFixed(d);
        return [names[i], pct(w), num(perKart(rs, f, (k) => k.place)), String(w.den), one((k) => k.hits), one((k) => k.walls), one((k) => k.falls, 2), one((k) => k.drifts), one((k) => k.rough)];
      }));
  summary('Bodies', BODIES.map((b) => b.id), BODIES.map((b) => b.name), (k, id) => k.body === id);
  const split = (label: string, groups: (readonly [string | number, Result[]])[]) =>
    groups.map(([v, g]) => [`${label}${v}`, String(g.length), ...BODIES.map((b) => pct(perKart(g, (k) => k.body === b.id, win)))]);
  table('Body wins by condition', ['', 'Races', ...BODIES.map((b) => b.name)], [
    ...split('drivers: ', by((j) => j.driver)), ...split('cc: ', by((j) => j.cc)), ...split('items: ', by((j) => j.items)), ...split('', by((j) => j.track)),
  ]);
  summary('Characters', CHARACTERS.map((c) => c.id), CHARACTERS.map((c) => c.name), (k, id) => k.character === id);
  summary('Grid slots', [0, 1, 2, 3, 4, 5, 6, 7], [1, 2, 3, 4, 5, 6, 7, 8].map(String), (k, id) => k.slot === id);

  table('Shape of a race', ['', 'Races', 'Lead changes', 'Hits per kart', 'First to second, s', 'First to last, s'],
    [['all', rs] as const, ...by((j) => j.driver), ...by((j) => j.items), ...by((j) => j.cc)].map(([v, g]) => [
      String(v), String(g.length), num(ratio(g.map((r) => [r.leadChanges, 1]))), num(perKart(g, () => true, (k) => k.hits)),
      num(ratio(g.filter((r) => r.margin >= 0).map((r) => [r.margin, 1]))), num(ratio(g.map((r) => [r.spread, 1])), 1),
    ]));

  const places = [1, 2, 3, 4, 5, 6, 7, 8];
  for (const [mode, g] of by((j) => j.items)) {
    table(`Chance of winning from each place, items ${mode} (${g.length} races)`, ['Place at the end of', ...places.map(String)],
      (['lap1', 'lap2'] as const).map((lap) => [lap === 'lap1' ? 'lap 1' : 'lap 2', ...places.map((p) => pct(perKart(g, (k) => k[lap] === p, win)))]));
    if (mode === 'off') continue;
    const n = places.map((p) => g.reduce((a, r) => a + r.draws.filter((d) => d[0] === p).length, 0));
    table(`Items drawn at each place, % (items ${mode}, ${n.reduce((a, b) => a + b, 0)} draws)`, ['', ...places.map(String)],
      ITEMS.map((it) => [it.name, ...places.map((p, i) => ((100 * g.reduce((a, r) => a + r.draws.filter((d) => d[0] === p && d[1] === it.id).length, 0)) / n[i]).toFixed(0))]));
  }
}

/** Every body does the same solo runs, so bodies are compared run by run and the interval is of the difference. */
function reportSolo(rs: Result[]) {
  const runs = new Map<string, Record<string, number>>();
  for (const r of rs) {
    const { track, cc, driver, character, seed } = r.job;
    const key = [driver, track, cc, character, seed].join();
    runs.set(key, { ...runs.get(key), [r.job.body!]: r.karts[0].time });
  }
  const rows: string[][] = [];
  for (const driver of new Set(rs.map((r) => r.job.driver))) {
    for (const where of ['all', ...new Set(rs.map((r) => r.job.track)), ...new Set(rs.map((r) => String(r.job.cc)))]) {
      const set = [...runs].filter(([key, t]) => {
        const [d, track, cc] = key.split(',');
        return d === driver && (where === 'all' || where === track || where === cc) && BODIES.every((b) => Number.isFinite(t[b.id]));
      }).map(([, t]) => t);
      const mean = (t: Record<string, number>) => BODIES.reduce((a, b) => a + t[b.id], 0) / BODIES.length;
      rows.push([driver, where, String(set.length), ratio(set.map((t) => [mean(t), 1])).mean.toFixed(1),
        ...BODIES.map((b) => num(ratio(set.map((t) => [t[b.id] - mean(t), 1]))))]);
    }
  }
  table('Solo pace, no items: seconds over three laps against the average of the three bodies', ['Driver', 'Where', 'Runs each', 'Average time', ...BODIES.map((b) => b.name)], rows);
}

function reportComeback(rs: Result[]) {
  const names: Record<Trouble, string> = {
    none: 'nothing goes wrong', mistake1: 'falls and stops, lap 1', mistake3: 'falls and stops, lap 3', slow3: '3% slower all race', slow6: '6% slower all race',
  };
  const rows: string[][] = [];
  for (const driver of new Set(rs.map((r) => r.job.driver))) {
    for (const trouble of Object.keys(names) as Trouble[]) {
      const g = rs.filter((r) => r.job.driver === driver && r.job.trouble === trouble);
      const them = (r: Result) => r.karts[r.humanAt];
      const of = (v: (k: KartRow) => number) => ratio(g.map((r) => [v(them(r)), 1]));
      rows.push([driver, names[trouble], String(g.length), num(of((k) => k.place)), pct(of(win)), pct(of((k) => (k.place <= 3 ? 1 : 0))), num(of((k) => k.gap1), 1), num(of((k) => k.gap2), 1),
        num(ratio(g.map((r) => [them(r).time - Math.min(...r.karts.map((k) => (Number.isFinite(k.time) ? k.time : Infinity))), 1]).filter(([t]) => Number.isFinite(t)) as [number, number][]), 1)]);
    }
  }
  table('Comebacks: one sloppy human against seven rivals', ['Rivals', 'The human', 'Races', 'Average place', 'Wins', 'Top 3', 'Behind after lap 1, s', 'after lap 2, s', 'at the flag, s'], rows);
}

// ---------------------------------------------------------------- main

function overrides(sets: string[]) {
  for (const s of sets) {
    const m = /^(\w+)\.(\w+)=(-?[\d.]+)$/.exec(s);
    const stats = m && ((BODIES.find((b) => b.id === m[1])?.mod ?? CHARACTERS.find((c) => c.id === m[1])?.stats) as Record<string, number> | undefined);
    if (!m || !stats || !(m[2] in stats)) throw new Error(`--set wants something like racer.speed=0.5, not "${s}"`);
    stats[m[2]] = Number(m[3]);
  }
}

async function main() {
  const { values: o } = parseArgs({
    options: {
      races: { type: 'string', default: '4' },
      drivers: { type: 'string', default: 'hard,normal,sloppy' },
      tracks: { type: 'string', default: TRACKS.map((t) => t.id).join() },
      cc: { type: 'string', default: '50,100,150' },
      items: { type: 'string', default: 'normal,frantic,off' },
      sections: { type: 'string', default: 'races,solo,comeback' },
      seed: { type: 'string', default: '1' },
      workers: { type: 'string', default: String(Math.max(1, availableParallelism() - 4)) },
      set: { type: 'string', multiple: true, default: [] },
    },
  });
  overrides(o.set);
  const drivers = o.drivers.split(',') as Driver[];
  if (!drivers.every((d) => DRIVERS.includes(d))) throw new Error(`--drivers: any of ${DRIVERS.join()}`);
  const tracks = o.tracks.split(',');
  const ccs = o.cc.split(',').map(Number) as CC[];
  const modes = o.items.split(',') as ItemMode[];
  const sections = o.sections.split(',');
  const races = Number(o.races);
  let seed = Number(o.seed) * 1_000_000;
  const jobs: Job[] = [];
  for (const track of tracks) {
    for (const cc of ccs) {
      for (const driver of drivers) {
        if (sections.includes('races')) for (const items of modes) for (let i = 0; i < races; i++) jobs.push({ kind: 'race', track, cc, items, driver, seed: seed++ });
        if (sections.includes('solo')) {
          for (const { id: character } of CHARACTERS) {
            for (let i = 0; i < Math.ceil(races / 8); i++) {
              // The three bodies share a seed, so luck is the same for each.
              for (const { id: body } of BODIES) jobs.push({ kind: 'solo', track, cc, items: 'off', driver, seed, character, body });
              seed++;
            }
          }
        }
      }
      if (sections.includes('comeback')) {
        for (const driver of drivers) {
          for (let i = 0; i < Math.ceil(races / 2); i++) {
            for (const trouble of ['none', 'mistake1', 'mistake3', 'slow3', 'slow6'] as const) jobs.push({ kind: 'comeback', track, cc, items: modes[0], driver, seed, trouble });
            seed++;
          }
        }
      }
    }
  }

  const t0 = performance.now();
  const results: Result[] = new Array(jobs.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(Number(o.workers), jobs.length) }, () => new Promise<void>((done, fail) => {
    const w = new Worker(new URL(import.meta.url), { workerData: o.set });
    let at = -1;
    const feed = () => {
      if (next >= jobs.length) return void w.terminate().then(() => done());
      at = next++;
      w.postMessage(jobs[at]);
    };
    w.on('message', (r: Result) => ((results[at] = r), feed()));
    w.on('error', fail);
    feed();
  })));
  console.log(`${jobs.length} races in ${((performance.now() - t0) / 1000).toFixed(0)} s. seed ${o.seed}, ${races} a cell, drivers ${o.drivers}, cc ${o.cc}, items ${o.items}${o.set.length ? `, set ${o.set.join(' ')}` : ''}`);
  const of = (kind: Job['kind']) => results.filter((r) => r.job.kind === kind);
  if (of('race').length) reportRaces(of('race'));
  if (of('solo').length) reportSolo(of('solo'));
  if (of('comeback').length) reportComeback(of('comeback'));
}

if (isMainThread) await main();
else {
  overrides(workerData as string[]);
  parentPort!.on('message', (job: Job) => parentPort!.postMessage(run(job)));
}
