import * as THREE from "three";
import { RAPIER, initPhysics } from "./physics.js";
import { VehiclePhysics, DEFAULT_ENV, CAR } from "./vehicle.js";
import { Road, ROAD, angleDiff } from "./road.js";
import { Scenery, PORTAL_EVERY } from "./scenery.js";
import { Traffic } from "./traffic.js";
import { THEME_BY_ID, THEMES, nextTheme } from "./environments.js";

const STEP = 1 / 60;

// Everything about the game WITHOUT any drawing code, so it can be tested without a browser.
export class GameWorld {
  constructor({ seed = 1, themeId = "neo_city", difficulty = 1 } = {}) {
    this.seed = seed;
    this.startThemeId = themeId;
    this.difficulty = difficulty;
    this.trafficDensity = 1;
    this.scene = new THREE.Scene();
    this.events = [];
    this.acc = 0;
  }

  async init() {
    await initPhysics();
    this.physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.physics.timestep = STEP;
    this.eventQueue = new RAPIER.EventQueue(true);

    this.road = new Road(this.seed);
    this.road.ensure(800);
    this.scenery = new Scenery(this.scene, this.physics, this.road, { seed: this.seed });
    this.scenery.difficulty = this.difficulty;
    this.traffic = new Traffic(this.scene, this.physics, this.road, this.scenery.meta, this.seed);

    const start = this.road.sample(25, 0);
    this.vehicle = new VehiclePhysics(this.physics, { x: start.x, z: start.z, heading: start.h });
    this.scenery.meta.set(this.vehicle.collider.handle, { type: "player" });

    this.player = { s: 25, lateral: 0, roadIndex: 0, offRoad: false, headingError: 0 };
    this.crashes = 0;
    this.overtakes = 0;
    this.distance = 0;
    this.turboSeconds = 0;
    this.hardBrake = false;
    this.crashCooldown = 0;
    this.flipTimer = 0;
    this.nextGateS = PORTAL_EVERY;
    this.time = 0;
    this.prevState = this.vehicle.readState();
    this.state = this.prevState;
    this.setTheme(THEME_BY_ID[this.startThemeId] || THEMES[0], true);
    this.scenery.ensureChunks(25, 99); // build the first chunks right away
    return this;
  }

  setTheme(theme, initial = false) {
    this.theme = theme;
    this.scenery.setTheme(theme, this.player.s);
    this.traffic.setTheme(theme);
    this.nextGateS = Math.ceil((this.player.s + 60) / PORTAL_EVERY) * PORTAL_EVERY;
    if (!initial) {
      this.scenery.ensureChunks(this.player.s, 99);
      this.events.push({ type: "theme", theme });
    }
  }

  respawn(reason = "respawn") {
    const s = Math.max(this.player.s, 25);
    const p = this.road.sample(s, 0);
    this.vehicle.reset({ x: p.x, z: p.z, heading: p.h }, 0);
    this.state = this.vehicle.readState();
    this.prevState = this.state;
    this.events.push({ type: "respawn", reason });
  }

  // controls: { steer, throttle, brake, turbo, gear }   env: { speedCap, powerMul }
  update(dt, controls, assistEnv = {}) {
    this.acc += Math.min(dt, 0.1);
    let steps = 0;
    while (this.acc >= STEP && steps < 6) {
      this.step(controls, assistEnv);
      this.acc -= STEP;
      steps++;
    }
    this.alpha = this.acc / STEP;
    this.scenery.update(dt, this.state.pos, this.player.s);
    return steps;
  }

  step(controls, assistEnv) {
    const grip = this.scenery.gripMultiplier();
    const env = {
      ...DEFAULT_ENV,
      ...assistEnv,
      dragMul: this.theme.drag,
      gripMul: grip * (this.player.offRoad ? 0.85 : 1),
      rollDecel: this.player.offRoad ? 2.2 : 0,
    };
    this.vehicle.update(STEP, controls, env);
    this.traffic.update(STEP, { s: this.player.s, lateral: this.player.lateral, speed: this.state.speed }, this.trafficDensity);
    this.physics.step(this.eventQueue);
    this.time += STEP;

    this.prevState = this.state;
    this.state = this.vehicle.readState();
    this.track(controls);
    this.handleEvents();
  }

  track(controls) {
    const s = this.state;
    const proj = this.road.project(s.pos.x, s.pos.z, this.player.roadIndex);
    const ds = proj.s - this.player.s;
    if (ds > 0 && ds < 20) this.distance += ds;
    this.player.roadIndex = proj.i;
    this.player.s = proj.s;
    this.player.lateral = proj.lateral;
    this.player.offRoad = Math.abs(proj.lateral) > ROAD.halfWidth + 0.3;
    this.player.headingError = angleDiff(proj.h, s.heading);
    if (controls.turbo && controls.throttle > 0.3) this.turboSeconds += STEP;
    this.hardBrake = controls.brake > 0.8 && s.kmh > 40;
    this.crashCooldown -= STEP;
    this.overtakes = this.traffic.overtakes;

    // portal gate to the next world
    if (this.player.s >= this.nextGateS) {
      const through = Math.abs(proj.lateral) < ROAD.halfWidth + 2;
      this.nextGateS += PORTAL_EVERY;
      if (through) {
        const to = nextTheme(this.theme.id);
        this.events.push({ type: "portal", from: this.theme, to });
        this.setTheme(to);
      }
    }

    // flipped, fallen or lost? put the car back on the road
    this.flipTimer = s.upY < 0.25 ? this.flipTimer + STEP : 0;
    if (this.flipTimer > 2.5) { this.flipTimer = 0; this.respawn("flipped"); }
    else if (s.pos.y < -4 || Math.abs(proj.lateral) > 450) this.respawn("lost");
  }

  handleEvents() {
    const meta = this.scenery.meta;
    this.eventQueue.drainCollisionEvents((h1, h2, started) => {
      if (!started) return;
      const a = meta.get(h1), b = meta.get(h2);
      if (!a || !b) return;
      const other = a.type === "player" ? b : b.type === "player" ? a : null;
      if (!other || other.type === "ground" || this.crashCooldown > 0) return;
      const speed = Math.abs(this.state.speed);
      if (speed < 2.5) return;
      this.crashes++;
      this.crashCooldown = 0.7;
      this.events.push({ type: "crash", with: other.type, kind: other.kind, speed });
    });
  }

  takeEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }
}
void CAR;
