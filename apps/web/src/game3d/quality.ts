/**
 * How good the picture is, and when to change it. Four tiers a person can pick, and a finer ladder of levels
 * between them that `auto` walks: fewer pixels first, then the costly effects, and moving shadows last of all.
 * No WebGL in here: the view applies whatever `level` says.
 */
export const TIERS = ['low', 'medium', 'high', 'ultra'] as const;
export type Tier = (typeof TIERS)[number];
export type QualityMode = 'auto' | Tier;

export interface Level {
  tier: Tier;
  /** Most pixels the scene is drawn at, whatever the screen's size. */
  pixels: number;
  dof: boolean;
  msaa: number;
  /** Share of the full shadow map's width and height. */
  shadow: number;
  /** Karts and hazards cast shadows. Without them the shadow map is drawn once per track. */
  moving: boolean;
}

/** Best first. */
export const LEVELS: readonly Level[] = [
  { tier: 'ultra', pixels: 8.3e6, dof: true, msaa: 4, shadow: 1, moving: true },
  { tier: 'high', pixels: 3.7e6, dof: true, msaa: 4, shadow: 1, moving: true },
  { tier: 'high', pixels: 2.1e6, dof: true, msaa: 4, shadow: 1, moving: true },
  { tier: 'high', pixels: 1.4e6, dof: true, msaa: 4, shadow: 1, moving: true },
  { tier: 'medium', pixels: 1.4e6, dof: false, msaa: 4, shadow: 1, moving: true },
  { tier: 'medium', pixels: 1.4e6, dof: false, msaa: 2, shadow: 0.5, moving: true },
  { tier: 'low', pixels: 0.9e6, dof: false, msaa: 0, shadow: 0.5, moving: true },
  { tier: 'low', pixels: 0.75e6, dof: false, msaa: 0, shadow: 0.5, moving: false },
];
const PICKED: Record<Tier, number> = { ultra: 0, high: 1, medium: 4, low: 7 };
/** Where `auto` starts, and the best it goes back to: ultra is only ever chosen by a person. */
const AUTO_TOP = PICKED.high;

/** Steady frames quicker than this are a display's own pace. */
const SURELY_DISPLAY = 21;
/** Steady frames slower than this never are: no screen refreshes below 24 Hz. In between, it takes a trial. */
const SLOWEST_DISPLAY = 42;
/** Frames ignored after a change, while buffers are remade. */
const SETTLE = 8;

export class Quality {
  mode: QualityMode = 'auto';
  index = AUTO_TOP;
  /** The display's own frame interval, once known. */
  refreshMs = Infinity;
  private area = 1920 * 1080;
  private dpr = 1;
  private frames: number[] = [];
  private total = 0;
  private settle = 0;
  /** One level down, to learn whether a slow steady pace is the machine's or the display's. */
  private trial: { ms: number; from: number } | null = null;
  /** Going back up a level at a time since the race began, until one is too much. */
  private climbing = false;
  private races = 0;
  /** Falls from each level, and the first race it may be tried in again: the next one, then later after every fall. */
  private falls = LEVELS.map(() => 0);
  private barredUntil = LEVELS.map(() => 0);

  get level(): Level {
    return LEVELS[this.index];
  }

  /** Buffer pixels per CSS pixel at a level. */
  ratio(level = this.level) {
    return Math.min(this.dpr, level.tier === 'ultra' ? 2 : 1.5, Math.sqrt(level.pixels / this.area));
  }

  setScreen(width: number, height: number, dpr: number) {
    this.area = Math.max(1, width * height);
    this.dpr = dpr;
  }

  setMode(mode: QualityMode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.climbing = false;
    this.trial = null;
    this.go(mode === 'auto' ? AUTO_TOP : PICKED[mode]);
  }

  /** A race is starting: quality lost earlier gets another chance. */
  raceStart() {
    this.races++;
    this.climbing = this.index > AUTO_TOP;
    // Judged on this race's frames alone, once its scene has settled.
    this.restart();
  }

  /** Feed the time between two frames. True when the level changed. */
  frame(ms: number): boolean {
    if (this.mode !== 'auto' || ms <= 0) return false;
    if (this.settle > 0) {
      this.settle--;
      return false;
    }
    this.frames.push(ms);
    this.total += ms;
    // A second at 60 a second; a slow machine need not wait for sixty frames.
    if (this.frames.length < 60 && (this.total < 2000 || this.frames.length < 15)) return false;
    const sorted = this.frames.sort((a, b) => a - b);
    this.frames = [];
    this.total = 0;
    const at = (f: number) => sorted[Math.floor(sorted.length * f)];
    // The median, so one hitch (a tab switch, a garbage collection) does not count.
    return this.judge(at(0.5), at(0.9) - at(0.1) < 1.5);
  }

  private judge(typical: number, steady: boolean): boolean {
    const trial = this.trial;
    this.trial = null;
    if (trial && typical > trial.ms * 0.9) {
      // Fewer pixels made no difference, so it is the display's pace: put them back.
      this.refreshMs = Math.min(this.refreshMs, trial.ms);
      return this.go(trial.from);
    }
    if (steady && typical < SURELY_DISPLAY) this.refreshMs = Math.min(this.refreshMs, typical);
    else if (steady && typical <= SLOWEST_DISPLAY && this.refreshMs === Infinity) {
      const from = this.index;
      if (!this.go(this.next(1))) return false;
      this.trial = { ms: typical, from };
      return true;
    }
    const budget = this.refreshMs === Infinity ? 1000 / 60 : Math.max(this.refreshMs, 16.4);
    if (typical > budget * 1.25) {
      this.climbing = false;
      this.falls[this.index]++;
      this.barredUntil[this.index] = this.races + this.falls[this.index];
      return this.go(this.next(1));
    }
    if (!this.climbing) return false;
    const up = this.next(-1);
    this.climbing = typical < budget * 1.05 && up >= AUTO_TOP && up < this.index && this.races >= this.barredUntil[up];
    return this.climbing && this.go(up);
  }

  /** The nearest level up (-1) or down (1) that would look any different on this screen; the same one if none. */
  private next(by: 1 | -1) {
    const a = this.level;
    for (let i = this.index + by; i >= AUTO_TOP && i < LEVELS.length; i += by) {
      const b = LEVELS[i];
      if (a.dof !== b.dof || a.msaa !== b.msaa || a.shadow !== b.shadow || a.moving !== b.moving || Math.abs(this.ratio(a) - this.ratio(b)) > 0.01) return i;
    }
    return this.index;
  }

  private go(index: number) {
    if (index === this.index) return false;
    this.index = index;
    this.restart();
    return true;
  }

  private restart() {
    this.frames = [];
    this.total = 0;
    this.settle = SETTLE;
  }
}
