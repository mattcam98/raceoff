/**
 * The shared camera's sums, apart from three.js: where it stands so that everyone is in shot and clear of the
 * players' numbers in the corners, and where each player's name tag goes.
 *
 * Screen positions here run from -1 to 1, right and up, as in clip space.
 */

/** The part of the screen karts are kept in: an ellipse, so the four corners stay free for the HUD. Its half-axes. */
export const SAFE = { x: 0.94, y: 0.78 };
/** Radians the camera looks down. */
export const PITCH = 1.07;
const NEAREST = 42;
const FARTHEST = 300;

export interface Point {
  x: number;
  y: number;
  z: number;
}

/** `p` on the screen of a camera `dist` away from `look`. `tanV` and `tanH` are of half its field of view. */
export function onScreen(p: Point, look: Point, dist: number, tanV: number, tanH: number) {
  const [dx, dy, dz] = [p.x - look.x, p.y - look.y, p.z - look.z];
  const depth = Math.max(1, dist - dy * Math.sin(PITCH) - dz * Math.cos(PITCH));
  return { x: dx / (depth * tanH), y: (dy * Math.cos(PITCH) - dz * Math.sin(PITCH)) / (depth * tanV) };
}

/** How far out of the safe ellipse a screen position is: 1 on its edge, less inside. */
const reach = (s: { x: number; y: number }) => Math.hypot(s.x / SAFE.x, s.y / SAFE.y);

/** The closest camera that has every point inside the safe ellipse, and what it looks at. */
export function frame(points: Point[], tanV: number, tanH: number): { look: Point; dist: number } {
  const mid = (get: (p: Point) => number) => (Math.min(...points.map(get)) + Math.max(...points.map(get))) / 2;
  const look = { x: mid((p) => p.x), y: mid((p) => p.y), z: mid((p) => p.z) };
  let dist = NEAREST;
  // Things farther up the table look smaller, so the middle of the group is not the middle of its picture: move
  // over by what is left on each side, and close in again.
  for (let i = 0; i < 4; i++) {
    let near = NEAREST;
    let far = FARTHEST;
    for (let j = 0; j < 14; j++) {
      dist = (near + far) / 2;
      if (points.every((p) => reach(onScreen(p, look, dist, tanV, tanH)) <= 1)) far = dist;
      else near = dist;
    }
    dist = far;
    const at = points.map((p) => onScreen(p, look, dist, tanV, tanH));
    const [xs, ys] = [at.map((s) => s.x), at.map((s) => s.y)];
    look.x += ((Math.min(...xs) + Math.max(...xs)) / 2) * dist * tanH;
    look.z -= (((Math.min(...ys) + Math.max(...ys)) / 2) * dist * tanV) / Math.sin(PITCH);
  }
  return { look, dist };
}

/** A player's name tag: where it points, as shares of the screen from its top left. */
export interface Tag {
  kart: number;
  x: number;
  y: number;
  /** Null when the kart is in view, otherwise the way to it, in radians clockwise from the right. */
  away: number | null;
}

/** The tag of a kart at `s` on the screen. One out of the safe part (off the screen, or behind the HUD) gets an arrow at its edge. */
export function tagAt(kart: number, s: { x: number; y: number }): Tag {
  const r = reach(s);
  const out = r > 1.12;
  const k = out ? 1 / r : 1;
  return { kart, x: (s.x * k + 1) / 2, y: (1 - s.y * k) / 2, away: out ? Math.atan2(-s.y, s.x) : null };
}

export interface Box {
  /** Middle of the bottom edge. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Move boxes that overlap up (or down, with no room above `top`) until none do. The lowest on the screen keep their place. */
export function spread<T extends Box>(boxes: T[], top: number): T[] {
  const placed: T[] = [];
  for (const b of [...boxes].sort((p, q) => q.y - p.y)) {
    const hit = () => placed.find((o) => Math.abs(o.x - b.x) < (o.w + b.w) / 2 && b.y > o.y - o.h && b.y - b.h < o.y);
    const y = b.y;
    for (let o = hit(); o; o = hit()) b.y = o.y - o.h;
    if (b.y - b.h < top) {
      b.y = Math.max(y, top + b.h);
      for (let o = hit(); o; o = hit()) b.y = o.y + b.h + 0.01;
    }
    placed.push(b);
  }
  return placed;
}
