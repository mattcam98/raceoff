import { describe, expect, it } from 'vitest';
import type { Collider } from '@raceoff/game';
import { overWalls, stoodInFront } from './overWalls';

/** A wall across the way at `z`. */
const across = (z: number): Collider[] => [{ t: 'seg', ax: -10, az: z, bx: 10, bz: z, r: 0.5 }];

describe('overWalls', () => {
  it('asks for nothing with a clear road', () => {
    expect(overWalls([], 0, 0, 0, -7, 0)).toBe(0);
    expect(overWalls(across(-12), 0, 0, 0, -7, 0)).toBe(0);
  });

  it('lifts the lens clear of a wall it would be inside', () => {
    expect(overWalls(across(-7), 0, 0, 0, -7, 2)).toBeGreaterThan(5);
  });

  it('goes higher the closer the wall is to the kart, up to a limit', () => {
    const far = overWalls(across(-6), 0, 0, 0, -7, 0);
    const near = overWalls(across(-3.5), 0, 0, 0, -7, 0);
    expect(near).toBeGreaterThan(far);
    expect(overWalls(across(-2.2), 0, 0, 0, -7, 0)).toBeLessThanOrEqual(6);
  });

  it('is not disturbed by a wall the kart is driving along', () => {
    const beside: Collider[] = [{ t: 'seg', ax: 1.8, az: -20, bx: 1.8, bz: 20, r: 0.5 }];
    expect(overWalls(beside, 0, 0, 0, -7, 0)).toBe(0);
  });
});

describe('stoodInFront', () => {
  // A kart at the origin driving to +z, its camera 5 behind.
  const seen = (x: number, z: number) => stoodInFront(0, 0, 0, -5, x, z, 5);
  it('is so for a thing over the lens or between it and the kart', () => {
    expect(seen(0, -5)).toBe(true);
    expect(seen(2, -3)).toBe(true);
    expect(seen(0, -9)).toBe(true);
    expect(seen(0, 1)).toBe(true);
  });
  it('is not so for one still ahead, beside the road or well behind', () => {
    expect(seen(0, 3)).toBe(false);
    expect(seen(9, -3)).toBe(false);
    expect(seen(0, -14)).toBe(false);
  });
});
