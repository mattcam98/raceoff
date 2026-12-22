/**
 * The models made in Blender (see art/README.md): loading, the material they
 * share, and putting their pieces together.
 *
 * A model is one GLB of rigid pieces plus its textures. Pieces that move are
 * joined into a single mesh with one bone each, so a whole driver is one draw.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { shareResource } from './kit';

/** Everything a race may need. A model that fails to load leaves its procedural stand-in. */
export const MODELS = [
  'kart_racer', 'kart_buggy', 'kart_truck', 'wheel_slick', 'wheel_knobbly', 'char_zip', 'char_bonk', 'char_volt', 'char_duckie', 'char_mochi', 'char_hopper', 'char_pebble', 'char_ember', 'item_box', 'items',
  'wall_sugar', 'wall_pencil', 'wall_soap', 'wall_stone', 'wall_block', 'wall_tire',
  'kit_trackside', 'kit_breakfast', 'kit_desk', 'kit_bath', 'kit_garden', 'kit_toys', 'kit_garage',
] as const;

export interface Model {
  /** Geometry of each piece by detail level, nearest first. */
  pieces: Map<string, THREE.BufferGeometry[]>;
  /** Where each piece's origin sits in the model. */
  pivots: Map<string, THREE.Vector3>;
  color: THREE.Texture;
  normal: THREE.Texture;
  orm: THREE.Texture;
  mask: THREE.Texture | null;
}

const models = new Map<string, Model>();
export const model = (name: string): Model | null => models.get(name) ?? null;

const url = (file: string) => `/models/${file}`;

async function load(name: string): Promise<void> {
  const info = (await (await fetch(url(`${name}.json`))).json()) as { mask: boolean };
  const textures = new THREE.TextureLoader();
  const texture = async (suffix: string, colour: boolean) => {
    const t = shareResource(await textures.loadAsync(url(`${name}_${suffix}.webp`)));
    // glTF texture coordinates start at the top.
    t.flipY = false;
    t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 4;
    return t;
  };
  const [gltf, color, normal, orm, mask] = await Promise.all([new GLTFLoader().loadAsync(url(`${name}.glb`)), texture('c', true), texture('n', false), texture('o', false), info.mask ? texture('m', false) : null]);
  const pieces = new Map<string, THREE.BufferGeometry[]>();
  const pivots = new Map<string, THREE.Vector3>();
  gltf.scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const [, piece, lod] = /^(.*?)(?:_lod(\d))?$/.exec(o.name)!;
    if (!pieces.has(piece)) pieces.set(piece, []);
    pieces.get(piece)![Number(lod ?? 0)] = shareResource(mesh.geometry);
    if (!lod) pivots.set(piece, o.position.clone());
  });
  models.set(name, { pieces, pivots, color, normal, orm, mask });
}

let loading: Promise<void> | null = null;
/** Load every model once. Never fails and never takes longer than `limit`: the game can run without them. */
export function loadModels(limit = 10_000): Promise<void> {
  loading ??= Promise.all(MODELS.map((n) => load(n).catch((e) => console.warn(`Model ${n} did not load`, e)))).then(() => undefined);
  return Promise.race([loading, new Promise<void>((r) => setTimeout(r, limit))]);
}

// ---------------------------------------------------------------- material

const NO_MASK = shareResource(new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1));
NO_MASK.needsUpdate = true;

/**
 * The one material for modelled things: baked colour, relief, occlusion and finish. Where the mask says so
 * (R main paint, G trim, B glowing) it takes the kart's own colours under a clear lacquer.
 */
export function toyMaterial(m: Model, o: { tint?: string; trim?: string; glow?: number; sheen?: number } = {}): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    map: m.color, normalMap: m.normal, aoMap: m.orm, roughnessMap: m.orm, metalnessMap: m.orm, roughness: 1, metalness: 1,
    clearcoat: o.sheen ? 0 : 1, clearcoatRoughness: 0.07, sheen: o.sheen ?? 0, sheenRoughness: 0.5, sheenColor: new THREE.Color('#fff2e0'),
  });
  const uniforms = {
    uMask: { value: m.mask ?? NO_MASK },
    uTint: { value: new THREE.Color(o.tint ?? '#ffffff') },
    uTrim: { value: new THREE.Color(o.trim ?? '#ffffff') },
    uGlow: { value: o.glow ?? 3 },
  };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uMask;\nuniform vec3 uTint;\nuniform vec3 uTrim;\nuniform float uGlow;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nvec3 toyMask = texture2D(uMask, vMapUv).rgb;\ndiffuseColor.rgb *= mix(vec3(1.0), uTint, toyMask.r) * mix(vec3(1.0), uTrim, toyMask.g);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * toyMask.b * uGlow;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= min(toyMask.r + toyMask.g, 1.0);\n#endif');
  };
  mat.customProgramCacheKey = () => 'toy';
  mat.userData = { paint: true };
  return mat;
}

// ---------------------------------------------------------------- pieces to one mesh

export interface Piece {
  geometry: THREE.BufferGeometry;
  bone: number;
  /** Flip left to right: the other arm. */
  mirror?: boolean;
}

/** Join rigid pieces into one geometry, every vertex following its piece's bone. */
export function mergeRigid(list: Piece[]): THREE.BufferGeometry {
  const verts = list.reduce((n, p) => n + p.geometry.getAttribute('position').count, 0);
  const position = new Float32Array(verts * 3);
  const normal = new Float32Array(verts * 3);
  const uv = new Float32Array(verts * 2);
  const skinIndex = new Uint8Array(verts * 4);
  const skinWeight = new Uint8Array(verts * 4);
  const index: number[] = [];
  let base = 0;
  for (const { geometry: g, bone, mirror } of list) {
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const t = g.getAttribute('uv');
    const x = mirror ? -1 : 1;
    for (let i = 0; i < p.count; i++) {
      const v = base + i;
      position.set([p.getX(i) * x, p.getY(i), p.getZ(i)], v * 3);
      normal.set([n.getX(i) * x, n.getY(i), n.getZ(i)], v * 3);
      uv.set([t.getX(i), t.getY(i)], v * 2);
      skinIndex[v * 4] = bone;
      skinWeight[v * 4] = 255;
    }
    const idx = g.index!;
    for (let i = 0; i < idx.count; i += 3) {
      // Mirroring turns a triangle inside out; swapping two corners turns it back.
      index.push(base + idx.getX(i), base + idx.getX(mirror ? i + 2 : i + 1), base + idx.getX(mirror ? i + 1 : i + 2));
    }
    base += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(position, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
  out.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4, true));
  out.setIndex(index);
  return out;
}

/** Metres from the camera at which each lower level of detail takes over. */
const LOD_AT = [0, 20, 55];
const merged = new Map<string, THREE.BufferGeometry[]>();

/**
 * One mesh (with its lower-detail versions) whose pieces follow `bones`. The merged geometry is made once per
 * `key` and shared; `reach` is how far from the parent's origin any piece can get, for culling.
 */
export function rigidMesh(key: string, m: Model, parts: { piece: string; bone: number; mirror?: boolean }[], bones: THREE.Object3D[], material: THREE.Material, reach: number): THREE.LOD {
  let levels = merged.get(key);
  if (!levels) {
    levels = LOD_AT.map((_, i) => shareResource(mergeRigid(parts.map((p) => ({ geometry: m.pieces.get(p.piece)![i], bone: p.bone, mirror: p.mirror })))));
    merged.set(key, levels);
  }
  // Pieces are modelled about their own joint, so no inverse bind pose is needed.
  const skeleton = new THREE.Skeleton(bones as THREE.Bone[], bones.map(() => new THREE.Matrix4()));
  const lod = new THREE.LOD();
  levels.forEach((g, i) => {
    const mesh = new THREE.SkinnedMesh(g, material);
    mesh.bind(skeleton, new THREE.Matrix4());
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, reach * 0.4, 0), reach);
    mesh.castShadow = mesh.receiveShadow = true;
    lod.addLevel(mesh, LOD_AT[i], 0.1);
  });
  return lod;
}

/** A modelled object that never moves in itself: one mesh per piece named (all of them by default), with its lower-detail versions. */
export function modelProp(name: string, o: Parameters<typeof toyMaterial>[1] = {}, pieces?: string[]): THREE.Object3D | null {
  const m = model(name);
  if (!m) return null;
  const material = toyMaterial(m, o);
  const g = new THREE.Group();
  for (const piece of pieces ?? m.pieces.keys()) {
    const lod = new THREE.LOD();
    m.pieces.get(piece)!.forEach((geometry, i) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = mesh.receiveShadow = true;
      // Bigger things keep their detail for longer.
      lod.addLevel(mesh, LOD_AT[i] * Math.max(1, (geometry.boundingSphere ?? (geometry.computeBoundingSphere(), geometry.boundingSphere!)).radius / 2.5), 0.1);
    });
    lod.position.copy(m.pivots.get(piece)!);
    g.add(lod);
  }
  // Kept out of the static bake, which would throw the detail levels away.
  g.userData.dynamic = true;
  return g;
}

// ---------------------------------------------------------------- arms

/** Shoulder to elbow and elbow to wrist: UPPER and FORE in art/blender/toy.py. */
const UPPER = 0.36;
const FORE = 0.34;

export interface ArmBones {
  arm: THREE.Object3D;
  fore: THREE.Object3D;
  hand: THREE.Object3D;
  /** 1 on the +x side, -1 on the other. */
  side: number;
}

const dir = new THREE.Vector3();
const pole = new THREE.Vector3();
const elbow = new THREE.Vector3();
const axisX = new THREE.Vector3();
const axisY = new THREE.Vector3();
const axisZ = new THREE.Vector3();
const basis = new THREE.Matrix4();

/** Turn a piece that hangs along -y so it points from `a` to `b`, its front kept towards +z. */
function hang(o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) {
  o.position.copy(a);
  axisY.subVectors(a, b).normalize();
  axisZ.set(0, axisY.z > 0 ? -1 : 1, 0.35);
  axisX.crossVectors(axisY, axisZ).normalize();
  axisZ.crossVectors(axisX, axisY);
  o.quaternion.setFromRotationMatrix(basis.makeBasis(axisX, axisY, axisZ));
}

/** Bend an arm from `shoulder` so its hand is at `target`, the elbow out to the side and down. */
export function solveArm(a: ArmBones, shoulder: THREE.Vector3, target: THREE.Vector3) {
  dir.subVectors(target, shoulder);
  const d = Math.max(dir.length(), 1e-4);
  dir.divideScalar(d);
  // Out of reach the arm stretches a little, as a rubber toy's would.
  const stretch = Math.max(1, (d * 1.0005) / (UPPER + FORE));
  const u = UPPER * stretch;
  const f = FORE * stretch;
  const along = THREE.MathUtils.clamp((u * u - f * f + d * d) / (2 * d), -u, u);
  const out = Math.sqrt(Math.max(0, u * u - along * along));
  pole.set(a.side * 0.8, -0.6, -0.1).addScaledVector(dir, -pole.dot(dir)).normalize();
  elbow.copy(shoulder).addScaledVector(dir, along).addScaledVector(pole, out);
  hang(a.arm, shoulder, elbow);
  hang(a.fore, elbow, target);
  a.arm.scale.y = a.fore.scale.y = stretch;
  a.hand.position.copy(target);
  a.hand.quaternion.copy(a.fore.quaternion);
}
