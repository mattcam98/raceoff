/**
 * Canvas textures for effects: the sheet of cut-out shapes the particles use, and the headlights' pool of light.
 * Painted once.
 */
import * as THREE from 'three';
import { shareResource } from './kit';

/** Cells of the particle sheet, four across and four down. */
export const TILE = { puff: 0, dot: 1, bolt: 2, star: 3, burst: 4, scrap: 5, crumb: 6, drop: 7, streak: 8, ring: 9, ribbon: 10, sprinkle: 11 } as const;
export const ATLAS_COLS = 4;
export const ATLAS_ROWS = 4;
const CELL = 128;

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

function finish(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return shareResource(t);
}

let atlas: THREE.Texture | null = null;

/**
 * Shapes cut from paper, card and cotton wool, hard at the edge. Not a picture but instructions: red is how much of
 * the particle's own colour shows (the rest is bare paper), green how light it is, alpha where the shape is.
 */
export function fxAtlas(): THREE.Texture {
  if (atlas) return atlas;
  const c = document.createElement('canvas');
  c.width = CELL * ATLAS_COLS;
  c.height = CELL * ATLAS_ROWS;
  const g = c.getContext('2d')!;
  /** Draw in a cell, its middle at the origin and its edges at about 60. */
  const cell = (i: number, draw: () => void) => {
    g.save();
    g.translate((i % ATLAS_COLS) * CELL, Math.floor(i / ATLAS_COLS) * CELL);
    g.beginPath();
    g.rect(2, 2, CELL - 4, CELL - 4);
    g.clip();
    g.translate(CELL / 2, CELL / 2);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    draw();
    g.restore();
  };
  const ink = (tint: number, light: number) => `rgb(${Math.round(tint * 255)},${Math.round(light * 255)},0)`;
  const TINT = ink(1, 1);
  const PAPER = ink(0, 1);
  const EDGE = ink(0.25, 0.62);
  const circle = (x: number, y: number, r: number, fill: string) => {
    g.fillStyle = fill;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  };
  const outline = (pts: [number, number][]) => {
    g.beginPath();
    for (const [x, y] of pts) g.lineTo(x, y);
    g.closePath();
  };
  const spikes = (n: number, r: number, inner: number, wobble = 0): [number, number][] => {
    const rand = seeded(n);
    return Array.from({ length: n * 2 }, (_, i) => {
      const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
      const d = (i % 2 ? inner : r) * (1 - rand() * wobble);
      return [Math.cos(a) * d, Math.sin(a) * d];
    });
  };
  /** A die-cut sticker: the shape in colour, a border of bare paper, and the shaded cut edge of the card. */
  const sticker = (pts: [number, number][], border: number) => {
    outline(pts);
    g.strokeStyle = EDGE;
    g.lineWidth = border * 2 + 6;
    g.stroke();
    g.strokeStyle = PAPER;
    g.lineWidth = border * 2;
    g.stroke();
    g.fillStyle = TINT;
    g.fill();
  };

  // A tuft of cotton wool: lobes in shade, then the same lobes lit, pushed up and to one side.
  cell(TILE.puff, () => {
    const lobes: [number, number, number][] = [[-26, 12, 26], [24, 14, 28], [-10, -18, 30], [22, -16, 24], [0, 24, 26], [0, 0, 32]];
    for (const [x, y, r] of lobes) circle(x, y, r, ink(1, 0.76));
    for (const [x, y, r] of lobes) circle(x - 3, y - 7, r * 0.84, TINT);
    for (const [x, y, r] of lobes.slice(2, 4)) circle(x - 6, y - 12, r * 0.42, ink(0.45, 1));
  });
  cell(TILE.dot, () => {
    circle(0, 0, 56, EDGE);
    circle(0, 0, 53, PAPER);
    circle(0, 0, 38, TINT);
  });
  cell(TILE.bolt, () => sticker([[8, -46], [-26, 6], [-3, 6], [-12, 46], [28, -10], [4, -10], [20, -46]], 9));
  cell(TILE.star, () => sticker(spikes(5, 43, 20), 11));
  // A hit: paper outside, colour, and a pale heart.
  cell(TILE.burst, () => {
    sticker(spikes(11, 52, 33, 0.14), 6);
    outline(spikes(11, 31, 19, 0.14));
    g.fillStyle = PAPER;
    g.fill();
  });
  // Torn wrapping paper: colour outside, bare paper along the tear and where a corner has folded over.
  cell(TILE.scrap, () => {
    outline([[-44, -30], [-12, -40], [30, -34], [46, -8], [36, 26], [8, 38], [-22, 30], [-48, 12]]);
    g.fillStyle = TINT;
    g.fill();
    outline([[46, -8], [36, 26], [8, 38], [18, 22], [28, 12], [30, -2]]);
    g.fillStyle = PAPER;
    g.fill();
    outline([[-44, -30], [-12, -40], [-30, -8]]);
    g.fillStyle = ink(0.35, 0.8);
    g.fill();
  });
  cell(TILE.crumb, () => {
    outline([[-34, -20], [-6, -40], [30, -26], [42, 6], [18, 36], [-20, 32], [-42, 10]]);
    g.fillStyle = ink(1, 0.72);
    g.fill();
    outline([[-34, -20], [-6, -40], [30, -26], [22, 0], [-8, 8], [-32, 4]]);
    g.fillStyle = TINT;
    g.fill();
  });
  // A drop of paint or milk: round at the front, its highlight painted on.
  cell(TILE.drop, () => {
    circle(0, 0, 50, ink(1, 0.78));
    circle(-2, -5, 43, TINT);
    circle(-15, -19, 11, PAPER);
  });
  // One dab of a brush, pointed at both ends and dry at the tail.
  cell(TILE.streak, () => {
    g.fillStyle = TINT;
    g.beginPath();
    g.moveTo(0, -60);
    g.quadraticCurveTo(34, -10, 9, 60);
    g.lineTo(3, 34);
    g.lineTo(-3, 58);
    g.quadraticCurveTo(-34, -10, 0, -60);
    g.fill();
  });
  // A ring in three brush strokes, each thinning as the paint runs out.
  cell(TILE.ring, () => {
    for (let k = 0; k < 3; k++) {
      const from = (k / 3) * Math.PI * 2;
      for (let i = 0; i < 40; i++) {
        const f = i / 40;
        g.beginPath();
        g.arc(0, 0, 51, from + f * 1.95, from + (f + 0.03) * 1.95);
        g.lineWidth = 14 * (1 - f * 0.75);
        g.strokeStyle = TINT;
        g.stroke();
      }
    }
  });
  // A curl of ribbon, light and dark where it turns over.
  cell(TILE.ribbon, () => {
    for (let i = 0; i < 3; i++) {
      const y = -36 + i * 25;
      g.lineWidth = 15;
      g.strokeStyle = ink(1, 0.66);
      g.beginPath();
      g.moveTo(24, y + 10);
      g.quadraticCurveTo(2, y + 14, -22, y + 24);
      g.stroke();
      g.strokeStyle = TINT;
      g.beginPath();
      g.moveTo(-22, y);
      g.quadraticCurveTo(6, y - 6, 24, y + 10);
      g.stroke();
    }
  });
  cell(TILE.sprinkle, () => {
    g.lineWidth = 34;
    g.strokeStyle = ink(1, 0.78);
    g.beginPath();
    g.moveTo(-32, 0);
    g.lineTo(32, 0);
    g.stroke();
    g.lineWidth = 20;
    g.strokeStyle = TINT;
    g.beginPath();
    g.moveTo(-32, -5);
    g.lineTo(32, -5);
    g.stroke();
  });
  atlas = finish(c);
  return atlas;
}

let beam: THREE.Texture | null = null;

/**
 * The pool of light a kart's headlights throw on the road: narrow at the kart (the top of the picture) and
 * spreading ahead, brightest a little way out, fading to nothing. White on transparent, drawn added on top.
 */
export function headlightTexture(): THREE.Texture {
  if (beam) return beam;
  const W = 64;
  const H = 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const img = g.createImageData(W, H);
  const smooth = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  for (let y = 0; y < H; y++) {
    const v = y / (H - 1);
    const half = 0.28 + 0.7 * v;
    const along = smooth(0, 0.18, v) * (1 - smooth(0.45, 1, v));
    for (let x = 0; x < W; x++) {
      const u = Math.abs(x / (W - 1) - 0.5) * 2;
      const a = along * (1 - smooth(half * 0.55, half, u));
      const o = (y * W + x) * 4;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = 255;
      img.data[o + 3] = Math.round(a * 255);
    }
  }
  g.putImageData(img, 0, 0);
  beam = finish(c);
  return beam;
}
