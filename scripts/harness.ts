/**
 * What the browser tests, the screenshot tool and the load test share: a throwaway server, a browser that draws on
 * the real graphics card, players without a phone, and running a race ahead of the clock.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { LaunchOptions, Page } from '@playwright/test';
import { io, type Socket } from 'socket.io-client';

declare global {
  interface Window {
    /** The TV's development handle (localStorage raceoff:test). It reaches private parts, so it is not typed. */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    raceoff: any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    __RACEOFF_DIAG__: () => any;
  }
}

const root = fileURLToPath(new URL('..', import.meta.url));

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer().once('error', reject);
    s.listen(0, () => {
      const { port } = s.address() as AddressInfo;
      s.close(() => resolve(port));
    });
  });
}

/** The built server on a free port, with a data folder of its own that goes when it stops. */
export async function startServer() {
  if (!existsSync(join(root, 'apps/server/dist/index.js')) || !existsSync(join(root, 'apps/web/dist/index.html'))) {
    throw new Error('Nothing built yet: run `npm run build` first.');
  }
  const dataDir = await mkdtemp(join(tmpdir(), 'raceoff-'));
  // The pages are served from a copy: a rebuild cannot pull them from under a run, and the server cannot serve its
  // page from below a dotted folder, where agents' worktrees are (.claude/worktrees).
  const web = join(dataDir, 'web');
  await cp(join(root, 'apps/web/dist'), web, { recursive: true });
  const port = await freePort();
  const child = spawn(process.execPath, ['apps/server/dist/index.js'], {
    cwd: root,
    env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, WEB_DIR: web, LOG_LEVEL: 'warn' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (d) => (output += d));
  child.stderr.on('data', (d) => (output += d));
  const exited = new Promise<void>((r) => child.once('exit', () => r()));
  const stop = async () => {
    child.kill();
    await exited;
    await rm(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  };
  const url = `http://localhost:${port}`;
  for (let i = 0; ; i++) {
    if (await fetch(`${url}/api/health`).then((r) => r.ok, () => false)) break;
    if (child.exitCode !== null || i > 100) {
      await stop();
      throw new Error(`The server did not start:\n${output}`);
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  return { url, pid: child.pid!, stop };
}

/** CI has no graphics card and gets Playwright's own Chromium; E2E_SOFTWARE=1 draws the same way on your machine. */
export const software = !!process.env.CI || !!process.env.E2E_SOFTWARE;

export const browser: LaunchOptions = {
  channel: process.env.CI ? undefined : 'msedge',
  args: software
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
    : [...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []), '--ignore-gpu-blocklist'],
};

/** For a TV page's `addInitScript`: expose window.raceoff and pin the picture quality. */
export function tvStorage(quality: string) {
  localStorage.setItem('raceoff:test', '1');
  localStorage.setItem('raceoff:quality', quality);
}

/** A seat in the room with no phone page behind it, only its connection. */
export async function joinBySocket(url: string, code: string, name: string): Promise<Socket> {
  const res = await fetch(`${url}/api/rooms/${code}/join`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }),
  });
  const body = (await res.json()) as { token: string; error?: string };
  if (!res.ok) throw new Error(`${name} could not join: ${body.error}`);
  const socket = io(url, { transports: ['websocket'], forceNew: true, auth: { role: 'player', code, token: body.token } });
  await new Promise<void>((resolve, reject) => socket.once('connect', resolve).once('connect_error', reject));
  return socket;
}

export interface Ahead {
  /** Stop on reaching this phase. */
  phase?: string;
  /** Stop when the race clock (0 at GO) reaches this. */
  raceTime?: number;
  /** Stop after this much game time in any case. */
  seconds?: number;
  /** Draw every frame, at 60 a second, so cameras and particles settle; without it nothing is drawn, for speed. */
  draw?: boolean;
}

/** Run the TV's game ahead of the clock, inside one browser task. Resolves to the phase it stopped in. */
export const runAhead = (tv: Page, until: Ahead): Promise<string> =>
  tv.evaluate(({ phase, raceTime, seconds = 900, draw }) => {
    const { director, view, link, hud } = window.raceoff;
    const { huds, haptic } = link;
    const { render } = view;
    // The class's own, so a director whose loop has been stopped (director.frame replaced) can still be run ahead.
    const { frame } = Object.getPrototypeOf(director);
    const step = draw ? 1000 / 60 : 100;
    const there = () => director.getState().phase === phase || (raceTime !== undefined && director.getState().phase === 'race' && director.currentRace.time >= raceTime);
    if (!draw) {
      view.render = () => {};
      // Minutes of dashboards in one go would use up the TV's message budget, and the server would drop the result.
      link.huds = link.haptic = () => {};
      // Banners go by the real clock: "GO!" would still be up long after.
      hud.count = hud.banner = hud.feed = () => {};
    }
    try {
      for (let t = 0; t < seconds * 1000 && !there(); t += step) frame.call(director, director.last + step);
    } finally {
      view.render = render;
      if (!draw) for (const name of ['count', 'banner', 'feed']) delete hud[name];
      Object.assign(link, { huds, haptic });
      director.last = performance.now();
    }
    return director.getState().phase;
  }, until);
