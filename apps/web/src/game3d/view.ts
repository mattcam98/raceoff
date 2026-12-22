/**
 * The 3D view of a race. One WebGL renderer lives for the whole session; a
 * track's world and karts are swapped in when a race starts. It can draw one
 * camera full screen, a split screen with a chase camera per player, or one
 * shared table-top camera that keeps everyone in shot.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CHARACTERS, PLAYER_COLORS, PLAYER_LABELS, characterById } from '@raceoff/shared';
import { clamp, colliderDistance, damp, fwdX, fwdZ, lerp, rightX, rightZ, wrapAngle, SURF, type Collider, type Kart, type Race, type RaceEvent, type Track } from '@raceoff/game';
import { Fx, pulse } from './fx';
import { emitEvent, emitKart } from './fxKart';
import { environmentFor } from './env';
import { chaseFeel } from './feel';
import { disposeTree, mat } from './kit';
import { headlightTexture } from './fxTextures';
import { ItemsView } from './items3d';
import { animateKart } from './kartAnim';
import { buildKart, type KartRig } from './kartModel';
import { overWalls, stoodInFront } from './overWalls';
import { Post, type PostView } from './post';
import { Quality, TIERS, type QualityMode } from './quality';
import { roomUniforms } from './rooms';
import { Skids } from './skids';
import { tex } from './textures';
import type { Theme } from './themes';
import { buildWorld, type World } from './world';
import { options, reducedMotion } from '../lib/options';
import { frame, onScreen, PITCH, tagAt, type Tag } from './sharedView';

export type CameraMode = 'chase' | 'intro' | 'cinema' | 'podium';
export type Layout = 'split' | 'shared' | 'cinema';

export interface ViewportRect {
  x: number;
  y: number;
  w: number;
  h: number;
  /** The kart this viewport follows, or -1 for an overview. */
  kart: number;
}

interface Chase {
  camera: THREE.PerspectiveCamera;
  /** Whose view this is: its viewport, dashboard and screen shake. */
  kart: number;
  /** Which kart the camera follows: that player's own, or, once they are the giant, someone still racing. */
  follow: number;
  heading: number;
  pos: THREE.Vector3;
  look: THREE.Vector3;
  shake: number;
  fov: number;
  /** Camera roll into a turn, radians. */
  roll: number;
  /** A dip that springs back: landings and hits push the camera down. */
  dip: number;
  dipV: number;
  /** Speed blur at the edges of the view, eased. */
  blur: number;
  /** How much of its distance the camera keeps: less when scenery stands between it and the kart. */
  reach: number;
  /** Height of the road the kart last drove on: a fall is watched from there. */
  edgeY: number;
  init: boolean;
}

const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const tmpV3 = new THREE.Vector3();
const tmpV4 = new THREE.Vector3();
const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const nearBuf: Collider[] = [];
const UP = new THREE.Vector3(0, 1, 0);
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

/** Each kart's model is on its own layer from here, so one viewport can leave out a kart right in front of its lens. */
const KART_LAYER = 8;
/** Every layer but the players' name tags (1 to 4): what the overview and cinematic cameras see. */
const ALL_BUT_TAGS = ~0b11110;
/** A kart this close to a chase camera (that is not the one it follows) would fill the view: it is left out. */
const NEAR_CAMERA = 2.6;
/** Sees every layer and nothing at all: the camera the shared shadow map is drawn with. */
const shadowOnly = new THREE.OrthographicCamera(0, 0.001, 0.001, 0, 0, 0.001);
shadowOnly.position.set(0, -1e6, 0);
shadowOnly.layers.enableAll();
shadowOnly.updateMatrixWorld();
const ONE_PIXEL: PostView = { x: 0, y: 0, w: 1, h: 1, near: 0, far: 0.001, focus: 0, speed: 0 };
/** Nor one up to this far along the line from the lens to the kart it follows, close to that line: it hides it. */
const NEAR_BLOCK = 4.5;
/** The shadow map's texel, in metres: its size follows the table, up to MAX_SHADOW. */
const SHADOW_TEXEL = 0.1;
const MAX_SHADOW = 4096;
/** Ways up to try for the shadow camera; the sun is never straight overhead, so none is along its view. */
const SHADOW_UPS = [new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 1).normalize(), new THREE.Vector3(1, 0, -1).normalize()];
/** How long the lobby's track choice has to rest before its world is built. */
const BROWSE_MS = 300;

/** `?quality=low|medium|high|ultra&pr=1` (or the same in localStorage 'raceoff:quality', which survives /tv's redirect) pins quality. */
function qualityPin(): { quality: QualityMode | null; pr: number | null } {
  let q: URLSearchParams | null = null;
  try {
    const url = new URLSearchParams(location.search);
    if (url.has('quality') || url.has('pr')) q = url;
    else {
      const saved = localStorage.getItem('raceoff:quality');
      if (saved) q = new URLSearchParams(saved.includes('=') ? saved : `quality=${saved}`);
    }
  } catch {
    // No storage (a private window): nothing pinned.
  }
  if (!q) return { quality: null, pr: null };
  const quality = TIERS.find((t) => t === q.get('quality')) ?? null;
  const pr = Number(q.get('pr'));
  return { quality, pr: pr > 0 && pr <= 3 ? pr : null };
}

/** Value at fraction `f` of an ascending list. */
const pct = (sorted: number[], f: number) => (sorted.length ? +sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * f))].toFixed(1) : 0);

/** Light and grade in numbers: `env`, `hemi` and `sun` are the strengths of each light, the rest as in Grade. */
export type Look = Record<'env' | 'hemi' | 'sun' | 'saturation' | 'contrast' | 'vignette' | 'bloom' | 'dof', number>;

export class GameView {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private extraLights: THREE.Light[] = [];
  private post: Post;
  private envTarget: THREE.WebGLRenderTarget | null = null;
  private postViews: PostView[] = [];
  /** The picture's quality now: read `mode`, `level` and `index`; to change it, `options.set({ quality })`. */
  readonly quality = new Quality();
  private world: World | null = null;
  private items: ItemsView | null = null;
  private rigs: KartRig[] = [];
  /** Each kart's drift spark level last frame, to burst when it goes up. */
  private sparkLevels: number[] = [];
  private race: Race | null = null;
  /** Showing the lobby's demo race, and the timer for the track being browsed to. */
  private lobby = false;
  private browsing: number | undefined;
  private track: Track | null = null;
  readonly fx = new Fx();
  readonly skids = new Skids();
  private chases: Chase[] = [];
  private overview = new THREE.PerspectiveCamera(50, 16 / 9, 1, 3000);
  /** How far the shared camera is from what it looks at; 0 before its first frame of a race. */
  private overviewDist = 0;
  private overviewLook = new THREE.Vector3();
  private cinema = new THREE.PerspectiveCamera(55, 1, 0.5, 3000);
  private cinemaKart = 0;
  private cinemaT = 0;
  private cinemaAngle = 0;
  private introT = 0;
  layout: Layout = 'cinema';
  cameraMode: CameraMode = 'cinema';
  private rects: ViewportRect[] = [];
  private width = 1;
  private height = 1;
  private pixelRatio = 1;
  /** Pinned by the URL: no adapting. */
  private pin = qualityPin();
  /** The last few hundred frame intervals and their compile counts, for diag(). */
  private ring = new Float32Array(240);
  private ringN = 0;
  private frameNo = 0;
  private lastPrograms = 0;
  private compiledTotal = 0;
  private compileFrames = 0;
  private lastCompileFrame = -1;
  private shadowTexel = 0;
  /** The table's width and height as the sun sees it, metres. */
  private shadowExtent = [100, 100];
  /** Meshes stopped from casting on slow machines, to put back if quality returns. */
  private stilled = new Set<THREE.Object3D>();
  private unsubscribe: () => void;
  private shadowDrawn = false;
  /** Night: the pools of light ahead of every kart, one instanced draw. */
  private headlights: THREE.InstancedMesh | null = null;
  private time = 0;
  private podiumGroup: THREE.Group | null = null;
  private podiumCenter: THREE.Vector3 | null = null;
  private hidden = new Set<number>();
  /** Draw the shadow map on the next frame: a new track, or the podium. */
  private shadowsDirty = true;
  /** Resize before the next frame is drawn. */
  private sizeDirty = false;
  /** The graphics context is gone (a driver reset, a GPU crash): nothing can be drawn until the browser gives it back. */
  lost = false;
  onLost: (lost: boolean) => void = () => {};
  private onContextLost = () => {
    this.lost = true;
    this.onLost(true);
  };
  private onContextRestored = () => {
    this.shadowsDirty = true;
    // The room's reflections were baked on the GPU and went with the context: without this the scene goes dark.
    if (this.world) this.bakeEnvironment(this.world.theme);
    this.lost = false;
    this.onLost(false);
  };
  private confettiT = 0;
  /** Fired when the viewport layout changes, so the HUD can follow. */
  onLayout: (rects: ViewportRect[]) => void = () => {};
  /** Every frame of the shared view: where each player's name tag goes. */
  onTags: (tags: Tag[]) => void = () => {};

  constructor(private canvas: HTMLCanvasElement) {
    // The scene is multisampled in its own buffer and the screen only ever gets one full-screen picture, drawn with
    // no depth test: a multisampled, depth-buffered canvas would be memory and a resolve every frame for nothing.
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.post = new Post(this.renderer);
    this.renderer.shadowMap.autoUpdate = false;
    // Counted over the whole frame (every viewport and post pass), not just the last draw.
    this.renderer.info.autoReset = false;
    // The shadow map is drawn only when the scene changes; a restored context starts with it empty.
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    // Matrices are brought up to date once a frame, not once per viewport.
    this.scene.matrixWorldAutoUpdate = false;
    this.overview.layers.mask = ALL_BUT_TAGS;
    this.cinema.layers.mask = ALL_BUT_TAGS;

    this.hemi = new THREE.HemisphereLight('#ffffff', '#888888', 1);
    this.sun = new THREE.DirectionalLight('#ffffff', 2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    this.sun.shadow.bias = -0.0003;
    this.sun.shadow.normalBias = 0.35;
    // Soft-edged shadows, like a window's light rather than a spotlight's.
    this.sun.shadow.radius = 3;
    this.scene.add(this.hemi, this.sun, this.sun.target, this.fx.group, this.skids.mesh);
    // A pinned resolution is there to be measured: nothing adapts under it.
    const pickQuality = () => {
      this.quality.setMode(this.pin.quality ?? (this.pin.pr ? 'high' : options.get().quality));
      this.sizeDirty = true;
    };
    pickQuality();
    this.unsubscribe = options.subscribe(pickQuality);
    this.applySize();
  }

  // ---------------------------------------------------------------- setup

  /**
   * Swap in a race on a track. `viewers` are the kart indexes that get a viewport. Building a track's world holds
   * everything up for a second or so, so while someone flicks through the lobby's tracks it waits until they stop.
   */
  setRace(race: Race, viewers: number[], layout: Layout) {
    window.clearTimeout(this.browsing);
    const lobby = layout === 'cinema' && !viewers.length;
    if (lobby && this.lobby && this.track !== race.track) this.browsing = window.setTimeout(() => this.swapRace(race, viewers, layout), BROWSE_MS);
    else this.swapRace(race, viewers, layout);
    this.lobby = lobby;
  }

  private swapRace(race: Race, viewers: number[], layout: Layout) {
    const track = race.track;
    // The outgoing race's models are freed only after the new ones are compiled: their shader programs stay alive
    // meanwhile, so whatever the new race shares with the old is not compiled all over again.
    const trash: (() => void)[] = [];
    if (this.track !== track) {
      if (this.world) {
        const old = this.world;
        this.scene.remove(old.group);
        trash.push(() => old.dispose());
      }
      this.track = track;
      this.world = buildWorld(track);
      this.shadowsDirty = true;
      this.scene.add(this.world.group);
      const th = this.world.theme;
      this.scene.background = tex.sky(th.sky[0], th.sky[1]);
      this.scene.fog = new THREE.Fog(th.fog, th.fogNear, th.fogFar);
      this.bakeEnvironment(th);
      this.hemi.color.set(th.hemi.sky);
      this.hemi.groundColor.set(th.hemi.ground);
      this.sun.color.set(th.sun.color);
      this.setLook(this.look);
      const b = track.bounds;
      const cx = (b.minX + b.maxX) / 2;
      const cz = (b.minZ + b.maxZ) / 2;
      this.sun.position.set(cx + th.sun.x, track.def.floorY + th.sun.y, cz + th.sun.z);
      this.sun.target.position.set(cx, track.def.floorY, cz);
      this.fitShadow(track);
      for (const l of this.extraLights) this.scene.remove(l);
      this.extraLights = [];
      if (th.night) {
        for (const [x, z, c] of [[-80, -40, '#ffcf8a'], [90, 50, '#ffc48a'], [0, 0, '#ffe2bd']] as [number, number, string][]) {
          const pl = new THREE.PointLight(c, 900, 260, 1.6);
          pl.position.set(cx + x, track.def.floorY + 60, cz + z);
          this.scene.add(pl);
          this.extraLights.push(pl);
        }
      }
    }
    if (this.headlights) {
      const old = this.headlights;
      this.scene.remove(old);
      trash.push(() => {
        old.geometry.dispose();
        (old.material as THREE.Material).dispose();
        old.dispose();
      });
      this.headlights = null;
    }
    if (this.world?.theme.night) {
      const pool = new THREE.InstancedMesh(
        new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: headlightTexture(), color: new THREE.Color(1, 0.88, 0.66).multiplyScalar(0.42), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2 }),
        race.karts.length,
      );
      pool.frustumCulled = false;
      pool.renderOrder = 2;
      this.headlights = pool;
      this.scene.add(pool);
    }
    this.race = race;
    if (this.podiumGroup) {
      this.scene.remove(this.podiumGroup);
      disposeTree(this.podiumGroup);
      this.podiumGroup = null;
    }
    this.podiumCenter = null;
    this.hidden.clear();
    for (const r of this.rigs) {
      this.scene.remove(r.root, r.shadow);
      trash.push(() => disposeTree(r.root));
    }
    if (this.items) {
      const old = this.items;
      this.scene.remove(old.group);
      trash.push(() => old.dispose());
    }
    this.items = new ItemsView(race);
    this.scene.add(this.items.group);
    this.rigs = race.karts.map((k) => {
      const ch = characterById(k.character) ?? CHARACTERS[0];
      const player = k.slot >= 0 ? { label: PLAYER_LABELS[k.slot], color: PLAYER_COLORS[k.slot] } : null;
      const rig = buildKart(ch, k.body, player, k.slot >= 0 ? 1 + k.slot : 0);
      const layer = KART_LAYER + k.index;
      if (layer < 32) {
        rig.root.traverse((o) => o !== rig.tag && o.layers.set(layer));
        // The blob under it goes with it, or a kart left out at the lens would leave its shadow there.
        rig.shadow.layers.set(layer);
      }
      this.scene.add(rig.root, rig.shadow);
      return rig;
    });
    this.sparkLevels = race.karts.map(() => 0);
    // Put back what the last race stilled (the track may be the same one), then still this race's if need be.
    this.movingShadows(true);
    this.movingShadows(this.quality.level.moving);
    if (viewers.length || layout !== 'cinema') this.quality.raceStart();
    this.fx.clear();
    this.skids.clear();
    this.layout = layout;
    this.chases = viewers.map((kart) => this.makeChase(kart));
    // The overview starts over this race's karts, rather than gliding over from wherever the last race ended.
    this.overviewDist = 0;
    this.cinemaKart = viewers[0] ?? 0;
    this.cinemaT = 0;
    this.introT = 0;
    this.shadowsDirty = true;
    this.relayout();
    // Compiled while drawing into the frame's own target, so the variants match the ones rendering asks for.
    this.post.begin();
    this.scene.updateMatrixWorld();
    this.fx.warm(this.renderer, this.scene, this.cinema);
    for (const t of trash) t();
    this.lastPrograms = this.renderer.info.programs?.length ?? 0;
  }

  /**
   * Fit the sun's shadow map to the table as the sun sees it, rather than a square round its widest side: the
   * same texels land closer together. Its size follows, so a texel stays about SHADOW_TEXEL across.
   */
  private fitShadow(track: Track) {
    const b = track.bounds;
    const y0 = track.def.floorY;
    const cam = this.sun.shadow.camera;
    const M = 15;
    // The table seen from the sun, turned whichever way packs it tightest into the map (three keeps `up`).
    let best: number[] | null = null;
    let bestUp = UP;
    for (const up of SHADOW_UPS) {
      cam.up.copy(up);
      cam.position.copy(this.sun.position);
      cam.lookAt(this.sun.target.position);
      cam.updateMatrixWorld();
      const box = [Infinity, -Infinity, Infinity, -Infinity];
      for (const x of [b.minX - M, b.maxX + M])
        for (const z of [b.minZ - M, b.maxZ + M])
          for (const y of [y0 - 2, y0 + 30]) {
            tmpV.set(x, y, z).applyMatrix4(cam.matrixWorldInverse);
            box[0] = Math.min(box[0], tmpV.x);
            box[1] = Math.max(box[1], tmpV.x);
            box[2] = Math.min(box[2], tmpV.y);
            box[3] = Math.max(box[3], tmpV.y);
          }
      if (!best || (box[1] - box[0]) * (box[3] - box[2]) < (best[1] - best[0]) * (best[3] - best[2])) {
        best = box;
        bestUp = up;
      }
    }
    cam.up.copy(bestUp);
    const [minX, maxX, minY, maxY] = best!;
    cam.left = minX;
    cam.right = maxX;
    cam.bottom = minY;
    cam.top = maxY;
    cam.near = 10;
    cam.far = 900;
    cam.updateProjectionMatrix();
    this.shadowExtent = [maxX - minX, maxY - minY];
    this.sizeShadow();
  }

  private sizeShadow() {
    const [w, h] = this.shadowExtent;
    const size = (extent: number) => Math.min(MAX_SHADOW, Math.max(512, Math.ceil(extent / SHADOW_TEXEL / 64) * 64)) * this.quality.level.shadow;
    this.sun.shadow.mapSize.set(size(w), size(h));
    this.shadowTexel = Math.max(w / this.sun.shadow.mapSize.x, h / this.sun.shadow.mapSize.y);
    this.shadowsDirty = true;
  }

  private bakeEnvironment(th: Theme) {
    this.envTarget?.dispose();
    this.envTarget = environmentFor(this.renderer, th);
    this.scene.environment = this.envTarget.texture;
  }

  private makeChase(kart: number): Chase {
    const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 2400);
    const k = this.race!.karts[kart];
    // Each player's camera hides only their own tag.
    camera.layers.enableAll();
    if (k.slot >= 0) camera.layers.disable(1 + k.slot);
    return { camera, kart, follow: kart, heading: k.h, pos: new THREE.Vector3(), look: new THREE.Vector3(), shake: 0, fov: 62, roll: 0, dip: 0, dipV: 0, blur: 0, reach: 1, edgeY: k.y, init: false };
  }

  /** Point player `kart`'s camera at `target` (their own kart to go back). A change of kart is a cut. */
  follow(kart: number, target: number) {
    const c = this.chases.find((x) => x.kart === kart);
    if (!c || c.follow === target) return;
    c.follow = target;
    c.init = false;
  }

  setCamera(mode: CameraMode) {
    this.cameraMode = mode;
    if (mode === 'intro') this.introT = 0;
    if (mode === 'chase') for (const c of this.chases) c.init = false;
    if (mode === 'cinema' || mode === 'podium') this.cinemaT = 0;
    this.relayout();
  }

  /** Line the top three up on a winners' podium by the start line, and hide everyone else. */
  showPodium(top: number[]) {
    const race = this.race;
    const track = this.track;
    if (!race || !track) return;
    const base = track.pointAt(-12, 0);
    const g = new THREE.Group();
    const heights = [3.2, 2.1, 1.3];
    // Seen from the front, as the camera sees them: second on the left, third on the right.
    const offsets = [0, -5.6, 5.6];
    const colors = ['#ffc02e', '#12a5a0', '#f2452d'];
    top.forEach((ki, i) => {
      const off = offsets[i];
      const x = base.x + Math.cos(base.h) * -off;
      const z = base.z - Math.sin(base.h) * -off;
      // A building block with an icing lid and a paper number on the front.
      const block = new THREE.Mesh(new RoundedBoxGeometry(5, heights[i] - 0.1, 5, 3, 0.22), mat(colors[i], { shiny: 40 }));
      block.position.set(x, base.y + heights[i] / 2 - 0.05, z);
      const lid = new THREE.Mesh(new RoundedBoxGeometry(5.3, 0.36, 5.3, 3, 0.17), mat('#fff5e1'));
      lid.position.set(x, base.y + heights[i] - 0.18, z);
      block.rotation.y = lid.rotation.y = base.h;
      for (const m of [block, lid]) m.castShadow = m.receiveShadow = true;
      const label = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).scale(Math.min(1.7, heights[i] - 0.5), Math.min(1.7, heights[i] - 0.5), 1), new THREE.MeshStandardMaterial({ map: tex.label(String(i + 1), '#fff5e1', '#231f2b', 128, 128), roughness: 0.9 }));
      label.position.set(x + Math.sin(base.h + Math.PI) * 2.52, base.y + (heights[i] - 0.36) / 2, z + Math.cos(base.h + Math.PI) * 2.52);
      label.rotation.y = base.h + Math.PI;
      g.add(block, lid, label);
      const k = race.karts[ki];
      if (k) {
        k.place3(x, base.y + heights[i], z, base.h + Math.PI);
        k.stun = null;
        k.driftDir = 0;
        k.steer = 0;
        k.respawnT = 0;
        k.invuln = 0;
        k.vx = k.vz = 0;
      }
    });
    this.scene.add(g);
    this.podiumGroup = g;
    this.podiumCenter = new THREE.Vector3(base.x, base.y + 2, base.z);
    this.hidden = new Set(race.karts.map((k) => k.index).filter((i) => !top.includes(i)));
    this.cinemaKart = top[0] ?? 0;
    this.shadowsDirty = true;
  }

  /** The developer panel's changes to the track's light and grade; they stay on from track to track. */
  look: Partial<Look> = {};
  setLook(look: Partial<Look>) {
    this.look = look;
    const th = this.world?.theme;
    if (!th) return;
    const { env, hemi, sun, ...grade } = { ...this.themeLook, ...look };
    this.scene.environmentIntensity = env;
    this.hemi.intensity = th.hemi.intensity * hemi;
    this.sun.intensity = th.sun.intensity * sun;
    this.post.setGrade({ ...grade, tint: th.look.grade.tint });
  }
  /** The track's own. */
  get themeLook(): Look {
    const { env = 1, hemi = 1, sun = 1, grade } = this.world?.theme.look ?? {};
    const { saturation = 1, contrast = 1, vignette = 0, bloom = 0, dof = 0 } = grade ?? {};
    return { env, hemi, sun, saturation, contrast, vignette, bloom, dof };
  }

  /** What the last frame cost, for measuring in a browser (window.__RACEOFF_DIAG__). */
  diag() {
    const { render, memory, programs } = this.renderer.info;
    const n = Math.min(this.ringN, this.ring.length);
    const frames = Array.from(this.ring.subarray(0, n)).sort((a, b) => a - b);
    const post = this.post.state;
    return {
      calls: render.calls, triangles: render.triangles, geometries: memory.geometries, textures: memory.textures,
      programs: programs?.length ?? 0, pixelRatio: this.pixelRatio, viewports: this.rects.length,
      frameMs: { n, p50: pct(frames, 0.5), p95: pct(frames, 0.95), max: pct(frames, 1), over50: frames.filter((x) => x > 50).length },
      compiles: { total: this.compiledTotal, frames: this.compileFrames, lastFrame: this.lastCompileFrame, frame: this.frameNo },
      buffer: `${post.width}x${post.height}`, msaa: post.msaa, dof: post.dof,
      shadow: { size: `${this.sun.shadow.mapSize.x}x${this.sun.shadow.mapSize.y}`, texelCm: +(this.shadowTexel * 100).toFixed(1), drawn: this.shadowDrawn },
      quality: { mode: this.quality.mode, tier: this.quality.level.tier, level: this.quality.index, pinned: !!(this.pin.quality || this.pin.pr) },
      refreshMs: Number.isFinite(this.quality.refreshMs) ? +this.quality.refreshMs.toFixed(1) : null,
    };
  }

  /** A shadow map drawn once cannot hold moving things: on slow machines, karts and hazards stop casting. */
  private movingShadows(on: boolean) {
    if (on) {
      for (const o of this.stilled) o.castShadow = true;
      this.stilled.clear();
    } else {
      const still = (o: THREE.Object3D) => {
        if (!o.castShadow || o.userData.static) return;
        o.castShadow = false;
        this.stilled.add(o);
      };
      for (const r of this.rigs) r.root.traverse(still);
      this.items?.group.traverse(still);
      this.world?.group.traverse(still);
    }
    this.shadowsDirty = true;
  }

  /** Point the cinematic camera at a kart, for results and the podium. */
  focus(kart: number) {
    this.cinemaKart = kart;
    this.cinemaT = 0;
  }

  /**
   * Resizing the canvas wipes what is on it, so it waits for the start of the next frame: done after a frame is
   * drawn (a resolution step, or a ResizeObserver, which runs just before paint) it shows a black frame.
   */
  resize() {
    this.sizeDirty = true;
  }

  private applySize() {
    this.sizeDirty = false;
    const w = Math.max(1, this.canvas.clientWidth);
    const h = Math.max(1, this.canvas.clientHeight);
    this.width = w;
    this.height = h;
    const level = this.quality.level;
    this.quality.setScreen(w, h, window.devicePixelRatio || 1);
    this.pixelRatio = this.pin.pr ?? this.quality.ratio();
    this.sizeShadow();
    this.movingShadows(level.moving);
    this.post.setEffects(level.dof, level.msaa);
    roomUniforms.uPixelRatio.value = this.pixelRatio;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(w, h, false);
    this.post.setSize(w, h, this.pixelRatio);
    this.relayout();
  }

  private relayout() {
    const W = this.width;
    const H = this.height;
    const n = this.chases.length;
    const rects: ViewportRect[] = [];
    if (this.layout === 'split' && this.cameraMode === 'chase' && n > 0) {
      if (n === 1) rects.push({ x: 0, y: 0, w: W, h: H, kart: this.chases[0].kart });
      else if (n === 2) {
        rects.push({ x: 0, y: 0, w: W / 2, h: H, kart: this.chases[0].kart }, { x: W / 2, y: 0, w: W / 2, h: H, kart: this.chases[1].kart });
      } else {
        const q = [
          { x: 0, y: 0 },
          { x: W / 2, y: 0 },
          { x: 0, y: H / 2 },
          { x: W / 2, y: H / 2 },
        ];
        for (let i = 0; i < 4; i++) rects.push({ ...q[i], w: W / 2, h: H / 2, kart: i < n ? this.chases[i].kart : -1 });
      }
    } else if (this.layout === 'shared' && this.cameraMode === 'chase') {
      rects.push({ x: 0, y: 0, w: W, h: H, kart: -1 });
    } else {
      rects.push({ x: 0, y: 0, w: W, h: H, kart: -2 });
    }
    this.rects = rects;
    this.onLayout(rects);
  }

  get viewports() {
    return this.rects;
  }

  // ---------------------------------------------------------------- events

  /** Sounds are elsewhere; this turns race events into effects and camera shake. */
  event(e: RaceEvent) {
    const race = this.race;
    if (!race) return;
    emitEvent(this.fx, e, race, this.rigs, this.dustColor());
    const shakeFor = (k: number, amount: number) => {
      for (const c of this.chases) if (c.kart === k) c.shake = Math.max(c.shake, amount);
    };
    const dipFor = (k: number, v: number) => {
      for (const c of this.chases) if (c.follow === k) c.dipV -= v;
    };
    switch (e.t) {
      case 'hit':
        shakeFor(e.k, 0.6);
        dipFor(e.k, 5);
        break;
      case 'blast':
        for (const c of this.chases) {
          const k = race.karts[c.follow];
          const d = Math.hypot(k.x - e.x, k.z - e.z);
          if (d < 40) c.shake = Math.max(c.shake, 1 - d / 40);
        }
        break;
      case 'land':
        if (e.hard) shakeFor(e.k, 0.35);
        dipFor(e.k, e.hard ? 7 : 3);
        break;
      case 'wall':
        if (e.strength > 10) shakeFor(e.k, Math.min(0.5, e.strength / 40));
        break;
      case 'bump':
        shakeFor(e.a, 0.2);
        shakeFor(e.b, 0.2);
        break;
    }
  }

  // ---------------------------------------------------------------- frame

  render(alpha: number, dt: number) {
    this.time += dt;
    if (this.lost) return;
    this.renderer.info.reset();
    if (this.sizeDirty) this.applySize();
    const race = this.race;
    if (!race || !this.world) {
      this.renderer.setRenderTarget(null);
      this.renderer.setScissorTest(false);
      this.renderer.setClearColor('#14183a');
      this.renderer.clear();
      return;
    }
    this.world.update(race.time, dt, race.hazards);
    this.items!.update(race, alpha, dt);
    this.fx.calm = reducedMotion();
    race.karts.forEach((k, i) => this.updateKart(k, this.rigs[i], alpha, dt));
    this.fx.update(dt);
    this.skids.update(dt);
    if (this.headlights) this.headlights.instanceMatrix.needsUpdate = true;
    this.scene.updateMatrixWorld();

    // The sun's shadows are drawn once per frame (not while paused: nothing moves), shared by every viewport. three draws the map with the first
    // render's camera and skips what that camera's layers leave out, so a chase camera hiding a kart at its lens
    // would take that kart's shadow out of every view: it is drawn on its own, by a camera that sees every layer
    // and looks at nothing (only the shadow pass costs anything).
    this.post.begin();
    const shadows = this.shadowsDirty || (this.quality.level.moving && dt > 0);
    if (shadows) {
      this.post.viewport(ONE_PIXEL);
      this.renderer.shadowMap.needsUpdate = true;
      this.renderer.render(this.scene, shadowOnly);
      this.renderer.shadowMap.needsUpdate = false;
    }
    this.shadowDrawn = shadows;
    this.shadowsDirty = false;
    const views = this.postViews;
    views.length = 0;
    const pr = this.pixelRatio;
    for (const r of this.rects) {
      const cam = this.cameraFor(r, dt);
      // Drawing-buffer pixels, from the bottom left. The edges are rounded rather than the sizes, so split-screen
      // halves meet each other and the buffer's edge exactly (rounded sizes can leave a black line of pixels).
      const x = Math.round(r.x * pr);
      const y = Math.round((this.height - r.y - r.h) * pr);
      const v: PostView = {
        x, y, w: Math.round((r.x + r.w) * pr) - x, h: Math.round((this.height - r.y) * pr) - y,
        near: cam.near, far: cam.far, focus: this.focusFor(r, cam), speed: this.speedFor(r),
      };
      views.push(v);
      this.post.viewport(v);
      cam.aspect = r.w / r.h;
      cam.updateProjectionMatrix();
      this.fx.setScale(r.h * pr, cam.fov);
      if (r.kart >= 0) this.hideNear(cam, r.kart);
      // Set after the projection is made, so it changes only how soon three's LODs step down: in half the height a
      // thing looks as small as it would twice as far off, and with four views there is less time for each: a bit sooner still.
      cam.zoom = Math.min(1, r.h / this.height) ** 1.7;
      this.renderer.render(this.scene, cam);
      cam.zoom = 1;
      for (const t of this.world.tall) t.obj.visible = true;
    }
    this.post.end(views, this.time);
    this.count(dt);
    if (!document.hidden && this.quality.frame(dt * 1000)) this.sizeDirty = true;
  }

  /**
   * Leave out of this chase view any other kart that would fill it: one right at the lens, or one sitting between
   * the lens and the kart being followed, close enough to hide it (karts bunched on the grid, a pack in a bend).
   */
  private hideNear(cam: THREE.Camera, viewer: number) {
    const follow = this.chases.find((c) => c.kart === viewer)?.follow ?? viewer;
    const f = this.rigs[follow]?.root.position;
    // Along the ground from the lens to the followed kart.
    const fx = f ? f.x - cam.position.x : 0;
    const fz = f ? f.z - cam.position.z : 0;
    const fLen = Math.hypot(fx, fz) || 1;
    for (let i = 0; i < this.rigs.length && KART_LAYER + i < 32; i++) {
      const p = this.rigs[i].root.position;
      const dx = p.x - cam.position.x;
      const dy = p.y + 0.9 - cam.position.y;
      const dz = p.z - cam.position.z;
      let hide = false;
      if (i !== follow) {
        if (dx * dx + dy * dy + dz * dz < NEAR_CAMERA * NEAR_CAMERA) hide = true;
        else if (f) {
          const along = (dx * fx + dz * fz) / fLen;
          const across = Math.abs(dx * fz - dz * fx) / fLen;
          hide = along > 0 && along < Math.min(fLen - 1.2, NEAR_BLOCK) && across < 1.7;
        }
      }
      if (hide) cam.layers.disable(KART_LAYER + i);
      else cam.layers.enable(KART_LAYER + i);
    }
    // Shown again once this view is drawn.
    if (f) for (const t of this.world!.tall) if (stoodInFront(f.x, f.z, cam.position.x, cam.position.z, t.x, t.z, t.r)) t.obj.visible = false;
  }

  /** Frame intervals and shader compiles, for diag(). */
  private count(dt: number) {
    this.frameNo++;
    if (dt > 0) this.ring[this.ringN++ % this.ring.length] = dt * 1000;
    const programs = this.renderer.info.programs?.length ?? 0;
    if (programs > this.lastPrograms) {
      this.compiledTotal += programs - this.lastPrograms;
      this.compileFrames++;
      this.lastCompileFrame = this.frameNo;
    }
    this.lastPrograms = programs;
  }

  private cameraFor(r: ViewportRect, dt: number): THREE.PerspectiveCamera {
    if (r.kart >= 0) {
      const c = this.chases.find((c) => c.kart === r.kart)!;
      this.updateChase(c, dt);
      return c.camera;
    }
    if (r.kart === -1) {
      this.updateOverview(dt, r.w / r.h);
      return this.overview;
    }
    if (this.cameraMode === 'intro') this.updateIntro(dt);
    else this.updateCinema(dt);
    return this.cinema;
  }

  private kartPos(k: Kart, alpha = 1, out = tmpV) {
    return out.set(lerp(k.px, k.x, alpha), lerp(k.py, k.y, alpha), lerp(k.pz, k.z, alpha));
  }

  private updateChase(c: Chase, dt: number) {
    const k = this.race!.karts[c.follow];
    const rig = this.rigs[c.follow];
    const kp = rig.root.position;
    // Follow the direction of travel, not the nose, so drifts swing the kart, not the world. In a drift the
    // camera trails a little more, so the kart's slide shows.
    const moving = Math.hypot(k.vx, k.vz) > 4;
    const wantHeading = moving && k.speed > -1 ? Math.atan2(k.vx, k.vz) : k.h;
    const before = c.heading;
    if (!c.init) {
      c.heading = k.h;
    } else if (!k.stun && k.respawnT === 0) {
      c.heading += wrapAngle(wantHeading - c.heading) * (1 - Math.exp(-(k.driftDir ? 4.2 : 6) * dt));
    }
    const sp = clamp(Math.max(0, k.speed) / k.params.maxSpeed, 0, 1.6);
    const boost = k.boost > 0 || k.rocket > 0;
    const feel = chaseFeel(sp, boost, k.rocket > 0, reducedMotion());
    const dist = feel.dist;
    const height = 2.6 + sp * 0.45;
    // A drift's hop is a little bounce under a steady camera: hold the height of the ground through it, so the
    // view does not bob on every drift. Real jumps are followed as before.
    const baseY = k.hopping ? Math.min(kp.y, k.groundY) : kp.y;
    const want = tmpV2.set(kp.x - Math.sin(c.heading) * dist, baseY + height, kp.z - Math.cos(c.heading) * dist);
    // Keep the camera above the ground it is over.
    const g = this.track!.grid.heightAt(want.x, want.z, this.track!.def.floorY);
    want.y = Math.max(want.y, g + 1.5);
    // Scenery between the kart and the camera would hide the kart: come in past it (quickly), and rise a little to
    // look over it, then ease back out once clear.
    const reach = this.clearReach(kp.x, kp.z, want.x, want.z);
    c.reach = c.init ? damp(c.reach, reach, reach < c.reach ? 16 : 2.5, dt) : reach;
    if (c.reach < 0.999) {
      want.x = kp.x + (want.x - kp.x) * c.reach;
      want.z = kp.z + (want.z - kp.z) * c.reach;
      want.y += (1 - c.reach) * 1.8;
    }
    // A wall in the way, or the lens in one: rise and look over it.
    const over = overWalls(this.track!.query((kp.x + want.x) / 2, (kp.z + want.z) / 2, dist / 2 + 2, (nearBuf.length = 0, nearBuf)), kp.x, kp.z, want.x, want.z, k.groundY);
    const lifted = over > want.y;
    if (lifted) want.y = over;
    // Off the edge: the camera stays at the edge and watches the kart drop, rather than diving after it into the
    // table (or the bath) and showing their insides. The lift back up brings it along again.
    if (k.grounded && k.respawnT === 0) c.edgeY = kp.y;
    if (c.init && k.respawnT > 0 && kp.y < c.edgeY - 0.5) want.copy(c.pos);
    if (!c.init) {
      c.pos.copy(want);
      c.look.set(kp.x, kp.y + 1.4, kp.z);
      c.init = true;
    }
    c.pos.x = damp(c.pos.x, want.x, 12, dt);
    c.pos.z = damp(c.pos.z, want.z, 12, dt);
    c.pos.y = damp(c.pos.y, want.y, lifted ? 12 : 6, dt);
    // Look a little ahead, and into the corner while drifting, so the way out of the bend is in view.
    const lookAhead = 3.5 + sp * 1.5;
    const inside = k.driftDir * 1.3;
    c.look.set(
      damp(c.look.x, kp.x + Math.sin(c.heading) * lookAhead + rightX(c.heading) * inside, 14, dt),
      damp(c.look.y, baseY + 1.45, 8, dt),
      damp(c.look.z, kp.z + Math.cos(c.heading) * lookAhead + rightZ(c.heading) * inside, 14, dt),
    );
    c.fov = damp(c.fov, feel.fov, feel.fov > c.fov ? 7 : 2.5, dt);
    c.camera.fov = c.fov;
    // A spring for dips from landings and hits.
    if (dt > 0) {
      c.dipV += (-c.dip * 110 - c.dipV * 13) * dt;
      c.dip += c.dipV * dt;
    }
    c.camera.position.copy(c.pos);
    c.camera.position.y += c.dip * 0.12 * feel.sway;
    if (c.shake > 0 && dt > 0) {
      c.shake = Math.max(0, c.shake - dt * 1.8);
      const s = c.shake * c.shake * 0.8 * feel.sway;
      c.camera.position.x += (Math.random() - 0.5) * s;
      c.camera.position.y += (Math.random() - 0.5) * s;
    }
    c.camera.lookAt(c.look);
    // Bank gently into turns, by how fast the camera is swinging round.
    const swing = dt > 0 ? wrapAngle(c.heading - before) / dt : 0;
    c.roll = damp(c.roll, clamp(swing * 0.03, -0.07, 0.07), 5, dt);
    c.camera.rotateZ(c.roll * feel.sway);
    c.blur = damp(c.blur, feel.blur, boost ? 8 : 3, dt);
  }

  /**
   * The share of the line from the kart to where its camera wants to be that is clear of solid props. Walls are
   * low and looked over instead (overWalls); props have no height in the physics, so any of them counts as tall enough to hide a kart.
   */
  private clearReach(x0: number, z0: number, x1: number, z1: number) {
    const near = this.track!.query((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2 + 1, (nearBuf.length = 0, nearBuf));
    let props = 0;
    for (const c of near) if (c.t !== 'seg' && colliderDistance(c, x0, z0) > 1) nearBuf[props++] = c;
    if (!props) return 1;
    const STEPS = 12;
    for (let i = 1; i <= STEPS; i++) {
      const t = i / STEPS;
      const x = x0 + (x1 - x0) * t;
      const z = z0 + (z1 - z0) * t;
      for (let j = 0; j < props; j++) if (colliderDistance(nearBuf[j], x, z) < 0.8) return Math.max(0.3, (i - 1) / STEPS);
    }
    return 1;
  }

  /** How far a viewport stays sharp before the depth of field starts. */
  private focusFor(r: ViewportRect, cam: THREE.PerspectiveCamera) {
    if (r.kart >= 0) return 70;
    if (r.kart === -1) return cam.position.distanceTo(this.overviewLook) * 1.25;
    // The wide shot of the table is a miniature: focus on the table, the room around it melts away.
    if (this.cameraMode === 'intro') return this.introT < 2 ? cam.position.distanceTo(tmpV3.set(...this.trackCentre())) * 1.1 : 70;
    const target = this.podiumCenter && this.cameraMode === 'podium' ? this.podiumCenter : this.rigs[this.cinemaKart]?.root.position;
    // Close on the kart and the room melts away behind it: the miniature look.
    return target ? cam.position.distanceTo(target) * 1.6 : 60;
  }

  private trackCentre(): [number, number, number] {
    const b = this.track!.bounds;
    return [(b.minX + b.maxX) / 2, this.track!.def.floorY, (b.minZ + b.maxZ) / 2];
  }

  private speedFor(r: ViewportRect) {
    if (r.kart < 0) return 0;
    return this.chases.find((c) => c.kart === r.kart)?.blur ?? 0;
  }

  /**
   * One camera over the table with every human still racing in shot, as close as that allows, and clear of the
   * players' numbers in the corners (sharedView.ts).
   */
  private updateOverview(dt: number, aspect: number) {
    const race = this.race!;
    const humans = race.karts.filter((k) => !k.cpu);
    const racing = humans.filter((k) => !k.finished);
    const focus = racing.length ? racing : humans.length ? humans : race.karts.filter((k) => k.place <= 3);
    const tanV = Math.tan(THREE.MathUtils.degToRad(this.overview.fov / 2));
    const tanH = tanV * aspect;
    // A kart that falls off the table is watched from the edge.
    const at = (k: Kart, y = 0) => ({ x: k.x, y: Math.max(k.y, this.track!.def.floorY) + y, z: k.z });
    // Each kart, the tag over it, and the road it is about to reach.
    const want = frame(focus.flatMap((k) => [at(k), at(k, 4), { ...at(k), x: k.x + k.vx * 0.8, z: k.z + k.vz * 0.8 }]), tanV, tanH);
    const look = this.overviewLook;
    if (this.overviewDist === 0) {
      this.overviewDist = want.dist;
      look.set(want.look.x, want.look.y, want.look.z);
    }
    // Quick to draw back, so nobody is left out; slow to close in, so the picture does not pump.
    this.overviewDist = damp(this.overviewDist, want.dist, want.dist > this.overviewDist ? 5 : 1.2, dt);
    look.set(damp(look.x, want.look.x, 4, dt), damp(look.y, want.look.y, 4, dt), damp(look.z, want.look.z, 4, dt));
    this.overview.position.set(look.x, look.y + this.overviewDist * Math.sin(PITCH), look.z + this.overviewDist * Math.cos(PITCH));
    this.overview.lookAt(look);
    if (this.layout !== 'shared') return;
    const tags = humans.map((k) => {
      const p = this.rigs[k.index].root.position;
      return tagAt(k.index, onScreen({ x: p.x, y: p.y + 3, z: p.z }, look, this.overviewDist, tanV, tanH));
    });
    this.onTags(tags.filter((t) => t.away === null || !race.karts[t.kart].finished));
  }

  /**
   * The intro: a high, slow crane round the whole table to show where we are and how small the karts are, then
   * a swoop down the start straight that lands just behind the grid, close to where the chase cameras start.
   */
  private updateIntro(dt: number) {
    const track = this.track!;
    this.introT += dt;
    const T = 4.2;
    let t = clamp(this.introT / T, 0, 1);
    // Reduced motion: two still pictures with a cut between them, no crane and no swoop.
    if (reducedMotion()) t = t < 0.55 ? 0 : 1;
    const smooth = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);
    const b = track.bounds;
    const cx = (b.minX + b.maxX) / 2;
    const cz = (b.minZ + b.maxZ) / 2;
    const ext = Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
    const start = track.pointAt(0, 0);
    // The wide shot circles from behind the start line's side of the table.
    const a = Math.atan2(start.x - cx, start.z - cz) + 0.9 - smooth(Math.min(1, t / 0.6)) * 0.8;
    const wide = tmpV.set(cx + Math.sin(a) * ext * 0.62, track.def.floorY + ext * 0.42, cz + Math.cos(a) * ext * 0.62);
    const wideLook = tmpV2.set(cx, track.def.floorY, cz);
    // The landing: behind the grid and a little above it, looking down the straight.
    const grid = track.pointAt(-22, 0);
    const ahead = track.pointAt(6, 0);
    const land = tmpV3.set(grid.x, grid.y + 5, grid.z);
    const landLook = tmpV4.set(ahead.x, ahead.y + 1.5, ahead.z);
    const k = smooth(clamp((t - 0.45) / 0.55, 0, 1));
    // Arc over rather than cutting through: lift the path in the middle of the swoop.
    const lift = Math.sin(k * Math.PI) * ext * 0.08;
    this.cinema.position.lerpVectors(wide, land, k);
    this.cinema.position.y += lift;
    this.cinema.lookAt(wideLook.lerp(landLook, k));
    this.cinema.fov = lerp(42, 62, k);
  }

  /** Development aid: pin the cinematic camera somewhere, looking at something. */
  debugCamera: { from: [number, number, number]; to: [number, number, number] } | null = null;

  /** Slow orbits around one kart at a time, cutting between them. */
  private updateCinema(dt: number) {
    const race = this.race!;
    if (this.debugCamera) {
      this.cinema.position.set(...this.debugCamera.from);
      this.cinema.lookAt(...this.debugCamera.to);
      this.cinema.fov = 55;
      return;
    }
    this.cinemaT += dt;
    if (this.cameraMode === 'cinema' && this.cinemaT > 7) {
      this.cinemaT = 0;
      // Cut to whoever is near the front, but not always the leader.
      const pool = race.karts.filter((k) => k.respawnT === 0).sort((a, b) => a.place - b.place).slice(0, 4);
      this.cinemaKart = pool[Math.floor(Math.random() * pool.length)]?.index ?? 0;
      this.cinemaAngle = Math.random() * Math.PI * 2;
    }
    const k = race.karts[this.cinemaKart];
    if (!k) return;
    const podium = this.cameraMode === 'podium';
    const kp = podium && this.podiumCenter ? this.podiumCenter : this.rigs[this.cinemaKart].root.position;
    if (podium && this.podiumCenter) {
      this.confettiT -= dt;
      if (this.confettiT <= 0) {
        this.confettiT = 0.6;
        this.fx.confetti(kp.x + (Math.random() - 0.5) * 10, kp.y + 8, kp.z + (Math.random() - 0.5) * 10, 40);
      }
    }
    this.cinemaAngle += dt * (podium ? 0.35 : 0.18);
    const radius = podium ? 16.5 : 13 + Math.sin(this.cinemaT * 0.4) * 3;
    // Round the back of a kart in a race, round the winners' faces on the podium.
    const a = podium ? k.h + Math.sin(this.cinemaAngle) * 0.4 : k.h + Math.PI + Math.sin(this.cinemaAngle) * 1.1;
    const want = tmpV2.set(kp.x + Math.sin(a) * radius, kp.y + (podium ? 3.5 : 4.5), kp.z + Math.cos(a) * radius);
    if (this.cinemaT < dt * 1.5) this.cinema.position.copy(want);
    this.cinema.position.set(damp(this.cinema.position.x, want.x, 5, dt), damp(this.cinema.position.y, want.y, 4, dt), damp(this.cinema.position.z, want.z, 5, dt));
    this.cinema.lookAt(kp.x, kp.y + (podium ? 0.4 : 1.2), kp.z);
    this.cinema.fov = podium ? 45 : 55;
  }

  // ---------------------------------------------------------------- karts

  private updateKart(k: Kart, rig: KartRig, alpha: number, dt: number) {
    const p = this.kartPos(k, alpha);
    const h = k.ph + wrapAngle(k.h - k.ph) * alpha;
    const sp = clamp(Math.abs(k.speed) / k.params.maxSpeed, 0, 1.3);
    animateKart(rig, k, p, h, this.time, dt);

    // Blinking while untouchable after a hit, slowly enough to be safe to look at and gone only a tenth of a second
    // at a time, so nobody loses their kart; hidden while being carried back.
    const blink = k.invuln > 0 && k.star === 0 && pulse(this.time, 2.5, this.fx.calm) > 0.85;
    rig.root.visible = !blink && !this.hidden.has(k.index);
    rig.rocket.visible = k.rocket > 0;
    // The gold of a Sugar Rush is put on by emitKart.
    if (k.star <= 0 && rig.paint[0].emissiveIntensity !== 0) for (const m of rig.paint) m.emissiveIntensity = 0;
    if (rig.ring) rig.ring.visible = k.respawnT === 0;

    // Shadow on whatever is underneath.
    const ground = k.groundY;
    const above = p.y - ground;
    const overVoid = ground < (this.track?.def.floorY ?? 0) - 5;
    rig.shadow.visible = !overVoid && k.respawnT === 0 && !this.hidden.has(k.index);
    rig.shadow.position.set(p.x, ground + 0.13, p.z);
    rig.shadow.rotation.y = h;
    const ss = clamp(1 - above / 12, 0.3, 1);
    rig.shadow.scale.set(ss, 1, ss);

    if (this.headlights && k.index < this.headlights.count) {
      // The pool of light ahead, on the ground under the kart; gone in the air, while carried back or hidden.
      if (rig.root.visible && k.respawnT === 0 && !overVoid && above < 2.5) {
        tmpV2.set(p.x + fwdX(h) * 4.9, ground + 0.15, p.z + fwdZ(h) * 4.9);
        tmpQ.setFromAxisAngle(UP, h);
        tmpM.compose(tmpV2, tmpQ, tmpV3.set(4.4, 1, 7.6));
        this.headlights.setMatrixAt(k.index, tmpM);
      } else this.headlights.setMatrixAt(k.index, HIDDEN);
    }

    if (k.respawnT > 0) {
      for (let w = 0; w < 2; w++) this.skids.mark(k.index * 2 + w, 0, 0, 0, false);
      return;
    }
    rig.root.updateMatrixWorld();
    emitKart(this.fx, this.skids, k, rig, p, h, sp, this.sparkLevels, this.track?.def.id ?? '', this.dustColor());
  }

  private dustColor() {
    switch (this.track?.def.id) {
      case 'sandbox':
        return '#e8cc8e';
      case 'garage':
        return '#9a9da5';
      case 'toybox':
        return '#b6a9ff';
      default:
        return '#efe7dc';
    }
  }

  /** Project a world point into a viewport's CSS pixels, or null when behind the camera. */
  project(r: ViewportRect, x: number, y: number, z: number): { x: number; y: number } | null {
    const cam = r.kart >= 0 ? this.chases.find((c) => c.kart === r.kart)?.camera : r.kart === -1 ? this.overview : this.cinema;
    if (!cam) return null;
    tmpV.set(x, y, z).project(cam);
    if (tmpV.z > 1) return null;
    return { x: r.x + ((tmpV.x + 1) / 2) * r.w, y: r.y + ((1 - tmpV.y) / 2) * r.h };
  }

  dispose() {
    window.clearTimeout(this.browsing);
    this.unsubscribe();
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.world?.dispose();
    this.items?.dispose();
    for (const r of this.rigs) disposeTree(r.root);
    if (this.podiumGroup) disposeTree(this.podiumGroup);
    this.envTarget?.dispose();
    if (this.headlights) {
      this.headlights.geometry.dispose();
      (this.headlights.material as THREE.Material).dispose();
    }
    this.sun.dispose();
    this.post.dispose();
    this.renderer.dispose();
    // A browser keeps only so many contexts (16 in Chrome) and is slow to collect them, so hand this one back.
    // Not if the canvas is staying: React's development double-mount, or another room in the same view, reuses it.
    window.setTimeout(() => {
      if (!this.canvas.isConnected) this.renderer.forceContextLoss();
    });
  }
}
