/**
 * How each track looks: sky, light, the ground it sits on, its road and walls,
 * and the giant room around it that makes the karts feel tiny.
 */
import * as THREE from 'three';
import type { Track } from '@raceoff/game';
import { at, box, cyl, group, lathe, mat, slab } from './kit';
import type { Grade } from './post';
import { buildRoom, buildSky, onWall, type Room, type RoomSpec } from './rooms';
import { withRelief, type Relief } from './surface';
import { offRoadSpots } from './propClutter';
import { buildProp } from './props';
import { tex } from './textures';

export type WallStyle = 'sugar' | 'pencil' | 'block' | 'tire' | 'rail' | 'soap' | 'stone';

export interface Theme {
  sky: [string, string];
  fog: string;
  fogNear: number;
  fogFar: number;
  sun: { color: string; intensity: number; x: number; y: number; z: number };
  hemi: { sky: string; ground: string; intensity: number };
  /** Material for the floor the track sits on, and its texture repeat in world units. */
  ground: () => THREE.Material;
  groundRepeat: number;
  /** The floor's surface relief and how its gloss varies: grout is matte, glazed tile glossy. */
  groundRelief: Relief;
  road: { base: string; line: string; edge: string; dash: boolean };
  roughRoad: () => THREE.Material;
  /** The sides of raised road, down to the floor: what it is built up on. */
  skirt: () => THREE.Material;
  curb: [string, string];
  wall: WallStyle;
  /** Builds the room around the track. */
  backdrop: (track: Track, theme: Theme) => THREE.Object3D;
  /** Night tracks get lamps and glowing bits. */
  night?: boolean;
  /**
   * The photographic look: how strong the room's reflected light, the sky light and the sun are (multiples
   * of the values above), and the colour grade.
   */
  look: { env: number; hemi: number; sun: number; grade: Grade };
}

const DAY: Theme['look'] = { env: 0.8, hemi: 0.4, sun: 1.2, grade: { saturation: 1.08, contrast: 1.04, tint: '#ffffff', vignette: 0.16, bloom: 0.28, dof: 3 } };
const lookWith = (grade: Partial<Grade>, o: Partial<Omit<Theme['look'], 'grade'>> = {}): Theme['look'] => ({ ...DAY, ...o, grade: { ...DAY.grade, ...grade } });

/** A material of its own, not a cached one: its texture copy is made for one world and freed with it. */
function texMat(t: THREE.Texture, repeat: number, size: number, color = '#ffffff') {
  const tt = t.clone();
  tt.needsUpdate = true;
  tt.repeat.set(size / repeat, size / repeat);
  return new THREE.MeshStandardMaterial({ color, map: tt, roughness: 0.85 });
}

type RoomLook = Pick<RoomSpec, 'floor' | 'wall' | 'lower' | 'skirting' | 'outside' | 'shafts' | 'sunlit'> & { half?: number; height?: number };

/** Puts a prop against a wall: `put(wall, along, up, kind, variant?, out?, scale?)`. */
type Put = (wall: number, along: number, up: number, kind: string, v?: string | number, out?: number, scale?: number) => THREE.Object3D;

/**
 * The room for a theme: its sun is the theme's sun, so the window, the light shafts and the shadows agree.
 * `dress` furnishes it; walls are 0 (-z), 1 (+x), 2 (+z), 3 (-x), and `win` says which has the window.
 */
function room(theme: Theme, place: { x: number; z: number; floorY: number; aimY: number }, look: RoomLook, dress?: (put: Put, win: Room['userData']['window']) => void) {
  const half = look.half ?? 620;
  const r = buildRoom({
    ...place,
    half,
    height: look.height ?? 640,
    sun: new THREE.Vector3(theme.sun.x, theme.sun.y, theme.sun.z),
    sunColor: theme.sun.color,
    window: { w: 340, h: 300 },
    ...look,
  });
  const put: Put = (wall, along, up, kind, v, out = 0, scale = 1) => {
    const o = onWall({ ...place, half }, wall, along, up, buildProp(kind, v), out);
    o.scale.setScalar(scale);
    r.add(o);
    return o;
  };
  if (dress) {
    const win = r.userData.window;
    dress(put, win);
    // Curtains either side of the window (not in the garage), the rod just above it, and a plant on the sill.
    if (!theme.night) put(win.wall, win.along, 0, 'curtains', win.w + 20, 4).scale.y = (win.y + win.h / 2 + 22) / 266;
    put(win.wall, win.along - win.w * 0.28, win.y - win.h / 2 - 10, 'herbs', undefined, 12, 1.4);
  }
  return r;
}

/** The wall the window is not on, of a preferred pair. */
const awayFrom = (win: { wall: number }, wall: number) => (win.wall === wall ? (wall + 2) % 4 : wall);

/** A wall finish with world-scale tiling (a texture repeat every 100 units) and a little relief. */
function wallMat(t: THREE.Texture, relief = 1.2, roughness = 0.9, color = '#ffffff') {
  return withRelief(new THREE.MeshStandardMaterial({ map: t, roughness, color }), { strength: relief });
}

/**
 * The table or desk the track sits on: its top is the floor, and it stands in a
 * room far below. `drape`, if given, is a tablecloth hanging over the edges.
 */
function tableRoom(
  track: Track,
  theme: Theme,
  drape: THREE.Material | null,
  side: THREE.Material,
  look: RoomLook,
  dress?: Parameters<typeof room>[3],
  extra?: (g: THREE.Group, f: NonNullable<Track['def']['floor']>, floorY: number) => void,
) {
  const f = track.def.floor!;
  const w = f.maxX - f.minX;
  const d = f.maxZ - f.minZ;
  const cx = (f.minX + f.maxX) / 2;
  const cz = (f.minZ + f.maxZ) / 2;
  const y = track.def.floorY;
  const g = new THREE.Group();
  const slabT = 8;
  // The top is drawn separately (it is the floor material); this is the table's thickness and legs.
  g.add(at(box(w, slabT, d, side), cx, y - slabT - 0.08, cz));
  if (drape) {
    // The cloth hangs a hand's width over every edge, with a gentle wave in it.
    const hang = 28;
    for (const [len, x, z, ry] of [[w, cx, f.maxZ + 0.6, 0], [w, cx, f.minZ - 0.6, Math.PI], [d, f.maxX + 0.6, cz, Math.PI / 2], [d, f.minX - 0.6, cz, -Math.PI / 2]] as [number, number, number, number][]) {
      const geo = new THREE.PlaneGeometry(len + 1.2, hang, Math.round(len / 6), 4);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const lower = (hang / 2 - pos.getY(i)) / hang;
        pos.setZ(i, Math.sin(pos.getX(i) * 0.35) * 1.6 * lower + lower * 2);
      }
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, drape);
      m.position.set(x, y - hang / 2 + 0.05, z);
      m.rotation.y = ry;
      m.castShadow = true;
      g.add(m);
    }
  }
  const legH = 150;
  // Turned legs: a lathed profile, the way a real table's are.
  const legProfile: [number, number][] = [[3.5, 0], [4.5, 4], [3.2, 12], [4, 40], [5.5, 70], [4, 110], [5, 132], [6, 140], [6, legH]];
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(at(lathe(legProfile, side, 20), cx + sx * (w / 2 - 14), y - slabT - legH, cz + sz * (d / 2 - 14)));
  const floorY = y - slabT - legH;
  g.add(room(theme, { x: cx, z: cz, floorY, aimY: y }, look, dress));
  extra?.(g, f, floorY);
  return g;
}

function clothDrape() {
  const t = tex.gingham('#e8414b', '#ffffff').clone();
  t.needsUpdate = true;
  t.repeat.set(9, 0.8);
  return new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: t, side: THREE.DoubleSide, roughness: 0.9, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ffffff') });
}

/** Where a floor-level track's room is centred. */
const floorRoom = (track: Track) => {
  const b = track.bounds;
  return { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2, floorY: track.def.floorY, aimY: track.def.floorY };
};

export const THEMES: Record<string, Theme> = {
  breakfast: {
    sky: ['#cfe3f2', '#eef4f5'],
    fog: '#dbe8ee',
    fogNear: 420,
    fogFar: 2200,
    // Low morning sun through the kitchen window.
    sun: { color: '#fff0d2', intensity: 3.0, x: -300, y: 330, z: 200 },
    // Everything the sun misses is lit by blue sky from the window.
    hemi: { sky: '#bcd9f7', ground: '#c9a593', intensity: 1.5 },
    ground: () => mat('#ffffff', { map: tex.gingham('#e8414b', '#ffffff') }),
    groundRepeat: 36,
    groundRelief: { strength: 0.8, rough: [0.95, 0.8] },
    road: { base: '#83818f', line: '#fff5e1', edge: '#fff5e1', dash: true },
    roughRoad: () => mat('#ffffff', { map: tex.gingham('#e8414b', '#ffffff') }),
    skirt: () => mat('#ffffff', { map: tex.book('#c0392b') }),
    curb: ['#e63946', '#ffffff'],
    wall: 'sugar',
    look: lookWith({}),
    backdrop: (t, th) =>
      tableRoom(t, th, clothDrape(), mat('#ffffff', { map: tex.wood('#b07a47', '#8a5a2e', 3) }), {
        floor: texMat(tex.checkerFloor('#efeee6', '#7e9aa3'), 60, 1400),
        wall: wallMat(tex.plaster('#9cc6cf'), 0.3),
        lower: { material: wallMat(tex.wallTiles('#f6ecd9', '#cdbfa6'), 1, 0.35), dado: 262 },
        sunlit: 320,
        skirting: '#fbf7ef',
        outside: '#d8ecff',
        shafts: 0.025,
      }, (put, win) => {
        // A run of kitchen units and the fridge along the back wall.
        const back = awayFrom(win, 0);
        put(back, -380, 0, 'counter', 400);
        put(back, 20, 0, 'counter', 400);
        put(back, 330, 0, 'fridge');
        put(back, -400, 330, 'wallcab', 300);
        put(back, 20, 372, 'wallshelf', 340);
        const side = awayFrom(win, 1);
        // A row of red tiles finishes the cream ones.
        for (const w of [0, 1, 2, 3]) put(w, 0, 240, 'tileband');
        put(side, -260, 372, 'wallshelf', 300);
        put(side, 300, 0, 'counter', 400);
        put(side, 330, 330, 'wallcab', 300);
        const near = awayFrom(win, 2);
        put(near, 250, 380, 'wallshelf', 340);
        put(near, -60, 470, 'wallclock', undefined, 1);
        put(near, -330, 0, 'counter', 400);
        put(near, -360, 330, 'wallcab', 200);
      }, (g, f, floorY) => {
        g.add(at(buildProp('chair'), (f.minX + f.maxX) / 2 + 60, floorY, f.maxZ + 70, 0, Math.PI, 0));
        g.add(at(buildProp('chair'), f.minX - 70, floorY, (f.minZ + f.maxZ) / 2, 0, Math.PI / 2, 0));
      }),
  },
  desk: {
    sky: ['#f3dcb4', '#fbeedb'],
    fog: '#ecdcc4',
    fogNear: 420,
    fogFar: 2200,
    // Three in the afternoon: long amber light across the desk, slate blue in the shade.
    sun: { color: '#ffd394', intensity: 3.1, x: 320, y: 230, z: -160 },
    hemi: { sky: '#a9bfe8', ground: '#8c6b4a', intensity: 1.5 },
    ground: () => mat('#ffffff', { map: tex.wood('#a8784a', '#7a5130', 2) }),
    groundRepeat: 90,
    groundRelief: { strength: 2.5, blur: 1, rough: [0.7, 0.45] },
    // A strip of green cutting mat.
    road: { base: '#3f8470', line: '#f3f7dc', edge: '#f3f7dc', dash: true },
    roughRoad: () => mat('#ffffff', { map: tex.paper() }),
    skirt: () => mat('#ffffff', { map: tex.book('#3d5a80') }),
    curb: ['#ffc02e', '#fff5e1'],
    wall: 'pencil',
    look: lookWith({}),
    backdrop: (t, th) =>
      tableRoom(t, th, null, mat('#ffffff', { map: tex.wood('#8a5d36', '#5e3d20', 3) }), {
        floor: texMat(tex.carpet('#58607a', '#6a7390'), 30, 1400),
        wall: wallMat(tex.plaster('#41607c'), 0.3),
        lower: { material: wallMat(tex.panelling('#e9dcc6'), 1.2, 0.6), dado: 250 },
        sunlit: 330,
        skirting: '#f4f4f0',
        outside: '#cfe4ff',
        shafts: 0.07,
      }, (put, win) => {
        const back = awayFrom(win, 0);
        for (const a of [-420, -250, -80]) put(back, a, 0, 'bookshelf');
        put(back, 250, 0, 'shelf');
        put(awayFrom(win, 3), 0, 290, 'pinboard');
        const side = awayFrom(win, 1);
        for (const a of [-400, -230]) put(side, a, 0, 'bookshelf');
        put(side, 300, 0, 'shelf');
        const near = awayFrom(win, 2);
        put(near, -300, 0, 'bookshelf');
        put(near, 0, 430, 'wallclock', undefined, 1);
        put(near, 260, 290, 'pinboard');
      }, (g, _f, floorY) => {
        g.add(at(buildProp('chair'), 0, floorY, 190, 0, 0, 0));
      }),
  },
  bath: {
    sky: ['#d7f6ff', '#f2fdff'],
    fog: '#dff6fb',
    fogNear: 420,
    fogFar: 2000,
    sun: { color: '#fff3da', intensity: 2.5, x: 200, y: 260, z: 260 },
    hemi: { sky: '#cdeefc', ground: '#8fd0cf', intensity: 1.1 },
    ground: () => mat('#ffffff', { map: tex.tiles('#86cbc4', '#d9efe9', 4) }),
    groundRepeat: 40,
    groundRelief: { strength: 3, blur: 1, rough: [0.8, 0.14] },
    // A rubber bath mat.
    road: { base: '#5a86a8', line: '#ffffff', edge: '#ffffff', dash: true },
    roughRoad: () => mat('#ffffff', { map: tex.stripes('#9ee1ff', '#ffffff', 10) }),
    skirt: () => mat('#ffffff', { map: tex.tiles('#a9dcd6', '#e9f6f2', 4), shiny: 70 }),
    curb: ['#ff7f8f', '#ffffff'],
    wall: 'soap',
    look: lookWith({ bloom: 0.4 }),
    backdrop: (t, th) =>
      room(th, floorRoom(t), {
        floor: null,
        half: 430,
        height: 560,
        wall: wallMat(tex.plaster('#f2a48f'), 0.3),
        lower: { material: wallMat(tex.wallTiles('#f4faf6', '#a9cdc8'), 1, 0.2), dado: 106 },
        sunlit: 250,
        skirting: '#ffffff',
        outside: '#e6f6ff',
        shafts: 0.07,
      }, (put, win) => {
        const back = awayFrom(win, 0);
        put(back, -150, 0, 'sink');
        put(back, -150, 220, 'mirror');
        put(back, 60, 40, 'towelrail');
        const side = awayFrom(win, 1);
        put(side, 140, 40, 'towelrail');
        put(side, -150, 132, 'washshelf');
        put(back, 250, 132, 'washshelf');
        const near = awayFrom(win, 2);
        put(near, 130, 132, 'washshelf');
        put(near, -160, 40, 'towelrail');
        for (const w of [0, 1, 2, 3]) put(w, 0, 92, 'tileband', '#12a5a0');
      }),
  },
  sandbox: {
    sky: ['#58b9f5', '#dff3fb'],
    fog: '#d6ebf3',
    fogNear: 500,
    fogFar: 2400,
    // High summer noon: a hard sun and short shadows.
    sun: { color: '#fff0cf', intensity: 2.8, x: -220, y: 400, z: -120 },
    hemi: { sky: '#bfe3ff', ground: '#8fae55', intensity: 1.4 },
    ground: () => mat('#b9b793', { map: tex.grass() }),
    groundRepeat: 26,
    groundRelief: { strength: 2.5, invert: true },
    // Packed, sun-baked earth.
    road: { base: '#86705f', line: '#fff5e1', edge: '#fff5e1', dash: true },
    roughRoad: () => mat('#ffffff', { map: tex.sand() }),
    skirt: () => mat('#ffffff', { map: tex.sand() }),
    curb: ['#ff7a1a', '#ffffff'],
    wall: 'stone',
    // Pale curbs in full sun need no help to look bright.
    look: lookWith({ saturation: 1, bloom: 0.1 }, { sun: 1 }),
    backdrop: (t, th) => {
      const g = new THREE.Group();
      g.add(buildSky(new THREE.Vector3(th.sun.x, th.sun.y, th.sun.z)));
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2;
        g.add(at(buildProp('fence'), Math.cos(a) * 470, 0, Math.sin(a) * 470, 0, -a + Math.PI / 2, 0));
      }
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * Math.PI * 2 + 0.3;
        const tree = at(buildProp('tree'), Math.cos(a) * (600 + (i % 3) * 60), 0, Math.sin(a) * (600 + (i % 3) * 60), 0, a, 0);
        tree.scale.setScalar(2.2 + (i % 4) * 0.35);
        g.add(tree);
      }
      g.add(at(buildProp('shed'), -560, 0, -520, 0, 0.75, 0));
      // Flowerbeds and tufts of grass between the track and the fence, the same every time.
      let seed = 5;
      const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const b = t.bounds;
      const colors = ['#ff5d8f', '#ffd23f', '#b07cff', '#ffffff', '#ff8c42'];
      for (let i = 0; i < 160; i++) {
        const a = r() * Math.PI * 2;
        const d = 300 + r() * 160;
        const x = Math.cos(a) * d;
        const z = Math.sin(a) * d;
        if (x > b.minX - 30 && x < b.maxX + 30 && z > b.minZ - 30 && z < b.maxZ + 30) continue;
        // Flower clumps are rich (about ten thousand triangles), so only a few; grass tufts are cheap.
        const flower = i % 12 === 0;
        g.add(at(buildProp(flower ? 'flowers' : 'grass', flower ? colors[i % colors.length] : undefined), x, 0, z, 0, r() * 6, 0));
      }
      // And over the lawn inside and beside the lap, wherever the grid says nobody races. Tufts are taller than a
      // kart and karts drive through them, so they keep well back from the road, and the nearer ones are short.
      const lawn = offRoadSpots(t, 320, 11, 30, 3).filter((sp) => sp.d > 22).slice(0, 130);
      for (const [i, sp] of lawn.entries()) {
        const tuft = at(buildProp('grass', i % 7), sp.x, 0, sp.z, 0, r() * 6, 0);
        tuft.scale.setScalar(sp.d > 45 ? 1 : 0.55);
        g.add(tuft);
      }
      return g;
    },
  },
  toybox: {
    sky: ['#a9b8cc', '#d3dce6'],
    fog: '#b9c3d6',
    fogNear: 420,
    fogFar: 2000,
    // A rainy afternoon: soft grey daylight from the window, and fairy lights to make up for it.
    sun: { color: '#e4ecfb', intensity: 2.2, x: 260, y: 270, z: 260 },
    hemi: { sky: '#ffd9b0', ground: '#6f7fd0', intensity: 1.7 },
    ground: () => mat('#ffffff', { map: tex.carpet('#3566c8', '#4f80e0') }),
    groundRepeat: 30,
    groundRelief: { strength: 1.5, rough: [0.95, 0.9] },
    // Playmat grey, so the blocks do the shouting.
    road: { base: '#8a8798', line: '#ffc02e', edge: '#fff5e1', dash: true },
    roughRoad: () => mat('#ffffff', { map: tex.rug() }),
    skirt: () => mat('#ffffff', { map: tex.stripes('#ffd166', '#ef476f', 6), shiny: 30 }),
    curb: ['#ffc02e', '#f2452d'],
    wall: 'block',
    look: lookWith({ bloom: 0.42 }),
    backdrop: (t, th) => {
      const g = new THREE.Group();
      g.add(room(th, floorRoom(t), {
        floor: null,
        half: 560,
        height: 760,
        wall: wallMat(tex.starsWallpaper(), 0.8, 0.9, '#b9c4e6'),
        lower: { material: wallMat(tex.panelling('#f3b63f'), 1.2, 0.55), dado: 84 },
        skirting: '#ffffff',
        outside: '#9fb0c4',
        shafts: 0,
      }, (put, win) => {
        const back = awayFrom(win, 0);
        // The bed's head is against the wall: it is 430 long, so its middle stands well out.
        put(back, 300, 0, 'bed', undefined, 215);
        put(back, -120, 0, 'toychest', undefined, 50);
        put(back, -360, 0, 'bookcase');
        put(back, -240, 205, 'toyshelf');
        put(awayFrom(win, 3), 0, 0, 'bookcase');
        put(awayFrom(win, 3), 0, 190, 'toyshelf');
        put(awayFrom(win, 1), 180, 0, 'bookcase');
        put(awayFrom(win, 1), -160, 150, 'toyshelf');
        put(awayFrom(win, 2), 0, 150, 'toyshelf');
        for (const w of [0, 1, 2, 3]) if (w !== win.wall) for (const a of [-280, 280]) put(w, a, 215, 'fairylights', undefined, 6);
      }));
      return g;
    },
  },
  garage: {
    sky: ['#0f2038', '#1f3a55'],
    fog: '#1b3246',
    fogNear: 300,
    fogFar: 1600,
    // One big sodium work lamp, and petrol-blue night in everything it misses.
    sun: { color: '#ffb25e', intensity: 3.2, x: 170, y: 260, z: 110 },
    hemi: { sky: '#6fb0d8', ground: '#5a4a3c', intensity: 2.0 },
    ground: () => mat('#a9c6d2', { map: tex.concrete() }),
    groundRepeat: 70,
    groundRelief: { strength: 0.7, rough: [0.95, 0.6] },
    road: { base: '#6e7686', line: '#ffc02e', edge: '#fff5e1', dash: true },
    roughRoad: () => mat('#c9b79c', { map: tex.concrete() }),
    skirt: () => mat('#ffffff', { map: tex.wood('#a77b4f', '#7a5233', 3) }),
    curb: ['#ff8a24', '#fff5e1'],
    wall: 'tire',
    night: true,
    look: lookWith({ vignette: 0.28, bloom: 0.2 }, { env: 1, hemi: 0.75, sun: 1 }),
    backdrop: (t, th) => {
      const g = new THREE.Group();
      const at0 = floorRoom(t);
      // Night outside: the window is dark blue moonlight, and no shafts.
      g.add(room(th, at0, { floor: null, half: 520, height: 520, wall: wallMat(tex.cinder(), 2, 0.85, '#b4ecff'), skirting: '#e8873a', outside: '#1d2a55', shafts: 0 }, (put, win) => {
        const back = awayFrom(win, 0);
        for (const a of [-360, -140, 80]) put(back, a, 0, 'metalshelf');
        put(awayFrom(win, 3), -120, 0, 'workbench');
        put(awayFrom(win, 3), -120, 200, 'pegboard');
        put(awayFrom(win, 1), 60, 0, 'workbench');
        put(awayFrom(win, 1), 60, 200, 'pegboard');
        put(awayFrom(win, 1), -260, 0, 'metalshelf');
        for (const a of [-390, 330]) put(awayFrom(win, 2), a, 0, 'metalshelf');
        // The window wall, beside the sill.
        put(win.wall, win.along + 330, 0, 'metalshelf');
        // Somebody has hung up the Christmas lights.
        for (const w of [0, 1, 2, 3]) for (const a of [-260, 260]) put(w, a, 215, 'fairylights', undefined, 6, 0.93);
        // The family car, nosed in to the garage.
        put(awayFrom(win, 2), 180, 0, 'carfront', '#c1121f');
      }));
      // Strip lights hanging from the ceiling.
      for (const x of [-200, 0, 200]) g.add(at(buildProp('striplight'), at0.x + x, 515, at0.z));
      return g;
    },
  },
};

export const themeFor = (id: string): Theme => THEMES[id] ?? THEMES.breakfast;
