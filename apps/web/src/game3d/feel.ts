/**
 * How the chase camera answers speed: the pull back, the widening lens and the blur at the edges. In `calm` (the
 * viewer asked for reduced motion) the lens and the distance hold still, and shake, roll and dips are left out.
 */
import { clamp } from '@raceoff/game';

/** `sp` is speed as a share of top speed. */
export function chaseFeel(sp: number, boost: boolean, rocket: boolean, calm: boolean) {
  if (calm) return { dist: 6.8, fov: 66, blur: 0, sway: 0 };
  return {
    // Faster pulls the camera back a touch; a boost pulls it further, so the kart surges away from it.
    dist: 5.7 + sp * 1.1 + (boost ? 1 : 0) + (rocket ? 0.8 : 0),
    // Field of view widens with speed, and kicks out on a boost then settles: the rush of speed.
    fov: 62 + sp * 6 + (boost ? 8 : 0) + (rocket ? 5 : 0),
    blur: rocket ? 1 : boost ? 0.6 : clamp((sp - 1) * 2, 0, 0.4),
    /** Share of the shake, roll and dips let through. */
    sway: 1,
  };
}
