/**
 * The heads-up display, straight on the picture: item, lap, time and place in each player's view, plus the
 * countdown, a minimap, the running order, the shared view's name tags and the giants' feed. Plain DOM, written
 * only when something changes; motion is CSS or the Web Animations API (transforms and opacity only), so a frame
 * costs next to nothing and never forces a layout.
 */
import { characterById, PLAYER_COLORS, PLAYER_LABELS } from '@raceoff/shared';
import { rightX, rightZ, type Race } from '@raceoff/game';
import { spread, type Tag } from '../game3d/sharedView';
import type { ViewportRect } from '../game3d/view';
import { reducedMotion } from '../lib/options';
import { formatTime, GIANT_ICONS, ITEM_ICONS, portrait, ROULETTE_REEL, suffix } from '../ui/art';
import { ICONS } from '../ui/icons';
import { BannerLane, type BannerKind } from './banners';

const INK = '#231f2b';
const PAPER = '#fff5e1';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: HTMLElement): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  parent?.appendChild(e);
  return e;
}

/** Sets text or HTML only when it changed. */
class Cell {
  private last: string | null = null;
  constructor(
    readonly node: HTMLElement,
    private html = false,
  ) {}
  set(v: string) {
    if (v === this.last) return;
    this.last = v;
    if (this.html) this.node.innerHTML = v;
    else this.node.textContent = v;
  }
}

/** A `data-state` attribute, written only when it changed. */
class Flag {
  private last: string | null = null;
  constructor(readonly node: HTMLElement) {}
  set(cls: string) {
    if (cls === this.last) return;
    this.last = cls;
    this.node.dataset.state = cls;
  }
  get value() {
    return this.last;
  }
}

/** A one-off flourish. Skipped when the viewer has asked for less motion: the HUD reads the same without it. */
function flourish(node: HTMLElement, frames: Keyframe[], ms: number, easing = 'cubic-bezier(0.16, 1, 0.3, 1)') {
  if (reducedMotion()) return;
  node.animate(frames, { duration: ms, easing });
}

/** Put down like a stamp. */
const STAMP: Keyframe[] = [{ transform: 'scale(1.35)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }];

interface Panel {
  kart: number;
  root: HTMLElement;
  item: Flag;
  itemSlot: HTMLElement;
  itemIcon: Cell;
  count: Cell;
  lapBox: Flag;
  lapN: Cell;
  lapOf: Cell;
  time: Cell;
  split: Flag;
  splitText: Cell;
  splitUntil: number;
  lapsSeen: number;
  place: Flag;
  placeIn: HTMLElement;
  placeN: Cell;
  placeSuffix: Cell;
  lastPlace: number;
  lane: BannerLane;
  banner: Flag;
  bannerText: Cell;
  /** The message last drawn, to stamp each new one down once. */
  shown: string;
  drift: Flag;
}

/** The running order: a face for each kart, slid into its place, so an overtake glides. */
interface OrderFace {
  node: HTMLElement;
  y: number;
}

/** A player's name over their kart in the shared view. */
interface NameTag {
  node: HTMLElement;
  arrow: HTMLElement;
  /** Its size in pixels, measured when it is first shown and again when the screen changes. */
  w: number;
  h: number;
}

export class Hud {
  readonly root: HTMLElement;
  private panels: Panel[] = [];
  private countEl: HTMLElement;
  private countText: Cell;
  private countFlag: Flag;
  private countUntil = 0;
  private map: HTMLCanvasElement;
  private mapCtx: CanvasRenderingContext2D;
  private mapPath: Path2D | null = null;
  /** The track and start line, drawn once per track and size; each frame only adds the karts. */
  private mapBg: HTMLCanvasElement | null = null;
  private mapFit = { s: 1, ox: 0, oy: 0 };
  private mapBounds = { minX: 0, maxX: 1, minZ: 0, maxZ: 1 };
  private order: HTMLElement;
  private faces: OrderFace[] = [];
  /** The shared view's one clock: everybody's time is the same. */
  private clock: Cell;
  private names = new Map<number, NameTag>();
  private closing: Cell;
  private closingFlag: Flag;
  private feedEl: HTMLElement;
  private race: Race | null = null;
  /** Karts whose phone has dropped: what their view says until it is back (`setAway`). */
  private away = new Map<number, string>();
  visible = false;

  constructor(parent: HTMLElement) {
    this.root = el('div', 'hud', parent);
    this.map = el('canvas', 'hud-map', this.root);
    this.mapCtx = this.map.getContext('2d')!;
    this.order = el('div', 'hud-order', this.root);
    this.clock = new Cell(el('div', 'hud-clock', this.root));
    const closing = el('div', 'hud-closing', this.root);
    el('i', 'hud-closing__icon', closing).innerHTML = ICONS.timer;
    this.closing = new Cell(el('span', '', closing));
    this.closingFlag = new Flag(closing);
    this.feedEl = el('div', 'hud-feed', this.root);
    this.countEl = el('div', 'hud-count', this.root);
    this.countText = new Cell(el('b', 'hud-count__n', this.countEl));
    this.countFlag = new Flag(this.countEl);
    this.countFlag.set('hidden');
    this.setVisible(false);
  }

  setVisible(v: boolean) {
    this.visible = v;
    this.root.hidden = !v;
  }

  /**
   * Say that a kart's phone is gone, or (null) that it is back. While away, that kart's view shows `text` as a
   * sign over every other banner, until this is called again with null or the kart finishes. Survives `layout`;
   * cleared by `setRace`.
   */
  setAway(kart: number, text: string | null) {
    if (text) this.away.set(kart, text);
    else this.away.delete(kart);
  }

  setRace(race: Race) {
    this.race = race;
    this.away.clear();
    this.feedEl.innerHTML = '';
    this.buildMap(race);
    this.order.innerHTML = '';
    this.faces = race.karts.map((k) => {
      const node = el('div', 'hud-face', this.order);
      el('i', 'hud-face__art', node).innerHTML = portrait(k.character);
      if (!k.cpu) {
        node.style.setProperty('--pc', PLAYER_COLORS[k.slot] ?? '#fff');
        el('b', 'tag', node).textContent = PLAYER_LABELS[k.slot] ?? '';
      }
      return { node, y: -1 };
    });
    for (const n of this.names.values()) n.node.remove();
    this.names.clear();
  }

  layout(rects: ViewportRect[]) {
    for (const p of this.panels) p.root.remove();
    this.panels = [];
    for (const n of this.names.values()) Object.assign(n, { w: 0, h: 0 });
    const race = this.race;
    if (!race) return;
    const shared = rects.length === 1 && rects[0].kart === -1;
    const humans = race.karts.filter((k) => !k.cpu);
    const targets: { kart: number; rect: ViewportRect | null }[] = shared
      ? humans.map((k) => ({ kart: k.index, rect: null }))
      : rects.filter((r) => r.kart >= 0).map((r) => ({ kart: r.kart, rect: r }));
    // From the viewports, not the DOM: the HUD is laid out while still hidden during the intro.
    const W = Math.max(1, ...rects.map((r) => r.x + r.w));
    const H = Math.max(1, ...rects.map((r) => r.y + r.h));
    // How many ways the screen is cut: everything's size follows from it (hud.css).
    const views = shared ? 'shared' : String(rects.length === 4 && rects[3].kart === -1 ? 3 : rects.length);
    this.root.dataset.views = views;
    for (const t of targets) {
      const k = race.karts[t.kart];
      const root = el('div', `hud-panel${shared ? ' is-corner' : ''}`, this.root);
      if (t.rect) {
        Object.assign(root.style, { left: `${t.rect.x}px`, top: `${t.rect.y}px`, width: `${t.rect.w}px`, height: `${t.rect.h}px` });
        // Numbers go to the outer edges: the minimap sits where the views meet.
        root.dataset.side = t.rect.x < 1 ? 'left' : 'right';
        root.dataset.row = t.rect.h > H * 0.75 ? 'full' : t.rect.y < 1 ? 'top' : 'bottom';
      } else {
        root.dataset.side = k.slot % 2 ? 'right' : 'left';
        root.dataset.row = k.slot > 1 ? 'bottom' : 'top';
      }
      root.style.setProperty('--pc', PLAYER_COLORS[k.slot] ?? '#fff');

      const tl = el('div', 'hud-tl', root);
      const lapEl = el('div', 'hud-lap', tl);
      const itemBox = el('div', 'hud-item', tl);
      const itemSlot = el('div', 'hud-item__slot', itemBox);
      const itemIcon = new Cell(el('div', 'hud-item__icon', itemSlot), true);
      el('div', 'hud-item__reel', itemSlot).innerHTML = ROULETTE_REEL;
      const count = new Cell(el('span', 'hud-item__count', itemBox));
      const lapN = new Cell(el('b', '', lapEl));
      const lapOf = new Cell(el('small', '', lapEl));

      const tr = el('div', 'hud-tr', root);
      const time = new Cell(el('div', 'hud-time', tr));
      const splitEl = el('div', 'hud-split', tr);
      const splitText = new Cell(splitEl);

      const placeEl = el('div', 'hud-place', root);
      const placeIn = el('span', 'hud-place__in', placeEl);
      const placeN = new Cell(el('b', '', placeIn));
      const placeSuffix = new Cell(el('sup', '', placeIn));

      const bannerEl = el('div', 'hud-banner', root);
      el('i', 'hud-banner__icon', bannerEl).innerHTML = ICONS.uturn;
      const bannerText = new Cell(el('span', 'hud-banner__text', bannerEl));

      const name = el('div', 'hud-name', root);
      name.innerHTML = `<b class="tag">${PLAYER_LABELS[k.slot] ?? ''}</b><span>${escapeHtml(k.name)}</span>`;
      const driftEl = el('div', 'hud-drift', root);
      el('i', '', driftEl);
      el('i', '', driftEl);
      el('i', '', driftEl);

      const panel: Panel = {
        kart: t.kart, root, item: new Flag(itemBox), itemSlot, itemIcon, count,
        lapBox: new Flag(lapEl), lapN, lapOf, time, split: new Flag(splitEl), splitText, splitUntil: 0, lapsSeen: k.lapTimes.length,
        place: new Flag(placeEl), placeIn, placeN, placeSuffix, lastPlace: k.place,
        lane: new BannerLane(), banner: new Flag(bannerEl), bannerText, shown: '', drift: new Flag(driftEl),
      };
      panel.banner.set('hidden');
      panel.split.set('hidden');
      this.panels.push(panel);
    }

    // The shared view is a map already, and the space goes to the karts.
    this.map.hidden = shared;
    if (!shared) {
      const size = Math.round(Math.min(W, H) * 0.25);
      this.map.width = size * devicePixelRatio;
      this.map.height = size * devicePixelRatio;
      this.map.style.width = this.map.style.height = `${size}px`;
      const gap = size * 0.06;
      // One view: bottom right. Two: where they meet, at the bottom. Four: in the middle. Three: in the spare quarter.
      const [mx, my] =
        views === '1' ? [W - size - gap, H - size - gap] : views === '2' ? [W / 2 - size / 2, H - size - gap] : views === '3' ? [W - size - gap, H / 2 + gap] : [W / 2 - size / 2, H / 2 - size / 2];
      Object.assign(this.map.style, { left: `${mx}px`, top: `${my}px` });
      this.fitMap(size);
    }
  }

  private buildMap(race: Race) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of race.track.paths) for (const s of p.samples) {
      minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
      minZ = Math.min(minZ, s.z); maxZ = Math.max(maxZ, s.z);
    }
    this.mapBounds = { minX, maxX, minZ, maxZ };
  }

  private fitMap(size: number) {
    const race = this.race!;
    const b = this.mapBounds;
    const pad = size * 0.085;
    const s = Math.min((size - pad * 2) / (b.maxX - b.minX), (size - pad * 2) / (b.maxZ - b.minZ));
    this.mapFit = { s, ox: (size - (b.maxX - b.minX) * s) / 2 - b.minX * s, oy: (size - (b.maxZ - b.minZ) * s) / 2 - b.minZ * s };
    const path = new Path2D();
    for (const p of race.track.paths) {
      p.samples.forEach((smp, i) => {
        const x = smp.x * s + this.mapFit.ox;
        const y = smp.z * s + this.mapFit.oy;
        if (i === 0) path.moveTo(x, y);
        else path.lineTo(x, y);
      });
      if (p.closed) path.closePath();
    }
    this.mapPath = path;
    this.mapBg = null;
  }

  private drawMap() {
    const race = this.race;
    if (!race || !this.mapPath || this.map.hidden) return;
    const g = this.mapCtx;
    const dpr = this.map.width / parseFloat(this.map.style.width || '1');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const { s, ox, oy } = this.mapFit;
    // Lines and dots grow with the map, so they read the same on every screen.
    const u = parseFloat(this.map.style.width) / 270;
    if (!this.mapBg || this.mapBg.width !== this.map.width || this.mapBg.height !== this.map.height) {
      const bg = document.createElement('canvas');
      bg.width = this.map.width;
      bg.height = this.map.height;
      const b = bg.getContext('2d')!;
      b.setTransform(dpr, 0, 0, dpr, 0, 0);
      b.lineJoin = 'round';
      b.lineCap = 'round';
      // Printed: a paper road with an ink edge.
      b.strokeStyle = INK;
      b.lineWidth = 17 * u;
      b.stroke(this.mapPath);
      b.strokeStyle = PAPER;
      b.lineWidth = 9 * u;
      b.stroke(this.mapPath);
      // Start line: a little chequered bar across the road.
      const st = race.track.pointAt(0, 0);
      const rx = rightX(st.h);
      const rz = rightZ(st.h);
      const fx = -rz;
      const fz = rx;
      for (let i = -3; i < 3; i++) {
        for (let j = 0; j < 2; j++) {
          b.fillStyle = (i + j) % 2 === 0 ? INK : PAPER;
          const cx = st.x + rx * (i + 0.5) * 2.4 + fx * (j - 0.5) * 2.4;
          const cz = st.z + rz * (i + 0.5) * 2.4 + fz * (j - 0.5) * 2.4;
          b.beginPath();
          b.arc(cx * s + ox, cz * s + oy, 1.8 * u, 0, Math.PI * 2);
          b.fill();
        }
      }
      this.mapBg = bg;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.map.width, this.map.height);
    g.drawImage(this.mapBg, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Computers first, humans on top, the leader of the computers marked.
    const order = [...race.karts].sort((a, b) => Number(!a.cpu) - Number(!b.cpu) || b.place - a.place);
    for (const k of order) {
      const x = k.x * s + ox;
      const y = k.z * s + oy;
      if (k.cpu) {
        g.beginPath();
        g.fillStyle = characterById(k.character).color;
        g.arc(x, y, 5 * u, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = INK;
        g.lineWidth = 2.5 * u;
        g.stroke();
      } else {
        // A player: a disc in their colour with their number, and a nose along the kart's heading.
        const fx = Math.sin(k.h) * u;
        const fz = Math.cos(k.h) * u;
        g.beginPath();
        g.moveTo(x + fx * 26, y + fz * 26);
        g.lineTo(x - fz * 13 + fx * 8, y + fx * 13 + fz * 8);
        g.lineTo(x + fz * 13 + fx * 8, y - fx * 13 + fz * 8);
        g.closePath();
        g.fillStyle = INK;
        g.fill();
        g.beginPath();
        g.fillStyle = PLAYER_COLORS[k.slot] ?? PAPER;
        g.arc(x, y, 16 * u, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = INK;
        g.lineWidth = 3 * u;
        g.stroke();
        g.fillStyle = INK;
        g.font = `800 ${26 * u}px 'Bricolage Grotesque Variable', sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(String(k.slot + 1), x, y + u);
      }
    }
    for (const p of race.projectiles) {
      if (p.kind !== 'plane') continue;
      g.fillStyle = '#f2452d';
      g.beginPath();
      g.arc(p.x * s + ox, p.z * s + oy, 5 * u, 0, Math.PI * 2);
      g.fill();
    }
  }

  /** Stamp a countdown number (or GO!) on the middle of the screen for a moment. The players' own messages wait for it. */
  count(text: string, ms = 900) {
    this.countText.set(text);
    this.countFlag.set(text === 'GO!' ? 'go' : 'on');
    this.countUntil = performance.now() + ms;
    flourish(this.countEl, STAMP, 160);
  }

  /** The shared view's name tags, every frame: over their karts, or at the edge with an arrow to one out of view. */
  tags(tags: Tag[]) {
    const race = this.race;
    if (!race || !this.visible) return;
    const W = this.root.clientWidth;
    const H = this.root.clientHeight;
    const shown = tags.map((t) => {
      let n = this.names.get(t.kart);
      if (!n) {
        const k = race.karts[t.kart];
        const node = el('div', 'hud-tag', this.root);
        node.style.setProperty('--pc', PLAYER_COLORS[k.slot] ?? PAPER);
        el('b', 'tag', node).textContent = String(k.slot + 1);
        const first = k.name.split(' ')[0] || k.name;
        el('span', '', node).textContent = first.length > 10 ? `${first.slice(0, 9)}…` : first;
        n = { node, arrow: el('i', 'hud-tag__arrow', node), w: 0, h: 0 };
        this.names.set(t.kart, n);
      }
      n.node.hidden = false;
      if (!n.w) Object.assign(n, { w: n.node.offsetWidth, h: n.node.offsetHeight });
      n.arrow.hidden = t.away === null;
      if (t.away !== null) n.arrow.style.transform = `rotate(${t.away.toFixed(2)}rad)`;
      return { n, x: t.x * W, y: t.y * H, w: n.w, h: n.h };
    });
    for (const [kart, n] of this.names) if (!tags.some((t) => t.kart === kart)) n.node.hidden = true;
    // Clear of the clock at the top.
    for (const b of spread(shown, H * 0.075)) {
      const x = Math.max(b.w / 2, Math.min(W - b.w / 2, b.x));
      b.n.node.style.transform = `translate(${(x - b.w / 2).toFixed(1)}px, ${(Math.min(H, b.y) - b.h).toFixed(1)}px)`;
    }
  }

  /**
   * A line in the feed at the top of the screen: what the giants are up to. `html` must already be escaped;
   * `slot` colours it for the player it is about, `icon` names one of the giant's moves.
   */
  feed(html: string, slot = -1, icon?: keyof typeof GIANT_ICONS) {
    const row = el('div', 'hud-feed__row', this.feedEl);
    row.innerHTML = `${icon ? `<i class="hud-feed__icon">${GIANT_ICONS[icon]}</i>` : ''}<span>${html}</span>`;
    if (slot >= 0) row.style.setProperty('--pc', PLAYER_COLORS[slot]);
    // One line where the views are small: more would run down into their messages.
    const most = this.root.dataset.views === '1' || this.root.dataset.views === '2' ? 3 : 1;
    while (this.feedEl.children.length > most) this.feedEl.firstElementChild!.remove();
    window.setTimeout(() => row.classList.add('is-out'), 3400);
    window.setTimeout(() => row.remove(), 3900);
  }

  /**
   * A message in one player's view: 'final' (FINAL LAP), 'finish' (their place, huge), 'good' (a boost, a hit
   * landed), 'warn' (a painted sign) or 'info'. One shows at a time (banners.ts).
   */
  banner(kart: number, text: string, kind: BannerKind = 'info', ms = 1800) {
    const p = this.panels.find((q) => q.kart === kart);
    p?.lane.push({ text, kind, ms }, performance.now());
    if (p && kind === 'final') this.punch(p.lapBox.node, 1.5);
  }

  private punch(node: HTMLElement, by = 1.35) {
    flourish(node, [{ transform: `scale(${by})` }, { transform: 'scale(1)' }], 200);
  }

  update() {
    const race = this.race;
    if (!race || !this.visible) return;
    const now = performance.now();
    if (now > this.countUntil) this.countFlag.set('hidden');
    for (const p of this.panels) {
      const k = race.karts[p.kart];

      // Place: a punch when it changes, bigger and green going up, smaller and red going down.
      p.placeN.set(String(k.place));
      p.placeSuffix.set(suffix(k.place));
      p.place.set(k.place <= 3 ? `p${k.place}` : 'pn');
      if (k.place !== p.lastPlace) {
        const up = k.place < p.lastPlace;
        p.lastPlace = k.place;
        // Green for a place gained, red for one lost, fading back to the place colour. Not motion, so not gated.
        p.placeIn.animate([{ color: up ? '#58b84a' : '#f2452d' }, { color: up ? '#58b84a' : '#f2452d', offset: 0.45 }], { duration: 1100, easing: 'ease-in' });
        flourish(p.placeIn, [{ transform: `scale(${up ? 1.4 : 0.75})` }, { transform: 'scale(1)' }], 220);
      }

      // Lap: the number punches as it turns over; the last lap is tomato.
      const lap = race.lapOf(k);
      p.lapN.set(String(lap));
      p.lapOf.set(`/${race.laps}`);
      p.lapBox.set(k.finished ? 'done' : lap === race.laps && race.laps > 1 ? 'final' : 'on');
      if (k.lapTimes.length !== p.lapsSeen) {
        p.lapsSeen = k.lapTimes.length;
        const last = k.lapTimes[k.lapTimes.length - 1];
        if (last !== undefined) {
          const best = k.lapTimes.length > 1 && k.bestLap === last;
          p.splitText.set(`${best ? 'Best lap' : `Lap ${k.lapTimes.length}`} ${formatTime(last * 1000)}`);
          p.split.set(best ? 'best' : 'show');
          p.splitUntil = now + 4000;
          this.punch(p.lapBox.node);
        }
      } else if (now > p.splitUntil) p.split.set('hidden');

      // Item: a spinning reel while the roulette runs, then the prize slams in.
      const was = p.item.value;
      if (k.rollT > 0) {
        p.item.set('rolling');
        p.count.set('');
      } else if (k.item) {
        p.itemIcon.set(ITEM_ICONS[k.item] ?? '');
        p.item.set('full');
        p.count.set(k.itemCount > 1 ? `×${k.itemCount}` : '');
        if (was === 'rolling' || was === 'empty') {
          flourish(p.itemSlot, STAMP, 200);
        }
      } else {
        p.item.set('empty');
        p.count.set('');
      }

      const t = k.finished ? (k.finishTime ?? 0) : Math.max(0, race.time);
      p.time.set(formatTime(t * 1000));
      // What stays true (the phone is gone, the wrong way) shows whenever no passing message is up; a phone that is
      // gone comes before everything.
      const away = k.finished ? undefined : this.away.get(p.kart);
      const passing = p.lane.at(now, now <= this.countUntil);
      const [kind, text] =
        away ? ['warn', away] : passing ? [passing.kind, passing.text] : k.wrongWayT > 1 && !k.finished ? ['wrong', 'WRONG WAY'] : ['hidden', ''];
      p.banner.set(kind);
      if (text) p.bannerText.set(text);
      if (text !== p.shown) {
        p.shown = text;
        if (text) flourish(p.banner.node, STAMP, 160);
      }
      p.drift.set(k.driftDir ? `l${k.driftLevel}` : 'off');
    }

    for (const k of race.karts) {
      const f = this.faces[k.index];
      if (!f || f.y === k.place) continue;
      f.y = k.place;
      f.node.style.transform = `translateY(${(k.place - 1) * 100}%)`;
    }
    this.clock.set(formatTime(Math.max(0, race.time) * 1000));
    const closing = race.closingIn;
    this.closing.set(closing !== null && closing < 30 ? `Race ends in ${Math.ceil(closing)}` : '');
    this.closingFlag.set(closing !== null && closing < 30 ? (closing < 10 ? 'urgent' : 'on') : 'hidden');
    this.drawMap();
  }
}

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
