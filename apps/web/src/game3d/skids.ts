/**
 * What wheels leave on the ground: dark rubber on the road and pale scuffs on
 * rough ground, wearing away over a few seconds, and the brush strokes of wet
 * paint behind a boost, gone in under one. One ring buffer of quads, each joined to the one before so a mark
 * curves smoothly; the fade is worked out on the GPU, so the buffer is only
 * touched when a mark is laid. One draw.
 */
import * as THREE from 'three';

const MAX = 1600;
const LIFE = 8;
const WIDTH = 0.44;

/** What a mark is made of: `tone` in `mark`. */
export const TONE = { rubber: 0, scuff: 1, warm: 2, cool: 3, candy: 4 } as const;
/** Seconds a brush stroke lasts. */
const PAINT_LIFE = 0.45;

const VERT = /* glsl */ `
  attribute vec4 aMark;
  uniform float uTime;
  varying float vLeft;
  varying float vStrength;
  varying float vAcross;
  varying float vAlong;
  varying float vTone;
  void main() {
    // aMark: born, strength, tone, and which side (-1, 1) plus how far along.
    float life = aMark.z > 1.5 ? ${PAINT_LIFE.toFixed(2)} : ${LIFE}.0;
    vLeft = 1.0 - (uTime - aMark.x) / life;
    vStrength = aMark.y;
    vTone = aMark.z;
    vAcross = sign(aMark.w);
    vAlong = abs(aMark.w);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const FRAG = /* glsl */ `
  varying float vLeft;
  varying float vStrength;
  varying float vAcross;
  varying float vAlong;
  varying float vTone;
  void main() {
    if (vLeft <= 0.0) discard;
    float side = abs(vAcross);
    if (vTone < 1.5) {
      // A clean-edged stripe with the ribs of a tread along it.
      float edge = 1.0 - smoothstep(0.72, 0.92, side);
      float tread = 0.92 + 0.08 * sin(vAlong * 20.0);
      gl_FragColor = vec4(mix(vec3(0.03, 0.026, 0.045), vec3(0.42, 0.38, 0.33), vTone), vStrength * edge * tread * min(1.0, vLeft * 2.0));
      return;
    }
    // Paint: bristle lines, narrowing and running dry as it ages.
    float bristle = 0.5 + 0.25 * sin(vAcross * 17.0) + 0.25 * sin(vAcross * 31.0 + sin(vAlong * 1.7));
    float edge = 0.24 + 0.3 * vLeft + 0.04 * sin(vAlong * 5.3) + 0.03 * sin(vAlong * 11.0);
    if (side > edge || bristle > vLeft * 1.7 + 0.1) discard;
    float band = floor(mod(vAlong * 0.55, 4.0));
    vec3 candy = band < 1.0 ? vec3(0.89, 0.06, 0.026) : band < 2.0 ? vec3(1.0, 0.53, 0.027) : band < 3.0 ? vec3(0.1, 0.48, 0.07) : vec3(0.105, 0.48, 0.87);
    vec3 warm = side < 0.32 ? vec3(1.0, 0.53, 0.027) : vec3(0.89, 0.09, 0.03);
    vec3 cool = side < 0.32 ? vec3(0.75, 0.9, 0.95) : vec3(0.105, 0.48, 0.87);
    gl_FragColor = vec4(vTone < 2.5 ? warm : vTone < 3.5 ? cool : candy, 0.94);
  }`;

interface End {
  x: number;
  y: number;
  z: number;
  /** The last quad's far corners, so the next one starts where it ended. */
  lx: number;
  lz: number;
  rx: number;
  rz: number;
  along: number;
  joined: boolean;
}

export class Skids {
  readonly mesh: THREE.Mesh;
  private pos = new Float32Array(MAX * 4 * 3);
  private mark4 = new Float32Array(MAX * 4 * 4);
  private next = 0;
  private last = new Map<number, End>();
  private geo = new THREE.BufferGeometry();
  private material: THREE.ShaderMaterial;
  private time = 0;

  constructor() {
    const idx = new Uint32Array(MAX * 6);
    for (let i = 0; i < MAX; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    this.geo.setIndex(new THREE.BufferAttribute(idx, 1));
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    // Nothing is drawn until laid: born far in the past.
    for (let i = 0; i < MAX * 4; i++) this.mark4[i * 4] = -1e9;
    this.geo.setAttribute('aMark', new THREE.BufferAttribute(this.mark4, 4).setUsage(THREE.DynamicDrawUsage));
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.material = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.mesh = new THREE.Mesh(this.geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }

  /**
   * Lay a mark from where wheel `key` was last to (x, y, z). Pass `on = false` to lift the wheel.
   * `tone` says what it is made of: see TONE.
   */
  mark(key: number, x: number, y: number, z: number, on: boolean, strength = 0.5, tone: number = TONE.rubber) {
    let prev = this.last.get(key);
    if (!on) {
      if (prev) prev.joined = false;
      return;
    }
    if (!prev) {
      prev = { x, y, z, lx: 0, lz: 0, rx: 0, rz: 0, along: 0, joined: false };
      this.last.set(key, prev);
    }
    const dx = x - prev.x;
    const dz = z - prev.z;
    const len = Math.hypot(dx, dz);
    // A fresh mark, or a jump in position (a respawn, a teleport): start from here.
    if (!prev.joined || len > 4) {
      prev.x = x;
      prev.y = y;
      prev.z = z;
      prev.along = 0;
      prev.lx = NaN;
      prev.joined = true;
      return;
    }
    // Paint is laid at speed: longer pieces, so boosts do not use up the ring.
    if (len < (tone >= TONE.warm ? 0.9 : 0.35)) return;
    const nx = (-dz / len) * (WIDTH / 2);
    const nz = (dx / len) * (WIDTH / 2);
    const i = this.next;
    this.next = (this.next + 1) % MAX;
    // Start from the end of the last quad when there is one, so the stripe has no gaps on a curve.
    const fresh = Number.isNaN(prev.lx);
    const ya = prev.y + 0.11;
    const yb = y + 0.11;
    const p4 = this.pos;
    const o = i * 12;
    p4[o] = fresh ? prev.x - nx : prev.lx;
    p4[o + 1] = ya;
    p4[o + 2] = fresh ? prev.z - nz : prev.lz;
    p4[o + 3] = fresh ? prev.x + nx : prev.rx;
    p4[o + 4] = ya;
    p4[o + 5] = fresh ? prev.z + nz : prev.rz;
    p4[o + 6] = x - nx;
    p4[o + 7] = yb;
    p4[o + 8] = z - nz;
    p4[o + 9] = x + nx;
    p4[o + 10] = yb;
    p4[o + 11] = z + nz;
    const a0 = prev.along + 0.001;
    const a1 = a0 + len;
    for (let v = 0; v < 4; v++) {
      const m = i * 16 + v * 4;
      this.mark4[m] = this.time;
      this.mark4[m + 1] = strength;
      this.mark4[m + 2] = tone;
      this.mark4[m + 3] = (v < 2 ? a0 : a1) * (v % 2 ? 1 : -1);
    }
    prev.x = x;
    prev.y = y;
    prev.z = z;
    prev.lx = x - nx;
    prev.lz = z - nz;
    prev.rx = x + nx;
    prev.rz = z + nz;
    prev.along = a1;
    const p = this.geo.attributes.position as THREE.BufferAttribute;
    const m = this.geo.attributes.aMark as THREE.BufferAttribute;
    // Only the quads laid this frame go up to the GPU.
    p.addUpdateRange(i * 12, 12);
    m.addUpdateRange(i * 16, 16);
    p.needsUpdate = m.needsUpdate = true;
  }

  update(dt: number) {
    this.time += dt;
    this.material.uniforms.uTime.value = this.time;
  }

  clear() {
    for (let i = 0; i < MAX * 4; i++) this.mark4[i * 4] = -1e9;
    const m = this.geo.attributes.aMark as THREE.BufferAttribute;
    m.clearUpdateRanges();
    m.needsUpdate = true;
    this.last.clear();
  }
}
