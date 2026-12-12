import * as THREE from "three";
import { RAPIER } from "./physics.js";
import { headingQuat } from "./vehicle.js";
import { ROAD, mulberry32 } from "./road.js";
import { PieceBuilder, litMaterial, unlitMaterial, disposeGroup } from "./pieces.js";
import { PROPS, HAZARDS } from "./props.js";
import { Sky, Stars, ParticleField, Backdrop } from "./effects.js";
import { nextTheme } from "./environments.js";

export const PORTAL_EVERY = 2400; // metres between portal gates
const CHUNK = ROAD.chunkLength;
const BEHIND = 90;
const AHEAD = 520;

const roadMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });

const _a = new THREE.Color();
const lerpColor = (out, a, b, t) => out.setHex(a).lerp(_a.setHex(b), t);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Scenery {
  constructor(scene, physicsWorld, road, { seed = 1 } = {}) {
    this.scene = scene;
    this.world = physicsWorld;
    this.road = road;
    this.seed = seed;
    this.theme = null;
    this.chunks = new Map();
    this.meta = new Map(); // collider handle -> { type, kind }
    this.hazardVisuals = new Map();
    this.time = 0.5; // 0..1 day
    this.weather = "clear";
    this.weatherLevel = 0;
    this.weatherTimer = 60;
    this.difficulty = 1;
    this.lastPlayerS = 0;

    this.sky = new Sky();
    this.stars = new Stars();
    this.backdrop = new Backdrop();
    this.particles = new ParticleField();
    this.particles.attach(scene);
    scene.add(this.sky.mesh, this.stars.points, this.backdrop.group);

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const sc = this.sun.shadow.camera;
    sc.left = -28; sc.right = 28; sc.top = 28; sc.bottom = -28; sc.near = 1; sc.far = 160;
    this.sun.shadow.bias = -0.0005;
    scene.add(this.hemi, this.sun, this.sun.target);

    this.groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.MeshLambertMaterial({ color: 0x555555 }));
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.receiveShadow = true;
    scene.add(this.groundMesh);

    // physics ground that follows the car (a fixed body, so no sliding forces)
    this.groundBody = physicsWorld.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0));
    const gc = physicsWorld.createCollider(RAPIER.ColliderDesc.cuboid(700, 0.5, 700).setFriction(1), this.groundBody);
    this.meta.set(gc.handle, { type: "ground" });
    this.groundCenter = { x: 0, z: 0 };

    this.sunDir = new THREE.Vector3(0.4, 0.8, 0.3).normalize();
    this.skyTop = new THREE.Color();
    this.skyHorizon = new THREE.Color();
    this.fog = new THREE.Fog(0xffffff, 50, 500);
    scene.fog = this.fog;
  }

  // ---------- themes ----------
  setTheme(theme, playerS = 0) {
    this.theme = theme;
    this.clearChunks();
    this.time = theme.time ?? 0.5;
    this.weather = "clear";
    this.weatherLevel = 0;
    this.weatherTimer = 40 + Math.random() * 60;
    this.world.gravity = { x: 0, y: -theme.gravity, z: 0 };
    this.groundMesh.material.color.setHex(theme.ground);
    this.groundMesh.visible = !theme.noGround;
    this.stars.setOpacity(0);
    this.backdrop.setKind(theme.backdrop || null);
    this.particles.setMode(theme.particles || null);
    this.applyAtmosphere(0);
    this.lastPlayerS = playerS;
  }

  clearChunks() {
    for (const chunk of this.chunks.values()) this.disposeChunk(chunk);
    this.chunks.clear();
  }

  // ---------- day / night / weather ----------
  applyAtmosphere(dt) {
    const t = this.theme;
    if (!t) return;
    if (t.cycle) this.time = (this.time + dt / 420) % 1; // a full day in 7 minutes
    const elevation = -Math.cos(this.time * Math.PI * 2); // -1 midnight .. +1 noon
    const day = smooth(-0.18, 0.28, elevation);

    // weather
    if (t.weather) {
      this.weatherTimer -= dt;
      if (this.weatherTimer <= 0) {
        const r = Math.random();
        this.weather = r < 0.15 ? "rain" : r < 0.35 ? "fog" : "clear";
        this.weatherTimer = 60 + Math.random() * 80;
      }
    }
    const target = this.weather === "clear" ? 0 : 1;
    this.weatherLevel += (target - this.weatherLevel) * Math.min(1, dt * 0.5);
    const w = this.weatherLevel;

    lerpColor(this.skyTop, t.sky.top[1], t.sky.top[0], day);
    lerpColor(this.skyHorizon, t.sky.horizon[1], t.sky.horizon[0], day);
    if (w > 0.01) {
      const grey = new THREE.Color(0x7d8794).multiplyScalar(0.35 + 0.65 * day);
      this.skyTop.lerp(grey, w * 0.6);
      this.skyHorizon.lerp(grey, w * 0.75);
    }
    this.sky.setColors(this.skyTop, this.skyHorizon);
    this.fog.color.copy(this.skyHorizon);
    const fogMul = this.weather === "rain" ? 0.5 : this.weather === "fog" ? 0.38 : 1;
    const f = 1 + (fogMul - 1) * w;
    this.fog.near = t.fog.near * f;
    this.fog.far = t.fog.far * f;

    // light
    const L = t.light;
    this.hemi.color.setHex(L.hemiSky);
    this.hemi.groundColor.setHex(L.hemiGround);
    this.hemi.intensity = L.hemi * (0.42 + 0.58 * day) * (1 - 0.25 * w);
    const low = 1 - smooth(0.0, 0.45, elevation);
    lerpColor(this.sun.color, L.sun, 0xff8a3d, low * 0.7 * day);
    this.sun.intensity = Math.max(L.sunIntensity * day * (1 - 0.55 * w), t.stars ? L.sunIntensity : 0.25);
    const az = this.time * Math.PI * 2;
    this.sunDir.set(Math.sin(az) * 0.6, Math.max(0.25, Math.abs(elevation)), Math.cos(az) * 0.5).normalize();

    // stars
    const night = t.stars ? 1 : 1 - smooth(-0.3, 0.05, elevation);
    this.stars.setOpacity(t.cycle || t.stars ? Math.max(0, night * (1 - w)) : 0);

    // weather particles (themes without their own particles can get rain)
    if (!t.particles) this.particles.setMode(this.weather === "rain" && w > 0.3 ? "rain" : null);
  }

  // multiply car grip: rain makes the road slippery
  gripMultiplier() {
    return (this.theme ? this.theme.grip : 1) * (1 - (this.weather === "rain" ? 0.15 : 0) * this.weatherLevel);
  }
  isNight() {
    return -Math.cos(this.time * Math.PI * 2) < -0.05 || this.weather !== "clear";
  }

  // ---------- per-frame ----------
  update(dt, focus, playerS) {
    if (!this.theme) return;
    this.applyAtmosphere(dt);

    // ground follows the player
    this.groundMesh.position.set(Math.round(focus.x / 40) * 40, 0, Math.round(focus.z / 40) * 40);
    if (Math.hypot(focus.x - this.groundCenter.x, focus.z - this.groundCenter.z) > 120) {
      this.groundBody.setTranslation({ x: focus.x, y: -0.5, z: focus.z }, true);
      this.groundCenter = { x: focus.x, z: focus.z };
    }
    this.sky.follow(focus);
    this.stars.follow(focus);
    this.backdrop.follow(focus);
    this.particles.update(dt, focus);
    this.sun.position.set(focus.x + this.sunDir.x * 80, focus.y + this.sunDir.y * 80, focus.z + this.sunDir.z * 80);
    this.sun.target.position.set(focus.x, focus.y, focus.z);

    this.ensureChunks(playerS, 2);
    this.syncHazards();
    this.lastPlayerS = playerS;
  }

  ensureChunks(playerS, budget = 99) {
    const first = Math.max(0, Math.floor((playerS - BEHIND) / CHUNK));
    const last = Math.floor((playerS + AHEAD) / CHUNK);
    this.road.ensure((last + 2) * CHUNK);
    let made = 0;
    // nearest chunks first
    const order = [];
    for (let i = first; i <= last; i++) order.push(i);
    order.sort((a, b) => Math.abs(a - playerS / CHUNK) - Math.abs(b - playerS / CHUNK));
    for (const i of order) {
      if (!this.chunks.has(i)) {
        if (made >= budget) break;
        this.chunks.set(i, this.buildChunk(i));
        made++;
      }
    }
    for (const [i, chunk] of this.chunks) {
      if (i < first - 1 || i > last + 1) {
        this.disposeChunk(chunk);
        this.chunks.delete(i);
      }
    }
  }

  // ---------- chunks ----------
  buildChunk(index) {
    const theme = this.theme;
    const s0 = index * CHUNK;
    const rnd = mulberry32(((this.seed * 73856093) ^ (index * 19349663) ^ hashString(theme.id)) >>> 0);
    const group = new THREE.Group();
    const chunk = { index, s0, group, bodies: [], hazards: [], gateS: null };

    group.add(...this.buildRoad(s0, theme));

    // scenery
    const pb = new PieceBuilder();
    const weights = theme.props;
    const total = weights.reduce((a, b) => a + b[1], 0);
    const count = Math.round(theme.density * (0.7 + rnd() * 0.6));
    for (let k = 0; k < count; k++) {
      let pick = rnd() * total;
      let name = weights[0][0];
      for (const [n, w] of weights) { pick -= w; if (pick <= 0) { name = n; break; } }
      const info = PROPS[name];
      if (!info) continue;
      if (info.onRoad) {
        if (rnd() < 0.5) continue; // gates are not in every chunk
        const p = this.road.sample(s0 + 10 + rnd() * 40, 0);
        info.fn(pb, rnd, p.x, p.z, { theme, h: p.h, side: 1 });
        continue;
      }
      const side = rnd() < 0.5 ? -1 : 1;
      const off = info.range[0] + rnd() * (info.range[1] - info.range[0]);
      const p = this.road.sample(s0 + rnd() * CHUNK, side * (ROAD.halfWidth + off));
      info.fn(pb, rnd, p.x, p.z, { theme, h: p.h, side });
    }

    // guard walls (floating roads need them so you cannot fall off)
    if (theme.walls) this.buildWalls(pb, chunk, s0, theme);

    // portal gate to the next world
    const gate = Math.ceil(Math.max(s0, 1) / PORTAL_EVERY) * PORTAL_EVERY;
    if (gate >= s0 && gate < s0 + CHUNK && gate > 0) {
      chunk.gateS = gate;
      this.buildGate(pb, gate, nextTheme(theme.id));
    }
    if (pb.count > 0) group.add(pb.build(litMaterial, unlitMaterial));

    // hazards
    if (s0 > 300 && rnd() < theme.hazardRate * this.difficulty) this.buildHazards(chunk, rnd, s0, theme);

    this.scene.add(group);
    return chunk;
  }

  buildRoad(s0, theme) {
    const R = theme.road;
    const halfW = ROAD.halfWidth;
    const pos = [], col = [], idx = [];
    const gpos = [], gcol = [], gidx = [];
    const c = new THREE.Color();
    const quad = (P, C, I, a, b, cc, d, color, y) => {
      const base = P.length / 3;
      for (const v of [a, b, cc, d]) { P.push(v.x, y, v.z); c.setHex(color); C.push(c.r, c.g, c.b); }
      I.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    };
    const step = ROAD.spacing;
    for (let s = s0; s < s0 + CHUNK; s += step) {
      const A = (d) => this.road.sample(s, d);
      const B = (d) => this.road.sample(s + step, d);
      quad(pos, col, idx, A(-halfW), A(halfW), B(-halfW), B(halfW), R.color, 0.03);
      // solid edge lines
      for (const side of [-1, 1]) {
        const o = side * (halfW - 0.35);
        quad(pos, col, idx, A(o - 0.1), A(o + 0.1), B(o - 0.1), B(o + 0.1), R.edge ?? R.line, 0.05);
      }
      // dashed lane lines: 3 m on, 6 m off
      if (Math.floor(s / 3) % 3 === 0) {
        for (const o of [-1.8, 1.8]) quad(pos, col, idx, A(o - 0.08), A(o + 0.08), B(o - 0.08), B(o + 0.08), R.line, 0.05);
      }
      if (R.glow) {
        for (const side of [-1, 1]) {
          const o = side * (halfW + 0.35);
          quad(gpos, gcol, gidx, A(o - 0.3), A(o + 0.3), B(o - 0.3), B(o + 0.3), R.glow, 0.09);
        }
      }
    }
    const meshes = [];
    const make = (P, C, I, mat) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
      g.setIndex(I);
      g.computeVertexNormals();
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat);
      m.receiveShadow = true;
      meshes.push(m);
    };
    make(pos, col, idx, roadMaterial);
    if (gpos.length) make(gpos, gcol, gidx, glowMaterial);
    return meshes;
  }

  buildWalls(pb, chunk, s0, theme) {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    chunk.bodies.push(body);
    const color = theme.road.glow ?? 0xcccccc;
    for (let s = s0; s < s0 + CHUNK; s += 6) {
      for (const side of [-1, 1]) {
        const p = this.road.sample(s + 3, side * (ROAD.halfWidth + 0.6));
        const col = this.world.createCollider(
          RAPIER.ColliderDesc.cuboid(0.3, 0.7, 3.1).setTranslation(p.x, 0.7, p.z).setRotation(headingQuat(p.h)).setFriction(0.1),
          body
        );
        col.setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
        this.meta.set(col.handle, { type: "wall" });
        pb.box(0x20253d, p.x, 0.6, p.z, 0.5, 1.2, 6.1, { ry: p.h });
        pb.box(color, p.x, 1.25, p.z, 0.3, 0.12, 6.1, { ry: p.h, unlit: true });
      }
    }
  }

  buildGate(pb, s, next) {
    const p = this.road.sample(s, 0);
    const col = next.portal ?? 0xffffff;
    for (const side of [-1, 1]) {
      const q = this.road.sample(s, side * (ROAD.halfWidth + 1.6));
      pb.box(0x2a2f45, q.x, 5, q.z, 1.3, 10, 1.3, { ry: q.h });
      pb.box(col, q.x, 5, q.z, 0.5, 10.2, 1.4, { ry: q.h, unlit: true });
    }
    pb.box(col, p.x, 10.2, p.z, 0.8, 0.8, ROAD.halfWidth * 2 + 3.6, { ry: p.h + Math.PI / 2, unlit: true });
    pb.torus(col, p.x, 6.5, p.z, 8.5, { ry: p.h, unlit: true });
    pb.torus(col, p.x, 6.5, p.z, 7.6, { ry: p.h, unlit: true });
  }

  // ---------- hazards (real physics objects) ----------
  hazardVisual(kind) {
    if (!this.hazardVisuals.has(kind)) {
      const pb = new PieceBuilder();
      HAZARDS[kind].visual(pb);
      this.hazardVisuals.set(kind, pb.build(litMaterial, unlitMaterial));
    }
    return this.hazardVisuals.get(kind);
  }

  buildHazards(chunk, rnd, s0, theme) {
    const kind = theme.hazards[Math.floor(rnd() * theme.hazards.length) % theme.hazards.length];
    const def = HAZARDS[kind];
    const lane = ROAD.laneOffsets[Math.floor(rnd() * 3) % 3];
    const items = [];
    const s = s0 + 10 + rnd() * 40;
    if (def.shape.t === "cyl" && def.dynamic && def.mass < 10) {
      const n = 3 + Math.floor(rnd() * 3);
      for (let i = 0; i < n; i++) items.push([s + i * 2.5, lane + (i - n / 2) * 0.35]);
    } else if (rnd() < 0.5) {
      items.push([s, lane]);
    } else {
      items.push([s, lane - 1.2]); items.push([s, lane + 1.2]);
    }
    for (const [ss, d] of items) {
      const p = this.road.sample(ss, d);
      const half = def.shape.t === "cyl" ? def.shape.hh : def.shape.hy;
      const desc = def.dynamic ? RAPIER.RigidBodyDesc.dynamic() : RAPIER.RigidBodyDesc.fixed();
      desc.setTranslation(p.x, half + 0.02, p.z).setRotation(headingQuat(p.h + (rnd() - 0.5) * 0.6));
      const body = this.world.createRigidBody(desc);
      const cd = def.shape.t === "cyl" ? RAPIER.ColliderDesc.cylinder(def.shape.hh, def.shape.r) : RAPIER.ColliderDesc.cuboid(def.shape.hx, def.shape.hy, def.shape.hz);
      if (def.dynamic) cd.setMass(def.mass);
      cd.setFriction(0.6).setRestitution(0.2).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
      const collider = this.world.createCollider(cd, body);
      this.meta.set(collider.handle, { type: "hazard", kind });
      const pivot = new THREE.Group();
      const vis = this.hazardVisual(kind).clone();
      vis.position.y = -half;
      pivot.add(vis);
      pivot.position.set(p.x, half + 0.02, p.z);
      chunk.group.add(pivot);
      chunk.bodies.push(body);
      chunk.hazards.push({ body, pivot, collider, dynamic: def.dynamic, s: ss, d });
    }
  }

  syncHazards() {
    for (const chunk of this.chunks.values()) {
      for (const h of chunk.hazards) {
        if (!h.dynamic || h.body.isSleeping()) continue;
        const t = h.body.translation(), q = h.body.rotation();
        h.pivot.position.set(t.x, t.y, t.z);
        h.pivot.quaternion.set(q.x, q.y, q.z, q.w);
      }
    }
  }

  disposeChunk(chunk) {
    for (const h of chunk.hazards) this.meta.delete(h.collider.handle);
    for (const b of chunk.bodies) {
      for (let i = 0; i < b.numColliders(); i++) this.meta.delete(b.collider(i).handle);
      this.world.removeRigidBody(b);
    }
    this.scene.remove(chunk.group);
    // hazard visuals share cached geometry: dispose only this chunk's own geometry
    chunk.group.children.forEach((child) => {
      if (child.isMesh && child.geometry) child.geometry.dispose();
    });
  }

  dispose() {
    this.clearChunks();
    this.particles.dispose();
    for (const g of this.hazardVisuals.values()) disposeGroup(g);
  }
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}
