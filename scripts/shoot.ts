/**
 * A picture of the real game on the real graphics card, and what it costs to draw.
 *
 *   npm run shoot -- --track garage --humans 4 --at 12 --out shots/garage.png
 *
 * See "Pictures and measurements" in the README, or --help.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, devices, type Page } from '@playwright/test';
import { TRACKS } from '@raceoff/shared';
import type { Socket } from 'socket.io-client';
import { browser as launch, joinBySocket, runAhead, startServer, tvStorage } from './harness';
import { readTv } from './tvText';

declare global {
  interface Window {
    reseed: () => void;
  }
}

const HELP = `npm run shoot -- [options]

  --mode      race | lobby | intro | results | standings | podium   (race)
  --track     ${TRACKS.map((t) => t.id).join(' | ')}   (breakfast)
  --humans    1 to 4, driven by the computer   (1)
  --camera    split | shared   (split)
  --at        seconds into the mode; for a race, since GO   (10; intro 2.5, others 3)
  --size      1920x1080
  --out       the picture; the numbers go beside it as .json   (shots/<mode>-<track>.png)
  --phone     take the first player's phone instead of the TV (--size 390x844 holds it upright)
  --measure   seconds of running to time, 0 for none   (5; a phone's page is not timed)
  --throttle  also time it with the processor this many times slower, e.g. 4
  --quality   high | low   (high)
  --pr        pixels drawn per screen pixel   (the game's own choice)
  --seed      same number, same race   (1)
  --url       use a server that is already running, e.g. http://localhost:5174 for npm run dev`;

const { values: o } = parseArgs({
  options: {
    mode: { type: 'string', default: 'race' }, track: { type: 'string', default: 'breakfast' }, humans: { type: 'string', default: '1' },
    camera: { type: 'string', default: 'split' }, at: { type: 'string' }, size: { type: 'string' }, out: { type: 'string' },
    phone: { type: 'boolean', default: false }, measure: { type: 'string', default: '5' }, throttle: { type: 'string' },
    quality: { type: 'string', default: 'high' }, pr: { type: 'string' }, seed: { type: 'string', default: '1' }, url: { type: 'string' },
    help: { type: 'boolean', default: false },
  },
});
const fail = (why: string): never => {
  console.error(`${why}\n\n${HELP}`);
  process.exit(1);
};
const oneOf = (name: string, value: string, all: readonly string[]) => (all.includes(value) ? value : fail(`--${name} ${value}: one of ${all.join(', ')}`));
const number = (name: string, value: string, min: number, max: number) => {
  const n = Number(value);
  return value.trim() !== '' && n >= min && n <= max ? n : fail(`--${name} ${value}: a number from ${min} to ${max}`);
};
if (o.help) {
  console.log(HELP);
  process.exit(0);
}
const mode = oneOf('mode', o.mode, ['race', 'lobby', 'intro', 'results', 'standings', 'podium']);
const track = oneOf('track', o.track, TRACKS.map((t) => t.id));
const camera = oneOf('camera', o.camera, ['split', 'shared']);
const quality = oneOf('quality', o.quality, ['high', 'low']);
const humans = number('humans', o.humans, 1, 4);
// The intro lasts 4.4 seconds.
const at = number('at', o.at ?? (mode === 'race' ? '10' : mode === 'intro' ? '2.5' : '3'), 0, mode === 'intro' ? 4 : 600);
const measure = o.phone ? 0 : number('measure', o.measure, 0, 120);
const throttle = o.throttle === undefined ? null : number('throttle', o.throttle, 1, 20);
const pr = o.pr === undefined ? null : number('pr', o.pr, 0.1, 3);
const seed = number('seed', o.seed, 0, 2 ** 32 - 1);
const [width, height] = /^\d+x\d+$/.test(o.size ?? '1920x1080') ? (o.size ?? '1920x1080').split('x').map(Number) : fail(`--size ${o.size}: like 1920x1080`);
const out = resolve(o.out ?? `shots/${mode}-${track}${o.phone ? '-phone' : ''}.png`);
if (!/\.png$/i.test(out)) fail(`--out ${o.out}: a .png file`);

/** Frame times over `seconds` of normal running: between frames, and the processor's share of each. */
async function time(tv: Page, seconds: number) {
  const clock = () => {
    const all = cpus().map((c) => c.times);
    return { idle: all.reduce((n, t) => n + t.idle, 0), total: all.reduce((n, t) => n + t.user + t.nice + t.sys + t.idle + t.irq, 0) };
  };
  const before = clock();
  const timing = await tv.evaluate(async (ms) => {
    const { director } = window.raceoff;
    const gaps: number[] = [];
    const work: number[] = [];
    let phase = director.getState().phase;
    await new Promise<void>((done) => {
      const started = performance.now();
      let last = 0;
      const frame = director.frame;
      director.frame = (now: number) => {
        const t = performance.now();
        frame.call(director, now);
        // The first half second is settling: the picture was just taken, or the processor just slowed.
        if (last && t - started > 500) {
          gaps.push(t - last);
          work.push(performance.now() - t);
        }
        last = t;
        if (t - started < ms + 500) return;
        delete director.frame;
        done();
      };
    });
    const summary = (list: number[]) => {
      const s = list.toSorted((a, b) => a - b);
      const p = (f: number) => +s[Math.min(s.length - 1, Math.floor(s.length * f))].toFixed(2);
      return { median: p(0.5), p95: p(0.95), p99: p(0.99), max: p(1) };
    };
    const after = director.getState().phase;
    if (after !== phase) phase = `${phase} to ${after}`;
    return { frames: gaps.length, fps: +((gaps.length / gaps.reduce((a, b) => a + b, 0)) * 1000).toFixed(1), frameMs: summary(gaps), cpuMs: summary(work), phase };
  }, seconds * 1000);
  const now = clock();
  return { ...timing, machineBusyPercent: Math.round((1 - (now.idle - before.idle) / (now.total - before.total)) * 100) };
}

const started = performance.now();
const server = o.url ? null : await startServer();
const url = (o.url ?? server!.url).replace(/\/+$/, '');
const sockets: Socket[] = [];
// Uncapped, so the numbers show what a frame costs rather than the monitor's pace.
const chrome = await chromium.launch({ ...launch, args: [...launch.args!, '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
try {
  const problems: string[] = [];
  const watch = (page: Page) => {
    page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
    page.on('pageerror', (e) => problems.push(String(e)));
    return page;
  };
  const tv = watch(await chrome.newPage({ viewport: o.phone ? { width: 1280, height: 720 } : { width, height } }));
  await tv.addInitScript(tvStorage, `quality=${quality}${pr ? `&pr=${pr}` : ''}`);
  // tsx wraps the functions sent to the page in a helper of its own, which the page does not have.
  await tv.addInitScript('globalThis.__name = (f) => f');
  await tv.goto(`${url}/tv`);
  await tv.waitForFunction(() => window.raceoff?.link.getSnapshot().room);
  const code = tv.url().slice(-4);
  // The sound and full screen buttons, which hide by themselves on a TV in use.
  await tv.addStyleTag({ content: '.tv__corner { display: none !important }' });

  let phone: Page | null = null;
  if (o.phone) {
    phone = watch(await chrome.newPage({ ...devices['Pixel 7 landscape'], viewport: o.size ? { width, height } : { width: 844, height: 390 } }));
    await phone.goto(`${url}/join/${code}`);
    await phone.getByPlaceholder('Your name').fill('Ann');
    await phone.getByRole('button', { name: 'Join race' }).click();
    await phone.getByRole('button', { name: 'Ready', exact: true }).waitFor();
  }
  for (const name of ['Ann', 'Bob', 'Cat', 'Dan'].slice(phone ? 1 : 0, humans)) sockets.push(await joinBySocket(url, code, name));
  await tv.evaluate((s) => window.raceoff.link.settings(s), { mode: 'race', track, camera, laps: 3 });
  await tv.waitForFunction(
    ([t, c, n]) => {
      const { room } = window.raceoff.link.getSnapshot();
      return room.settings.track === t && room.settings.camera === c && room.players.length === n && room.players.every((p: { connected: boolean }) => p.connected);
    },
    [track, camera, humans] as const,
  );

  if (mode !== 'lobby') {
    if (phone) await phone.getByRole('button', { name: 'Ready', exact: true }).click();
    for (const s of sockets) s.emit('p:ready', true);
    await tv.waitForFunction(() => window.raceoff.link.getSnapshot().room.players.every((p: { ready: boolean }) => p.ready));
  }
  await tv.evaluate(
    ({ seed, lobby }) => {
      const { director, view } = window.raceoff;
      // The race's own seed, the grid, the computers' karts and every spark come from Math.random: make them repeatable.
      window.reseed = () => {
        let a = seed;
        Math.random = () => {
          a = (a + 0x6d2b79f5) | 0;
          let t = Math.imul(a ^ (a >>> 15), 1 | a);
          t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
          return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
        view.time = 0;
      };
      window.reseed();
      director.autopilot = true;
      if (lobby) director.startAttract();
      else if (director.getState().phase === 'lobby') director.command('start');
    },
    { seed, lobby: mode === 'lobby' },
  );
  // From here the game only moves when it is run ahead, so the same options give the same picture.
  await tv.evaluate(async (want) => {
    const { director } = window.raceoff;
    while (director.getState().phase !== want) await new Promise(requestAnimationFrame);
    director.frame = () => {};
  }, mode === 'lobby' ? 'lobby' : 'intro');

  // Up to the moment without drawing, then the last of it drawn, so the cameras and particles are where they belong.
  if (mode === 'race') await runAhead(tv, { raceTime: at - 3 });
  else if (mode !== 'lobby' && mode !== 'intro') {
    if ((await runAhead(tv, { phase: 'results' })) !== 'results') throw new Error('The race did not finish.');
    // A single race has no standings or podium of its own: show the cup's, on this track.
    if (mode !== 'results') {
      await tv.evaluate((m) => {
        const { director } = window.raceoff;
        if (m === 'podium') director.toPodium();
        else director.set({ phase: 'standings', standings: director.standings(), autoIn: null });
      }, mode);
    }
  }
  await tv.evaluate(() => window.reseed());
  await runAhead(tv, mode === 'race' ? { raceTime: at, draw: true } : { seconds: at, draw: true });
  const phase = await tv.evaluate(() => window.raceoff.director.getState().phase);
  if (phase !== mode) throw new Error(`Wanted the ${mode} but the game is in ${phase}: try a smaller --at.`);
  // The page's own animations (cards sliding in, the podium's title) run on to their end.
  await tv.waitForTimeout(mode === 'race' || mode === 'intro' ? 100 : 1500);

  mkdirSync(dirname(out), { recursive: true });
  await (phone ?? tv).screenshot({ path: out });
  const tvText = await readTv(tv);
  const diag = await tv.evaluate(() => {
    const gl = window.raceoff.view.renderer.getContext() as WebGL2RenderingContext;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return { renderer: String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)), ...window.__RACEOFF_DIAG__() };
  });
  // The diagnostics' own frame times are of the run ahead above, not of real running.
  const { renderer, calls, triangles, textures, programs, geometries, buffer, pixelRatio, msaa, dof, viewports } = diag;
  const report: Record<string, unknown> = {
    options: { mode, track, humans, camera, at, size: `${width}x${height}`, quality, pr, seed, phone: o.phone },
    renderer, calls, triangles, textures, programs, geometries, buffer, pixelRatio, msaa, dof, viewports, tvText,
  };
  await tv.evaluate(() => {
    const { director } = window.raceoff;
    delete director.frame;
    director.last = performance.now();
  });
  if (measure) {
    report.timing = await time(tv, measure);
    if (throttle) {
      const cdp = await tv.context().newCDPSession(tv);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
      report.throttled = { cpuSlowdown: throttle, ...(await time(tv, measure)) };
    }
  }
  if (problems.length) report.errors = problems;
  const json = out.replace(/\.png$/i, '.json');
  writeFileSync(json, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
  if (/swiftshader|basic render|llvmpipe/i.test(renderer)) console.warn('\nDrawn in software, not on a graphics card: the times mean nothing.');
  console.log(`\n${out}\n${json}\n${((performance.now() - started) / 1000).toFixed(1)} s`);
} finally {
  for (const s of sockets) s.close();
  await chrome.close();
  await server?.stop();
}
