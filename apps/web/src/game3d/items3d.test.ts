import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { bombGlow, Stock } from './items3d';

describe('Stock', () => {
  const at = (x: number) => new THREE.Matrix4().setPosition(x, 0, 0);
  it('draws every copy of an item in one call, and nothing when there are none', () => {
    const s = new Stock(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 4);
    expect(s.mesh.visible).toBe(false);
    s.put(at(1));
    s.put(at(2), new THREE.Color('#ff0000'));
    s.flush();
    expect(s.mesh.visible).toBe(true);
    expect(s.mesh.count).toBe(2);
    const m = new THREE.Matrix4();
    s.mesh.getMatrixAt(1, m);
    expect(m.elements[12]).toBe(2);
    // The next frame starts from nothing: an item that has gone is not left behind.
    s.flush();
    expect(s.mesh.visible).toBe(false);
  });
  it('leaves out what does not fit rather than failing', () => {
    const s = new Stock(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 2);
    for (let i = 0; i < 5; i++) s.put(at(i));
    s.flush();
    expect(s.mesh.count).toBe(2);
  });
  it('does not carry one item\'s colour over to the next', () => {
    const s = new Stock(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 2);
    s.put(at(0), new THREE.Color(1, 0, 0));
    s.flush();
    s.put(at(0));
    s.flush();
    const c = new THREE.Color();
    s.mesh.getColorAt(0, c);
    expect(c.getHex()).toBe(0xffffff);
  });
});

describe('bombGlow', () => {
  it('heats up as the fuse runs down and flashes at most three times a second', () => {
    expect(bombGlow(3, false)).toBe(0);
    let n = 0;
    let was = false;
    for (let f = 2; f >= 0; f -= 1 / 240) {
      const on = bombGlow(f, false) > 0.45;
      if (on && !was) n++;
      was = on;
    }
    expect(n).toBeGreaterThan(1);
    expect(n).toBeLessThanOrEqual(6);
    // Reduced motion: the same warning, as a steady change of colour.
    let last = 0;
    for (let f = 2; f >= 0; f -= 0.05) {
      expect(bombGlow(f, true)).toBeGreaterThanOrEqual(last);
      last = bombGlow(f, true);
    }
    expect(last).toBeGreaterThan(0.6);
  });
});
