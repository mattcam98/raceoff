/**
 * What a kart throws off as it drives, and what race events look like.
 *
 *   drift      a sticker at each rear wheel and the same shape flying off it, one shape per charge: cotton wool,
 *              round sky beads, mustard bolts, plum stars, each bigger than the last; rubber on the road
 *   boost      card flames from the exhausts, as long as the boost has left, and brush strokes behind the wheels
 *   ground     crumbs and tufts of whatever the track is covered in, drops of milk or oil, blobs of syrup
 *   states     a painted bubble for the shield, a ring of stars and sprinkles for Sugar Rush, stars round the head
 *              of a driver who is spinning
 *   events     parcels torn open, hits, landings, wall scrapes, bumps, splashes, bubbles popping, respawns
 */
import * as THREE from 'three';
import { clamp, fwdX, fwdZ, SURF, type Kart, type Race, type RaceEvent } from '@raceoff/game';
import { CANDY, P, PAINT, rate, type Fx, type Kind } from './fx';
import type { KartRig } from './kartModel';
import { TONE, type Skids } from './skids';

const C = (hex: string) => new THREE.Color(hex);
const { paper, tomato, mustard, sky, plum, lagoon } = PAINT;

/** The drift charges: what flies, its colour, how many a second from each wheel, and the size of the sticker that stays at the wheel. */
export const DRIFT: { kind: Kind; color: THREE.Color; rate: number; badge: number }[] = [
  { kind: P.puff, color: paper, rate: 12, badge: 0 },
  { kind: P.dot, color: C('#2f9be8'), rate: 26, badge: 0.42 },
  { kind: P.bolt, color: C('#ffab00'), rate: 28, badge: 0.72 },
  { kind: P.star, color: C('#a33fc4'), rate: 30, badge: 0.98 },
];
const FLAME = tomato;
const FLAME_HOT = C('#2f9be8');
const SMOKE = [paper, C('#e3d8c8')];
const HIT = [mustard, paper, tomato];
const CHIPS = [paper, C('#ffd98a'), C('#c98a4a')];
const MILK = C('#fffaf0');
const OIL = PAINT.ink;
const SYRUP = C('#8a4b17');
const SAND = [C('#e2c48a'), C('#f0dcae'), C('#c9a468')];
const BUTTER = [C('#ffd84d'), C('#fff1b0')];
/** What lies about off the road, by track. */
const CRUMBS: Record<string, THREE.Color[]> = {
  breakfast: [C('#d99a4e'), C('#f0c07a'), C('#a8652c')],
  sandbox: [C('#5fae3c'), C('#7cc94e'), C('#3f8a2c')],
  desk: [paper, C('#ff8fa0'), C('#d9b082')],
  garage: [C('#d9b082'), C('#b98a52'), C('#8d929c')],
  toybox: [C('#8f7fe0'), C('#5d8bff'), C('#c9bcff')],
  bath: [paper, C('#bfe6f7'), sky],
};

const tmpV = new THREE.Vector3();
const tmpM = new THREE.Matrix4();
const tmpS = new THREE.Matrix4();
const tint = new THREE.Color();
const left = new THREE.Color();
const wheels = [new THREE.Vector3(), new THREE.Vector3()];

const rnd = (a: number) => (Math.random() * 2 - 1) * a;

/**
 * Everything a kart gives off this frame. `levels` remembers each kart's drift level from the frame before,
 * so a new level pops. The rig's matrices must be up to date.
 */
export function emitKart(fx: Fx, skids: Skids, k: Kart, rig: KartRig, p: THREE.Vector3, h: number, sp: number, levels: number[], trackId: string, dust: string) {
  const dt = fx.dt;
  const fx_ = fwdX(h);
  const fz = fwdZ(h);
  const rx = -Math.cos(h);
  const rz = Math.sin(h);
  // How much of the kart's own velocity what it throws up carries, so it trails close behind.
  const ivx = k.vx * 0.75;
  const ivz = k.vz * 0.75;
  for (let w = 0; w < 2; w++) wheels[w].copy(rig.rearWheels[w] ?? rig.rearWheels[0]).applyMatrix4(rig.body.matrixWorld);
  const floor = k.groundY + 0.06;
  const kick = fx.kickT[k.index] ?? 0;
  const boosting = k.boost > 0 || k.rocket > 0;
  const hot = k.boostMul > 1.38 || kick > 0;

  // On the ground: wet paint behind a boost; rubber when drifting, braking hard or spinning; off-road, a scuff.
  const onRoad = k.surface === SURF.road || k.surface === SURF.boost || k.surface === SURF.slick;
  const offRoad = k.surface === SURF.rough || k.surface === SURF.sand;
  const sliding = k.driftDir !== 0 || (k.input.brake && k.speed > 10) || (k.stun === 'spin' && Math.hypot(k.vx, k.vz) > 6);
  const skidding = sliding && (onRoad || (offRoad && k.driftDir !== 0));
  const painting = k.star > 0 || boosting;
  const tone = k.star > 0 ? TONE.candy : boosting ? (hot && k.rocket <= 0 ? TONE.cool : TONE.warm) : onRoad ? TONE.rubber : TONE.scuff;
  for (let w = 0; w < 2; w++) {
    skids.mark(k.index * 2 + w, wheels[w].x, k.groundY, wheels[w].z, k.grounded && (painting || skidding), onRoad ? (k.driftDir ? 0.5 + k.driftLevel * 0.06 : 0.55) : 0.35, tone);
  }

  // Drift: the charge's own shape, at the wheel and flying off it.
  if (k.driftDir && k.grounded) {
    const level = k.driftLevel;
    const d = DRIFT[level];
    const popped = level > (levels[k.index] ?? 0);
    for (let w = 0; w < 2; w++) {
      const wp = wheels[w];
      const side = w === 0 ? -1 : 1;
      for (let i = rate(d.rate, dt); i > 0; i--) {
        const back = 2 + Math.random() * 4;
        const out = (0.8 + Math.random() * 2.4) * side;
        fx.emit(d.kind, wp.x + rx * side * 0.25 + rnd(0.15), wp.y + 0.12, wp.z + rz * side * 0.25 + rnd(0.15), ivx - fx_ * back + rx * out, level ? 3 + Math.random() * 3 : 0.6, ivz - fz * back + rz * out, d.color, level ? 1 : 0.8, 1, floor);
      }
      if (level > 0) {
        fx.hold(d.kind, wp.x + rx * side * 0.42 - fx_ * 0.3, wp.y + 0.12 + d.badge * 0.3, wp.z + rz * side * 0.42 - fz * 0.3, level === 2 ? side * 0.2 : side * fx.time * (fx.calm ? 0 : 5), d.badge, d.color);
        if (onRoad && rate(7, dt)) fx.emit(P.puff, wp.x, wp.y + 0.15, wp.z, k.vx * 0.5 + rx * side * 2, 0.8, k.vz * 0.5 + rz * side * 2, paper, 0.7, 0.8);
      }
      if (popped) {
        // The new charge pops, so it is caught from the corner of the eye.
        for (let i = 0; i < 3 + level * 2; i++) {
          const a = Math.random() * Math.PI * 2;
          const s = 3 + Math.random() * (3 + level);
          fx.emit(d.kind, wp.x, wp.y + 0.3, wp.z, k.vx * 0.9 + Math.cos(a) * s, 4 + Math.random() * 4, k.vz * 0.9 + Math.sin(a) * s, d.color, 1.15, 1, floor);
        }
        fx.emit(P.ring, wp.x, floor + 0.06, wp.z, k.vx * 0.95, 0, k.vz * 0.95, d.color, 1.1 + level * 0.2);
      }
    }
  }
  levels[k.index] = k.driftDir ? k.driftLevel : 0;

  // Boost: flames as long as the boost is strong, shortening as it runs out.
  if (boosting) {
    const strength = k.rocket > 0 ? 1.1 : clamp((k.boostMul - 1.15) / 0.3, 0.35, 1.2);
    const remains = k.rocket > 0 ? 1 : clamp(k.boost / 0.7, 0.25, 1);
    const len = (0.8 + strength * 0.8) * remains * (1 + kick * 1.4);
    const r = (0.17 + strength * 0.08 + kick * 0.1) * (0.6 + remains * 0.4);
    for (const ex of rig.exhausts) {
      tmpS.makeScale(r, r, len).setPosition(ex);
      fx.flames.add(tmpM.multiplyMatrices(rig.body.matrixWorld, tmpS), hot ? FLAME_HOT : FLAME, rig.body.layers);
    }
    if (k.rocket > 0) {
      tmpS.makeScale(0.36, 0.36, 2.1).setPosition(rig.nozzle);
      fx.flames.add(tmpM.multiplyMatrices(rig.body.matrixWorld, tmpS), FLAME, rig.body.layers);
      tmpV.copy(rig.nozzle).setZ(rig.nozzle.z - 1.6).applyMatrix4(rig.body.matrixWorld);
      for (let i = rate(20, dt); i > 0; i--) fx.emit(P.puff, tmpV.x + rnd(0.3), tmpV.y + rnd(0.2), tmpV.z + rnd(0.3), k.vx * 0.35 + rnd(2), 1 + Math.random(), k.vz * 0.35 + rnd(2), SMOKE[i % 2], 0.95);
    }
    // Dabs of paint rush past low on either side, clear of the driver and the road ahead.
    if (sp > 0.4 && !fx.calm) {
      for (let i = rate(k.rocket > 0 ? 34 : 22, dt); i > 0; i--) {
        const off = (Math.random() < 0.5 ? -1 : 1) * (1.9 + Math.random() * 1.6);
        const along = 1 + Math.random() * 4;
        fx.emit(P.streak, p.x + rx * off + fx_ * along, p.y + 0.3 + Math.random() * 1.5, p.z + rz * off + fz * along, k.vx * 0.5, 0, k.vz * 0.5, i % 2 ? paper : hot ? sky : mustard);
      }
    }
  }

  // Slipstream building: ribbons of air down both sides, more and longer as the boost nears.
  if (k.draftT > 0.15) {
    const near = clamp(k.draftT / 1.6, 0, 1);
    for (let i = rate((fx.calm ? 8 : 14) + near * 26, dt); i > 0; i--) {
      const off = (Math.random() < 0.5 ? -1 : 1) * (1.35 + Math.random() * 0.35);
      fx.emit(P.streak, p.x + rx * off + fx_ * 2.4, p.y + 0.35 + Math.random() * 0.9, p.z + rz * off + fz * 2.4, k.vx * 0.4, 0, k.vz * 0.4, i % 3 ? paper : sky, 1.7 + near * 1.3, 1.6);
    }
  }

  // Smart steering helping: a little lagoon bead off the nose, so it is clear the kart was steered for you.
  if (k.assistT > 0 && rate(9, dt)) fx.emit(P.dot, p.x + fx_ * 1.7, p.y + 0.9, p.z + fz * 1.7, k.vx + rnd(1), 3, k.vz + rnd(1), lagoon, 0.9);

  // The ground: tufts, crumbs and drops from the rear wheels, more the faster it goes.
  if (k.grounded && sp > 0.25) {
    const side = Math.random() < 0.5 ? 0 : 1;
    const w = wheels[side];
    const o = (side ? 1 : -1) * (0.5 + Math.random() * 1.5);
    const bx = k.vx * 0.45 + rx * o;
    const bz = k.vz * 0.45 + rz * o;
    const crumbs = k.surface === SURF.rough ? CRUMBS[trackId] ?? CRUMBS.breakfast : k.surface === SURF.sand ? SAND : null;
    if (crumbs) {
      if (k.surface === SURF.sand) tint.copy(SAND[1]);
      else tint.set(dust);
      for (let i = rate(20 * sp, dt); i > 0; i--) fx.emit(P.puff, w.x + rnd(0.3), w.y + 0.12, w.z + rnd(0.3), bx, 0.8 + Math.random(), bz, tint, 0.85);
      for (let i = rate(38 * sp, dt); i > 0; i--) fx.emit(P.crumb, w.x, w.y + 0.15, w.z, bx + rnd(2.5), 2.5 + Math.random() * 4.5, bz + rnd(2.5), crumbs[i % 3], 0.8 + Math.random() * 0.7, 1, floor);
    } else if (k.surface === SURF.slick) {
      for (let i = rate(34 * sp, dt); i > 0; i--) fx.emit(P.drop, w.x, w.y + 0.15, w.z, bx + rnd(2.5), 2.5 + Math.random() * 4, bz + rnd(2.5), trackId === 'garage' ? OIL : MILK, 0.9, 0.9);
    } else if (k.surface === SURF.sticky) {
      if (rate(14 * sp, dt)) fx.emit(P.drop, w.x, w.y + 0.15, w.z, bx + rnd(1.5), 2 + Math.random() * 2, bz + rnd(1.5), SYRUP, 1.5);
    }
  }

  // What the kart is wearing. Not on one that is out of sight.
  const shown = rig.root.visible;
  // Sugar Rush: paper stars circle the kart and sprinkles scatter behind.
  if (k.star > 0) {
    // As it runs out the stars go one by one.
    const n = Math.min(6, Math.ceil(k.star * 2));
    for (let i = 0; shown && i < n; i++) {
      const a = fx.time * (fx.calm ? 0.8 : 3.2) + (i / 6) * Math.PI * 2;
      fx.hold(P.star, p.x + Math.cos(a) * 1.95, p.y + 0.75 + Math.sin(a * 2) * 0.15, p.z + Math.sin(a) * 1.95, a, 0.72, CANDY[i % CANDY.length]);
    }
    for (let i = rate(30, dt); i > 0; i--) fx.emit(P.sprinkle, p.x + rnd(1), p.y + 0.4, p.z + rnd(1), ivx - fx_ * 3 + rnd(3), 3 + Math.random() * 3, ivz - fz * 3 + rnd(3), CANDY[Math.floor(Math.random() * CANDY.length)], 1, 1, floor);
    // The paint warms to gold and stays there: the view's own rainbow would cycle.
    for (const m of rig.paint) {
      m.emissive.copy(mustard);
      m.emissiveIntensity = 0.1;
    }
  }
  // The shield is drawn here, all karts' in one draw, in place of the kart's own glowing ball.
  rig.shield.visible = false;
  if (k.shield > 0 && shown) fx.bubbles.add(rig.shield.matrixWorld, left.setRGB(clamp(k.shield / 3, 0, 1), 0, 0), rig.body.layers);
  // Knocked silly.
  if ((k.stun === 'spin' || k.stun === 'tumble') && shown) {
    for (let i = 0; i < 3; i++) {
      const a = fx.time * (fx.calm ? 1.5 : 5) + (i / 3) * Math.PI * 2;
      fx.hold(P.star, p.x + Math.cos(a) * 0.95, p.y + 2.55, p.z + Math.sin(a) * 0.95, -a * 0.5, 0.5, mustard);
    }
  }
}

/** Effects for a race event. Camera shake stays with the view. */
export function emitEvent(fx: Fx, e: RaceEvent, race: Race, rigs: KartRig[], dust: string) {
  switch (e.t) {
    case 'box': {
      // The parcel is torn open: paper and ribbon thrown out sideways, out of the driver's way.
      const k = race.karts[e.k];
      for (let i = 0; i < 26; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 5 + Math.random() * 8;
        const kind = i < 17 ? P.scrap : i < 22 ? P.ribbon : P.star;
        const color = i < 14 ? mustard : i < 17 ? paper : i < 22 ? lagoon : tomato;
        fx.emit(kind, e.x + rnd(0.8), e.y + 0.4 + rnd(0.8), e.z + rnd(0.8), k.vx * 0.3 + Math.cos(a) * s, 3 + Math.random() * 6, k.vz * 0.3 + Math.sin(a) * s, color, 1, 1, e.y - 1.5);
      }
      break;
    }
    case 'hit': {
      // One star burst, held a moment, and what came loose.
      const k = race.karts[e.k];
      fx.emit(P.burst, k.x, k.y + 1.3, k.z, k.vx * 0.6, 1.5, k.vz * 0.6, tomato, fx.calm ? 0.75 : 1);
      fx.burst(P.star, k.x, k.y + 1.6, k.z, 7, 8, HIT, 1.1, 0.5, k.groundY + 0.1);
      fx.burst(P.crumb, k.x, k.y + 1, k.z, 14, 10, CHIPS, 1.3, 0.5, k.groundY + 0.05);
      for (let i = 0; i < 5; i++) fx.emit(P.puff, k.x + rnd(1), k.groundY + 0.4, k.z + rnd(1), k.vx * 0.4 + rnd(4), 1, k.vz * 0.4 + rnd(4), SMOKE[i % 2], 1.2);
      break;
    }
    case 'blast':
      fx.explosion(e.x, e.y, e.z);
      break;
    case 'fall': {
      const k = race.karts[e.k];
      if (e.water) fx.splash(k.x, k.y + 0.5, k.z);
      break;
    }
    case 'land': {
      // Tufts pushed out from under the wheels.
      const k = race.karts[e.k];
      tint.set(dust);
      const n = e.hard ? 14 : 7;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.3;
        const s = (e.hard ? 6 : 3.5) + Math.random() * 2;
        fx.emit(P.puff, k.x + Math.cos(a) * 1.3, k.groundY + 0.25, k.z + Math.sin(a) * 1.3, Math.cos(a) * s + k.vx * 0.75, 0.5, Math.sin(a) * s + k.vz * 0.75, i % 3 ? tint : paper, e.hard ? 1.2 : 0.85, 1.1);
      }
      if (e.hard) {
        fx.emit(P.ring, k.x, k.groundY + 0.14, k.z, k.vx * 0.8, 0, k.vz * 0.8, paper, 2);
        fx.burst(P.crumb, k.x, k.groundY + 0.3, k.z, 10, 7, CHIPS, 1.2, 0.6, k.groundY + 0.05);
      }
      break;
    }
    case 'wall': {
      if (e.strength < 4) break;
      // Chips off both front corners: the wall is on one of them.
      const k = race.karts[e.k];
      const h = k.h;
      const n = Math.min(22, Math.round(e.strength * 1.1));
      for (let i = 0; i < n; i++) {
        const side = i % 2 ? 1 : -1;
        const x = k.x + Math.sin(h) * 1.6 - Math.cos(h) * side * 1.1;
        const z = k.z + Math.cos(h) * 1.6 + Math.sin(h) * side * 1.1;
        fx.emit(i % 5 ? P.crumb : P.bolt, x, k.y + 0.6, z, k.vx * 0.5 - Math.cos(h) * side * (1 + Math.random() * 4) + rnd(3), 3 + Math.random() * 5, k.vz * 0.5 + Math.sin(h) * side * (1 + Math.random() * 4) + rnd(3), i % 5 ? CHIPS[i % 3] : mustard, i % 5 ? 1.3 : 0.8, 1, k.groundY + 0.05);
      }
      break;
    }
    case 'bump': {
      if (e.strength < 3) break;
      const a = race.karts[e.a];
      const b = race.karts[e.b];
      const x = (a.x + b.x) / 2;
      const z = (a.z + b.z) / 2;
      fx.emit(P.burst, x, a.y + 0.9, z, (a.vx + b.vx) / 2, 0, (a.vz + b.vz) / 2, mustard, 0.32, 0.7);
      fx.burst(P.crumb, x, a.y + 0.9, z, Math.min(12, Math.round(e.strength)), 7, CHIPS, 1.1, 0.4, a.groundY + 0.05);
      break;
    }
    case 'boost': {
      // The flames lick out long for a moment, with a puff from each exhaust and, after a drift, the charge spent.
      const k = race.karts[e.k];
      const rig = rigs[e.k];
      if (!rig) break;
      fx.kickT[e.k] = e.kind === 'draft' ? 0.15 : 0.35;
      const charge = e.kind === 'drift' || e.kind === 'start' ? DRIFT[clamp(e.level, 1, 3)] : null;
      fx.emit(P.ring, k.x, k.groundY + 0.14, k.z, k.vx * 0.7, 0, k.vz * 0.7, charge?.color ?? (e.kind === 'draft' ? paper : mustard), 1.7);
      for (const ex of rig.exhausts) {
        tmpV.copy(ex).applyMatrix4(rig.body.matrixWorld);
        for (let i = 0; i < 3; i++) fx.emit(P.puff, tmpV.x, tmpV.y, tmpV.z, k.vx * 0.55 + rnd(3.5), rnd(0.8), k.vz * 0.55 + rnd(3.5), SMOKE[i % 2], 0.8);
        for (let i = 0; charge && i < 4; i++) fx.emit(charge.kind, tmpV.x, tmpV.y, tmpV.z, k.vx * 0.7 + rnd(5), 3 + Math.random() * 4, k.vz * 0.7 + rnd(5), charge.color, 1, 1, k.groundY + 0.05);
      }
      break;
    }
    case 'pop':
    case 'shield': {
      // A bubble or a ball popping: a snapped ring and a spray of drops.
      const at = e.t === 'pop' ? e : { x: race.karts[e.k].x, y: race.karts[e.k].y + 1, z: race.karts[e.k].z };
      const v = e.t === 'pop' ? null : race.karts[e.k];
      for (let i = 0; i < 20; i++) {
        const a = Math.random() * Math.PI * 2;
        const u = Math.random() * 1.6 - 0.4;
        const c = Math.sqrt(Math.max(0, 1 - Math.min(1, u) ** 2));
        const r = v ? 2 : 0.8;
        fx.emit(P.drop, at.x + Math.cos(a) * c * r, at.y + u * r, at.z + Math.sin(a) * c * r, (v?.vx ?? 0) * 0.8 + Math.cos(a) * c * 7, u * 7 + 2, (v?.vz ?? 0) * 0.8 + Math.sin(a) * c * 7, i % 3 ? sky : paper, 1.2, 0.9);
      }
      fx.emit(P.burst, at.x, at.y + (v ? 1.2 : 0), at.z, (v?.vx ?? 0) * 0.8, 0, (v?.vz ?? 0) * 0.8, sky, v ? 0.75 : 0.5, 0.75);
      break;
    }
    case 'giantLand':
      if (e.kind === 'butter') {
        fx.burst(P.drop, e.x, e.y + 0.6, e.z, 26, 9, BUTTER, 1.9, 0.6);
        fx.emit(P.ring, e.x, e.y + 0.2, e.z, 0, 0, 0, paper, 3);
      }
      break;
    case 'finish': {
      const k = race.karts[e.k];
      if (!k.cpu) fx.confetti(k.x, k.y + 3, k.z, 120);
      break;
    }
    case 'respawn': {
      const k = race.karts[e.k];
      fx.emit(P.ring, k.x, k.y + 0.15, k.z, 0, 0, 0, paper, 2.4);
      fx.burst(P.star, k.x, k.y + 1, k.z, 8, 6, [paper, sky, mustard], 1, 0.5);
      for (let i = 0; i < 8; i++) fx.emit(P.puff, k.x + rnd(1), k.y + 0.3, k.z + rnd(1), rnd(5), 1, rnd(5), paper, 1.1);
      break;
    }
  }
}
