// ─── MorphoGrav visualization: world scene + anatomy viewer ───────────────
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { derive, type Derived } from "../sim/engine";
import type { Environment } from "../sim/traits";
import { getTerrain } from "../sim/engine";

export const MAX_RENDER = 380;
export const MAX_POPS = 6;
const WORLD_R = 96;

export interface PopRenderData {
  popId: string;
  color: string;
  genes: Float32Array;      // count * TRAIT_COUNT
  count: number;
  mapIdx: Uint32Array;      // draw idx -> real individual idx
  fitness: Float32Array;
  speeds: Float32Array;
  jumpH: Float32Array;
  legLens: Float32Array;
  gravity: number;
}

export type CameraMode = "orbit" | "follow" | "top" | "fp";

interface Slot {
  popId: string;
  count: number;
  pos: Float32Array;   // x,y,z
  yaw: Float32Array;
  phase: Float32Array;
  target: Int16Array;
  dims: Float32Array;  // 16 floats per individual
  speeds: Float32Array;
  jumpH: Float32Array;
  legLens: Float32Array;
  mapIdx: Uint32Array;
  fitness: Float32Array;
  gravity: number;
  color: THREE.Color;
  staticPos: Float32Array; // base positions for static LOD
  animated: boolean[];
  meshes: THREE.InstancedMesh[];
}

const PART_NAMES = ["pelvis", "torso", "head", "thighL", "thighR", "calfL", "calfR", "footL", "footR", "armL", "armR", "foreL", "foreR"];

// dims layout: 0 legLen,1 thighL,2 calfL,3 torsoLen,4 headR,5 shoulderW,6 hipW,
//              7 upperL,8 foreL,9 limbR,10 torsoR,11 footLen,12 height,13 pelvisH,14 headTop,15 spare
function computeDims(genes: ArrayLike<number>, env: Environment, out: Float32Array, o: number): number {
  const d = derive(genes, env, 1);
  const pelvisH = d.hipW * 0.38;
  out[o + 0] = d.legLen; out[o + 1] = d.thighL; out[o + 2] = d.calfL;
  out[o + 3] = d.torsoLen; out[o + 4] = d.headR; out[o + 5] = d.shoulderW;
  out[o + 6] = d.hipW; out[o + 7] = d.upperL; out[o + 8] = d.foreL;
  out[o + 9] = d.limbR; out[o + 10] = d.torsoR; out[o + 11] = d.footLen;
  out[o + 12] = d.height; out[o + 13] = pelvisH; out[o + 14] = d.legLen + pelvisH + d.torsoLen + d.headR * 1.7;
  return d.height;
}

function makeHeightFn(seed: number, rough: number): (x: number, z: number) => number {
  return (x: number, z: number) => {
    const s = seed * 0.37;
    let n = Math.sin(x * 0.042 + s) * Math.cos(z * 0.036 + s * 1.7) * 0.5
      + Math.sin(x * 0.105 + z * 0.066 + s * 2.3) * 0.26
      + Math.sin(x * 0.21 - z * 0.17 + s * 3.1) * 0.13;
    if (rough > 0.55) n += Math.abs(Math.sin(x * 0.021 + s) * Math.cos(z * 0.024 - s)) * 0.75;
    return n * 15 * rough;
  };
}

export class EvolutionScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private raf = 0;
  private clock = new THREE.Clock();
  private time = 0.28;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private sunDisc: THREE.Mesh;
  private terrain?: THREE.Mesh;
  private water?: THREE.Mesh;
  private propGroups: THREE.Group[] = [];
  private foodMesh!: THREE.InstancedMesh;
  private foodPos: Float32Array = new Float32Array(70 * 3);
  private foodCount = 60;
  private dust: THREE.Points;
  private slots: (Slot | null)[] = new Array(MAX_POPS + 1).fill(null);
  private geos: Record<string, THREE.BufferGeometry>;
  private partMats: THREE.MeshLambertMaterial[] = [];
  private heightFn: (x: number, z: number) => number = () => 0;
  private envSig = "";
  private heatmap = false;
  private highlight: { slot: number; idx: number } | null = null;
  private ring: THREE.Mesh;
  cameraMode: CameraMode = "orbit";
  follow: { popId: string; idx: number } | null = null;
  private overrideGenes: number[] | null = null;
  private pickMeshes: THREE.InstancedMesh[] = [];
  fps = 60;
  private frame = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.camera = new THREE.PerspectiveCamera(52, 1, 0.1, 900);
    this.camera.position.set(26, 17, 30);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.minDistance = 2.5;
    this.controls.maxDistance = 220;
    this.controls.target.set(0, 1.5, 0);

    this.hemi = new THREE.HemisphereLight(0xbfd8dd, 0x2c3a33, 0.85);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff2d8, 1.6);
    this.sun.position.set(60, 80, 30);
    this.scene.add(this.sun);
    this.sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(6, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffe9b8, fog: false })
    );
    this.scene.add(this.sunDisc);
    this.scene.fog = new THREE.Fog(0x9fc0cc, 90, 330);

    this.geos = {
      pelvis: new THREE.BoxGeometry(1, 1, 1),
      torso: new THREE.CylinderGeometry(1, 0.8, 1, 10),
      head: new THREE.SphereGeometry(1, 14, 11),
      thigh: new THREE.CylinderGeometry(0.82, 1, 1, 8),
      calf: new THREE.CylinderGeometry(0.68, 0.92, 1, 8),
      foot: new THREE.BoxGeometry(1, 1, 1),
      arm: new THREE.CylinderGeometry(0.8, 1, 1, 8),
      fore: new THREE.CylinderGeometry(0.7, 0.9, 1, 8),
    };
    for (let i = 0; i < PART_NAMES.length; i++) this.partMats.push(new THREE.MeshLambertMaterial({ color: 0xffffff }));

    this.foodMesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.16, 1),
      new THREE.MeshBasicMaterial({ color: 0xb8f060 }),
      70
    );
    this.scene.add(this.foodMesh);

    const dustGeo = new THREE.BufferGeometry();
    const dp = new Float32Array(420 * 3);
    for (let i = 0; i < 420; i++) {
      dp[i * 3] = (Math.random() - 0.5) * 220;
      dp[i * 3 + 1] = Math.random() * 40;
      dp[i * 3 + 2] = (Math.random() - 0.5) * 220;
    }
    dustGeo.setAttribute("position", new THREE.BufferAttribute(dp, 3));
    this.dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xdff2f2, size: 0.14, transparent: true, opacity: 0.4, fog: false }));
    this.scene.add(this.dust);

    this.ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.9, 0.05, 8, 36),
      new THREE.MeshBasicMaterial({ color: 0xffb454, fog: false })
    );
    this.ring.rotation.x = Math.PI / 2;
    this.ring.visible = false;
    this.scene.add(this.ring);

    this.resize();
    window.addEventListener("resize", this.resize);
    this.loop();
  }

  private resize = () => {
    const w = this.canvas.clientWidth || 600, h = this.canvas.clientHeight || 400;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  dispose(): void {
    cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this.resize);
    this.controls.dispose();
    this.renderer.dispose();
  }

  setHeatmap(v: boolean): void { this.heatmap = v; }
  setOverride(g: number[] | null): void { this.overrideGenes = g; }
  topView(): void {
    this.camera.position.set(0.5, 135, 0.5);
    this.controls.target.set(0, 0, 0);
    this.cameraMode = "orbit";
  }
  setHighlight(popId: string | null, drawIdx: number): void {
    if (!popId) { this.highlight = null; this.ring.visible = false; return; }
    const s = this.slots.findIndex((sl) => sl?.popId === popId);
    this.highlight = s >= 0 ? { slot: s, idx: drawIdx } : null;
    this.ring.visible = !!this.highlight;
  }

  buildEnvironment(env: Environment, seed: number): void {
    const sig = `${env.terrain}|${env.gravity}|${env.temperature}|${env.oxygen}|${env.pressure}|${env.food}|${env.water}|${seed}`;
    if (sig === this.envSig) return;
    this.envSig = sig;
    const terrain = getTerrain(env.terrain);
    const rough = terrain.rough * (0.6 + env.gravity * 0.25);
    this.heightFn = makeHeightFn(seed, rough);

    if (this.terrain) { this.scene.remove(this.terrain); this.terrain.geometry.dispose(); }
    this.propGroups.forEach((g) => { this.scene.remove(g); g.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.InstancedMesh) o.geometry?.dispose(); }); });
    this.propGroups = [];
    if (this.water) { this.scene.remove(this.water); this.water = undefined; }

    const geo = new THREE.PlaneGeometry(260, 260, 110, 110);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const c1 = new THREE.Color(terrain.ground), c2 = new THREE.Color(terrain.ground2), snow = new THREE.Color(0xe8f2f4), tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const h = this.heightFn(x, z);
      pos.setY(i, h);
      const t = Math.min(1, Math.max(0, (h + 10) / 22 + Math.sin(x * 0.31 + z * 0.17) * 0.08));
      tmp.copy(c1).lerp(c2, t);
      if (rough > 0.5 && h > 8.5) tmp.lerp(snow, Math.min(1, (h - 8.5) / 5));
      if (terrain.id === "caves") tmp.multiplyScalar(0.75);
      colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    this.terrain = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
    this.scene.add(this.terrain);

    if (terrain.id === "wetland") {
      this.water = new THREE.Mesh(
        new THREE.PlaneGeometry(260, 260),
        new THREE.MeshLambertMaterial({ color: 0x2e7d8a, transparent: true, opacity: 0.55 })
      );
      this.water.rotation.x = -Math.PI / 2;
      this.water.position.y = -1.2;
      this.scene.add(this.water);
    }

    // props: rocks / trees / reeds
    const g = new THREE.Group();
    const rockCount = Math.round(20 + rough * 130);
    const rocks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0x77807e }), rockCount);
    const m = new THREE.Matrix4();
    for (let i = 0; i < rockCount; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 115;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const s = 0.3 + Math.random() * (0.6 + rough * 2.2);
      m.compose(new THREE.Vector3(x, this.heightFn(x, z) + s * 0.3, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 3, Math.random() * 3, 0)),
        new THREE.Vector3(s, s * (0.6 + Math.random() * 0.5), s));
      rocks.setMatrixAt(i, m);
    }
    g.add(rocks);
    if (terrain.id === "forest" || terrain.id === "wetland") {
      const n = terrain.id === "forest" ? 150 : 60;
      const canopy = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 7), new THREE.MeshLambertMaterial({ color: 0x2f6b3a }), n);
      const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.2, 1, 6), new THREE.MeshLambertMaterial({ color: 0x5a4632 }), n);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 110;
        const x = Math.cos(a) * r, z = Math.sin(a) * r, y = this.heightFn(x, z);
        const h = 2.6 + Math.random() * 3.4;
        m.compose(new THREE.Vector3(x, y + 1, z), new THREE.Quaternion(), new THREE.Vector3(1, h, 1));
        trunk.setMatrixAt(i, m);
        m.compose(new THREE.Vector3(x, y + h * 0.55 + 1, z), new THREE.Quaternion(), new THREE.Vector3(h * 0.32, h * 0.85, h * 0.32));
        canopy.setMatrixAt(i, m);
      }
      g.add(canopy, trunk);
    }
    this.scene.add(g);
    this.propGroups.push(g);

    // food nodes
    this.foodCount = Math.round(18 + (env.food / 100) * 52);
    this.foodMesh.count = this.foodCount;
    for (let i = 0; i < 70; i++) this.respawnFood(i);

    // sky / fog by climate
    const sky = new THREE.Color(terrain.sky);
    if (env.temperature < -5) sky.lerp(new THREE.Color(0xcfe4ee), 0.4);
    if (env.temperature > 32) sky.lerp(new THREE.Color(0xe0b48a), 0.45);
    if (env.oxygen < 14 || env.pressure < 0.5) sky.lerp(new THREE.Color(0x7a5a4a), 0.4);
    (this.scene.fog as THREE.Fog).color.copy(sky);
    this.scene.background = sky;
  }

  private respawnFood(i: number): void {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 100;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    this.foodPos[i * 3] = x;
    this.foodPos[i * 3 + 1] = this.heightFn(x, z) + 0.35;
    this.foodPos[i * 3 + 2] = z;
  }

  // ── population sync ──────────────────────────────────────────────────────
  sync(pops: PopRenderData[], envs: Map<string, Environment>, envSeed: number): void {
    const primary = pops[0]?.popId ? (envs.get(pops[0].popId) ?? null) : null;
    if (primary) this.buildEnvironment(primary, envSeed);

    for (let s = 0; s < MAX_POPS; s++) {
      const data = pops[s];
      let slot = this.slots[s];
      if (!data) {
        if (slot) { this.removeSlot(s); this.slots[s] = null; }
        continue;
      }
      if (!slot || slot.popId !== data.popId || slot.count !== data.count) {
        this.removeSlot(s);
        slot = this.createSlot(s, data);
        this.slots[s] = slot;
      }
      slot.speeds = data.speeds; slot.jumpH = data.jumpH; slot.legLens = data.legLens;
      slot.mapIdx = data.mapIdx; slot.fitness = data.fitness; slot.gravity = data.gravity;
      slot.color.set(data.color);
      const env = envs.get(data.popId) ?? primary!;
      for (let i = 0; i < data.count; i++) {
        computeDims(data.genes.subarray(i * 39, (i + 1) * 39), env, slot.dims, i * 16);
      }
      this.applyColors(slot);
    }

    // override (museum) slot
    const os = MAX_POPS;
    if (this.overrideGenes) {
      let slot = this.slots[os];
      const cnt = 70;
      if (!slot || slot.popId !== "__museum__") {
        this.removeSlot(os);
        slot = this.createSlot(os, null, cnt, "__museum__");
        this.slots[os] = slot;
      }
      const env = primary ?? { gravity: 1, pressure: 1, oxygen: 21, temperature: 18, terrain: "plains", food: 70, water: 70, dayLength: 24, disasters: false, stability: "stable" as const };
      for (let i = 0; i < cnt; i++) {
        computeDims(this.overrideGenes, env, slot.dims, i * 16);
        slot.speeds[i] = 1.4; slot.jumpH[i] = 0.3; slot.legLens[i] = slot.dims[i * 16];
      }
      this.applyColors(slot);
    } else if (this.slots[os]) {
      this.removeSlot(os);
      this.slots[os] = null;
    }
  }

  private createSlot(s: number, data: PopRenderData | null, count = MAX_RENDER, id = ""): Slot {
    const cnt = data ? data.count : count;
    const slot: Slot = {
      popId: data ? data.popId : id,
      count: cnt,
      pos: new Float32Array(cnt * 3),
      yaw: new Float32Array(cnt),
      phase: new Float32Array(cnt),
      target: new Int16Array(cnt),
      dims: new Float32Array(cnt * 16),
      speeds: data ? data.speeds : new Float32Array(cnt),
      jumpH: data ? data.jumpH : new Float32Array(cnt),
      legLens: data ? data.legLens : new Float32Array(cnt),
      mapIdx: data ? data.mapIdx : new Uint32Array(cnt),
      fitness: data ? data.fitness : new Float32Array(cnt),
      gravity: data ? data.gravity : 1,
      color: new THREE.Color(data ? data.color : "#8fd8e0"),
      staticPos: new Float32Array(cnt * 3),
      animated: new Array(cnt).fill(false),
      meshes: [],
    };
    for (let i = 0; i < cnt; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 88;
      slot.pos[i * 3] = Math.cos(a) * r;
      slot.pos[i * 3 + 2] = Math.sin(a) * r;
      slot.pos[i * 3 + 1] = this.heightFn(slot.pos[i * 3], slot.pos[i * 3 + 2]);
      slot.yaw[i] = Math.random() * 6.28;
      slot.target[i] = Math.floor(Math.random() * 70);
    }
    const mat = this.partMats[s % this.partMats.length];
    for (let pi = 0; pi < PART_NAMES.length; pi++) {
      const geoKey = PART_NAMES[pi].startsWith("thigh") ? "thigh" : PART_NAMES[pi].startsWith("calf") ? "calf"
        : PART_NAMES[pi].startsWith("foot") ? "foot" : PART_NAMES[pi].startsWith("arm") ? "arm"
        : PART_NAMES[pi].startsWith("fore") ? "fore" : PART_NAMES[pi];
      const mesh = new THREE.InstancedMesh(this.geos[geoKey], mat, cnt);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.userData.slot = s;
      this.scene.add(mesh);
      slot.meshes.push(mesh);
    }
    return slot;
  }

  private removeSlot(s: number): void {
    const slot = this.slots[s];
    if (!slot) return;
    slot.meshes.forEach((m) => this.scene.remove(m));
  }

  private applyColors(slot: Slot): void {
    const c = new THREE.Color();
    for (let i = 0; i < slot.count; i++) {
      if (this.heatmap) {
        const f = Math.min(1, Math.max(0, slot.fitness[i] * 1.4));
        c.setHSL(0.02 + f * 0.3, 0.75, 0.42 + f * 0.18);
      } else {
        c.copy(slot.color);
        const v = 0.85 + ((i * 2654435761) % 100) / 330;
        c.multiplyScalar(v);
      }
      for (const m of slot.meshes) m.setColorAt(i, c);
    }
    for (const m of slot.meshes) if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }

  // ── picking ──────────────────────────────────────────────────────────────
  pick(cx: number, cy: number): { popId: string; drawIdx: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    this.pickMeshes = [];
    this.slots.forEach((sl) => { if (sl && sl.count > 0) this.pickMeshes.push(sl.meshes[1]); }); // torso mesh
    const hits = ray.intersectObjects(this.pickMeshes, false);
    if (hits.length > 0 && hits[0].instanceId !== undefined) {
      const slotIdx = hits[0].object.userData.slot as number;
      const sl = this.slots[slotIdx];
      if (sl) return { popId: sl.popId, drawIdx: hits[0].instanceId };
    }
    return null;
  }

  agentWorld(popId: string, drawIdx: number): THREE.Vector3 | null {
    const sl = this.slots.find((s) => s?.popId === popId);
    if (!sl || drawIdx >= sl.count) return null;
    return new THREE.Vector3(sl.pos[drawIdx * 3], sl.pos[drawIdx * 3 + 1], sl.pos[drawIdx * 3 + 2]);
  }

  // ── frame loop ───────────────────────────────────────────────────────────
  private loop = (): void => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, this.clock.getDelta());
    this.frame++;
    const t0 = performance.now();

    // day-night
    this.time += dt / 40;
    const sunA = this.time * Math.PI * 2;
    const dayness = Math.max(0, Math.sin(sunA));
    this.sun.position.set(Math.cos(sunA) * 120, Math.sin(sunA) * 110 + 8, 40);
    this.sunDisc.position.copy(this.sun.position).multiplyScalar(2.2);
    this.sun.intensity = 0.25 + dayness * 1.5;
    this.hemi.intensity = 0.25 + dayness * 0.7;
    const bg = this.scene.background as THREE.Color;
    if (bg && this.scene.fog) {
      const f = this.scene.fog as THREE.Fog;
      this.renderer.setClearColor(bg.clone().multiplyScalar(0.25 + dayness * 0.75));
      this.scene.background = f.color.clone().multiplyScalar(0.25 + dayness * 0.75);
    }

    // dust drift
    this.dust.rotation.y += dt * 0.004;

    // agents
    for (const slot of this.slots) {
      if (!slot || slot.count === 0) continue;
      const animateBudget = 220;
      let animatedCount = 0;
      const camPos = this.camera.position;
      for (let i = 0; i < slot.count; i++) {
        const ix = i * 3;
        const tx = this.foodPos[slot.target[i] * 3], tz = this.foodPos[slot.target[i] * 3 + 2];
        let dx = tx - slot.pos[ix], dz = tz - slot.pos[ix + 2];
        const d = Math.hypot(dx, dz);
        if (d < 1.3) {
          this.respawnFood(slot.target[i]);
          slot.target[i] = Math.floor(Math.random() * this.foodCount);
          continue;
        }
        const sp = slot.speeds[i] * (slot.animated[i] ? 1 : 1);
        dx /= d; dz /= d;
        slot.pos[ix] += dx * sp * dt;
        slot.pos[ix + 2] += dz * sp * dt;
        const rr = Math.hypot(slot.pos[ix], slot.pos[ix + 2]);
        if (rr > WORLD_R) { slot.pos[ix] *= WORLD_R / rr; slot.pos[ix + 2] *= WORLD_R / rr; slot.target[i] = Math.floor(Math.random() * this.foodCount); }
        const gy = this.heightFn(slot.pos[ix], slot.pos[ix + 2]);
        let y = gy;
        const g = slot.gravity;
        if (g < 0.85) {
          const amp = Math.min(1.8, 0.12 + slot.jumpH[i] * 0.5);
          y += Math.abs(Math.sin(slot.phase[i] * 0.45)) * amp;
        }
        slot.pos[ix + 1] = y;
        const targetYaw = Math.atan2(dx, dz);
        let dy = targetYaw - slot.yaw[i];
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        slot.yaw[i] += dy * Math.min(1, dt * 6);
        slot.phase[i] += (sp / Math.max(0.4, slot.legLens[i])) * dt * 3.4;

        const distCam = (slot.pos[ix] - camPos.x) ** 2 + (slot.pos[ix + 2] - camPos.z) ** 2;
        slot.animated[i] = distCam < 2600 && animatedCount < animateBudget;
        if (slot.animated[i]) animatedCount++;
      }
      this.updateSlotMatrices(slot);
    }

    // food
    const fm = new THREE.Matrix4();
    for (let i = 0; i < this.foodCount; i++) {
      fm.makeTranslation(this.foodPos[i * 3], this.foodPos[i * 3 + 1] + Math.sin(this.time * 20 + i) * 0.05, this.foodPos[i * 3 + 2]);
      this.foodMesh.setMatrixAt(i, fm);
    }
    this.foodMesh.instanceMatrix.needsUpdate = true;

    // highlight ring + camera modes
    if (this.highlight) {
      const sl = this.slots[this.highlight.slot];
      if (sl && this.highlight.idx < sl.count) {
        const i = this.highlight.idx;
        this.ring.position.set(sl.pos[i * 3], sl.pos[i * 3 + 1] + 0.06, sl.pos[i * 3 + 2]);
        const s = sl.dims[i * 16 + 6] * 2.4;
        this.ring.scale.set(s, s, s);
      }
    }
    if (this.follow && (this.cameraMode === "follow" || this.cameraMode === "fp")) {
      const w = this.agentWorld(this.follow.popId, this.follow.idx);
      if (w) {
        const sl = this.slots.find((x) => x?.popId === this.follow!.popId);
        const h = sl ? sl.dims[this.follow.idx * 16 + 12] : 1.7;
        if (this.cameraMode === "follow") {
          const want = w.clone().add(new THREE.Vector3(4.5, h * 1.4 + 1.6, 4.5));
          this.camera.position.lerp(want, 0.06);
          this.controls.target.lerp(w.clone().add(new THREE.Vector3(0, h * 0.55, 0)), 0.12);
        } else {
          const yaw = sl ? sl.yaw[this.follow.idx] : 0;
          this.camera.position.set(w.x, w.y + h * 0.92, w.z);
          this.controls.target.set(w.x + Math.sin(yaw) * 5, w.y + h * 0.85, w.z + Math.cos(yaw) * 5);
        }
      }
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    const ms = performance.now() - t0;
    this.fps = this.fps * 0.92 + (1000 / Math.max(1, ms + 8)) * 0.08;
  };

  private M = new THREE.Matrix4();
  private M2 = new THREE.Matrix4();
  private M3 = new THREE.Matrix4();
  private V = new THREE.Vector3();
  private Q = new THREE.Quaternion();
  private E = new THREE.Euler();
  private S = new THREE.Vector3();

  private updateSlotMatrices(slot: Slot): void {
    const base = this.M3;
    const n = slot.count;
    for (let i = 0; i < n; i++) {
      const o = i * 16;
      const legLen = slot.dims[o], thighL = slot.dims[o + 1], calfL = slot.dims[o + 2];
      const torsoLen = slot.dims[o + 3], headR = slot.dims[o + 4], shW = slot.dims[o + 5];
      const hipW = slot.dims[o + 6], upperL = slot.dims[o + 7], foreL = slot.dims[o + 8];
      const limbR = slot.dims[o + 9], torsoR = slot.dims[o + 10], footLen = slot.dims[o + 11];
      const pelvisH = slot.dims[o + 13];
      const x = slot.pos[i * 3], y = slot.pos[i * 3 + 1], z = slot.pos[i * 3 + 2];
      const yaw = slot.yaw[i];
      base.makeRotationY(yaw);
      base.setPosition(x, y, z);

      const anim = slot.animated[i];
      const ph = slot.phase[i];
      const amp = anim ? Math.min(0.85, 0.12 + slot.speeds[i] * 0.22) : 0;
      const swL = Math.sin(ph) * amp, swR = Math.sin(ph + Math.PI) * amp;
      const knL = 0.08 + Math.max(0, Math.sin(ph - 0.9)) * amp * 0.9;
      const knR = 0.08 + Math.max(0, Math.sin(ph + Math.PI - 0.9)) * amp * 0.9;
      const bob = anim ? Math.abs(Math.sin(ph * 2)) * 0.035 : 0;

      const hipY = legLen + bob;
      const ms = slot.meshes;
      // pelvis / torso / head (static transforms)
      this.M2.makeScale(hipW, pelvisH, hipW * 0.62);
      this.M2.setPosition(0, hipY + pelvisH * 0.5, 0);
      ms[0].setMatrixAt(i, this.M.copy(base).multiply(this.M2));
      this.M2.makeScale(torsoR, torsoLen, torsoR * 0.74);
      this.M2.setPosition(0, hipY + pelvisH + torsoLen * 0.5, 0);
      ms[1].setMatrixAt(i, this.M.copy(base).multiply(this.M2));
      this.M2.makeScale(headR * 0.82, headR, headR * 0.88);
      this.M2.setPosition(0, hipY + pelvisH + torsoLen + headR * 0.95, 0);
      ms[2].setMatrixAt(i, this.M.copy(base).multiply(this.M2));

      const hipX = hipW * 0.29;
      const shY = hipY + pelvisH + torsoLen * 0.9;
      const shX = shW * 0.52;
      // thighs
      this.chain(ms[3], i, base, -hipX, hipY, 0, swL, 0, 0, -thighL / 2, 0, limbR * 1.12, thighL, limbR * 1.12);
      this.chain(ms[4], i, base, hipX, hipY, 0, swR, 0, 0, -thighL / 2, 0, limbR * 1.12, thighL, limbR * 1.12);
      // calves (knee pivot)
      this.chainKnee(ms[5], i, base, -hipX, hipY, 0, swL, knL, thighL, calfL, limbR);
      this.chainKnee(ms[6], i, base, hipX, hipY, 0, swR, knR, thighL, calfL, limbR);
      // feet
      this.chainFoot(ms[7], i, base, -hipX, hipY, 0, swL, knL, thighL, calfL, footLen, limbR);
      this.chainFoot(ms[8], i, base, hipX, hipY, 0, swR, knR, thighL, calfL, footLen, limbR);
      // arms (upper + fore simplified)
      const armA = anim ? Math.min(0.6, amp * 0.8) : 0;
      const aL = Math.sin(ph + Math.PI) * armA, aR = Math.sin(ph) * armA;
      this.chain(ms[9], i, base, -shX, shY, 0, aL, 0.09, 0, -upperL / 2, 0, limbR * 0.82, upperL, limbR * 0.82);
      this.chain(ms[10], i, base, shX, shY, 0, aR, -0.09, 0, -upperL / 2, 0, limbR * 0.82, upperL, limbR * 0.82);
      this.chainFore(ms[11], i, base, -shX, shY, 0, aL, upperL, foreL, limbR, 0.09);
      this.chainFore(ms[12], i, base, shX, shY, 0, aR, upperL, foreL, limbR, -0.09);
    }
    for (const m of slot.meshes) m.instanceMatrix.needsUpdate = true;
  }

  private chain(mesh: THREE.InstancedMesh, i: number, base: THREE.Matrix4, px: number, py: number, pz: number, rx: number, rz: number, ox: number, oy: number, oz: number, sx: number, sy: number, sz: number): void {
    this.M.makeRotationX(rx);
    if (rz !== 0) { this.M2.makeRotationZ(rz); this.M.multiply(this.M2); }
    this.M2.makeTranslation(ox, oy, oz);
    this.M.multiply(this.M2);
    this.M2.makeScale(sx, sy, sz);
    this.M.multiply(this.M2);
    this.M2.makeTranslation(px, py, pz);
    mesh.setMatrixAt(i, this.M3.copy(base).multiply(this.M2).multiply(this.M));
  }

  private chainKnee(mesh: THREE.InstancedMesh, i: number, base: THREE.Matrix4, px: number, py: number, pz: number, sw: number, kn: number, thighL: number, calfL: number, limbR: number): void {
    this.M.makeRotationX(sw);
    this.M2.makeTranslation(0, -thighL, 0); this.M.multiply(this.M2);
    this.M2.makeRotationX(-kn); this.M.multiply(this.M2);
    this.M2.makeTranslation(0, -calfL / 2, 0); this.M.multiply(this.M2);
    this.M2.makeScale(limbR * 0.95, calfL, limbR * 0.95); this.M.multiply(this.M2);
    this.M2.makeTranslation(px, py, pz);
    mesh.setMatrixAt(i, this.M3.copy(base).multiply(this.M2).multiply(this.M));
  }

  private chainFoot(mesh: THREE.InstancedMesh, i: number, base: THREE.Matrix4, px: number, py: number, pz: number, sw: number, kn: number, thighL: number, calfL: number, footLen: number, limbR: number): void {
    this.M.makeRotationX(sw);
    this.M2.makeTranslation(0, -thighL, 0); this.M.multiply(this.M2);
    this.M2.makeRotationX(-kn); this.M.multiply(this.M2);
    this.M2.makeTranslation(0, -calfL - footLen * 0.1, footLen * 0.28); this.M.multiply(this.M2);
    this.M2.makeScale(limbR * 1.15, footLen * 0.22, footLen); this.M.multiply(this.M2);
    this.M2.makeTranslation(px, py, pz);
    mesh.setMatrixAt(i, this.M3.copy(base).multiply(this.M2).multiply(this.M));
  }

  private chainFore(mesh: THREE.InstancedMesh, i: number, base: THREE.Matrix4, px: number, py: number, pz: number, sw: number, upperL: number, foreL: number, limbR: number, rz: number): void {
    this.M.makeRotationZ(rz);
    this.M2.makeRotationX(sw); this.M.multiply(this.M2);
    this.M2.makeTranslation(0, -upperL, 0); this.M.multiply(this.M2);
    this.M2.makeRotationX(-0.3); this.M.multiply(this.M2);
    this.M2.makeTranslation(0, -foreL / 2, 0); this.M.multiply(this.M2);
    this.M2.makeScale(limbR * 0.68, foreL, limbR * 0.68); this.M.multiply(this.M2);
    this.M2.makeTranslation(px, py, pz);
    mesh.setMatrixAt(i, this.M3.copy(base).multiply(this.M2).multiply(this.M));
  }
}

// ─── Anatomy viewer ────────────────────────────────────────────────────────
export interface AnatomyEntry { label: string; genes: number[]; color: string; }

export class AnatomyScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private raf = 0;
  private groups: THREE.Group[] = [];
  private mode: "skin" | "muscle" | "skeleton" = "skin";
  turntable = true;
  private clock = new THREE.Clock();

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    this.camera.position.set(0, 1.15, 5.4);
    this.scene.add(new THREE.HemisphereLight(0xe8f4f4, 0x30413f, 1.0));
    const key = new THREE.DirectionalLight(0xfff0d8, 1.7);
    key.position.set(3, 5, 4);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x9fd8e8, 0.9);
    rim.position.set(-4, 3, -4);
    this.scene.add(rim);
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(9, 48),
      new THREE.MeshLambertMaterial({ color: 0x0e1c20 })
    );
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);
    const grid = new THREE.PolarGridHelper(8, 12, 6, 48, 0x1f4149, 0x163036);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.5;
    this.scene.add(grid);
    this.resize();
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      const dt = this.clock.getDelta();
      if (this.turntable) this.groups.forEach((g) => (g.rotation.y += dt * 0.35));
      this.renderer.render(this.scene, this.camera);
    };
    loop();
  }

  resize(): void {
    const w = this.canvas.clientWidth || 600, h = this.canvas.clientHeight || 400;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setMode(m: "skin" | "muscle" | "skeleton"): void {
    this.mode = m;
    this.groups.forEach((g) => {
      g.traverse((o) => {
        const tag = o.userData.tag;
        if (tag === "skin") o.visible = m === "skin";
        if (tag === "muscle") o.visible = m === "muscle";
        if (tag === "bone") o.visible = m === "skeleton";
      });
    });
  }

  setBodies(entries: AnatomyEntry[]): void {
    this.groups.forEach((g) => this.scene.remove(g));
    this.groups = [];
    const n = entries.length;
    entries.forEach((e, i) => {
      const g = buildBody(e.genes, e.color);
      g.position.x = (i - (n - 1) / 2) * 2.15;
      this.scene.add(g);
      this.groups.push(g);
    });
    this.setMode(this.mode);
    const midH = 1.0;
    this.camera.position.set(0, midH + 0.2, n > 2 ? 7.2 : 5.2);
    this.camera.lookAt(0, midH, 0);
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.renderer.dispose();
  }
}

function buildBody(genes: number[], color: string): THREE.Group {
  const d: Derived = derive(genes, {
    gravity: 1, pressure: 1, oxygen: 21, temperature: 18, terrain: "plains",
    food: 70, water: 70, dayLength: 24, disasters: false, stability: "stable",
  }, 1);
  const g = new THREE.Group();
  const pelvisH = d.hipW * 0.38;
  const hipY = d.legLen;
  const skin = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).lerp(new THREE.Color(0xc9a184), 0.45), roughness: 0.65, metalness: 0.05 });
  const muscleMat = new THREE.MeshStandardMaterial({ color: 0xb03a30, roughness: 0.5, transparent: true, opacity: 0.88 });
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xe8e2d2, roughness: 0.4 });

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number, tag: string, rx = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.rotation.x = rx;
    m.userData.tag = tag;
    g.add(m);
    return m;
  };
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 14);
  const cylT = new THREE.CylinderGeometry(0.8, 1, 1, 14);
  const sph = new THREE.SphereGeometry(1, 18, 14);
  const box = new THREE.BoxGeometry(1, 1, 1);

  const torsoY = hipY + pelvisH + d.torsoLen / 2;
  const headY = hipY + pelvisH + d.torsoLen + d.headR * 0.95;
  // skin layer
  add(box, skin, 0, hipY + pelvisH / 2, 0, d.hipW, pelvisH, d.hipW * 0.62, "skin");
  add(cylT, skin, 0, torsoY, 0, d.torsoR, d.torsoLen, d.torsoR * 0.74, "skin");
  add(sph, skin, 0, headY, 0, d.headR * 0.82, d.headR, d.headR * 0.88, "skin");
  // muscle layer (limbs + torso bulk)
  add(cylT, muscleMat, 0, torsoY, 0, d.torsoR * 1.06, d.torsoLen * 0.98, d.torsoR * 0.8, "muscle");
  add(sph, muscleMat, 0, headY, 0, d.headR * 0.82, d.headR, d.headR * 0.88, "muscle");
  add(box, muscleMat, 0, hipY + pelvisH / 2, 0, d.hipW, pelvisH, d.hipW * 0.62, "muscle");
  // skeleton
  add(cyl, boneMat, 0, torsoY, 0, d.torsoR * 0.3, d.torsoLen * 1.05, d.torsoR * 0.26, "bone");
  add(sph, boneMat, 0, headY, 0, d.headR * 0.72, d.headR * 0.88, d.headR * 0.78, "bone");
  add(box, boneMat, 0, hipY + pelvisH / 2, 0, d.hipW * 0.85, pelvisH * 0.7, d.hipW * 0.45, "bone");

  const limb = (side: number, isArm: boolean) => {
    const L1 = isArm ? d.armLen * 0.54 : d.thighL;
    const L2 = isArm ? d.armLen * 0.46 : d.calfL;
    const r = isArm ? d.limbR * 0.82 : d.limbR * 1.1;
    const x = side * (isArm ? d.shoulderW * 0.52 : d.hipW * 0.29);
    const y0 = isArm ? hipY + pelvisH + d.torsoLen * 0.9 : hipY;
    const mid1 = y0 - L1 / 2, mid2 = y0 - L1 - L2 / 2;
    add(cylT, skin, x, mid1, 0, r, L1, r, "skin");
    add(cylT, skin, x, mid2, 0, r * 0.85, L2, r * 0.85, "skin");
    add(cylT, muscleMat, x, mid1, 0, r * 1.22, L1 * 0.92, r * 1.22, "muscle");
    add(cylT, muscleMat, x, mid2, 0, r * 1.0, L2 * 0.85, r * 1.0, "muscle");
    add(cyl, boneMat, x, mid1, 0, r * 0.34, L1 * 1.02, r * 0.34, "bone");
    add(cyl, boneMat, x, mid2, 0, r * 0.3, L2 * 1.02, r * 0.3, "bone");
    add(sph, boneMat, x, y0 - L1, 0, r * 0.42, r * 0.42, r * 0.42, "bone");
    if (!isArm) {
      add(box, skin, x, d.footLen ? y0 - L1 - L2 - d.footLen * 0.08 : 0.05, d.footLen * 0.26, r * 1.1, d.footLen * 0.2, d.footLen, "skin");
      add(box, boneMat, x, 0.04, d.footLen * 0.2, r * 0.8, d.footLen * 0.12, d.footLen * 0.85, "bone");
    } else {
      add(sph, skin, x, y0 - L1 - L2 - r * 0.5, 0, r * 0.7, r * 0.9, r * 0.5, "skin");
    }
  };
  limb(-1, false); limb(1, false); limb(-1, true); limb(1, true);

  // height measure line
  const lineMat = new THREE.LineBasicMaterial({ color: 0x53d8e8, transparent: true, opacity: 0.8 });
  const pts = [
    new THREE.Vector3(d.shoulderW * 0.9 + 0.35, 0, 0),
    new THREE.Vector3(d.shoulderW * 0.9 + 0.35, d.legLen + pelvisH + d.torsoLen + d.headR * 1.9, 0),
  ];
  const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
  const line = new THREE.Line(lineGeo, lineMat);
  line.userData.tag = "measure";
  g.add(line);
  return g;
}
