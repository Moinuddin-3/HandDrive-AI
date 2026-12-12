import * as THREE from "three";
import { RAPIER } from "./physics.js";
import { headingQuat } from "./vehicle.js";
import { ROAD, mulberry32 } from "./road.js";
import { buildVehicle } from "./vehicleModels.js";

const SPAWN_AHEAD = [140, 430];
const DESPAWN_BEHIND = 160;
const DESPAWN_AHEAD = 560;
const LANES = ROAD.laneOffsets;

// Intelligent traffic: every car keeps its lane, slows down for the car in front
// (the player counts too) and changes lane when it is stuck behind a slow car.
export class Traffic {
  constructor(scene, physicsWorld, road, meta, seed = 1) {
    this.scene = scene;
    this.world = physicsWorld;
    this.road = road;
    this.meta = meta;
    this.rnd = mulberry32(seed * 7919 + 13);
    this.cars = [];
    this.theme = null;
    this.spawnTimer = 0;
    this.overtakes = 0;
    this.nextId = 1;
  }

  setTheme(theme) {
    this.clear();
    this.theme = theme;
  }

  clear() {
    for (const c of this.cars) this.remove(c);
    this.cars = [];
  }

  remove(c) {
    this.meta.delete(c.collider.handle);
    this.world.removeRigidBody(c.body);
    this.scene.remove(c.mesh);
  }

  pickStyle() {
    const list = this.theme.traffic.styles;
    const total = list.reduce((a, b) => a + b[1], 0);
    let r = this.rnd() * total;
    for (const [style, w] of list) { r -= w; if (r <= 0) return style; }
    return list[0][0];
  }

  spawn(playerS, playerLateral) {
    const style = this.pickStyle();
    const built = buildVehicle(style, this.rnd);
    const s = playerS + SPAWN_AHEAD[0] + this.rnd() * (SPAWN_AHEAD[1] - SPAWN_AHEAD[0]);
    const lane = LANES[Math.floor(this.rnd() * 3) % 3];
    // do not spawn on top of another car
    for (const c of this.cars) if (Math.abs(c.d - lane) < 2 && Math.abs(c.s - s) < 45) return false;
    const [vmin, vmax] = built.speed;
    const cruise = vmin + this.rnd() * (vmax - vmin);
    const p = this.road.sample(s, lane);
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x, built.size.hy + 0.02, p.z).setRotation(headingQuat(p.h))
    );
    const collider = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(built.size.hx, built.size.hy, built.size.hz).setFriction(0.5).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
      body
    );
    this.meta.set(collider.handle, { type: "traffic", kind: style });
    const mesh = built.group;
    mesh.position.set(p.x, 0, p.z);
    mesh.rotation.y = p.h;
    this.scene.add(mesh);
    this.cars.push({
      id: this.nextId++, style, s, d: lane, targetD: lane, speed: cruise, cruise, length: built.length, size: built.size,
      body, collider, mesh, cooldown: 3 + this.rnd() * 5, ahead: true,
      prev: { x: p.x, z: p.z, h: p.h }, cur: { x: p.x, z: p.z, h: p.h },
    });
    return true;
  }

  // player = { s, lateral, speed }
  update(dt, player, density = 1) {
    if (!this.theme) return;
    // spawn / despawn
    const want = Math.round(this.theme.traffic.density * 8 * density);
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.cars.length < want) {
      this.spawn(player.s, player.lateral);
      this.spawnTimer = 0.4;
    }
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i];
      if (c.s < player.s - DESPAWN_BEHIND || c.s > player.s + DESPAWN_AHEAD) {
        this.remove(c);
        this.cars.splice(i, 1);
      }
    }

    for (const c of this.cars) {
      // who is in front of me, in my lane?
      let gap = Infinity, leaderSpeed = c.cruise;
      for (const o of this.cars) {
        if (o === c || Math.abs(o.d - c.d) > 2.2 || o.s <= c.s) continue;
        const g = o.s - c.s - (o.length + c.length) / 2;
        if (g < gap) { gap = g; leaderSpeed = o.speed; }
      }
      if (Math.abs(player.lateral - c.d) < 2.4 && player.s > c.s) {
        const g = player.s - c.s - (c.length + 4.2) / 2;
        if (g < gap) { gap = g; leaderSpeed = Math.max(0, player.speed); }
      }
      let target = c.cruise;
      if (gap < 40) target = Math.max(0, Math.min(c.cruise, leaderSpeed + (gap - 14) * 0.45));
      c.speed += Math.max(-9 * dt, Math.min(3 * dt, target - c.speed));

      // stuck behind a slow car? try the next lane
      c.cooldown -= dt;
      if (c.cooldown <= 0 && gap < 28 && leaderSpeed < c.cruise - 2.5) {
        for (const lane of LANES) {
          if (Math.abs(lane - c.d) > 4.2 || Math.abs(lane - c.d) < 0.5) continue;
          let free = Math.abs(player.lateral - lane) > 2.5 || Math.abs(player.s - c.s) > 30;
          for (const o of this.cars) if (o !== c && Math.abs(o.d - lane) < 2.2 && o.s > c.s - 18 && o.s < c.s + 35) free = false;
          if (free) { c.targetD = lane; c.cooldown = 8; break; }
        }
      }
      const dd = c.targetD - c.d;
      c.d += Math.sign(dd) * Math.min(Math.abs(dd), 1.5 * dt);

      c.s += c.speed * dt;
      const p = this.road.sample(c.s, c.d);
      c.prev = c.cur;
      c.cur = { x: p.x, z: p.z, h: p.h + Math.atan2(-dd, Math.max(c.speed, 5)) * 0.5 };
      c.body.setNextKinematicTranslation({ x: p.x, y: c.size.hy + 0.02, z: p.z });
      c.body.setNextKinematicRotation(headingQuat(c.cur.h));

      // count overtakes: a car that was ahead of the player is now behind
      if (c.ahead && c.s < player.s - 6 && Math.abs(c.d - player.lateral) < 14) {
        c.ahead = false;
        this.overtakes++;
      } else if (c.s < player.s) c.ahead = false;
    }
  }

  // draw with smooth motion between physics steps
  render(alpha) {
    for (const c of this.cars) {
      c.mesh.position.set(c.prev.x + (c.cur.x - c.prev.x) * alpha, 0, c.prev.z + (c.cur.z - c.prev.z) * alpha);
      c.mesh.rotation.y = c.cur.h;
    }
  }
}
void THREE;
