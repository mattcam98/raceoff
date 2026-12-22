/**
 * Effects: cut-out shapes that fly, boost flames and soap bubbles.
 *
 * Everything here is a solid thing with an edge: cotton wool, torn paper, die-cut stickers, dabs of paint. Nothing
 * is added on top of the picture as light, so a burst never washes out the kart inside it, and things go by
 * shrinking rather than by turning to haze.
 *
 * Particles are quads drawn as instances, one draw for all of them. Each can stretch along its velocity, spin, lie
 * flat on the ground, grow and shrink. They live in dense arrays: a dead one is swapped with the last, so the GPU
 * only ever sees live ones and nothing is allocated mid-race. Flames and bubbles are one instanced draw each.
 */
import * as THREE from 'three';
import { ATLAS_COLS, ATLAS_ROWS, fxAtlas, TILE } from './fxTextures';

const C = (hex: string) => new THREE.Color(hex);
/** The art bible's Paintbox. */
export const PAINT = { ink: C('#231f2b'), paper: C('#fff5e1'), tomato: C('#f2452d'), mustard: C('#ffc02e'), lagoon: C('#12a5a0'), sky: C('#5bb8f0'), leaf: C('#58b84a'), plum: C('#7a3e8e') };
export const CANDY = [PAINT.tomato, PAINT.mustard, PAINT.leaf, PAINT.sky, C('#ff7fa8')];

// ---------------------------------------------------------------- kinds

/** How one sort of particle behaves. Sizes are world units, life is seconds. */
export interface Kind {
  tile: number;
  size: number;
  /** Size at the end of its life, as a multiple (before it shrinks away). */
  grow: number;
  life: number;
  gravity: number;
  drag: number;
  /** Seconds of travel drawn as a streak behind it; 0 for a plain shape. */
  stretch: number;
  /** Most it spins, radians a second. */
  spin: number;
  /** The share of its life, at the end, spent shrinking to nothing. */
  out: number;
  /** Bounces off the ground it was spawned over. */
  bounce: number;
  /** Lies on the ground instead of facing the camera. */
  flat: boolean;
}

const kind = (k: Partial<Kind> & Pick<Kind, 'tile'>): Kind => ({
  size: 1, grow: 1, life: 0.5, gravity: 0, drag: 0, stretch: 0, spin: 0, out: 0.4, bounce: 0, flat: false, ...k,
});

export const P = {
  /** Cotton wool: tyre smoke, dust, the edge of a blast. Short, so it never hides the road. */
  puff: kind({ tile: TILE.puff, size: 0.62, grow: 1.7, life: 0.42, drag: 2.6, spin: 1.5, out: 0.55 }),
  // The three drift charges and the sugar star, as stickers.
  dot: kind({ tile: TILE.dot, size: 0.24, life: 0.36, gravity: 20, drag: 1, bounce: 0.4 }),
  bolt: kind({ tile: TILE.bolt, size: 0.42, life: 0.42, gravity: 17, drag: 1, spin: 4, bounce: 0.4 }),
  star: kind({ tile: TILE.star, size: 0.52, life: 0.52, gravity: 14, drag: 1.2, spin: 6, bounce: 0.4 }),
  burst: kind({ tile: TILE.burst, size: 3, life: 0.25, grow: 1.08, out: 0.35 }),
  scrap: kind({ tile: TILE.scrap, size: 0.62, life: 0.85, gravity: 15, drag: 1.9, spin: 9, out: 0.3, bounce: 0.1 }),
  ribbon: kind({ tile: TILE.ribbon, size: 0.8, life: 0.95, gravity: 11, drag: 1.7, spin: 5, out: 0.3 }),
  crumb: kind({ tile: TILE.crumb, size: 0.17, life: 0.6, gravity: 24, drag: 0.6, spin: 14, out: 0.25, bounce: 0.35 }),
  drop: kind({ tile: TILE.drop, size: 0.22, life: 0.6, gravity: 26, drag: 0.4, stretch: 0.02, out: 0.3 }),
  /** A dab of paint left hanging in the air: speed, slipstream, the path of something thrown. */
  streak: kind({ tile: TILE.streak, size: 0.1, life: 0.2, stretch: 0.05, out: 0.6 }),
  dab: kind({ tile: TILE.dot, size: 0.34, life: 0.42, out: 0.9 }),
  /** Paint on the ground: how far a blast or a landing reached. */
  ring: kind({ tile: TILE.ring, size: 1, grow: 2.2, life: 0.36, out: 0.25, flat: true }),
  sprinkle: kind({ tile: TILE.sprinkle, size: 0.3, life: 0.7, gravity: 12, drag: 1.6, spin: 8, bounce: 0.4 }),
  confetti: kind({ tile: TILE.scrap, size: 0.36, life: 2.8, gravity: 8, drag: 1.7, spin: 8, out: 0.15 }),
};

/** Nothing may flash more often than this, in flashes a second (the safe limit is three). */
const MAX_FLASH = 2.5;
/** Something that beats, from 0 to 1, `hz` times a second at most; steady at the middle with reduced motion. */
export const pulse = (t: number, hz: number, calm: boolean) => (calm ? 0.5 : 0.5 - 0.5 * Math.cos(2 * Math.PI * Math.min(hz, MAX_FLASH) * t));

// ---------------------------------------------------------------- particles

const VERT = /* glsl */ `
  attribute vec3 iPos;
  attribute vec3 iVel;
  attribute vec3 iCol;
  attribute vec4 iMisc;
  varying vec2 vUv;
  varying vec3 vCol;
  varying float vUp;
  void main() {
    vCol = iCol;
    float size = iMisc.x;
    float stretch = iMisc.z;
    float s = sin(iMisc.y), co = cos(iMisc.y);
    vec2 c = position.xy;
    vec2 turned = mat2(co, s, -s, co) * c;
    vec4 mv = viewMatrix * vec4(iPos, 1.0);
    float dist = length(mv.xyz);
    if (stretch < 0.0) {
      mv = viewMatrix * vec4(iPos + vec3(turned.x, 0.0, -turned.y) * size, 1.0);
      vUp = 0.5;
    } else {
      // Close to the lens it shrinks away: nothing thrown up behind a kart may cover its driver's view,
      // and nothing at all fills more than about a fifth of the height of the picture.
      size = min(size, dist * 0.3) * smoothstep(1.6, 4.6, dist);
      vec2 off = turned * size;
      vUp = turned.y + 0.5;
      if (stretch > 0.0) {
        // Its velocity as it moves across the screen, so a streak points the way it flies from any camera.
        vec3 v = (viewMatrix * vec4(iVel, 0.0)).xyz;
        vec2 d = v.xy - mv.xy * (v.z / min(mv.z, -0.01));
        float len = length(d) * stretch;
        vec2 axis = len > 1e-4 ? normalize(d) : vec2(0.0, 1.0);
        // (side, axis) must keep the quad's winding, or it faces away and is culled.
        off = vec2(axis.y, -axis.x) * c.x * size + axis * (c.y * (size + len) - len * 0.5);
      }
      // Drawn a little towards the camera, so a puff sitting on the road is not cut off by it.
      float pull = clamp((dist - size) / dist, 0.3, 1.0);
      mv.xyz *= pull;
      mv.xy += off * pull;
    }
    gl_Position = projectionMatrix * mv;
    float tile = iMisc.w;
    vec2 cell = vec2(mod(tile, ${ATLAS_COLS}.0), floor(tile / ${ATLAS_COLS}.0));
    vUv = vec2((cell.x + uv.x) / ${ATLAS_COLS}.0, 1.0 - (cell.y + 1.0 - uv.y) / ${ATLAS_ROWS}.0);
  }`;

const FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uPaper;
  varying vec2 vUv;
  varying vec3 vCol;
  varying float vUp;
  void main() {
    vec4 t = texture2D(uMap, vUv);
    if (t.a < 0.02) discard;
    // Lit from above whichever way it has spun.
    gl_FragColor = vec4(mix(uPaper, vCol, t.r) * t.g * mix(0.84, 1.04, clamp(vUp, 0.0, 1.0)), t.a);
  }`;

class Cloud {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;
  n = 0;
  private spawned = 0;
  // Simulation, one entry per live particle.
  private pos: Float32Array;
  private vel: Float32Array;
  private col: Float32Array;
  private s0: Float32Array;
  private life: Float32Array;
  private age: Float32Array;
  private rot: Float32Array;
  private spin: Float32Array;
  private floor: Float32Array;
  private kinds: Kind[];
  /** Shapes held in place for this frame only: tile, x, y, z, turn, size, r, g, b of each. */
  private held: number[] = [];
  // What the GPU reads.
  private iPos: THREE.InstancedBufferAttribute;
  private iVel: THREE.InstancedBufferAttribute;
  private iCol: THREE.InstancedBufferAttribute;
  private iMisc: THREE.InstancedBufferAttribute;
  private geo: THREE.InstancedBufferGeometry;

  constructor(readonly max: number) {
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.s0 = new Float32Array(max);
    this.life = new Float32Array(max);
    this.age = new Float32Array(max);
    this.rot = new Float32Array(max);
    this.spin = new Float32Array(max);
    this.floor = new Float32Array(max);
    this.kinds = new Array(max).fill(P.puff);
    const quad = new THREE.PlaneGeometry(1, 1);
    this.geo = new THREE.InstancedBufferGeometry();
    this.geo.index = quad.index;
    this.geo.setAttribute('position', quad.attributes.position);
    this.geo.setAttribute('uv', quad.attributes.uv);
    const attr = (size: number) => new THREE.InstancedBufferAttribute(new Float32Array((max + HELD) * size), size).setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('iPos', (this.iPos = attr(3)));
    this.geo.setAttribute('iVel', (this.iVel = attr(3)));
    this.geo.setAttribute('iCol', (this.iCol = attr(3)));
    this.geo.setAttribute('iMisc', (this.iMisc = attr(4)));
    this.geo.instanceCount = 0;
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.material = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: fxAtlas() }, uPaper: { value: PAINT.paper } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(this.geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
  }

  emit(k: Kind, x: number, y: number, z: number, vx: number, vy: number, vz: number, color: THREE.Color, size: number, life: number, floor: number) {
    // When full, the newest overwrite the oldest-ish rather than being dropped, so bursts always show.
    const i = this.n < this.max ? this.n++ : this.spawned % this.max;
    this.spawned++;
    const i3 = i * 3;
    this.pos[i3] = x;
    this.pos[i3 + 1] = y;
    this.pos[i3 + 2] = z;
    this.vel[i3] = vx;
    this.vel[i3 + 1] = vy;
    this.vel[i3 + 2] = vz;
    this.col[i3] = color.r;
    this.col[i3 + 1] = color.g;
    this.col[i3 + 2] = color.b;
    this.s0[i] = k.size * size * (k.flat ? 1 : 0.8 + Math.random() * 0.4);
    this.life[i] = k.life * life * (0.75 + Math.random() * 0.5);
    this.age[i] = 0;
    this.rot[i] = Math.random() * Math.PI * 2;
    this.spin[i] = k.spin * (Math.random() * 2 - 1);
    this.floor[i] = floor;
    this.kinds[i] = k;
  }

  hold(k: Kind, x: number, y: number, z: number, turn: number, size: number, c: THREE.Color) {
    if (this.held.length < HELD * 9) this.held.push(k.tile, x, y, z, turn, size, c.r, c.g, c.b);
  }

  private move(from: number, to: number) {
    const f3 = from * 3;
    const t3 = to * 3;
    for (let j = 0; j < 3; j++) {
      this.pos[t3 + j] = this.pos[f3 + j];
      this.vel[t3 + j] = this.vel[f3 + j];
      this.col[t3 + j] = this.col[f3 + j];
    }
    this.s0[to] = this.s0[from];
    this.life[to] = this.life[from];
    this.age[to] = this.age[from];
    this.rot[to] = this.rot[from];
    this.spin[to] = this.spin[from];
    this.floor[to] = this.floor[from];
    this.kinds[to] = this.kinds[from];
  }

  update(dt: number) {
    const ip = this.iPos.array as Float32Array;
    const iv = this.iVel.array as Float32Array;
    const ic = this.iCol.array as Float32Array;
    const im = this.iMisc.array as Float32Array;
    for (let i = 0; i < this.n; i++) {
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) {
        this.move(--this.n, i);
        i--;
        continue;
      }
      const k = this.kinds[i];
      const t = this.age[i] / this.life[i];
      const i3 = i * 3;
      const f = 1 / (1 + k.drag * dt);
      let vx = this.vel[i3] * f;
      let vy = this.vel[i3 + 1] * f - k.gravity * dt;
      let vz = this.vel[i3 + 2] * f;
      let y = this.pos[i3 + 1] + vy * dt;
      if (y < this.floor[i] && vy < 0) {
        y = this.floor[i];
        vy = -vy * k.bounce;
        vx *= 0.6;
        vz *= 0.6;
      }
      this.vel[i3] = vx;
      this.vel[i3 + 1] = vy;
      this.vel[i3 + 2] = vz;
      this.pos[i3] += vx * dt;
      this.pos[i3 + 1] = y;
      this.pos[i3 + 2] += vz * dt;
      this.rot[i] += this.spin[i] * dt;
      ip[i3] = this.pos[i3];
      ip[i3 + 1] = y;
      ip[i3 + 2] = this.pos[i3 + 2];
      iv[i3] = vx;
      iv[i3 + 1] = vy;
      iv[i3 + 2] = vz;
      ic[i3] = this.col[i3];
      ic[i3 + 1] = this.col[i3 + 1];
      ic[i3 + 2] = this.col[i3 + 2];
      const i4 = i * 4;
      // Pops up to size, holds, and shrinks away.
      im[i4] = this.s0[i] * (1 + (k.grow - 1) * t) * Math.min(1, 0.55 + t * 5) * Math.min(1, (1 - t) / k.out);
      im[i4 + 1] = this.rot[i];
      im[i4 + 2] = k.flat ? -1 : k.stretch;
      im[i4 + 3] = k.tile;
    }
    let n = this.n;
    const h = this.held;
    for (let j = 0; j < h.length; j += 9, n++) {
      ip.set([h[j + 1], h[j + 2], h[j + 3]], n * 3);
      ic.set([h[j + 6], h[j + 7], h[j + 8]], n * 3);
      im.set([h[j + 5], h[j + 4], 0, h[j]], n * 4);
    }
    h.length = 0;
    this.geo.instanceCount = n;
    this.mesh.visible = n > 0;
    for (const a of [this.iPos, this.iVel, this.iCol, this.iMisc]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * a.itemSize);
      a.needsUpdate = true;
    }
  }

  clear() {
    this.n = 0;
    this.held.length = 0;
    this.geo.instanceCount = 0;
    this.mesh.visible = false;
  }
}
/** Most shapes held in place at once, on top of the flying ones. */
const HELD = 96;

// ---------------------------------------------------------------- flames and bubbles

/** A view leaves out a kart in front of its lens by that kart's layer; what is fixed to the kart goes with it. */
const SEEN = /* glsl */ `
  attribute float aLayer;
  uniform int uSeen;
  bool seen() { return (uSeen & (1 << int(aLayer))) != 0; }`;

/** Copies of one shape, each fixed to something on `layers`, placed afresh every frame: `flush` shows them. */
function placed(mesh: THREE.InstancedMesh) {
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.visible = false;
  mesh.setColorAt(0, PAINT.paper);
  const layer = new THREE.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count), 1);
  mesh.geometry.setAttribute('aLayer', layer);
  mesh.onBeforeRender = (_r, _s, camera, _g, material) => {
    (material as THREE.ShaderMaterial).uniforms.uSeen.value = camera.layers.mask;
    (material as THREE.ShaderMaterial).uniformsNeedUpdate = true;
  };
  let n = 0;
  return {
    mesh,
    add(m: THREE.Matrix4, color: THREE.Color, layers: THREE.Layers) {
      if (n >= mesh.instanceMatrix.count) return;
      mesh.setMatrixAt(n, m);
      mesh.setColorAt(n, color);
      layer.setX(n++, 31 - Math.clz32(layers.mask));
    },
    flush() {
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
      layer.needsUpdate = true;
      n = 0;
    },
  };
}

/** A boost flame from the nozzle (z = 0) to its tip (z = -1): three flat colours one inside the other, like cut card. */
const flameMaterial = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uSeen: { value: -1 } },
  vertexShader: /* glsl */ `${SEEN}
    uniform float uTime;
    varying float vT;
    varying vec3 vColor;
    varying float vFacing;
    void main() {
      vT = -position.z;
      vColor = instanceColor;
      float seed = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.4;
      vec3 p = position;
      // Fat just behind the nozzle, then a long taper, with soft flutes that wind round it.
      float r = (0.7 + 1.5 * vT) * pow(max(1.0 - vT, 0.0), 0.85);
      r *= 1.0 + 0.16 * vT * sin(atan(p.y, p.x) * 3.0 + vT * 7.0 - uTime * 11.0);
      p.xy *= r;
      p.xy += vec2(sin(uTime * 13.0 - vT * 5.0 + seed), cos(uTime * 11.0 - vT * 4.0 + seed)) * 0.28 * vT * vT;
      vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
      // How far round towards the camera, judged across the flame, so it has a heart even seen from behind.
      mat3 turn = mat3(modelMatrix * instanceMatrix);
      vec3 axis = normalize(turn[2]);
      vec3 v = cameraPosition - wp.xyz;
      vFacing = abs(dot(normalize(turn * vec3(normal.xy, 0.0)), normalize(v - axis * dot(v, axis) + 1e-4)));
      gl_Position = seen() ? projectionMatrix * viewMatrix * wp : vec4(2.0, 2.0, 2.0, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    varying float vT;
    varying vec3 vColor;
    varying float vFacing;
    void main() {
      float k = vFacing - vT * 0.95;
      float w = fwidth(k) + 0.01;
      vec3 mid = vColor.b > vColor.r ? vec3(0.45, 0.82, 1.05) : vec3(1.05, 0.6, 0.06);
      vec3 c = mix(vColor, mid, smoothstep(-w, w, k - 0.2));
      c = mix(c, vec3(1.3, 1.2, 0.98), smoothstep(-w, w, k - 0.6));
      gl_FragColor = vec4(c, 1.0);
    }`,
  side: THREE.DoubleSide,
});
const MAX_FLAMES = 48;
const flameGeometry = () => new THREE.CylinderGeometry(1, 1, 1, 12, 7, true).translate(0, -0.5, 0).rotateX(Math.PI / 2);

/**
 * A soap bubble as you would paint one: a crisp rim, two brushed highlights, and nothing over the kart inside. The
 * instance colour's red is how much is left of it, 1 to 0: as it runs out the rim breaks into shorter and shorter
 * dashes, so it can be read without anything blinking.
 */
const bubbleMaterial = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uSeen: { value: -1 } },
  vertexShader: /* glsl */ `${SEEN}
    varying vec3 vN;
    varying vec3 vV;
    varying float vLeft;
    void main() {
      vLeft = instanceColor.r;
      mat4 m = viewMatrix * modelMatrix * instanceMatrix;
      vec4 mv = m * vec4(position, 1.0);
      vN = mat3(m) * normal;
      vV = -mv.xyz;
      gl_Position = projectionMatrix * mv;
      // Right at the lens it would be a wall of paint: leave it out.
      if (!seen() || length((m * vec4(0.0, 0.0, 0.0, 1.0)).xyz) < 4.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    varying vec3 vN;
    varying vec3 vV;
    varying float vLeft;
    void main() {
      vec3 v = normalize(vV);
      vec3 n = normalize(vN);
      float f = clamp(dot(n, v), 0.0, 1.0);
      // Where on the disc of the bubble this is, seen from the camera.
      vec2 q = (n - v * f).xy;
      float r = length(q);
      float a = atan(q.y, q.x);
      float w = fwidth(r) + 0.004;
      float dash = smoothstep(0.0, 0.06, vLeft * 1.12 - 0.06 - abs(fract(a * 1.9098593 + uTime * 0.25) - 0.5) * 2.0);
      float rim = smoothstep(0.935 - w, 0.935, r) * dash;
      float inner = smoothstep(0.80, 0.80 + w, r) * dash;
      float arc = max(smoothstep(0.045, 0.045 - w, abs(r - 0.7)) * step(abs(a - 2.25), 0.42), smoothstep(0.03, 0.03 - w, abs(r - 0.7)) * step(abs(a + 0.75), 0.2));
      vec3 c = mix(vec3(0.42, 0.75, 0.93), vec3(0.11, 0.48, 0.88), rim);
      c = mix(c, vec3(1.0, 0.95, 0.86), arc);
      gl_FragColor = vec4(c, max(max(rim * 0.95, inner * 0.38), max(arc * 0.95, 0.05)));
    }`,
  transparent: true,
  depthWrite: false,
});
const bubbleGeometry = () => new THREE.SphereGeometry(2.1, 28, 18);

/** Particles to make this frame for an emission rate per second: whole ones, and the fraction by chance. */
export function rate(perSecond: number, dt: number) {
  const f = perSecond * dt;
  const n = Math.floor(f);
  return n + (Math.random() < f - n ? 1 : 0);
}

const rnd = (a: number) => (Math.random() * 2 - 1) * a;
const SMOKE = [PAINT.paper, C('#e9dcc6'), C('#cfc4b8')];
const SPLASH = C('#bfe6f7');

export class Fx {
  readonly cloud = new Cloud(3072);
  readonly flames = placed(new THREE.InstancedMesh(flameGeometry(), flameMaterial, MAX_FLAMES));
  readonly bubbles = placed(new THREE.InstancedMesh(bubbleGeometry(), bubbleMaterial, 16));
  readonly group = new THREE.Group();
  /** Reduced motion: nothing pulses, flickers or streams past; every effect still says what it has to. */
  calm = false;
  time = 0;
  /** The last frame's step, for emission rates; karts are updated before the effects step. */
  dt = 1 / 60;
  /** Per kart, seconds left of a mini-turbo's flare. */
  readonly kickT: number[] = [];

  constructor() {
    this.group.add(this.cloud.mesh, this.flames.mesh, this.bubbles.mesh);
    this.bubbles.mesh.renderOrder = 4;
    active = this;
  }

  /** Compile the scene's shaders before the race starts, so its first frame and its first bomb do not stop to. */
  warm(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    renderer.compile(scene, camera);
  }

  /** Kept for the view, which sets it per viewport; quads are sized in the world and need no pixel scale. */
  setScale(_viewportHeight: number, _fov: number) {}

  update(dt: number) {
    this.time += dt;
    // Paused, nothing more is given off.
    this.dt = Math.min(dt, 0.1);
    this.cloud.update(dt);
    // Wrapped where every sin(uTime * whole number) in the shaders comes round seamlessly: a TV runs for hours,
    // and sin() of huge arguments loses precision on some graphics chips.
    const t = this.calm ? 0 : this.time % (32 * Math.PI);
    flameMaterial.uniforms.uTime.value = t;
    bubbleMaterial.uniforms.uTime.value = this.calm ? 0 : this.time % 400;
    this.flames.flush();
    this.bubbles.flush();
    for (let i = 0; i < this.kickT.length; i++) this.kickT[i] = Math.max(0, this.kickT[i] - dt);
  }

  clear() {
    this.cloud.clear();
    this.kickT.length = 0;
  }

  /** One particle. */
  emit(k: Kind, x: number, y: number, z: number, vx: number, vy: number, vz: number, color: THREE.Color, size = 1, life = 1, floor = -1e9) {
    this.cloud.emit(k, x, y, z, vx, vy, vz, color, size, life, floor);
  }

  /** A shape shown for this frame only, exactly here: something that follows a kart, say. `size` is in world units. */
  hold(k: Kind, x: number, y: number, z: number, turn: number, size: number, color: THREE.Color) {
    this.cloud.hold(k, x, y, z, turn, size, color);
  }

  /** `count` of a kind flying out from a point in every direction, a little upwards. */
  burst(k: Kind, x: number, y: number, z: number, count: number, speed: number, colors: THREE.Color[], size = 1, up = 0.4, floor = -1e9) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const e = Math.random() * Math.PI - Math.PI / 2;
      const s = speed * (0.35 + Math.random() * 0.65);
      const h = Math.cos(e) * s;
      this.emit(k, x, y, z, Math.cos(a) * h, Math.abs(Math.sin(e)) * s + up * speed, Math.sin(a) * h, colors[i % colors.length], size, 1, floor);
    }
  }

  // ---------------------------------------------------------------- set pieces

  /** A Pop Bomb or a paper jet going off, round the star of card that items3d.ts puts there: a party popper. */
  explosion(x: number, y: number, z: number) {
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const s = 13 + Math.random() * 5;
      this.emit(P.puff, x + Math.cos(a) * 2, y + 0.7, z + Math.sin(a) * 2, Math.cos(a) * s, 1 + Math.random() * 2, Math.sin(a) * s, SMOKE[i % 3], 2.6, 1.3);
    }
    this.burst(P.scrap, x, y + 1, z, 34, 22, CANDY, 1, 0.55, y + 0.1);
    this.burst(P.ribbon, x, y + 1, z, 10, 20, CANDY, 1.1, 0.7);
    this.burst(P.crumb, x, y + 1, z, 16, 18, [PAINT.ink], 1.8, 0.5, y + 0.1);
  }

  splash(x: number, y: number, z: number, color = SPLASH) {
    this.emit(P.ring, x, y + 0.3, z, 0, 0, 0, PAINT.paper, 2.6, 1.6);
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 2 + Math.random() * 7;
      this.emit(P.drop, x + Math.cos(a), y, z + Math.sin(a), Math.cos(a) * s, 7 + Math.random() * 10, Math.sin(a) * s, i % 3 ? color : PAINT.paper, 1.7, 1.5);
    }
    for (let i = 0; i < 8; i++) this.emit(P.puff, x + rnd(2), y + 0.6, z + rnd(2), rnd(3), 2 + Math.random() * 2, rnd(3), PAINT.paper, 1.7, 1.2);
  }

  confetti(x: number, y: number, z: number, count = 80) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 4 + Math.random() * 10;
      this.emit(i % 5 ? P.confetti : P.ribbon, x, y, z, Math.cos(a) * s, 10 + Math.random() * 12, Math.sin(a) * s, CANDY[i % CANDY.length], 1, i % 5 ? 1 : 2.4);
    }
  }
}

/** The view's effects, for item models that leave trails. There is one view per page. */
export let active: Fx | null = null;
