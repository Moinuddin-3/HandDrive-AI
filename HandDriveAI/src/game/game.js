import * as THREE from "three";
import { GameWorld } from "./gameWorld.js";
import { THEME_BY_ID } from "./environments.js";
import { createPlayerCar, updatePlayerCar } from "./playerCar.js";
import { CAR } from "./vehicle.js";
import { Hud } from "./hud.js";
import { GameAudio } from "./audio.js";
import { ChallengeManager } from "./challenges.js";
import { Recorder, GhostPlayer } from "./replay.js";
import { angleDiff } from "./road.js";
import { nearestLane } from "../control/assist.js";

const damp = (rate, dt) => 1 - Math.exp(-rate * dt);

export class Game {
  constructor(container, handlers = {}) {
    this.container = container;
    this.handlers = handlers;
    this.paused = false;
    this.quality = { shadows: true, pixelRatio: Math.min(window.devicePixelRatio || 1, 1.5) };
    this.time = 0;
    this.shake = 0;
    this.snap = true;
    this.camHeading = 0;
    this.lastControls = { steer: 0, throttle: 0, brake: 0, turbo: false, turboMeter: 1, gear: "D", lights: false, indicator: 0, horn: false };

    // (tests can pass handlers.createRenderer to run without a graphics card)
    this.renderer = handlers.createRenderer ? handlers.createRenderer() : new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.className = "game-canvas";

    this.camera = new THREE.PerspectiveCamera(65, 16 / 9, 0.3, 1600);
    this.audio = new GameAudio();
    this.challenges = new ChallengeManager();
    this.recorder = new Recorder();
    this.ghostPlayer = new GhostPlayer();
    this.hud = new Hud(container, {
      onWorld: (id) => { this.goToWorld(id); handlers.onMenuClose && handlers.onMenuClose(); },
      onAssist: (i) => handlers.onAssist && handlers.onAssist(i),
      onResume: () => handlers.onMenuClose && handlers.onMenuClose(),
      onRespawn: () => { this.respawn(); handlers.onMenuClose && handlers.onMenuClose(); },
    });
    this.qPrev = new THREE.Quaternion();
    this.qCur = new THREE.Quaternion();
    this.tmpV = new THREE.Vector3();
    new ResizeObserver(() => this.resize()).observe(container);
  }

  async init(themeId = "neo_city") {
    this.world = await new GameWorld({ seed: 1 + Math.floor(Math.random() * 90000), themeId }).init();
    this.scene = this.world.scene;
    this.car = createPlayerCar();
    this.scene.add(this.car.group);
    this.ghost = createPlayerCar();
    this.ghost.group.traverse((o) => {
      if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.35; o.castShadow = false; }
      if (o.isSpotLight) o.intensity = 0;
    });
    this.ghost.group.visible = false;
    this.scene.add(this.ghost.group);
    this.applyQuality();
    this.resize();
    this.hud.showStart("");
    return this;
  }

  // ---------- settings ----------
  applyQuality() {
    const r = this.renderer;
    r.setPixelRatio(this.quality.pixelRatio);
    const wasOn = r.shadowMap.enabled;
    r.shadowMap.enabled = this.quality.shadows;
    if (wasOn !== this.quality.shadows && this.scene) this.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
    if (this.world) this.world.scenery.sun.castShadow = this.quality.shadows;
    this.resize();
  }
  setQuality(q) { Object.assign(this.quality, q); this.applyQuality(); }
  setTrafficDensity(d) { if (this.world) this.world.trafficDensity = d; }

  resize() {
    const w = Math.max(2, this.container.clientWidth), h = Math.max(2, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---------- actions ----------
  goToWorld(id) {
    const theme = THEME_BY_ID[id];
    if (!theme) return;
    this.world.setTheme(theme);
    this.snap = true;
    this.hud.fade("#" + (theme.portal ?? 0xffffff).toString(16).padStart(6, "0"));
    this.hud.toast(`${theme.emoji} ${theme.name}: ${theme.blurb}`, 4000);
  }
  respawn() { this.world.respawn("manual"); this.snap = true; }
  setPaused(p) { this.paused = p; }

  // ---------- one frame ----------
  // controls: from DriveControls (after assist). info: assist info. flags: { handsPresent, inputActive }
  update(dt, controls, assistEnv, info, flags = {}) {
    this.time += dt;
    this.lastControls = controls;
    const w = this.world;

    if (!this.paused) w.update(dt, controls, assistEnv);
    else w.scenery.applyAtmosphere(0);

    for (const e of w.takeEvents()) this.handleEvent(e);
    this.recorder.update(this.paused ? 0 : dt, { pos: w.state.pos, heading: w.state.heading, kmh: w.state.kmh }, controls);

    // challenge
    const p = w.player;
    const ch = this.challenges.update({
      dt: this.paused ? 0 : dt, kmh: w.state.kmh, distance: w.distance, crashes: w.crashes, overtakes: w.overtakes,
      turboSeconds: w.turboSeconds, lateral: p.lateral - nearestLane(p.lateral), hardBrake: w.hardBrake,
    });
    if (ch.status !== "active") {
      ch.cool = (ch.cool || 0) + dt;
      if (ch.status === "done" && !ch.announced) { ch.announced = true; this.hud.toast("🏆 Challenge complete!", 2500); this.audio.beep(1200, 0.2, 0.1); }
      if (ch.status === "failed" && !ch.announced) { ch.announced = true; this.hud.toast("Challenge failed. Next one is a bit easier.", 2500); }
      if (ch.cool > 3.5) this.challenges.next();
    }

    this.syncVisuals(dt);
    updatePlayerCar(this.car, this.world.vehicle, { lights: controls.lights, brake: controls.brake, indicator: controls.indicator, turboActive: controls.turbo }, this.time);
    this.updateGhost(dt);
    this.world.traffic.render(this.world.alpha ?? 1);

    // audio
    if (!this.paused) {
      this.audio.update(w.state.speed, controls.throttle, controls.turbo, controls.horn);
      if (controls.indicator !== 0) this.audio.tick(this.time);
    } else this.audio.update(0, 0, false, false);

    this.hud.update({
      theme: w.theme, weather: w.scenery.weather, night: w.scenery.isNight(), distance: w.distance, kmh: w.state.kmh, gear: controls.gear,
      brake: controls.brake, throttle: controls.throttle, turboMeter: controls.turboMeter ?? 1, turbo: controls.turbo, steer: controls.steer,
      indicator: controls.indicator, lights: controls.lights, time: this.time, assist: info, challenge: ch,
    }, dt);
    this.hud.setMenu(this.paused, this.handlers.getAssistLevel ? this.handlers.getAssistLevel() : 2, w.theme.id);
    this.shake = Math.max(0, this.shake - dt * 2.5);
    this.crashFx = Math.max(0, (this.crashFx || 0) - dt);
    this.container.classList.toggle("fx-turbo", !!controls.turbo && !this.paused);
    this.container.classList.toggle("fx-crash", this.crashFx > 0);
  }

  handleEvent(e) {
    const h = this.hud;
    if (e.type === "crash") {
      const what = { hazard: e.kind, traffic: "another vehicle", wall: "a wall" }[e.with] || "something";
      h.toast(`💥 Crash into ${what}!`, 1800);
      this.audio.crash(e.speed);
      this.shake = Math.min(1, e.speed / 30);
      this.crashFx = 0.35;
    } else if (e.type === "portal") {
      h.fade("#" + (e.to.portal ?? 0xffffff).toString(16).padStart(6, "0"));
      h.toast(`🌀 Portal! Now entering ${e.to.emoji} ${e.to.name}`, 3500);
      this.audio.whoosh();
      this.snap = true;
    } else if (e.type === "respawn") {
      if (e.reason !== "demo") h.toast(e.reason === "flipped" ? "Car flipped: back on the road" : e.reason === "lost" ? "Lost: back on the road" : "Back on the road", 2000);
      this.snap = true;
    } else if (e.type === "theme" && !e.silent) {
      /* toast shown by goToWorld / portal */
    }
  }

  syncVisuals(dt) {
    const w = this.world;
    const a = Math.min(1, Math.max(0, w.alpha ?? 1));
    const s0 = w.prevState, s1 = w.state;
    const x = s0.pos.x + (s1.pos.x - s0.pos.x) * a, y = s0.pos.y + (s1.pos.y - s0.pos.y) * a, z = s0.pos.z + (s1.pos.z - s0.pos.z) * a;
    this.qPrev.set(s0.quat.x, s0.quat.y, s0.quat.z, s0.quat.w);
    this.qCur.set(s1.quat.x, s1.quat.y, s1.quat.z, s1.quat.w);
    this.car.group.position.set(x, y, z);
    this.car.group.quaternion.copy(this.qPrev).slerp(this.qCur, a);

    // chase camera
    const kmh = s1.kmh;
    if (this.snap) { this.camHeading = s1.heading; }
    else this.camHeading += angleDiff(s1.heading, this.camHeading) * damp(3.2, dt);
    const fx = Math.sin(this.camHeading), fz = Math.cos(this.camHeading);
    const dist = 7.0 + Math.min(kmh / 100, 1.5);
    const height = 2.6 + Math.min(kmh / 250, 0.8);
    const target = this.tmpV.set(x - fx * dist, y + height, z - fz * dist);
    if (this.snap) { this.camera.position.copy(target); this.snap = false; }
    else this.camera.position.lerp(target, damp(9, dt));
    if (this.shake > 0 || this.lastControls.turbo) {
      const k = this.shake * 0.5 + (this.lastControls.turbo ? 0.04 : 0);
      this.camera.position.x += (Math.random() - 0.5) * k;
      this.camera.position.y += (Math.random() - 0.5) * k;
    }
    this.camera.lookAt(x + fx * 10, y + 0.9, z + fz * 10);
    const fov = 62 + Math.min(kmh, 260) / 8 + (this.lastControls.turbo ? 7 : 0);
    if (Math.abs(fov - this.camera.fov) > 0.15) { this.camera.fov += (fov - this.camera.fov) * damp(4, dt); this.camera.updateProjectionMatrix(); }
  }

  updateGhost(dt) {
    const g = this.ghostPlayer.update(this.paused ? 0 : dt);
    this.ghost.group.visible = !!g;
    if (g) {
      this.ghost.group.position.set(g.x, CAR.restY, g.z);
      this.ghost.group.rotation.set(0, g.heading, 0);
      for (let i = 0; i < 4; i++) {
        const wheel = this.ghost.wheels[i];
        wheel.steer.position.set(i % 2 ? CAR.wheelX : -CAR.wheelX, CAR.connY - CAR.rest, i < 2 ? CAR.wheelZ : -CAR.wheelZ);
        wheel.steer.rotation.y = i < 2 ? -g.steer * 0.2 : 0;
      }
      this.ghostInfo = g;
    } else this.ghostInfo = null;
  }

  // ---------- recording ----------
  startRecording() { this.recorder.start(); this.hud.toast("● Recording your run", 1500); }
  stopRecording() { const n = this.recorder.stop(); this.ghostPlayer.load(this.recorder.samples); this.hud.toast(`■ Saved ${(n / 20).toFixed(0)} s run`, 1500); return n; }
  playGhost() {
    if (!this.recorder.samples.length) { this.hud.toast("Record a run first", 1500); return; }
    this.ghostPlayer.load(this.recorder.samples);
    const s = this.recorder.samples[0];
    this.world.vehicle.reset({ x: s[0], z: s[1], heading: s[2] }, 0);
    this.world.player.roadIndex = Math.max(0, Math.floor(this.world.road.project(s[0], s[1], 0).s / 2) - 5);
    this.snap = true;
    this.ghostPlayer.play();
    this.hud.toast("▶ Ghost replay: race your old run!", 2500);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
