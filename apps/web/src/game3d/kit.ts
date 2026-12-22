/**
 * A tiny modelling kit: cached materials and primitives that stand on the
 * ground at their origin, so props read like a recipe.
 */
import * as THREE from 'three';

const mats = new Map<string, THREE.Material>();

/** Geometries, materials and textures used by many objects: never freed along with any one of them. */
const sharedResources = new WeakSet<object>();
export function shareResource<T extends object>(r: T): T {
  sharedResources.add(r);
  return r;
}

/**
 * Free the GPU memory of everything under `root` that belongs to it alone: geometries, materials and the
 * textures those materials own. Shared resources (cached materials and textures, module-wide geometries)
 * are left alone. three keeps a geometry's buffers until it is disposed, even once nothing draws it.
 */
export function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    // Every sprite shares one geometry inside three.
    if (m.geometry && !(o as THREE.Sprite).isSprite && !sharedResources.has(m.geometry)) m.geometry.dispose();
    const list = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
    for (const material of list) {
      if (sharedResources.has(material)) continue;
      for (const value of Object.values(material)) {
        if ((value as THREE.Texture | null)?.isTexture && !sharedResources.has(value)) (value as THREE.Texture).dispose();
      }
      material.dispose();
    }
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) (o as THREE.SkinnedMesh).skeleton.dispose();
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
  });
}

export interface MatOpts {
  /** Glossiness on the old 0-120 Phong scale: 0 is matte, 120 polished. Turned into roughness. */
  shiny?: number;
  /** 0 for paint, plastic, food and cloth; 1 for bare metal. */
  metal?: number;
  emissive?: string;
  emissiveIntensity?: number;
  opacity?: number;
  map?: THREE.Texture;
  side?: THREE.Side;
  flat?: boolean;
}

/** Roughness for a glossiness on the 0-120 scale: matte things are rough, ceramic and plastic glossy. */
export const roughnessFor = (shiny = 0) => (shiny ? Math.max(0.1, 0.85 - 0.6 * Math.sqrt(shiny / 120)) : 0.82);

/** A physically based material by colour and finish, made once. */
export function mat(color: string, o: MatOpts = {}): THREE.Material {
  const key = `${color}|${o.shiny ?? 0}|${o.metal ?? 0}|${o.emissive ?? ''}|${o.emissiveIntensity ?? 1}|${o.opacity ?? 1}|${o.map?.uuid ?? ''}|${o.side ?? 0}|${o.flat ? 1 : 0}`;
  let m = mats.get(key);
  if (m) return m;
  const common = {
    color: new THREE.Color(color),
    map: o.map ?? null,
    transparent: (o.opacity ?? 1) < 1,
    opacity: o.opacity ?? 1,
    side: o.side ?? THREE.FrontSide,
    flatShading: o.flat ?? false,
    emissive: new THREE.Color(o.emissive ?? '#000000'),
    emissiveIntensity: o.emissiveIntensity ?? 1,
  };
  m = new THREE.MeshStandardMaterial({ ...common, roughness: roughnessFor(o.shiny), metalness: o.metal ?? 0 });
  if (common.transparent) (m as THREE.Material).depthWrite = false;
  mats.set(key, m);
  return shareResource(m);
}

let far = false;
/** Build things that are only ever seen from across the room: the shape helpers then use about half the steps. */
export function scenery<T>(build: () => T): T {
  far = true;
  try {
    return build();
  } finally {
    far = false;
  }
}
/** How many steps a curve asked to have `n` of gets: all of them near the track, half of them in the scenery. */
export const steps = (n: number, least = 6) => (far ? Math.min(n, Math.max(least, Math.round(n * 0.45))) : n);
export const isFar = () => far;

function mesh(geo: THREE.BufferGeometry, material: THREE.Material | THREE.Material[]) {
  const m = new THREE.Mesh(geo, material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

type Mat = THREE.Material | string;
const asMat = (m: Mat) => (typeof m === 'string' ? mat(m) : m);

/** A cylinder standing on y = 0. */
export function cyl(rTop: number, rBottom: number, h: number, m: Mat, segs = 20) {
  const g = new THREE.CylinderGeometry(rTop, rBottom, h, steps(segs));
  g.translate(0, h / 2, 0);
  return mesh(g, asMat(m));
}

/** A box standing on y = 0. */
export function box(w: number, h: number, d: number, m: Mat | THREE.Material[]) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(0, h / 2, 0);
  return mesh(g, Array.isArray(m) ? m : asMat(m));
}

export function ball(r: number, m: Mat, segs = 18) {
  segs = steps(segs, 8);
  const g = new THREE.SphereGeometry(r, segs, Math.max(8, Math.round(segs * 0.7)));
  return mesh(g, asMat(m));
}

export function torus(r: number, tube: number, m: Mat, arc = Math.PI * 2, segs = 28) {
  return mesh(new THREE.TorusGeometry(r, tube, steps(10, 5), steps(segs, 8), arc), asMat(m));
}

export function cone(r: number, h: number, m: Mat, segs = 16) {
  const g = new THREE.ConeGeometry(r, h, steps(segs));
  g.translate(0, h / 2, 0);
  return mesh(g, asMat(m));
}

/** A lathed profile, given as [radius, height] pairs from the bottom up. */
export function lathe(profile: [number, number][], m: Mat, segs = 32) {
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), steps(segs, 8));
  return mesh(g, asMat(m));
}

/** A rounded slab: a box with bevelled vertical edges. */
export function slab(w: number, h: number, d: number, r: number, m: Mat) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const z = -d / 2;
  r = Math.min(r, w / 2, d / 2);
  s.moveTo(x + r, z);
  s.lineTo(x + w - r, z);
  s.quadraticCurveTo(x + w, z, x + w, z + r);
  s.lineTo(x + w, z + d - r);
  s.quadraticCurveTo(x + w, z + d, x + w - r, z + d);
  s.lineTo(x + r, z + d);
  s.quadraticCurveTo(x, z + d, x, z + d - r);
  s.lineTo(x, z + r);
  s.quadraticCurveTo(x, z, x + r, z);
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelThickness: Math.min(r * 0.4, h * 0.2), bevelSize: Math.min(r * 0.4, h * 0.2), bevelSegments: steps(2, 1), curveSegments: steps(6, 3) });
  g.rotateX(Math.PI / 2);
  g.translate(0, h, 0);
  return mesh(g, asMat(m));
}

/** Place an object: position, then rotations in radians. Returns it for chaining. */
export function at<T extends THREE.Object3D>(o: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): T {
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  return o;
}

export function scaled<T extends THREE.Object3D>(o: T, sx: number, sy = sx, sz = sx): T {
  o.scale.set(sx, sy, sz);
  return o;
}

export function group(...children: THREE.Object3D[]) {
  const g = new THREE.Group();
  for (const c of children) g.add(c);
  return g;
}

/** A flat decal lying on the ground. */
export function decal(w: number, d: number, m: Mat, y = 0.04) {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  const o = mesh(g, asMat(m));
  o.castShadow = false;
  return o;
}

/**
 * Merge every static mesh under `root` into as few meshes as possible. Plain
 * coloured materials share one mesh, their colour, roughness and metalness
 * carried per vertex; textured, transparent and glowing materials keep their
 * own. A scene of hundreds of little parts draws in a few dozen calls.
 */
export function bake(root: THREE.Object3D, name = 'baked'): THREE.Group {
  root.updateMatrixWorld(true);
  interface Bucket {
    material: THREE.Material;
    geos: { g: THREE.BufferGeometry; color: THREE.Color | null }[];
    cast: boolean;
    receive: boolean;
  }
  const buckets = new Map<string, Bucket>();
  const keep: THREE.Object3D[] = [];
  /** Shared materials (one for each set of flags in userData, which karts use) that take colour and finish from the vertices, made for this bake only: one plain, one lacquered. */
  const shared = (m: THREE.MeshStandardMaterial): { key: string; make: () => THREE.Material } | null => {
    if (m.map || m.normalMap || m.roughnessMap || m.transparent || m.emissiveIntensity * (m.emissive.r + m.emissive.g + m.emissive.b) > 0) return null;
    const coat = (m as THREE.MeshPhysicalMaterial).clearcoat ?? 0;
    const key = `vc|${m.type}|${coat}|${m.flatShading ? 1 : 0}|${m.side}|${JSON.stringify(m.userData)}`;
    return {
      key,
      make: () => {
        const c = m.clone();
        c.color.set('#ffffff');
        c.vertexColors = true;
        // Nothing here is textured, so the uv holds roughness and metalness.
        c.onBeforeCompile = (s) => {
          s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFinish;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = uv;');
          s.fragmentShader = s.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec2 vFinish;')
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFinish.x;')
            .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;');
        };
        c.customProgramCacheKey = () => 'finish';
        return c;
      },
    };
  };
  const visit = (o: THREE.Object3D) => {
    // Anything marked dynamic moves or changes later: it stays a separate object, children and all.
    if (o.userData.dynamic) return void keep.push(o);
    for (const c of o.children) visit(c);
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    if (Array.isArray(m.material) || (m.material as THREE.Material).transparent) return void keep.push(m);
    const g = m.geometry.clone();
    g.applyMatrix4(m.matrixWorld);
    // Merging needs the same attributes everywhere: position, normal and uv.
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!g.attributes.normal) g.computeVertexNormals();
    const mat = m.material as THREE.MeshStandardMaterial;
    const sh = mat.isMeshStandardMaterial ? shared(mat) : null;
    if (sh) {
      const uv = new Float32Array(g.attributes.position.count * 2);
      for (let i = 0; i < uv.length; i += 2) {
        uv[i] = mat.roughness;
        uv[i + 1] = mat.metalness;
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    const key = sh ? sh.key : mat.uuid;
    let b = buckets.get(key);
    if (!b) {
      b = { material: sh ? sh.make() : mat, geos: [], cast: false, receive: false };
      buckets.set(key, b);
    }
    // Kit models carry a colour each on the mesh (see propModels).
    b.geos.push({ g, color: sh ? mat.color : (m.userData.tint ?? null) });
    b.cast ||= m.castShadow;
    b.receive ||= m.receiveShadow;
  };
  visit(root);
  const out = new THREE.Group();
  out.name = name;
  for (const b of buckets.values()) {
    for (const part of quarters(b.geos)) {
      const mm = new THREE.Mesh(mergeAll(part), b.material);
      mm.castShadow = b.cast;
      mm.receiveShadow = b.receive;
      mm.matrixAutoUpdate = false;
      out.add(mm);
    }
  }
  for (const o of keep) {
    // Keep its world placement now that it leaves its parent.
    o.matrixWorld.decompose(o.position, o.quaternion, o.scale);
    out.add(o);
  }
  return out;
}

type Part = { g: THREE.BufferGeometry; color: THREE.Color | null };

/** A finish with this many triangles or more is merged as four meshes, one per quarter of the ground it covers. */
const SPLIT_TRIANGLES = 15000;
const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;

/**
 * One merged mesh spanning the whole room is drawn by every view and the shadow map wherever they look: a heavy
 * finish is split into quarters by where its parts stand, so a chase camera skips the ones behind it.
 */
function quarters(geos: Part[]): Part[][] {
  let total = 0;
  for (const p of geos) total += tris(p.g);
  if (total < SPLIT_TRIANGLES || geos.length < 4) return [geos];
  const centres = geos.map((p) => {
    p.g.computeBoundingBox();
    return p.g.boundingBox!.getCenter(new THREE.Vector3());
  });
  const mid = new THREE.Vector3();
  for (const c of centres) mid.add(c);
  mid.divideScalar(centres.length);
  const out: Part[][] = [[], [], [], []];
  geos.forEach((p, i) => out[(centres[i].x < mid.x ? 0 : 1) + (centres[i].z < mid.z ? 0 : 2)].push(p));
  return out.filter((q) => q.length);
}

/** Merge parts into one indexed geometry: shared vertices stay shared, so each is shaded once, not per triangle. */
function mergeAll(geos: Part[]): THREE.BufferGeometry {
  let count = 0;
  let indices = 0;
  for (const { g } of geos) {
    count += g.attributes.position.count;
    indices += g.index ? g.index.count : g.attributes.position.count;
  }
  const index = new Uint32Array(indices);
  let k = 0;
  const colored = geos.some((x) => x.color);
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const col = colored ? new Float32Array(count * 3) : null;
  let o = 0;
  for (const { g, color } of geos) {
    const n = g.attributes.position.count;
    if (g.index) for (let i = 0; i < g.index.count; i++) index[k++] = g.index.getX(i) + o;
    else for (let i = 0; i < n; i++) index[k++] = i + o;
    pos.set(g.attributes.position.array as Float32Array, o * 3);
    nor.set(g.attributes.normal.array as Float32Array, o * 3);
    uv.set(g.attributes.uv.array as Float32Array, o * 2);
    if (col && color) {
      for (let i = (o + n) * 3, j = o * 3; j < i; j += 3) {
        col[j] = color.r;
        col[j + 1] = color.g;
        col[j + 2] = color.b;
      }
    }
    o += n;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setIndex(new THREE.BufferAttribute(index, 1));
  out.computeBoundingSphere();
  return out;
}
