/** Keeps the chase camera out of the track's walls: they are low enough to look over, so it rises rather than comes in. */
import { colliderDistance, type Collider } from '@raceoff/game';

/** The tallest wall pieces (toy blocks) and how far the thickest (tyres) reach past the wall the physics knows. */
const TOP = 3;
const REACH = 1.2;
/** Room for the lens above a wall it is over, and the highest it goes over the road to see past one. */
const LENS = 0.5;
const MOST = 6;
const STEPS = 12;

/**
 * How high the camera at (x1, z1) must be to see the kart at (x0, z0) over any wall in `near` between them, or 0
 * when none is. `y` is the road's height at the kart. A wall the kart is rubbing along does not count.
 */
export function overWalls(near: readonly Collider[], x0: number, z0: number, x1: number, z1: number, y: number) {
  let need = 0;
  for (const c of near) {
    if (c.t !== 'seg') continue;
    const reach = Math.min(REACH, colliderDistance(c, x0, z0) - 0.3);
    for (let i = 1; i <= STEPS; i++) {
      const t = i / STEPS;
      if (colliderDistance(c, x0 + (x1 - x0) * t, z0 + (z1 - z0) * t) >= reach) continue;
      // The line from the driver, a metre up, over the wall's top and on to the lens.
      need = Math.max(need, y + Math.min(MOST, Math.max(TOP + LENS, 1 + (TOP - 1) / t)));
      break;
    }
  }
  return need;
}

/** Whether a thing `r` round at (x, z) hides the kart at (x0, z0) from the lens at (x1, z1), or is right on top of the kart: not while it is still ahead. */
export function stoodInFront(x0: number, z0: number, x1: number, z1: number, x: number, z: number, r: number) {
  const dx = x0 - x1;
  const dz = z0 - z1;
  const len = Math.hypot(dx, dz) || 1;
  const along = ((x - x1) * dx + (z - z1) * dz) / len;
  const across = Math.abs((x - x1) * dz - (z - z1) * dx) / len;
  return along > -r && along < len + r * 0.4 && across < r;
}
