/**
 * Runs the real Director and the real race without a browser: a fake link that records what the TV sends, a stub
 * view and HUD, and a clock the test moves. Used by the director's tests only.
 */
import {
  CHARACTERS, DEFAULT_SETTINGS, type CommandWhen, type GameStatus, type GiantMove, type Hud as PhoneHud, type MenuCommand, type PlayerInfo, type RaceReport, type RelayedInput,
  type RoomSettings, type RoomView,
} from '@raceoff/shared';
import type { GameView } from '../game3d/view';
import type { TvLink } from '../lib/net';
import { Director } from './director';
import type { Hud } from './hud';

const anything = () => new Proxy({ viewports: [] as unknown[], lost: false } as Record<string, unknown>, { get: (t, k) => (k in t ? t[k as string] : () => {}) });

export function player(id: string, slot: number, patch: Partial<PlayerInfo> = {}): PlayerInfo {
  return { id, name: id.toUpperCase(), slot, character: CHARACTERS[slot].id, body: 'racer', ready: true, connected: true, local: false, ...patch };
}

export function stage(settings: Partial<RoomSettings> = {}) {
  let clock = 1000;
  let frame: ((now: number) => void) | null = null;
  const listeners = { addEventListener() {}, removeEventListener() {} };
  Object.assign(globalThis, {
    window: listeners,
    requestAnimationFrame: (fn: (now: number) => void) => ((frame = fn), 1),
    cancelAnimationFrame: () => (frame = null),
  });
  performance.now = () => clock;

  const sent = { status: [] as GameStatus[], huds: {} as Record<string, PhoneHud>, reports: [] as RaceReport[], haptics: [] as string[] };
  const link = {
    onInput: (_: RelayedInput) => {},
    onCommand: (_: { pid: string; cmd: MenuCommand; when?: CommandWhen }) => {},
    onGiant: (_: GiantMove & { pid: string }) => {},
    onPing: (_: { pid: string; rtt: number | null }) => {},
    onConnect: () => {},
    status: (s: GameStatus) => sent.status.push(s),
    huds: (h: Record<string, PhoneHud>) => Object.assign(sent.huds, h),
    haptic: (pid: string, kind: string) => sent.haptics.push(`${pid}:${kind}`),
    report: (r: RaceReport) => (sent.reports.push(r), Promise.resolve([])),
  };
  const away = new Map<number, string | null>();
  const hud = anything();
  hud.setAway = (kart: number, text: string | null) => away.set(kart, text);

  const director = new Director(link as unknown as TvLink, anything() as unknown as GameView, hud as unknown as Hud);
  let room: RoomView = { code: 'BCDF', players: [], settings: { ...DEFAULT_SETTINGS, mode: 'race', track: 'breakfast', laps: 1, giants: false, ...settings }, vip: null, tvConnected: true };
  const setRoom = (players: PlayerInfo[]) => {
    room = { ...room, players, vip: players[0]?.id ?? null };
    director.setRoom(room);
  };
  /** Phones that send their input on every beat, and what they send. */
  const phones = new Map<string, Omit<RelayedInput, 'pid'>>();
  let beat = 0;
  /** Run the show for some seconds, or until something is true. Returns the seconds it took. */
  const run = (seconds: number, until: () => boolean = () => false) => {
    const start = clock;
    while (clock - start < seconds * 1000 && !until()) {
      clock += 1000 / 60;
      if (++beat % 6 === 0) for (const [pid, input] of phones) link.onInput({ ...input, pid });
      frame?.(clock);
    }
    return (clock - start) / 1000;
  };
  /** The clock moves on without a picture being drawn: a TV that is stuck. */
  const freeze = (seconds: number) => void (clock += seconds * 1000);
  director.begin();
  return {
    director, link, sent, phones, away, setRoom, run, freeze,
    get room() {
      return room;
    },
    get phase() {
      return director.getState().phase;
    },
    kart: (pid: string) => director.currentRace!.karts.find((k) => k.id === pid)!,
    /** From the lobby to the first moments of the race. */
    start() {
      director.command('start');
      run(6, () => director.getState().phase === 'race');
    },
  };
}
