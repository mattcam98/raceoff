/**
 * Props made in Blender (art/blender/kit_*.py). A kit is one model holding many things that share one set of
 * textures, so every copy of everything in it merges into a few draws; what varies between copies is a colour,
 * carried per vertex and shown only where the kit's mask asks for it.
 */
import * as THREE from 'three';
import { shareResource } from './kit';
import { model, toyMaterial } from './models';
import { mesh } from './propKit';
import { roomUniforms } from './rooms';

/** Which kit each modelled prop is in, and the colour it is when the track does not say. */
export const KIT_OF: Record<string, { kit: string; tint?: string }> = {
  carton: { kit: 'kit_breakfast' },
  mug: { kit: 'kit_breakfast', tint: '#f0563c' },
  teapot: { kit: 'kit_breakfast' },
  toaster: { kit: 'kit_breakfast' },
  pencilcup: { kit: 'kit_desk', tint: '#1f9d92' },
  globe: { kit: 'kit_desk' },
  mouse: { kit: 'kit_desk', tint: '#f3efe6' },
  duck: { kit: 'kit_bath', tint: '#ffcf33' },
  soap: { kit: 'kit_bath', tint: '#ff9fb4' },
  bottle: { kit: 'kit_bath', tint: '#8a4fd0' },
  castle: { kit: 'kit_garden' },
  bucket: { kit: 'kit_garden', tint: '#3d9bff' },
  gnome: { kit: 'kit_garden' },
  teddy: { kit: 'kit_toys' },
  rings: { kit: 'kit_toys' },
  drum: { kit: 'kit_garage', tint: '#2a9d8f' },
  toolbox: { kit: 'kit_garage' },
  cone: { kit: 'kit_garage' },
};

const materials = new Map<string, THREE.Material>();

/** The one material for everything in a kit: the toy material, tinted per vertex. `bounce` makes instances hop on the spot, each in its own time. */
export function kitMaterial(kit: string, bounce = false): THREE.Material {
  const key = `${kit}|${bounce}`;
  let m = materials.get(key);
  if (!m) {
    const toy = toyMaterial(model(kit)!);
    toy.clearcoat = 0;
    toy.vertexColors = !bounce;
    const base = toy.onBeforeCompile;
    toy.onBeforeCompile = (s, r) => {
      base.call(toy, s, r);
      s.fragmentShader = s.fragmentShader.replace(
        '#include <color_fragment>',
        '#if defined(USE_COLOR) || defined(USE_INSTANCING_COLOR)\ndiffuseColor.rgb *= mix(vec3(1.0), vColor.rgb, toyMask.r);\n#endif',
      );
      if (bounce) {
        s.uniforms.uTime = roomUniforms.uTime;
        s.vertexShader = s.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uTime;')
          // Hops on a seventh of a second's beat of their own; the time wraps where every rate has come full circle.
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat hop = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 2.3;\ntransformed.y += 0.55 * pow(abs(sin(mod(uTime, 314.159265) * (3.0 + floor(fract(hop) * 3.0) * 0.5) + hop)), 2.0) * step(0.35, fract(hop * 0.37));');
      }
    };
    toy.customProgramCacheKey = () => `kit${bounce}`;
    m = shareResource(toy);
    materials.set(key, m);
  }
  return m;
}

/** One thing out of a kit, or null if the kit did not load. `tint` colours the parts its mask leaves white; `far` takes the plainer version, for things across the room. */
export function kitPiece(kit: string, piece: string, tint = '#ffffff', far = false): THREE.Mesh | null {
  const g = model(kit)?.pieces.get(piece)?.[far ? 1 : 0];
  if (!g) return null;
  const o = mesh(g, kitMaterial(kit));
  o.userData.tint = new THREE.Color(tint);
  return o;
}

/** The modelled version of a prop, or null if it has none or its kit did not load. */
export function modelled(kind: string, v?: string | number, far = false): THREE.Object3D | null {
  const k = KIT_OF[kind];
  return k ? kitPiece(k.kit, kind, typeof v === 'string' && v.startsWith('#') ? v : k.tint, far) : null;
}

/** Many copies of one small thing in one draw, each its own colour and hopping in its own time: a crowd. */
export function crowd(kit: string, piece: string, places: { m: THREE.Matrix4; tint: string }[]): THREE.InstancedMesh | null {
  const g = model(kit)?.pieces.get(piece)?.[0];
  if (!g || !places.length) return null;
  const inst = new THREE.InstancedMesh(g, kitMaterial(kit, true), places.length);
  const c = new THREE.Color();
  places.forEach((p, i) => {
    inst.setMatrixAt(i, p.m);
    inst.setColorAt(i, c.set(p.tint));
  });
  inst.computeBoundingSphere();
  inst.castShadow = false;
  inst.receiveShadow = true;
  inst.userData.dynamic = true;
  return inst;
}
