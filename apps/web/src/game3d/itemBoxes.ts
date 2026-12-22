/**
 * Item boxes: parcels in mustard card tied with ribbon, hanging over the road, bobbing and turning. Taken, one is
 * torn open (the scraps are particles) and gone; it springs back with an overshoot and a few stars. One instanced
 * draw for every box on the track.
 */
import * as THREE from 'three';
import { P, PAINT, type Fx } from './fx';
import { model, toyMaterial } from './models';

/** A piece of an item model, or a plain shape if the model did not load. */
export const piece = (name: string, node: string, plain: () => THREE.BufferGeometry) => model(name)?.pieces.get(node)?.[0] ?? plain();

/** The models' material for instances: each copy's colour goes on the parts left white to be painted, and nowhere else. */
export function itemMaterial(name: string, plain: THREE.Color): THREE.Material {
  const m = model(name);
  if (!m) return new THREE.MeshStandardMaterial({ color: plain, roughness: 0.5 });
  const mat = toyMaterial(m);
  const paint = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, renderer) => {
    paint.call(mat, s, renderer);
    s.fragmentShader = s.fragmentShader
      .replace('#include <color_fragment>', '#ifdef USE_COLOR\ndiffuseColor.rgb *= mix(vec3(1.0), vColor.rgb, toyMask.r);\n#endif')
      // Felt takes a colour too, and is not lacquered.
      .replace('material.clearcoat *= min(toyMask.r + toyMask.g, 1.0);', 'material.clearcoat *= roughnessFactor < 0.5 ? toyMask.r : 0.0;');
  };
  mat.customProgramCacheKey = () => 'toy-item';
  return mat;
}

/** Seconds of the respawn countdown spent growing back. */
const GROW = 0.4;

const easeOutBack = (x: number) => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2;

const WHITE = new THREE.Color('#ffffff');
const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const tmpS = new THREE.Vector3();
const tmpP = new THREE.Vector3();

export interface BoxState {
  x: number;
  y: number;
  z: number;
  respawn: number;
}

export class ItemBoxes {
  readonly mesh: THREE.InstancedMesh;
  private prev: Float32Array;
  private t = 0;

  constructor(count: number) {
    const n = Math.max(1, count);
    this.mesh = new THREE.InstancedMesh(piece('item_box', 'box', () => new THREE.BoxGeometry(2.1, 2.1, 2.1)), itemMaterial('item_box', PAINT.mustard), n);
    // Their matrices change every frame; one bounding sphere for the lot would be stale.
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.count = count;
    // White, like the other items': with a colour of their own they all share one shader, and one for shadows.
    for (let i = 0; i < n; i++) this.mesh.setColorAt(i, WHITE);
    this.prev = new Float32Array(n);
  }

  update(boxes: readonly BoxState[], dt: number, fx: Fx | null) {
    this.t += dt;
    const t = this.t;
    const still = fx?.calm ? 0.35 : 1;
    boxes.forEach((b, i) => {
      // Gone while the countdown runs, then grows back with an overshoot.
      const u = b.respawn > 0 ? (b.respawn < GROW ? 1 - b.respawn / GROW : 0) : 1;
      const s = Math.max(0.0001, u < 1 ? easeOutBack(u) : 1);
      if (fx && this.prev[i] >= GROW && b.respawn < GROW && b.respawn > 0) this.respawned(fx, b);
      this.prev[i] = b.respawn;
      tmpP.set(b.x, b.y + 1.75 + Math.sin(t * 2 + i) * 0.2 * still, b.z);
      // Upright, so the bow is always on top: swinging a little as if on a string.
      tmpE.set(Math.sin(t * 1.7 + i) * 0.1 * still, t * 1.1 * still + i * 0.9, Math.cos(t * 1.4 + i * 2) * 0.1 * still);
      this.mesh.setMatrixAt(i, tmpM.compose(tmpP, tmpQ.setFromEuler(tmpE), tmpS.setScalar(s)));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** A box coming back. */
  private respawned(fx: Fx, b: BoxState) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      fx.emit(i % 2 ? P.star : P.dot, b.x + Math.cos(a), b.y + 1.9, b.z + Math.sin(a), Math.cos(a) * 5, 4, Math.sin(a) * 5, i % 2 ? PAINT.mustard : PAINT.lagoon, 0.9);
    }
  }
}
