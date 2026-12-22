/**
 * Makes the models Blender wrote quicker to download, in place: rounds their geometry to steps too small to see, so
 * the server's compression has something to bite on. Safe to run twice. Run it after building any model:
 *
 *   npm run pack:models
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Smallest step per attribute, all powers of two so the numbers end in zeros: half a millimetre on a kart, a third of a degree, a sixteenth of a texel. */
const STEP: Record<string, number> = { POSITION: 2 ** -11, NORMAL: 2 ** -7, TEXCOORD_0: 2 ** -14 };

interface Gltf {
  meshes: { primitives: { attributes: Record<string, number> }[] }[];
  accessors: { bufferView: number; byteOffset?: number; componentType: number; count: number; type: string; min?: number[]; max?: number[] }[];
  bufferViews: { byteOffset?: number; byteStride?: number }[];
}

/** Round every vertex of a GLB; the same file comes back, byte for byte the same size. */
export function packGlb(glb: Buffer): Buffer {
  const out = Buffer.from(glb);
  const jsonLength = out.readUInt32LE(12);
  const gltf = JSON.parse(out.toString('utf8', 20, 20 + jsonLength)) as Gltf;
  const bin = 20 + jsonLength + 8;
  const done = new Set<number>();
  for (const { attributes } of gltf.meshes.flatMap((m) => m.primitives)) {
    for (const [name, id] of Object.entries(attributes)) {
      const step = STEP[name];
      const a = gltf.accessors[id];
      const view = gltf.bufferViews[a.bufferView];
      if (!step || done.has(id)) continue;
      if (a.componentType !== 5126 || view.byteStride) throw new Error(`${name} is not plain packed floats`);
      done.add(id);
      const start = bin + (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
      const n = a.count * (a.type === 'VEC3' ? 3 : 2);
      for (let i = 0; i < n; i++) out.writeFloatLE(Math.round(out.readFloatLE(start + i * 4) / step) * step + 0, start + i * 4);
    }
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = join(import.meta.dirname, '../apps/web/public/models');
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.glb'))) writeFileSync(join(dir, f), packGlb(readFileSync(join(dir, f))));
}
