/**
 * Flat SVG art for the screens: item icons and character portraits. Plain
 * strings, so the TV's HUD (plain DOM, updated every frame) and the React
 * screens can both use them.
 */
import { characterById } from '@raceoff/shared';

const svg = (body: string, vb = '0 0 100 100') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" aria-hidden="true">${body}</svg>`;

const OUT = 'stroke="#231f2b" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"';
/** Item icons are the items' models (art/blender/items.py) drawn flat: their colours and markings, a 6-unit ink outline. */
const INK = 'stroke="#231f2b" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"';
const GLOSS = (x: number, y: number, rx = 9, ry = 6, rot = -30) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" transform="rotate(${rot} ${x} ${y})" fill="#fff" opacity=".75"/>`;
const bolt = (x: number, y: number, k = 1) =>
  `<path d="M${x + 4 * k} ${y - 14 * k} L${x - 7 * k} ${y + 2 * k} H${x} L${x - 4 * k} ${y + 14 * k} L${x + 7 * k} ${y - 2 * k} H${x} Z" fill="#ffc02e" stroke="#231f2b" stroke-width="${3 * k}" stroke-linejoin="round"/>`;
/** A star of `r` around a point. */
const star = (r: number, x = 50, y = 53, inner = 0.48) => {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * inner : r;
    pts.push(`${(x + Math.cos(a) * rr).toFixed(1)} ${(y + Math.sin(a) * rr).toFixed(1)}`);
  }
  return `M${pts.join(' L')} Z`;
};
/** The bouncy ball: a mustard star, and a paper band between mustard lines round the side. */
const ballAt = (x: number, y: number, r: number) => {
  const band = (w: number, color: string) =>
    `<path d="M${x - r * 0.84} ${y + r * 0.3} Q${x} ${y + r * 1.02} ${x + r * 0.84} ${y + r * 0.3}" fill="none" stroke="${color}" stroke-width="${r * w}"/>`;
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="#46b04a"/>${band(0.5, '#ffc02e')}${band(0.3, '#fff5e1')}<circle cx="${x}" cy="${y}" r="${r}" fill="none" ${INK}/><path d="${star(r * 0.6, x, y - r * 0.24, 0.5)}" fill="#ffc02e" stroke="#ffc02e" stroke-width="${r * 0.08}" stroke-linejoin="round"/>`;
};
const canAt = (x: number, y: number, w: number, h: number) =>
  `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="${w * 0.28}" fill="#f2452d" ${INK}/><rect x="${x - w * 0.22}" y="${y - h / 2 - 9}" width="${w * 0.44}" height="10" rx="3" fill="#b8bfcc" ${INK}/>${bolt(x, y + 2, w / 44)}<path d="M${x - w * 0.28} ${y - h * 0.3} V${y - h * 0.05}" stroke="#fff" stroke-width="${w * 0.12}" stroke-linecap="round" opacity=".7"/>`;
export const ITEM_ICONS: Record<string, string> = {
  ball: svg(ballAt(50, 52, 36)),
  ball3: svg(`${ballAt(29, 64, 20)}${ballAt(71, 64, 20)}${ballAt(50, 30, 20)}`),
  seeker: svg(`<path d="M46 34 V20" ${INK}/><circle cx="38" cy="13" r="7" fill="none" stroke="#231f2b" stroke-width="10"/><circle cx="54" cy="13" r="7" fill="none" stroke="#231f2b" stroke-width="10"/><circle cx="38" cy="13" r="7" fill="none" stroke="#e8b34a" stroke-width="4.5"/><circle cx="54" cy="13" r="7" fill="none" stroke="#e8b34a" stroke-width="4.5"/><path d="M12 60 L4 62 M74 40 Q76 26 84 22 M82 44 Q88 32 95 32" fill="none" ${INK}/><ellipse cx="46" cy="60" rx="35" ry="26" fill="#ffbf26"/><path d="M26 39 Q20 60 27 82 M46 34 Q40 60 47 86" fill="none" stroke="#231f2b" stroke-width="10"/><ellipse cx="46" cy="60" rx="35" ry="26" fill="none" ${INK}/><circle cx="76" cy="58" r="18" fill="#ffbf26" ${INK}/><circle cx="80" cy="54" r="5.5" fill="#231f2b"/><path d="M78 67 Q83 69 87 65" fill="none" stroke="#231f2b" stroke-width="3.5" stroke-linecap="round"/><path d="M48 50 C30 46 18 32 26 26 C36 20 50 34 48 50Z" fill="#fffaf0" ${INK}/><path d="M43 43 L31 31" stroke="#5bb8f0" stroke-width="4" stroke-linecap="round"/>`),
  oil: svg(`<path d="M10 56 C8 40 26 40 32 32 C40 20 58 24 64 32 C72 40 92 38 92 56 C92 70 76 70 68 78 C58 88 40 86 34 78 C28 70 12 72 10 56Z" fill="#2b2840" ${INK}/><circle cx="84" cy="82" r="6" fill="#2b2840" ${INK}/><path d="M22 52 Q28 42 40 38" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/><path d="M64 70 Q74 64 80 58" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`),
  bomb: svg(`<path d="M50 20 Q50 8 62 11 Q72 13 74 5" fill="none" stroke="#231f2b" stroke-width="12" stroke-linecap="round"/><path d="M50 20 Q50 8 62 11 Q72 13 74 5" fill="none" stroke="#e6cfa0" stroke-width="5" stroke-linecap="round"/><path d="M72 9 L74 5" stroke="#f2452d" stroke-width="6" stroke-linecap="round"/><circle cx="50" cy="60" r="34" fill="#2c3563" ${INK}/><rect x="37" y="18" width="26" height="13" rx="4" fill="#e8b34a" ${INK}/><path d="${star(25, 50, 62, 0.55)}" fill="#fff5e1" stroke="#fff5e1" stroke-width="4" stroke-linejoin="round"/><path d="${star(17, 50, 62, 0.55)}" fill="#ffc02e"/>`),
  plane: svg(`<path d="M8 50 L92 14 L58 90 L46 62 Z" fill="#fffaf0"/><path d="M24 44 L92 14 L34 57 Z" fill="#f2452d"/><path d="M53 78 L92 14 L62 82 Z" fill="#f2452d"/><path d="M8 50 L92 14 L58 90 L46 62 Z M46 62 L92 14" fill="none" ${INK}/><path d="M46 62 L36 80 L52 77" fill="#f2452d" ${INK}/>`),
  shield: svg(`<circle cx="50" cy="50" r="38" fill="#5bb8f0" fill-opacity=".28"/><circle cx="50" cy="50" r="38" fill="none" stroke="#231f2b" stroke-width="17"/><circle cx="50" cy="50" r="38" fill="none" stroke="#5bb8f0" stroke-width="7"/><path d="M27 45 Q30 31 43 27" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round"/><path d="M62 71 Q69 67 72 60" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>`),
  nitro: svg(canAt(50, 56, 44, 62)),
  nitro3: svg(`${canAt(22, 62, 26, 44)}${canAt(78, 62, 26, 44)}${canAt(50, 54, 28, 54)}`),
  sugar: svg(`<path d="${star(42)}" fill="#ff5fa2" ${INK}/><path d="${star(30)}" fill="#ffc02e"/><path d="${star(19)}" fill="#58b84a"/><path d="${star(9)}" fill="#5bb8f0"/><circle cx="42" cy="50" r="4" fill="#231f2b"/><circle cx="58" cy="50" r="4" fill="#231f2b"/>`),
  rocket: svg(`<path d="M36 60 L18 80 L37 77 Z M64 60 L82 80 L63 77 Z" fill="#ff4d6d" ${INK}/><path d="M40 77 Q50 100 60 77" fill="#ffb02e" ${INK}/><path d="M50 6 C71 22 73 52 64 77 H36 C27 52 29 22 50 6Z" fill="#f2f4f8" ${INK}/><circle cx="50" cy="40" r="9" fill="#5bb8f0" ${INK}/>${GLOSS(40, 24, 5, 9, 20)}`),
};

export const ROULETTE_ORDER = ['ball', 'nitro', 'oil', 'seeker', 'shield', 'bomb', 'sugar', 'ball3', 'plane', 'nitro3', 'rocket'];

/** The item box: a dotted parcel with a bow and a "?" label. */
const PARCEL = svg(
  `<path d="M50 22 C36 2 14 8 22 22 Z M50 22 C64 2 86 8 78 22 Z" fill="#12a5a0" ${INK}/><rect x="12" y="24" width="76" height="68" rx="7" fill="#ffb81f"/><g fill="#ffe08a"><circle cx="24" cy="38" r="4"/><circle cx="76" cy="38" r="4"/><circle cx="22" cy="82" r="4"/><circle cx="78" cy="82" r="4"/></g><path d="M50 24 V92" stroke="#12a5a0" stroke-width="14"/><rect x="12" y="24" width="76" height="68" rx="7" fill="none" ${INK}/><circle cx="50" cy="62" r="24" fill="#fff5e1" stroke="#f2452d" stroke-width="5"/><path d="M42 55 Q42 47 50 47 Q59 47 59 55 Q59 61 50 65" fill="none" stroke="#231f2b" stroke-width="6.5" stroke-linecap="round"/><circle cx="50" cy="75.5" r="4" fill="#231f2b"/>`,
);

/**
 * The item roulette: every icon in a column, twice over, so sliding it up by half (a CSS animation, `.reel`)
 * loops without a seam and costs nothing per frame. With reduced motion only the box shows: a stopped column would
 * look like a prize.
 */
export const ROULETTE_REEL = `<span class="reel"><b>${PARCEL}</b>${[...ROULETTE_ORDER, ...ROULETTE_ORDER].map((id) => `<i>${ITEM_ICONS[id]}</i>`).join('')}</span>`;

/** The Giant's Hand, in the items' style: the hand itself and its three moves. */
export const GIANT_ICONS = {
  hand: svg(`<path d="M30 76 C18 66 10 56 12 48 C14 42 22 42 27 48 L34 56 V22 C34 15 44 15 44 22 V46 V14 C44 7 54 7 54 14 V46 V18 C54 11 64 11 64 18 V48 V28 C64 21 74 21 74 28 V58 C74 68 70 74 64 77 Z" fill="#fff0d2" ${INK}/><path d="M44 48 V40 M54 48 V40 M64 50 V42" stroke="#c98a3a" stroke-width="4" stroke-linecap="round"/><rect x="25" y="75" width="44" height="18" rx="7" fill="#f2452d" ${INK}/><path d="M29 84 H65" stroke="#fff5e1" stroke-width="5"/>`),
  butter: svg(`<path d="M10 54 L46 34 L90 50 L90 68 L52 88 L10 72 Z" fill="#ffd84d" ${INK}/><path d="M10 54 L46 34 L66 41 L30 62 L30 80 L10 72 Z" fill="#fff8ea" ${INK}/><path d="M18 57 L52 38 M20 67 V75" stroke="#5bb8f0" stroke-width="5"/><path d="M30 62 L52 70 L90 50 M52 70 V88" fill="none" ${INK}/>`),
  bomb: svg(`<circle cx="50" cy="52" r="37" fill="#ee3f66"/><path d="M50 52 C40 40 40 24 48 15 L66 19 C58 28 56 42 50 52 C62 44 78 46 86 56 L78 76 C72 62 62 56 50 52 C52 66 44 80 34 86 L17 70 C32 72 44 64 50 52Z" fill="#fff5e1"/><circle cx="50" cy="52" r="37" fill="none" ${INK}/><path d="M72 23 Q62 32 72 41 Q81 45 85 38 Z" fill="#ffc02e" stroke="#231f2b" stroke-width="4" stroke-linejoin="round"/>`),
  flick: svg(`<path d="M18 70 C14 60 20 50 30 50 H58 C66 50 66 40 58 40 H40 C30 40 30 28 40 28 H76 C86 28 90 38 88 50 L84 70 C82 80 74 86 64 86 H34 C26 86 20 80 18 70 Z" fill="#fff0d2" ${INK}/><path d="M90 16 L98 10 M92 30 L100 28 M84 6 L86 0" stroke="#ffc02e" stroke-width="5" stroke-linecap="round"/>`),
} as const;

// ---------------------------------------------------------------- portraits

const EYES = (y = 52, dx = 14, r = 6) =>
  `<g><circle cx="${50 - dx}" cy="${y}" r="${r + 3}" fill="#fff"/><circle cx="${50 + dx}" cy="${y}" r="${r + 3}" fill="#fff"/><circle cx="${50 - dx + 1}" cy="${y + 1}" r="${r - 1}" fill="#231f2b"/><circle cx="${50 + dx + 1}" cy="${y + 1}" r="${r - 1}" fill="#231f2b"/><circle cx="${50 - dx + 3}" cy="${y - 2}" r="2" fill="#fff"/><circle cx="${50 + dx + 3}" cy="${y - 2}" r="2" fill="#fff"/></g>`;

const FACES: Record<string, (c: string, a: string) => string> = {
  zip: (c, a) => `<path d="M18 34 L28 8 L42 30 Z M82 34 L72 8 L58 30 Z" fill="${c}" ${OUT}/><path d="M24 30 L29 16 L36 28 Z M76 30 L71 16 L64 28 Z" fill="${a}"/><circle cx="50" cy="56" r="34" fill="${c}" ${OUT}/><ellipse cx="50" cy="70" rx="20" ry="15" fill="${a}"/>${EYES(50)}<circle cx="50" cy="64" r="5" fill="#231f2b"/>`,
  bonk: (c, a) => `<circle cx="22" cy="28" r="12" fill="${c}" ${OUT}/><circle cx="78" cy="28" r="12" fill="${c}" ${OUT}/><circle cx="50" cy="56" r="36" fill="${c}" ${OUT}/><ellipse cx="50" cy="70" rx="17" ry="13" fill="${a}"/>${EYES(50, 15, 5)}<ellipse cx="50" cy="64" rx="6" ry="4.5" fill="#231f2b"/>`,
  volt: (c, a) => `<line x1="50" y1="20" x2="50" y2="6" ${OUT}/><circle cx="50" cy="6" r="5" fill="#ff4d6d"/><rect x="16" y="20" width="68" height="64" rx="12" fill="${c}" ${OUT}/><rect x="24" y="38" width="52" height="22" rx="8" fill="#101820"/><circle cx="38" cy="49" r="5" fill="#7df9ff"/><circle cx="62" cy="49" r="5" fill="#7df9ff"/><rect x="34" y="68" width="32" height="6" rx="3" fill="${a}"/><rect x="8" y="42" width="8" height="16" rx="3" fill="${a}" ${OUT}/><rect x="84" y="42" width="8" height="16" rx="3" fill="${a}" ${OUT}/>`,
  duckie: (c, a) => `<path d="M48 22 Q54 6 62 14" fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round"/><circle cx="50" cy="54" r="36" fill="${c}" ${OUT}/>${EYES(46, 15, 5)}<ellipse cx="50" cy="68" rx="20" ry="9" fill="${a}" ${OUT}/>`,
  mochi: (c, a) => `<path d="M16 40 L22 10 L42 26 Z M84 40 L78 10 L58 26 Z" fill="${c}" ${OUT}/><circle cx="50" cy="56" r="34" fill="${c}" ${OUT}/><ellipse cx="50" cy="68" rx="15" ry="10" fill="${a}"/>${EYES(50)}<path d="M46 63 L54 63 L50 67 Z" fill="#ff4d8d"/><path d="M12 62 H30 M12 70 H30 M70 62 H88 M70 70 H88" stroke="#fff" stroke-width="2.5"/>`,
  hopper: (c, a) => `<circle cx="30" cy="30" r="16" fill="${c}" ${OUT}/><circle cx="70" cy="30" r="16" fill="${c}" ${OUT}/><ellipse cx="50" cy="60" rx="40" ry="30" fill="${c}" ${OUT}/><circle cx="30" cy="30" r="9" fill="#fff"/><circle cx="70" cy="30" r="9" fill="#fff"/><circle cx="31" cy="31" r="5" fill="#231f2b"/><circle cx="71" cy="31" r="5" fill="#231f2b"/><path d="M28 64 Q50 80 72 64" fill="none" stroke="#1b4d1b" stroke-width="4" stroke-linecap="round"/><ellipse cx="50" cy="78" rx="18" ry="6" fill="${a}" opacity=".8"/>`,
  pebble: (c, a) => `<circle cx="50" cy="52" r="38" fill="${c}" ${OUT}/><ellipse cx="50" cy="60" rx="26" ry="27" fill="${a}"/>${EYES(48, 12, 5)}<path d="M42 62 L58 62 L50 72 Z" fill="#ff9f1c" ${OUT}/>`,
  ember: (c, a) => `<path d="M30 30 L24 6 L42 24 Z M70 30 L76 6 L58 24 Z" fill="${a}" ${OUT}/><circle cx="50" cy="54" r="34" fill="${c}" ${OUT}/><ellipse cx="50" cy="70" rx="22" ry="14" fill="${c}" ${OUT}/>${EYES(48)}<circle cx="43" cy="70" r="2.5" fill="#231f2b"/><circle cx="57" cy="70" r="2.5" fill="#231f2b"/>`,
};

/** A driver's picture, as SVG. The one place it is chosen: Face (ui/Racer.tsx) and the TV's running order both use it. */
export function portrait(id: string): string {
  const ch = characterById(id);
  const face = FACES[ch.id] ?? FACES.volt;
  return svg(face(ch.color, ch.accent));
}

export const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

export const suffix = (n: number) => ordinal(n).slice(String(n).length);

export function formatTime(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '--:--.--';
  const t = Math.max(0, ms);
  const m = Math.floor(t / 60000);
  const s = Math.floor((t % 60000) / 1000);
  const cs = Math.floor((t % 1000) / 10);
  return `${m}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}
