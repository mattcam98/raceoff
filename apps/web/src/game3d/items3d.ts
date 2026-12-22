/**
 * What items look like in the world: parcels, bouncy balls, clockwork bees, pop bombs, paper jets, spills, blasts,
 * and the Giant's Hand reaching in. The models are made in Blender (art/blender/items.py) and share one material.
 *
 * Every sort of item is one instanced mesh filled afresh each frame, so ten balls cost the same draw as one, and
 * nothing is built, thrown away or compiled mid-race. Everything that flies leaves a trail.
 */
import * as THREE from 'three';
import { PLAYER_COLORS } from '@raceoff/shared';
import { clamp, GIANT_BLAST_RADIUS, lerp, OIL_RADIUS, type Race } from '@raceoff/game';
import { active, P, PAINT, pulse, rate, type Fx, type Kind } from './fx';
import { ItemBoxes, itemMaterial, piece } from './itemBoxes';
import { disposeTree } from './kit';

const C = (hex: string) => new THREE.Color(hex);
const WHITE = C('#ffffff');
const { paper, tomato, mustard, leaf } = PAINT;
const BOMB_COLD = C('#2b3160');
const OIL = C('#26223a');
const BUTTER = C('#ffd23a');
const PLAYERS = PLAYER_COLORS.map(C);

/** Copies of one shape, put in place afresh every frame. */
export class Stock {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, max = 24, shadow = true) {
    this.mesh = new THREE.InstancedMesh(geometry, material, max);
    // Its bounding sphere would be worked out once, while empty, and the lot culled for good.
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = shadow;
    this.mesh.visible = false;
    this.mesh.count = 0;
    // Asked for with a colour from the start, so the shader compiled before the race is the one it needs.
    this.mesh.setColorAt(0, WHITE);
  }
  put(m: THREE.Matrix4, color = WHITE) {
    if (this.n >= this.mesh.instanceMatrix.count) return;
    this.mesh.setMatrixAt(this.n, m);
    this.mesh.setColorAt(this.n++, color);
  }
  flush() {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
    this.n = 0;
  }
}

/** How hot a bomb looks, 0 to 1, by the seconds left on its fuse: reddening over the last two, and beating. */
export function bombGlow(fuse: number, calm: boolean) {
  const heat = clamp(1 - fuse / 2, 0, 1);
  return heat * (0.4 + 0.6 * pulse(2 - fuse, 2.5, calm));
}

// ---------------------------------------------------------------- shapes made here

/** The blast: a star of card, long tomato spikes on mustard with short pale ones between, 1 from middle to point. */
function burstGeometry() {
  const base = new THREE.IcosahedronGeometry(0.56, 1);
  const p = base.getAttribute('position');
  const out: number[] = [];
  const pale: number[] = [];
  const [a, b, c, tip] = Array.from({ length: 4 }, () => new THREE.Vector3());
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    c.fromBufferAttribute(p, i + 2);
    // Every other spike is short: a rhythm, not a hedgehog.
    tip.copy(a).add(b).add(c).normalize().multiplyScalar((i / 3) % 2 ? 0.74 : 1);
    for (const v of [a, b, tip, b, c, tip, c, a, tip]) {
      out.push(v.x, v.y, v.z);
      pale.push((i / 3) % 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  g.setAttribute('pale', new THREE.Float32BufferAttribute(pale, 1));
  g.computeVertexNormals();
  base.dispose();
  return g;
}

const burstMaterial = () =>
  new THREE.ShaderMaterial({
    uniforms: { uCols: { value: [paper, mustard, tomato] } },
    vertexShader: /* glsl */ `
      attribute float pale;
      varying float vPale;
      varying float vR;
      varying float vLit;
      void main() {
        vPale = pale;
        vR = length(position);
        vLit = normalize(mat3(instanceMatrix) * normal).y;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uCols[3];
      varying float vPale;
      varying float vR;
      varying float vLit;
      void main() {
        float w = fwidth(vR) + 0.001;
        vec3 c = vPale > 0.5 ? mix(uCols[1], uCols[0], smoothstep(-w, w, vR - 0.6)) : mix(uCols[1], uCols[2], smoothstep(-w, w, vR - 0.7));
        gl_FragColor = vec4(c * mix(0.72, 1.12, smoothstep(-0.7, 0.7, vLit)), 1.0);
      }`,
  });

/**
 * Where a giant's drop will land: a painted target that fills from the middle as it comes. The instance's height
 * scale, no use to something flat, carries how full it is.
 */
const targetMaterial = () =>
  new THREE.ShaderMaterial({
    uniforms: { uPaper: { value: paper } },
    vertexShader: /* glsl */ `
      varying vec2 vP;
      varying vec3 vCol;
      varying float vFull;
      void main() {
        vP = position.xz;
        vCol = instanceColor;
        vFull = instanceMatrix[1].y;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uPaper;
      varying vec2 vP;
      varying vec3 vCol;
      varying float vFull;
      void main() {
        float r = length(vP);
        float w = fwidth(r) + 0.001;
        float disc = 1.0 - smoothstep(1.0 - w, 1.0, r);
        float ring = smoothstep(0.8 - w, 0.8, r);
        float rim = max(smoothstep(0.95 - w, 0.95, r), smoothstep(0.76 - w, 0.76, r) * (1.0 - ring));
        float full = 1.0 - smoothstep(vFull * 0.76 - w, vFull * 0.76, r);
        // A cross through the middle, to aim by.
        float cross_ = step(min(abs(vP.x), abs(vP.y)), 0.035) * step(r, 0.76);
        vec3 c = mix(vCol, uPaper, max(rim, cross_ * (1.0 - full * 0.4)));
        float a = disc * max(max(ring, rim), max(full * 0.8, max(cross_ * 0.9, 0.18)));
        gl_FragColor = vec4(c, a);
      }`,
    transparent: true,
    depthWrite: false,
  });

/** A fat card arrow pointing down, its point at the origin. */
function arrowGeometry() {
  const s = new THREE.Shape();
  for (const [x, y] of [[0, 0], [1.5, 1.6], [0.62, 1.6], [0.62, 3.4], [-0.62, 3.4], [-0.62, 1.6], [-1.5, 1.6]] as const) s.lineTo(x, y);
  return new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelThickness: 0.08, bevelSize: 0.12, bevelSegments: 1 }).translate(0, 0, -0.15);
}

/** Where the fuse of a bomb burns: the end of the twine in items.py. */
const FUSE_TIP = new THREE.Vector3(0.22, 3.12, 0);
/** The dart is modelled small, the spill at radius 1, the butter, gobstopper and hand smaller still. */
const PLANE = 1.35;
const SPILL = OIL_RADIUS * 1.12;
const PAT = 2;
const CANDY_SIZE = 1.5;
const HAND = 6.25;

const tmpM = new THREE.Matrix4();
const wingM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler(0, 0, 0, 'YXZ');
const tmpS = new THREE.Vector3();
const tmpP = new THREE.Vector3();
const tint = new THREE.Color();

/** A placement: where, turned how (yaw last), how big. */
const place = (x: number, y: number, z: number, rx: number, ry: number, rz: number, sx: number, sy = sx, sz = sx) =>
  tmpM.compose(tmpP.set(x, y, z), tmpQ.setFromEuler(tmpE.set(rx, ry, rz)), tmpS.set(sx, sy, sz));

const easeOut = (x: number) => 1 - (1 - x) ** 3;
const rnd = (a: number) => (Math.random() * 2 - 1) * a;

export class ItemsView {
  readonly group = new THREE.Group();
  private boxes: ItemBoxes;
  private balls: Stock;
  private bees: Stock;
  private wings: Stock;
  private bombs: Stock;
  private planes: Stock;
  private spills: Stock;
  private pats: Stock;
  private candies: Stock;
  private hands: Stock;
  private bursts: Stock;
  private targets: Stock;
  private arrows: Stock;
  private stocks: Stock[];
  /** Where each flying thing last left something behind, by its id (and wing). */
  private trails = new Map<number, THREE.Vector3>();

  constructor(race: Race) {
    this.boxes = new ItemBoxes(race.boxes.length);
    const material = itemMaterial('items', paper);
    const item = (node: string, plain: () => THREE.BufferGeometry, shadow = true) => new Stock(piece('items', node, plain), material, 32, shadow);
    const ball = (r: number) => () => new THREE.SphereGeometry(r, 16, 12);
    this.stocks = [
      (this.balls = item('ball', ball(0.9))),
      (this.bees = item('bee', ball(0.8))),
      (this.wings = item('wing', () => new THREE.BoxGeometry(1.4, 0.05, 0.8).translate(0.7, 0, 0))),
      (this.bombs = item('bomb', () => ball(1.1)().translate(0, 1.1, 0))),
      (this.planes = item('plane', () => new THREE.ConeGeometry(1.2, 3, 3).rotateX(Math.PI / 2))),
      (this.spills = item('slick', () => new THREE.CylinderGeometry(1, 1, 0.05, 20), false)),
      (this.pats = item('butter', () => new THREE.BoxGeometry(1.2, 0.46, 0.84).translate(0, 0.23, 0))),
      (this.candies = item('candy', ball(1))),
      (this.hands = item('hand', () => new THREE.BoxGeometry(1.1, 0.4, 2.4))),
      (this.bursts = new Stock(burstGeometry(), burstMaterial(), 8, false)),
      (this.targets = new Stock(new THREE.CircleGeometry(1.02, 48).rotateX(-Math.PI / 2), targetMaterial(), 8, false)),
      (this.arrows = new Stock(arrowGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.8 }), 8, false)),
    ];
    this.targets.mesh.renderOrder = 4;
    this.group.add(this.boxes.mesh, ...this.stocks.map((s) => s.mesh));
  }

  /** Shapes left along something's path, evenly spaced however fast it flies. */
  private trail(fx: Fx | null, key: number, x: number, y: number, z: number, k: Kind, color: THREE.Color, size: number, spacing: number) {
    const last = this.trails.get(key);
    if (!last) {
      this.trails.set(key, new THREE.Vector3(x, y, z));
      return;
    }
    const d = Math.hypot(x - last.x, y - last.y, z - last.z);
    if (d < spacing) return;
    const n = Math.floor(d / spacing);
    if (fx && d < 30) for (let i = 1; i <= n; i++) fx.emit(k, lerp(last.x, x, i / n), lerp(last.y, y, i / n), lerp(last.z, z, i / n), 0, 0, 0, color, size);
    last.set(x, y, z);
  }

  /** The bomb just placed in tmpM, and the sparks off its fuse. */
  private bomb(fx: Fx | null, glow: number) {
    this.bombs.put(tmpM, tint.lerpColors(BOMB_COLD, tomato, glow));
    if (!fx) return;
    tmpP.copy(FUSE_TIP).applyMatrix4(tmpM);
    fx.hold(P.burst, tmpP.x, tmpP.y, tmpP.z, fx.calm ? 0 : fx.time * 4, 0.75, mustard);
    for (let i = rate(14, fx.dt); i > 0; i--) fx.emit(P.star, tmpP.x, tmpP.y, tmpP.z, rnd(3), 2 + Math.random() * 3, rnd(3), i % 2 ? mustard : tomato, 0.5, 0.7);
  }

  update(race: Race, alpha: number, dt: number) {
    const t = race.time;
    const fx = active;
    const calm = !!fx?.calm;
    this.boxes.update(race.boxes, dt, fx);

    for (const p of race.projectiles) {
      const x = lerp(p.px, p.x, alpha);
      const y = lerp(p.py, p.y, alpha);
      const z = lerp(p.pz, p.z, alpha);
      if (p.kind === 'ball') {
        this.balls.put(place(x, y, z, p.age * 12, p.h, 0.5, 1));
        this.trail(fx, p.id, x, y, z, P.dab, leaf, 1.5, 1.1);
      } else if (p.kind === 'seeker') {
        const by = y + 0.3 + Math.sin(t * 9 + p.id) * 0.15;
        this.bees.put(place(x, by, z, 0, p.h, Math.sin(t * 7) * 0.12, 1));
        const flap = 0.35 + Math.sin(t * (calm ? 14 : 48)) * 0.45;
        for (const s of [0, Math.PI]) {
          // The other wing is the same one turned half round: it is alike front and back.
          wingM.makeRotationFromEuler(tmpE.set(0, s, flap)).setPosition(s ? -0.42 : 0.42, 0.5, 0.15);
          this.wings.put(wingM.premultiply(tmpM));
        }
        // A dotted line, as bees leave in picture books.
        this.trail(fx, p.id, x, by, z, P.dab, mustard, 0.85, 1.5);
      } else if (p.kind === 'bomb') {
        place(x, y - 1.1, z, p.age * 5, p.h, 0, 1);
        this.bomb(fx, 0);
      } else if (p.kind === 'plane') {
        this.planes.put(place(x, y, z, p.diving ? 0.6 : Math.sin(t * 3) * 0.1, p.h, Math.sin(t * 4) * 0.25, PLANE));
        for (const s of [-1, 1]) {
          tmpP.set(s * 1.5, 0.3, -1.2).applyMatrix4(tmpM);
          this.trail(fx, p.id + s * 0.25, tmpP.x, tmpP.y, tmpP.z, P.puff, paper, 0.62, 0.9);
        }
      }
    }
    for (const d of race.drops) {
      if (d.kind === 'bomb') {
        const glow = bombGlow(d.fuse, calm);
        place(d.x, d.y, d.z, 0, 0, 0, 1 + glow * 0.12);
        this.bomb(fx, glow);
        continue;
      }
      // Splats out on landing. Butter then slowly melts away under its pat.
      const butter = d.kind === 'butter';
      const s = Math.min(1, d.age * 5) * SPILL * (butter ? 1 + Math.min(0.3, d.age * 0.02) : 1);
      this.spills.put(place(d.x, d.y + 0.12, d.z, 0, d.id * 2.4, 0, s, SPILL, s), butter ? BUTTER : OIL);
      if (butter) this.pats.put(place(d.x, d.y + 0.3, d.z, 0, 0.5 + d.id, 0.06, PAT * 0.85 * Math.min(1, d.age * 6)));
    }
    for (const b of race.blasts) {
      // Out in a twelfth of a second, held, and folded away: gone while the road behind it still matters.
      const s = Math.min(1, b.age * 12) * clamp((0.5 - b.age) / 0.2, 0, 1);
      if (s > 0) this.bursts.put(place(b.x, b.y + b.r * 0.22, b.z, 0, b.id + (calm ? 0 : b.age * 0.6), 0, b.r * 0.62 * s));
      if (!this.trails.has(b.id)) {
        // Once: the ring marks how far it reached.
        this.trails.set(b.id, new THREE.Vector3());
        fx?.emit(P.ring, b.x, b.y + 0.2, b.z, 0, 0, 0, tomato, (b.r * 2) / P.ring.grow, 1.5);
      }
    }
    for (const g of race.giants) this.giant(g, t, calm);

    // Orbiting balls around Triple Balls holders.
    let n = 0;
    for (const k of race.karts) for (const o of race.orbitOf(k)) this.balls.put(place(o.x, k.y + 1, o.z, 0.4, t * 7 + n++, 0.4, 1));

    for (const s of this.stocks) s.flush();
    if (this.trails.size > 64) this.trails.clear();
  }

  /**
   * A giant's drop: the target marks where it lands and fills as it comes, an arrow over it for those seeing it
   * edge on; the hand swoops down, lets go halfway, and rises away while the butter or gobstopper falls.
   */
  private giant(g: Race['giants'][number], t: number, calm: boolean) {
    const p = clamp(g.age / g.fall, 0, 1);
    const candy = g.kind === 'bomb';
    const r = candy ? GIANT_BLAST_RADIUS : OIL_RADIUS + 0.6;
    const color = candy ? tomato : mustard;
    this.targets.put(place(g.x, g.y + 0.16, g.z, 0, g.id, 0, r, Math.max(0.05, p), r), color);
    this.arrows.put(place(g.x, g.y + 2.6 + (calm ? 0 : pulse(t, 2, false) * 0.9), g.z, 0, calm ? g.id : t * 2.5, 0, candy ? 1.15 : 0.9), color);

    const low = g.y + 11;
    const high = g.y + 50;
    const handY = p < 0.45 ? lerp(high, low, easeOut(p / 0.45)) : p < 0.55 ? low : lerp(low, high, easeOut((p - 0.55) / 0.45));
    this.hands.put(place(g.x, handY + 2.6, g.z, 0, (g.id * 2.39) % (Math.PI * 2), 0, HAND), PLAYERS[g.slot] ?? WHITE);

    const fall = clamp((p - 0.5) / 0.5, 0, 1);
    const y = p < 0.5 ? handY : lerp(low, g.y + (candy ? 1.5 : 0), fall * fall);
    if (candy) this.candies.put(place(g.x, y, g.z, t * 3, t * 2, 0, CANDY_SIZE));
    else this.pats.put(place(g.x, y, g.z, t * 3, t * 2, 0, PAT));
  }

  dispose() {
    disposeTree(this.group);
  }
}
