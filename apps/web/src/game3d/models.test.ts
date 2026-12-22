import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { mergeRigid, solveArm } from './models';

const hangTip = (o: THREE.Object3D, length: number) => new THREE.Vector3(0, -length * o.scale.y, 0).applyQuaternion(o.quaternion).add(o.position);

describe('solveArm', () => {
  const arm = () => ({ arm: new THREE.Object3D(), fore: new THREE.Object3D(), hand: new THREE.Object3D(), side: 1 });

  it('joins shoulder, elbow and hand exactly when the hand is in reach', () => {
    const a = arm();
    const target = new THREE.Vector3(0.18, 0.42, 0.55);
    solveArm(a, new THREE.Vector3(0.33, 0.6, 0.02), target);
    expect(hangTip(a.arm, 0.36).distanceTo(a.fore.position)).toBeLessThan(1e-5);
    expect(hangTip(a.fore, 0.34).distanceTo(target)).toBeLessThan(1e-5);
    expect(a.hand.position.distanceTo(target)).toBeLessThan(1e-5);
  });

  it('stretches, and never breaks, when the hand is out of reach', () => {
    const a = arm();
    const target = new THREE.Vector3(0.2, 0.4, 1.4);
    solveArm(a, new THREE.Vector3(0.33, 0.6, 0.02), target);
    expect(hangTip(a.fore, 0.34).distanceTo(target)).toBeLessThan(1e-3);
    expect(a.arm.quaternion.toArray().every(Number.isFinite)).toBe(true);
  });

  it('bends both elbows outwards', () => {
    const l = arm();
    const r = { ...arm(), side: -1 };
    solveArm(l, new THREE.Vector3(0.33, 0.6, 0), new THREE.Vector3(0.2, 0.42, 0.5));
    solveArm(r, new THREE.Vector3(-0.33, 0.6, 0), new THREE.Vector3(-0.2, 0.42, 0.5));
    expect(l.fore.position.x).toBeGreaterThan(0.3);
    expect(r.fore.position.x).toBeCloseTo(-l.fore.position.x, 5);
  });
});

describe('mergeRigid', () => {
  it('gives each piece its own bone, and keeps a mirrored piece facing outwards', () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([1, 0, 0, 2, 0, 0, 1, 1, 0], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2));
    g.setIndex([0, 1, 2]);
    const m = mergeRigid([{ geometry: g, bone: 0 }, { geometry: g, bone: 3, mirror: true }]);
    expect(Array.from(m.getAttribute('skinIndex').array).filter((_, i) => i % 4 === 0)).toEqual([0, 0, 0, 3, 3, 3]);
    const p = m.getAttribute('position');
    const [a, b, c] = Array.from(m.index!.array).slice(3).map((i) => new THREE.Vector3().fromBufferAttribute(p, i));
    expect(a.x).toBeLessThan(0);
    expect(b.sub(a).cross(c.sub(a)).z).toBeGreaterThan(0);
  });
});
