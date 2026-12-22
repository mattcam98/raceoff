import { readFileSync } from 'node:fs';
import { FOOTPRINTS, getTrack, TRACK_DEFS } from '@raceoff/game';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { bake } from './kit';
import { MODELS } from './models';
import { openGround } from './propClutter';
import { KIT_OF } from './propModels';
import { boardPlaces, crowdPlaces } from './propTrackside';
import { THEMES } from './themes';
import { BARRIERS } from './world';

const dir = new URL('../../public/models/', import.meta.url);

/** The points of one piece of a model, read straight from its GLB. */
function points(file: string, piece: string): THREE.Vector3[] {
  const b = readFileSync(new URL(`${file}.glb`, dir));
  const len = b.readUInt32LE(12);
  const gltf = JSON.parse(b.toString('utf8', 20, 20 + len));
  const node = gltf.nodes.find((n: { name: string }) => n.name === piece);
  if (!node) return [];
  const acc = gltf.accessors[gltf.meshes[node.mesh].primitives[0].attributes.POSITION];
  const view = gltf.bufferViews[acc.bufferView];
  const at = 20 + len + 8 + (view.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  const step = view.byteStride ?? 12;
  return Array.from({ length: acc.count }, (_, i) => new THREE.Vector3(b.readFloatLE(at + i * step), b.readFloatLE(at + i * step + 4), b.readFloatLE(at + i * step + 8)));
}

describe('modelled props', () => {
  // A kart with its driver stands about this tall: above it a spout or a leaf may reach out over the road.
  const KART = 2.6;
  for (const [kind, { kit }] of Object.entries(KIT_OF)) {
    it(`${kind} fills its footprint at kart height and stays inside it`, () => {
      expect(MODELS as readonly string[]).toContain(kit);
      const fp = FOOTPRINTS[kind];
      const all = points(kit, kind);
      expect(all.length).toBeGreaterThan(0);
      expect(Math.min(...all.map((p) => p.y))).toBeCloseTo(0, 0);
      const low = all.filter((p) => p.y < KART);
      if ('c' in fp) {
        const r = Math.max(...low.map((p) => Math.hypot(p.x, p.z)));
        expect(r).toBeLessThan(fp.c + 0.15);
        expect(r).toBeGreaterThan(fp.c * 0.85);
      } else {
        const [w, d] = [Math.max(...low.map((p) => Math.abs(p.x))), Math.max(...low.map((p) => Math.abs(p.z)))];
        expect(w).toBeLessThan(fp.b[0] + 0.35);
        expect(d).toBeLessThan(fp.b[1] + 0.35);
        expect(w).toBeGreaterThan(fp.b[0] * 0.85);
        expect(d).toBeGreaterThan(fp.b[1] * 0.85);
      }
    });
  }
});

describe('modelled barriers', () => {
  it('cover every wall the tracks use, with a piece for every letter of the pattern', () => {
    for (const { wall } of Object.values(THEMES)) {
      const b = BARRIERS[wall];
      expect(b, wall).toBeDefined();
      expect(MODELS as readonly string[]).toContain(`wall_${wall}`);
      for (const piece of new Set(b.pattern)) {
        for (const lod of ['', '_lod1', '_lod2']) {
          const p = points(`wall_${wall}`, piece + lod);
          expect(p.length, `${wall} ${piece}${lod}`).toBeGreaterThan(0);
          // Low enough to see over from the kart behind.
          expect(Math.max(...p.map((v) => v.y))).toBeLessThan(2.3);
        }
      }
    }
  });
});

describe('trackside dressing', () => {
  for (const id of Object.keys(TRACK_DEFS)) {
    it(`keeps its boards and crowd off everywhere karts race on ${id}`, () => {
      const track = getTrack(id);
      const open = openGround(track, 1.2);
      const boards = boardPlaces(track);
      const fans = crowdPlaces(track);
      expect(boards.length).toBeGreaterThan(0);
      expect(fans.length).toBeGreaterThan(10);
      for (const p of [...boards, ...fans]) expect(open(p.x, p.z)).toBe(true);
    });
  }
});

describe('bake', () => {
  it('joins plain things of any finish into one mesh that remembers each colour and finish', () => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ color: '#ff0000', roughness: 0.2, metalness: 1 })));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ color: '#00ff00', roughness: 0.9, metalness: 0 })));
    const out = bake(g);
    expect(out.children.length).toBe(1);
    const { uv, color } = (out.children[0] as THREE.Mesh).geometry.attributes;
    expect([uv.getX(0), uv.getY(0), color.getX(0)].map((v) => +v.toFixed(2))).toEqual([0.2, 1, 1]);
    expect([uv.getX(24), uv.getY(24), color.getX(24)].map((v) => +v.toFixed(2))).toEqual([0.9, 0, 0]);
  });
});
