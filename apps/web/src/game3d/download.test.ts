import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { packGlb } from '../../../../scripts/pack-models';

const dir = join(import.meta.dirname, '../../public/models');
const files = readdirSync(dir).map((f) => ({ f, data: readFileSync(join(dir, f)) }));

it('has every model packed (npm run pack:models)', () => {
  expect(files.filter(({ f, data }) => f.endsWith('.glb') && !packGlb(data).equals(data)).map(({ f }) => f)).toEqual([]);
});

it('sends all the models in under 12 MB', () => {
  const sent = files.reduce((n, { f, data }) => n + (f.endsWith('.webp') ? data.length : gzipSync(data).length), 0);
  expect(sent / 1e6).toBeLessThan(12);
});
