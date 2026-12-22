/** The prototype arena's picture: a biscuit in rings of loose pieces, eight karts and one camera that never moves. */
import { Arena, ARENA, type ArenaEvent } from '@raceoff/game';
import { characterById, PLAYER_COLORS, PLAYER_LABELS } from '@raceoff/shared';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { animateKart } from '../game3d/kartAnim';
import { buildKart, type KartRig } from '../game3d/kartModel';
import { disposeTree } from '../game3d/kit';
import { loadModels } from '../game3d/models';

interface Piece {
  mesh: THREE.Mesh;
  /** Outer radius of its ring: it goes when the table is cut inside this. */
  outer: number;
  spin: number;
  vy: number;
  wait: number;
}

/** Karts are drawn a little over size: they are small on a screen that shows the whole table. */
const DRAWN = 1.25;

export class ArenaView {
  static async create(canvas: HTMLCanvasElement, arena: Arena) {
    await loadModels();
    return new ArenaView(canvas, arena);
  }

  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(38, 16 / 9, 1, 400);
  private pieces: Piece[] = [];
  private rigs: KartRig[];
  private time = 0;
  private env: THREE.WebGLRenderTarget;
  private p = new THREE.Vector3();

  constructor(private canvas: HTMLCanvasElement, private arena: Arena) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true }));
    r.toneMapping = THREE.NeutralToneMapping;
    r.shadowMap.enabled = true;
    const { scene } = this;
    scene.background = new THREE.Color('#bcdcd8');
    const pm = new THREE.PMREMGenerator(r);
    this.env = pm.fromScene(new RoomEnvironment(), 0.04);
    pm.dispose();
    scene.environment = this.env.texture;
    scene.environmentIntensity = 0.45;
    scene.add(new THREE.HemisphereLight('#bcd9f7', '#c9a593', 0.8));
    const sun = new THREE.DirectionalLight('#fff0d2', 2.6);
    sun.position.set(-40, 80, 30);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 10, far: 200 });
    sun.shadow.normalBias = 0.05;
    scene.add(sun);
    this.table();
    this.rigs = arena.karts.map((k) => {
      const player = k.cpu ? null : { label: PLAYER_LABELS[k.index], color: PLAYER_COLORS[k.index] };
      const rig = buildKart(characterById(k.character), k.body, player);
      // Seen from above, the race's tag would sit on top of its own kart.
      rig.tag?.scale.multiplyScalar(0.7);
      rig.tag?.center.set(0.5, -0.45);
      scene.add(rig.root);
      return rig;
    });
    this.resize();
  }

  private table() {
    const dough = ['#d9a25b', '#e6bb78'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }));
    const jam = new THREE.MeshPhysicalMaterial({ color: '#d8392b', roughness: 0.25, clearcoat: 1 });
    const inner = [];
    let r = ARENA.radius;
    for (; r - ARENA.ring >= ARENA.middle; r -= ARENA.ring) inner.push([r - ARENA.ring, r]);
    for (const [ring, [a, b]] of inner.entries()) {
      const n = Math.round((Math.PI * 2 * b) / 9);
      for (let i = 0; i < n; i++) {
        const shape = new THREE.Shape();
        const gap = 0.12;
        const [from, to] = [(i / n) * Math.PI * 2 + gap / b, ((i + 1) / n) * Math.PI * 2 - gap / b];
        shape.absarc(0, 0, b - 0.25, from, to, false);
        shape.absarc(0, 0, a + 0.15, to, from, true);
        this.add(shape, dough[(i + ring) % 2], b);
      }
    }
    const base = new THREE.Shape();
    base.absarc(0, 0, r - 0.25, 0, Math.PI * 2, false);
    this.add(base, dough[1], 0);
    const spot = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 0.08, 40), jam);
    spot.position.y = 0.04;
    spot.receiveShadow = true;
    // Far below, so a fall reads as one.
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#8fc4bf', roughness: 1 }));
    cloth.position.y = -45;
    this.scene.add(spot, cloth);
  }

  private add(shape: THREE.Shape, material: THREE.Material, outer: number) {
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 1.5, bevelSize: 0.2, bevelThickness: 0.2, bevelSegments: 2, curveSegments: 10 });
    // Lying flat with its top at 0, about its own middle so that it can tumble.
    geo.rotateX(Math.PI / 2).translate(0, -0.2, 0).computeBoundingBox();
    const c = geo.boundingBox!.getCenter(new THREE.Vector3());
    geo.translate(-c.x, -c.y, -c.z);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.copy(c);
    mesh.userData.home = c;
    mesh.castShadow = mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.pieces.push({ mesh, outer, spin: Math.random() * 2 - 1, vy: 0, wait: Math.random() * 0.25 });
  }

  events(_events: readonly ArenaEvent[]) {
    // Sound and sparks belong to the real thing, if it earns them.
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(w, h, false);
    const cam = this.camera;
    cam.aspect = w / h;
    // Far enough back for the whole table, whichever way the screen is shaped.
    const back = Math.max(1, 1.45 / cam.aspect);
    cam.position.set(0, 80 * back, 52 * back);
    cam.lookAt(0, 0, 2.5);
    cam.updateProjectionMatrix();
  }

  render(alpha: number, dt: number) {
    const { arena } = this;
    this.time += dt;
    const size = this.renderer.getSize(new THREE.Vector2());
    if (size.x !== this.canvas.clientWidth || size.y !== this.canvas.clientHeight) this.resize();
    for (const p of this.pieces) {
      const home = p.mesh.userData.home as THREE.Vector3;
      if (p.outer > arena.radius + 0.01) {
        p.wait -= dt;
        if (p.wait > 0 || p.mesh.position.y < -44) continue;
        p.vy -= 34 * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.rotation.x += p.spin * 3 * dt;
        p.mesh.rotation.z += p.spin * 2 * dt;
      } else if (p.outer > arena.nextRadius + 0.01) {
        // Sagging and shaking: about to go.
        p.mesh.position.y = home.y - 0.25 + Math.sin(this.time * 34 + p.spin * 9) * 0.1;
      }
    }
    for (const [i, k] of arena.karts.entries()) {
      const rig = this.rigs[i];
      rig.root.visible = k.y > -44;
      if (!rig.root.visible) continue;
      // Past the end of the rules a fallen kart is no longer stepped: let the picture finish the fall.
      if (arena.out.flat().includes(i)) {
        k.py = k.y;
        k.y -= 28 * dt;
      }
      this.p.set(k.px + (k.x - k.px) * alpha, k.py + (k.y - k.py) * alpha, k.pz + (k.z - k.pz) * alpha);
      const turn = Math.atan2(Math.sin(k.h - k.ph), Math.cos(k.h - k.ph));
      animateKart(rig, k, this.p, k.ph + turn * alpha, this.time, dt);
      rig.root.scale.setScalar(DRAWN);
    }
    this.renderer.render(this.scene, this.camera);
  }

  /** How many pixels wide a kart is at the far and near edge of the table, for judging whether it can be read. */
  kartPixels() {
    const at = (x: number, z: number) => new THREE.Vector3(x, 0, z).project(this.camera).x * (this.canvas.clientWidth / 2);
    const w = 2.6 * DRAWN;
    return [-ARENA.radius, ARENA.radius].map((z) => Math.round(at(w / 2, z) - at(-w / 2, z)));
  }

  dispose() {
    disposeTree(this.scene);
    this.env.dispose();
    this.renderer.dispose();
  }
}
