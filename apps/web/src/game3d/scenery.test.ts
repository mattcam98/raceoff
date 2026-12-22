import * as THREE from 'three';
import { expect, it } from 'vitest';
import { scenery } from './kit';
import { rbox, satin, sweep, turn, v3 } from './propKit';

const triangles = (o: THREE.Mesh) => (o.geometry.index ?? o.geometry.attributes.position).count / 3;
const size = (o: THREE.Mesh) => new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());

it('builds scenery across the room from under half the triangles, at the same size, and only while asked to', () => {
  const m = satin('#ffffff');
  const build = () => [rbox(20, 5, 3, 0.4, m), turn([[0, 0], [4, 1], [4, 9], [0, 9]], m), sweep([v3(0, 0, 0), v3(4, 6, 0), v3(9, 6, 0)], 0.6, m)];
  const near = build();
  const far = scenery(build);
  far.forEach((o, i) => {
    expect(triangles(o)).toBeLessThan(triangles(near[i]) / 2);
    expect(size(o).distanceTo(size(near[i]))).toBeLessThan(0.4);
  });
  expect(() => scenery(() => { throw new Error('no'); })).toThrow('no');
  expect(triangles(build()[0])).toBe(triangles(near[0]));
});
