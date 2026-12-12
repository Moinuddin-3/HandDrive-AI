// Autopilot for the title screen: the car drives itself so the world looks alive
// until you start the camera. It keeps its lane, slows behind traffic and
// changes lane to avoid obstacles. (Not used while you are driving.)
import { ROAD } from "../game/road.js";
import { laneKeepSteer } from "./assist.js";

const TARGET = 22; // m/s, about 80 km/h

export class DemoDriver {
  constructor() {
    this.lane = 0;
    this.stuck = 0;
    this.cooldown = 0;
  }

  update(dt, world) {
    const s = world.state;
    const p = world.player;
    const road = world.road;
    this.cooldown -= dt;

    // is a lane blocked ahead?
    const blocked = (lane) => {
      for (const c of world.traffic.cars) {
        if (Math.abs(c.d - lane) < 2.2 && c.s > p.s + 4 && c.s < p.s + 50) return true;
      }
      for (const chunk of world.scenery.chunks.values()) {
        for (const h of chunk.hazards) if (Math.abs(h.d - lane) < 2.0 && h.s > p.s + 6 && h.s < p.s + 55) return true;
      }
      return false;
    };
    if (this.cooldown <= 0 && blocked(this.lane)) {
      for (const lane of ROAD.laneOffsets) {
        if (Math.abs(lane - this.lane) > 4 || lane === this.lane) continue;
        if (!blocked(lane) && Math.abs(p.lateral - this.lane) < 1.5) { this.lane = lane; this.cooldown = 4; break; }
      }
    }

    // slow down for the car in front
    let target = TARGET;
    for (const c of world.traffic.cars) {
      if (Math.abs(c.d - this.lane) > 2.4 || c.s <= p.s) continue;
      const gap = c.s - p.s - (c.length + 4.2) / 2;
      if (gap < 45) target = Math.min(target, Math.max(0, c.speed + (gap - 14) * 0.4));
    }
    if (blocked(this.lane) && this.cooldown > 0) target = Math.min(target, 8);

    const car = { pos: s.pos, heading: s.heading, speed: s.speed, roadIndex: p.roadIndex };
    const steer = laneKeepSteer(road, car, this.lane);
    const err = target - s.speed;
    const throttle = Math.max(0, Math.min(0.7, err * 0.25));
    const brake = err < -2 ? Math.min(0.6, -err * 0.12) : 0;

    // stuck (crashed into something)? start again on the road
    this.stuck = s.kmh < 4 ? this.stuck + dt : 0;
    if (this.stuck > 3.5) { this.stuck = 0; this.lane = 0; world.respawn("demo"); }

    return {
      steer, throttle, brake, turbo: false, turboMeter: 1, gear: "D",
      lights: world.scenery.isNight(), indicator: 0, horn: false, pause: false, events: [],
    };
  }
}
