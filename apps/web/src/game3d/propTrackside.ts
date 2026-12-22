/**
 * What the toys put up round every track: arrow boards on the bends, bunting along the start straight, and a
 * crowd on cotton reels. None of it is solid, so it only stands where the grid says nobody races.
 */
import * as THREE from 'three';
import { rightX, rightZ, type Track } from '@raceoff/game';
import { at } from './kit';
import { openGround } from './propClutter';
import { crowd, kitPiece } from './propModels';

const KIT = 'kit_trackside';
const PAINTS = ['#f2452d', '#ffc02e', '#12a5a0', '#5bb8f0', '#58b84a', '#fff5e1', '#f58fb0'];
/** A bend tighter than this (1/radius) gets an arrow board. */
const BEND = 1 / 42;

export interface Place {
  x: number;
  z: number;
  /** Which way it faces: turned so its front looks along this heading. */
  yaw: number;
}

/** The nearest open ground beside the road at sample `i` on `side` (1 right, -1 left), between `from` and `to` past its edge. */
function beside(track: Track, open: (x: number, z: number) => boolean, i: number, side: number, from: number, to: number): { x: number; z: number } | null {
  const S = track.paths[0].samples;
  const s = S[((i % S.length) + S.length) % S.length];
  for (let d = from; d <= to; d += 1) {
    const x = s.x + rightX(s.h) * side * (s.w / 2 + d);
    const z = s.z + rightZ(s.h) * side * (s.w / 2 + d);
    if (open(x, z)) return { x, z };
  }
  return null;
}

/** Where the arrow boards go: on the outside of each tight bend, facing the karts coming into it. */
export function boardPlaces(track: Track): (Place & { right: boolean })[] {
  const S = track.paths[0].samples;
  const open = openGround(track, 1.6);
  const out: (Place & { right: boolean })[] = [];
  const n = S.length;
  const tight = (i: number) => Math.sign(S[(i + n) % n].k) * +(Math.abs(S[(i + n) % n].k) > BEND);
  for (let i = 0; i < n; i++) {
    const way = tight(i);
    if (!way || tight(i - 1) === way) continue;
    let j = i;
    while (j - i < n && tight(j) === way) j++;
    if (j - i < 8) continue;
    for (const f of j - i > 40 ? [0.3, 0.6] : [0.45]) {
      const k = Math.round(i + (j - i) * f);
      const p = beside(track, open, k, -way, 4, 18);
      // Seen on the way in, so it faces the way the road came from a little earlier.
      if (p && !out.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 14)) out.push({ ...p, yaw: S[(k - 8 + n) % n].h + Math.PI, right: way > 0 });
    }
  }
  return out;
}

/** Clumps of spectators: where each stands and which way it looks. The first of a clump has a reel to stand on. */
export function crowdPlaces(track: Track): (Place & { up: boolean })[] {
  const S = track.paths[0].samples;
  const open = openGround(track, 1.3);
  const out: (Place & { up: boolean })[] = [];
  let seed = 23;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const step = Math.max(1, Math.round(S.length / 18));
  for (let i = Math.round(step / 2); i < S.length; i += step) {
    const s = S[i];
    const side = r() < 0.5 ? 1 : -1;
    const p = beside(track, open, i, side, 5, 16) ?? beside(track, open, i, -side, 5, 16);
    if (!p) continue;
    const count = 3 + Math.floor(r() * 4);
    for (let k = 0; k < count; k++) {
      // Shoulder to shoulder along the road, in a loose double row.
      const along = (k - (count - 1) / 2) * 1.5 + (r() - 0.5) * 0.5;
      const x = p.x + Math.sin(s.h) * along + (r() - 0.5) * 1.6;
      const z = p.z + Math.cos(s.h) * along + (r() - 0.5) * 1.6;
      if (!open(x, z)) continue;
      out.push({ x, z, yaw: Math.atan2(s.x - x, s.z - z) + (r() - 0.5) * 0.5, up: k === 1 });
    }
  }
  return out;
}

/** Bunting between flag sticks, both sides of the start straight. */
function bunting(track: Track): THREE.Object3D[] {
  const S = track.paths[0].samples;
  const open = openGround(track, 1);
  const out: THREE.Object3D[] = [];
  const gap = 14;
  const step = track.paths[0].length / S.length;
  for (const side of [-1, 1]) {
    let last: { x: number; z: number } | null = null;
    for (let k = -4; k <= 4; k++) {
      const p = Math.abs(S[(Math.round((k * gap) / step) + S.length) % S.length].k) < 1 / 200 ? beside(track, open, Math.round((k * gap) / step), side, 5, 18) : null;
      if (p) {
        const flag = kitPiece(KIT, 'flag', PAINTS[(k + 4) % 5]);
        if (flag) out.push(at(flag, p.x, track.def.floorY, p.z, 0, k * 0.4, 0));
      }
      const len = p && last ? Math.hypot(p.x - last.x, p.z - last.z) : 0;
      if (p && last && len < gap * 1.3) {
        const string = kitPiece(KIT, 'bunting');
        if (string) {
          at(string, (p.x + last.x) / 2, track.def.floorY + 4.7, (p.z + last.z) / 2, 0, Math.atan2(-(p.z - last.z), p.x - last.x), 0);
          string.scale.x = len / gap;
          out.push(string);
        }
      }
      last = p;
    }
  }
  return out;
}

export function trackside(track: Track): THREE.Group {
  const g = new THREE.Group();
  const y = track.def.floorY;
  for (const b of boardPlaces(track)) {
    const o = kitPiece(KIT, b.right ? 'sign' : 'signl');
    if (o) g.add(at(o, b.x, y, b.z, 0, b.yaw, 0));
  }
  g.add(...bunting(track));
  const people: Parameters<typeof crowd>[2] = [];
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (const [i, p] of crowdPlaces(track).entries()) {
    const k = 0.9 + ((i * 7) % 5) * 0.08;
    people.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(p.x, y + (p.up ? 3 : 0), p.z), q.setFromAxisAngle(up, p.yaw), new THREE.Vector3(k, k, k)), tint: PAINTS[(i * 3) % PAINTS.length] });
    const reel = p.up && kitPiece(KIT, 'reel', PAINTS[(i * 5 + 1) % PAINTS.length]);
    if (reel) g.add(at(reel, p.x, y, p.z, 0, i, 0));
  }
  const fans = crowd(KIT, 'doll', people);
  if (fans) g.add(fans);
  return g;
}

/** The start gantry: straws planted in cotton reels, holding a painted board and a matchbox of lamps. Null until its kit loads. */
export function gantry(w: number): { obj: THREE.Group; lampY: number } | null {
  const board = kitPiece(KIT, 'board');
  const lights = kitPiece(KIT, 'lights');
  if (!board || !lights) return null;
  const g = new THREE.Group();
  const half = w / 2 + 2.5;
  for (const x of [-half, half]) g.add(at(kitPiece(KIT, 'post')!, x, 0, 0, 0, x, 0));
  board.scale.x = (half + 0.6) / 17.4;
  g.add(at(board, 0, 9.3, -0.65), at(lights, 0, 6.8, -0.2, 0, Math.PI, 0));
  // The lamps sit 1.3 up in their matchbox.
  return { obj: g, lampY: 8.1 };
}
