/**
 * PROTOTYPE: Last Crumb, a one-screen mode for up to eight karts. A round table crumbles from the edge inwards
 * and the last kart still on it wins. One fixed camera sees the whole table, so nobody can fall out of the picture.
 *
 * It drives with the race's own kart physics (stepKart) and keeps everything else here, so the race knows nothing
 * of it. Not part of the main game yet: see docs/ARENA.md.
 */
import { KART_RADIUS, NO_INPUT, STEP, stepKart, Kart, type KartInput, type StepEvents } from './kart';
import { clamp, headingOf, rng, TAU, wrapAngle, type Rng } from './math';
import { Grid, type Track } from './track/build';
import { SURF } from './track/types';

export const ARENA = {
  /** The whole table, and how much drops off at a time. */
  radius: 30,
  ring: 4.5,
  countdown: 3,
  /** Seconds of play before the first ring goes, between rings, and how long each one shakes first. */
  first: 12,
  every: 8,
  warn: 2.5,
  /** The middle never drops. With several karts still on it at this time, the one nearest its centre wins. */
  middle: 7,
  limit: 60,
  /** Share of 100% engine speed: the table is only two seconds across at race speed. */
  pace: 0.6,
  /** Set shove of a bump on top of the speed the karts met with, and how much of that speed comes back. */
  push: 9,
  elastic: 0.7,
};

/** Fallen this far below the table: out. */
const OUT_Y = -3;
const VOID_Y = -60;

export interface ArenaRacer {
  character: string;
  body: string;
  cpu: boolean;
}

export type ArenaEvent = { t: 'go' } | { t: 'warn' } | { t: 'drop' } | { t: 'bump'; a: number; b: number; strength: number } | { t: 'out'; kart: number } | { t: 'over' };

export class Arena {
  readonly karts: Kart[];
  /** Karts out, first out first; karts that fell in the same step share a place. */
  readonly out: number[][] = [];
  readonly events: ArenaEvent[] = [];
  phase: 'countdown' | 'play' | 'over' = 'countdown';
  /** Seconds of play. */
  time = 0;
  countdown = ARENA.countdown;
  radius = ARENA.radius;
  /** Smaller than `radius` while the outer ring shakes: what will be left when it drops. */
  nextRadius = ARENA.radius;
  private dropAt = ARENA.first;
  private readonly grid = new Grid(-ARENA.radius - 6, -ARENA.radius - 6, ARENA.radius + 6, ARENA.radius + 6);
  private readonly ground: Track;
  private readonly random: Rng;
  /** Each computer's nerve: how close to the edge it dares go. */
  private readonly nerve: number[];

  constructor(o: { racers: ArenaRacer[]; seed: number }) {
    this.random = rng(o.seed);
    this.cut();
    // The part of a track that stepKart reads: the ground, no walls, and how deep the drop is.
    this.ground = { grid: this.grid, voidY: VOID_Y, def: { floorY: 0 }, query: (_x: number, _z: number, _r: number, list: unknown[]) => ((list.length = 0), list) } as unknown as Track;
    const turn = this.random() * TAU;
    this.karts = o.racers.map((r, i) => {
      const k = new Kart(i, `arena${i}`, r.character, r.body, r.cpu, ARENA.pace);
      const a = turn + (i / o.racers.length) * TAU;
      // In a ring, facing the middle.
      k.place3(Math.sin(a) * ARENA.radius * 0.66, 0, Math.cos(a) * ARENA.radius * 0.66, wrapAngle(a + Math.PI));
      return k;
    });
    this.nerve = o.racers.map(() => 1 + this.random() * 2.5);
  }

  get alive(): number[] {
    const gone = new Set(this.out.flat());
    return this.karts.filter((k) => !gone.has(k.index)).map((k) => k.index);
  }

  /** 1 for the winner. While a kart is still in, the best place it is sure of is unknown: 1. */
  placeOf(kart: number): number {
    const at = this.out.findIndex((group) => group.includes(kart));
    return at < 0 ? 1 : 1 + (this.karts.length - this.out.slice(0, at + 1).flat().length);
  }

  setInput(kart: number, input: KartInput) {
    this.karts[kart].input = input;
  }

  step() {
    this.events.length = 0;
    if (this.phase === 'over') return;
    if (this.phase === 'countdown') {
      this.countdown -= STEP;
      if (this.countdown > 0) return;
      this.phase = 'play';
      this.events.push({ t: 'go' });
    }
    this.time += STEP;
    this.crumble();
    const alive = this.alive.map((i) => this.karts[i]);
    for (const k of alive) {
      if (k.cpu) k.input = this.drive(k, alive);
      stepKart(k, this.ground, STEP, QUIET, null);
    }
    this.collide(alive);
    const fallen = alive.filter((k) => k.y < OUT_Y);
    if (fallen.length) {
      this.out.push(fallen.map((k) => k.index));
      for (const k of fallen) this.events.push({ t: 'out', kart: k.index });
    }
    if (this.time >= ARENA.limit) {
      // Time: the furthest from the middle goes first.
      const left = this.alive.sort((a, b) => Math.hypot(this.karts[b].x, this.karts[b].z) - Math.hypot(this.karts[a].x, this.karts[a].z));
      for (const i of left.slice(0, -1)) this.out.push([i]);
    }
    if (this.alive.length <= 1) {
      this.phase = 'over';
      this.events.push({ t: 'over' });
    }
  }

  private crumble() {
    if (this.radius - ARENA.ring < ARENA.middle) return;
    if (this.nextRadius === this.radius && this.time >= this.dropAt - ARENA.warn) {
      this.nextRadius = this.radius - ARENA.ring;
      this.events.push({ t: 'warn' });
    }
    if (this.time >= this.dropAt) {
      this.radius = this.nextRadius;
      this.cut();
      this.events.push({ t: 'drop' });
      this.dropAt += ARENA.every;
    }
  }

  /** Solid table inside the radius, nothing outside it. */
  private cut() {
    const { grid } = this;
    for (let iz = 0; iz < grid.nz; iz++) {
      for (let ix = 0; ix < grid.nx; ix++) {
        const on = Math.hypot(grid.minX + (ix + 0.5) * grid.cell, grid.minZ + (iz + 0.5) * grid.cell) < this.radius;
        const i = iz * grid.nx + ix;
        grid.surf[i] = on ? SURF.road : SURF.void;
        grid.y[i] = on ? 0 : VOID_Y;
      }
    }
  }

  /** A bump hands over speed by weight. Unlike the race's, it is meant to send karts flying. */
  private collide(ks: Kart[]) {
    const R = KART_RADIUS * 1.9;
    for (const [i, a] of ks.entries()) {
      for (const b of ks.slice(i + 1)) {
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        if (d >= R || d < 1e-4 || Math.abs(a.y - b.y) > 2) continue;
        const nx = dx / d;
        const nz = dz / d;
        const ma = a.params.mass;
        const mb = b.params.mass;
        const shareA = mb / (ma + mb);
        const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
        const hit = closing > 1.2 && a.bumpCool === 0 && b.bumpCool === 0;
        const apart = Math.max(0, closing) * (hit ? 1 + ARENA.elastic : 1) + (hit ? ARENA.push : 0);
        for (const [k, share, sign] of [[a, shareA, -1], [b, 1 - shareA, 1]] as const) {
          k.x += sign * nx * (R - d) * share;
          k.z += sign * nz * (R - d) * share;
          k.vx += sign * nx * apart * share;
          k.vz += sign * nz * apart * share;
          if (hit) k.bumpCool = 0.35;
        }
        if (hit) this.events.push({ t: 'bump', a: a.index, b: b.index, strength: closing });
      }
    }
  }

  /** A simple computer: stay off the edge, otherwise charge whoever stands nearest to it. */
  private drive(k: Kart, alive: Kart[]): KartInput {
    const safe = this.nextRadius - this.nerve[k.index];
    const soonX = k.x + k.vx * 0.4;
    const soonZ = k.z + k.vz * 0.4;
    let tx = 0;
    let tz = 0;
    let charging = false;
    if (Math.hypot(soonX, soonZ) < safe) {
      let best = Infinity;
      for (const o of alive) {
        if (o === k) continue;
        const d = Math.hypot(o.x - k.x, o.z - k.z);
        const score = d - Math.hypot(o.x, o.z) * 0.8;
        if (score >= best) continue;
        best = score;
        const lead = Math.min(0.6, d / 25);
        tx = o.x + o.vx * lead;
        tz = o.z + o.vz * lead;
        charging = true;
      }
    }
    const want = wrapAngle(headingOf(tx - k.x, tz - k.z) - k.h);
    // Facing away from safety with the edge coming: brake while turning.
    const brake = !charging && Math.abs(want) > 1.2 && k.speed > 5;
    return { ...NO_INPUT, steer: clamp(-want * 2 + (this.random() - 0.5) * 0.3, -1, 1), gas: !brake, brake };
  }
}

const QUIET: StepEvents = { wall() {}, boost() {}, land() {}, drift() {}, fall() {} };

/**
 * Drive the way a stick is pushed, as seen from above, rather than left and right of the kart: with one camera for
 * everybody, a kart coming towards you would otherwise steer the wrong way round.
 */
export function steerToward(k: Kart, x: number, z: number, drift = false): KartInput {
  const push = Math.hypot(x, z);
  if (push < 0.25) return { ...NO_INPUT, brake: k.speed > 3 };
  const want = wrapAngle(headingOf(x, z) - k.h);
  // Pointed behind it: shed speed to come round tightly.
  const brake = Math.abs(want) > 2 && k.speed > 9;
  return { ...NO_INPUT, steer: clamp(-want * 1.8, -1, 1), gas: !brake, brake, drift };
}
