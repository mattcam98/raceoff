import { describe, expect, it } from 'vitest';
import { BannerLane, type BannerKind } from './banners';

const b = (text: string, kind: BannerKind = 'good', ms = 1000) => ({ text, kind, ms });

describe('a player’s messages', () => {
  it('shows one at a time, in turn', () => {
    const lane = new BannerLane();
    lane.push(b('TRICK!'), 0);
    lane.push(b('SLIPSTREAM!'), 100);
    expect(lane.at(500)?.text).toBe('TRICK!');
    expect(lane.at(1000)?.text).toBe('SLIPSTREAM!');
    expect(lane.at(2000)).toBeNull();
  });

  it('lets a warning through at once, and says FINAL LAP after it', () => {
    const lane = new BannerLane();
    lane.push(b('FINAL LAP!', 'final', 2200), 0);
    lane.push(b('BUTTER AHEAD!', 'warn'), 200);
    expect(lane.at(200)?.text).toBe('BUTTER AHEAD!');
    expect(lane.at(1200)?.text).toBe('FINAL LAP!');
  });

  it('drops old news', () => {
    const lane = new BannerLane();
    lane.push(b('FINAL LAP!', 'final', 2200), 0);
    lane.push(b('TRICK!'), 100);
    expect(lane.at(2200)).toBeNull();
  });

  it('waits for the countdown', () => {
    const lane = new BannerLane();
    lane.push(b('ROCKET START!'), 0);
    expect(lane.at(0, true)).toBeNull();
    expect(lane.at(799, true)).toBeNull();
    expect(lane.at(800)?.text).toBe('ROCKET START!');
    expect(lane.at(1799)?.text).toBe('ROCKET START!');
    expect(lane.at(1800)).toBeNull();
  });
});
