/**
 * One player's messages, one at a time. A more urgent one takes the place of what is up; anything else waits its
 * turn, and is dropped if it has waited so long that it is no longer news.
 */
export type BannerKind = 'info' | 'good' | 'final' | 'warn' | 'finish';
export interface Banner {
  text: string;
  kind: BannerKind;
  ms: number;
}

const URGENCY: Record<BannerKind, number> = { info: 0, good: 0, final: 1, warn: 2, finish: 3 };
const STALE_MS = 1500;

export class BannerLane {
  private up: (Banner & { until: number }) | null = null;
  private next: (Banner & { since: number }) | null = null;

  push(b: Banner, now: number) {
    const up = this.up && now < this.up.until ? this.up : null;
    // The same news again (one slipstream after another) is not news.
    if (up?.text === b.text) return;
    if (up && URGENCY[b.kind] <= URGENCY[up.kind]) {
      if (!this.next || URGENCY[b.kind] >= URGENCY[this.next.kind]) this.next = { ...b, since: now };
      return;
    }
    // Pushed aside, FINAL LAP is still worth saying after.
    if (up?.kind === 'final' && b.kind === 'warn') this.next = { ...up, since: now };
    this.up = { ...b, until: now + b.ms };
  }

  /** What to show now, or null. `held`: something else has the screen (the countdown), so nothing starts. */
  at(now: number, held = false): Banner | null {
    if (this.up && now >= this.up.until) this.up = null;
    if (held) {
      // Its time starts when it is seen.
      if (this.up) this.next = { ...this.up, since: now };
      else if (this.next) this.next.since = now;
      this.up = null;
      return null;
    }
    if (!this.up && this.next) {
      const n = this.next;
      this.next = null;
      if (n.kind === 'final' || now - n.since < STALE_MS) this.up = { ...n, until: now + n.ms };
    }
    return this.up;
  }
}
