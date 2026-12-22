/** Whether the TV can be read from a sofa: how small its text gets, and what lies on top of what. */
import type { Page } from '@playwright/test';

export interface TvText {
  /** The smallest text on screen, in pixels of a 1080-line screen of the same shape. */
  smallest: number;
  text: string;
  /** Pairs of race numbers, messages and name tags that touch, and any that run off the screen. */
  overlaps: string[];
}

/** The HUD's separate things, each by the box that fits it. Parts of one thing (the lap's two numbers) may touch. */
const THINGS = [
  '.hud-lap', '.hud-item', '.hud-time', '.hud-split', '.hud-place__in', '.hud-name', '.hud-banner__text', '.hud-drift', '.hud-clock',
  '.hud-tag', '.hud-count__n', '.hud-map', '.hud-face', '.hud-feed__row', '.hud-closing', '.tv__corner', '.tv__status',
];

export const readTv = (tv: Page): Promise<TvText> =>
  tv.evaluate((things) => {
    const W = innerWidth;
    const H = innerHeight;
    // How the TV scales: by its width, or by its height where that is the tighter (styles/tv.css).
    const scale = Math.min(W / 1920, H / 1080);
    const seen = (n: Element) => n.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    let smallest = Infinity;
    let text = '';
    const walk = document.createTreeWalker(document.querySelector('.tv')!, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const said = walk.currentNode.textContent!.trim();
      const el = walk.currentNode.parentElement!;
      // Text in a drawing is part of the picture.
      if (!said || el.closest('svg, option') || !seen(el)) continue;
      const range = document.createRange();
      range.selectNodeContents(walk.currentNode);
      const r = range.getBoundingClientRect();
      if (r.width < 1 || r.bottom < 0 || r.right < 0 || r.top > H || r.left > W) continue;
      const px = parseFloat(getComputedStyle(el).fontSize) / scale;
      if (px < smallest) [smallest, text] = [px, said];
    }
    const boxes = things.flatMap((name) =>
      [...document.querySelectorAll(`.tv ${name}`)].filter(seen).flatMap((el) => {
        const r = el.getBoundingClientRect();
        return r.width && r.height ? [{ name: `${name} ${el.textContent!.trim()}`.trim(), r }] : [];
      }),
    );
    const overlaps: string[] = [];
    for (const { name, r } of boxes) if (r.left < 0 || r.top < 0 || r.right > W || r.bottom > H) overlaps.push(`${name} / the edge of the screen`);
    boxes.forEach((a, i) => {
      for (const b of boxes.slice(i + 1)) {
        const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (w > 2 && h > 2) overlaps.push(`${a.name} / ${b.name}`);
      }
    });
    return { smallest: Math.round(smallest * 10) / 10, text, overlaps };
  }, THINGS);
