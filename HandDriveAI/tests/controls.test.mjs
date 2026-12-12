globalThis.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); }, removeItem(k) { delete this._d[k]; } };
import test from "node:test";
import assert from "node:assert/strict";
import { DriveControls, HoldTrigger, THROTTLE_BY_FINGERS } from "../src/control/driveControls.js";
import { DrivingAssist, laneKeepSteer, ASSIST_LEVELS } from "../src/control/assist.js";
import { CustomGestures, featureVector } from "../src/gestures/customGestures.js";
import { ChallengeManager } from "../src/game/challenges.js";
import { Recorder, GhostPlayer } from "../src/game/replay.js";
import { GameWorld } from "../src/game/gameWorld.js";

const g = (o) => ({ fingerCount: 0, pose: "Partial", isFist: false, isPinch: false, isOpenPalm: false, pinchStrength: 0, ...o });
const hand = (gesture, score = 0.95, status = "tracking") => ({ status, score, gesture, landmarks: null });
const vision = (left, right, steer = 0) => ({ left: left && hand(left), right: right && hand(right), gestures: { left, right }, wheel: { steer, valid: true } });
function run(controls, v, seconds, extra = {}, t0 = 0) {
  let c, t = t0;
  for (let i = 0; i < seconds * 60; i++) { t += 1000 / 60; c = controls.update(1 / 60, v, t, extra); }
  return { c, t };
}

test("STAGE 7: right-hand finger count sets the throttle level", () => {
  for (let n = 0; n <= 5; n++) {
    const dc = new DriveControls();
    const { c } = run(dc, vision(null, g({ fingerCount: n })), 2);
    assert.ok(Math.abs(c.throttle - THROTTLE_BY_FINGERS[n]) < 0.01, `${n} fingers -> ${c.throttle.toFixed(2)}`);
  }
});

test("throttle ramps smoothly (no sudden jump) and drops when the fist closes", () => {
  const dc = new DriveControls();
  const first = run(dc, vision(null, g({ fingerCount: 5 })), 0.1).c;
  assert.ok(first.throttle > 0.1 && first.throttle < 0.4, "after 0.1 s: " + first.throttle.toFixed(2));
  run(dc, vision(null, g({ fingerCount: 5 })), 1);
  const after = run(dc, vision(null, g({ fingerCount: 0, isFist: true })), 0.1).c;
  assert.ok(after.throttle < 1 && after.throttle > 0.4, "falling: " + after.throttle.toFixed(2));
});

test("losing the right hand means no throttle", () => {
  const dc = new DriveControls();
  run(dc, vision(null, g({ fingerCount: 5 })), 1);
  const { c } = run(dc, vision(null, null), 1);
  assert.equal(c.throttle, 0);
});

test("left fist brakes and cancels the throttle", () => {
  const dc = new DriveControls();
  run(dc, vision(null, g({ fingerCount: 5 })), 1);
  const { c } = run(dc, vision(g({ isFist: true, pose: "Fist" }), g({ fingerCount: 5 })), 1);
  assert.ok(c.brake > 0.95);
  assert.equal(c.throttle, 0);
});

test("right pinch = turbo, meter drains, locks when empty, then recharges", () => {
  const dc = new DriveControls();
  const pinch = vision(null, g({ isPinch: true, pose: "Pinch", fingerCount: 2 }));
  let r = run(dc, pinch, 0.6);
  assert.ok(r.c.turbo, "turbo is on");
  assert.ok(r.c.throttle > 0.9);
  r = run(dc, pinch, 5, {}, r.t);
  assert.ok(!r.c.turbo, "turbo ran out");
  assert.ok(r.c.turboMeter < 0.3, "meter " + r.c.turboMeter.toFixed(2));
  r = run(dc, vision(null, g({ fingerCount: 3 })), 8, {}, r.t);
  assert.ok(r.c.turboMeter > 0.5, "recharged to " + r.c.turboMeter.toFixed(2));
});

test("left pinch toggles the headlights once per pinch", () => {
  const dc = new DriveControls();
  const pinch = vision(g({ isPinch: true, pose: "Pinch" }), null);
  let r = run(dc, pinch, 1.0);
  assert.equal(r.c.lights, true);
  r = run(dc, pinch, 1.0, {}, r.t); // still holding: must NOT toggle again
  assert.equal(r.c.lights, true);
  r = run(dc, vision(g({ fingerCount: 5, isOpenPalm: true, pose: "Open palm" }), null), 0.3, {}, r.t);
  r = run(dc, pinch, 1.0, {}, r.t);
  assert.equal(r.c.lights, false);
});

test("left 1 finger / 2 fingers set the indicators", () => {
  const dc = new DriveControls();
  let r = run(dc, vision(g({ fingerCount: 1 }), null), 1.2);
  assert.equal(r.c.indicator, -1);
  r = run(dc, vision(g({ fingerCount: 5, pose: "Open palm" }), null), 0.3, {}, r.t);
  r = run(dc, vision(g({ fingerCount: 2 }), null), 1.2, {}, r.t);
  assert.equal(r.c.indicator, 1);
});

test("left 3 fingers shifts gear only when almost stopped", () => {
  const dc = new DriveControls();
  let r = run(dc, vision(g({ fingerCount: 3 }), null), 1.4, { speed: 20 });
  assert.equal(r.c.gear, "D");
  assert.ok(r.c.events.length >= 0);
  r = run(dc, vision(g({ fingerCount: 5, pose: "Open palm" }), null), 0.3, { speed: 0 }, r.t);
  r = run(dc, vision(g({ fingerCount: 3 }), null), 1.4, { speed: 0 }, r.t);
  assert.equal(r.c.gear, "R");
});

test("both hands pinching for 1.2 s asks for the pause menu (once)", () => {
  const dc = new DriveControls();
  const both = vision(g({ isPinch: true, pose: "Pinch" }), g({ isPinch: true, pose: "Pinch" }));
  let pauses = 0, t = 0;
  for (let i = 0; i < 60 * 3; i++) { t += 1000 / 60; if (dc.update(1 / 60, both, t).pause) pauses++; }
  assert.equal(pauses, 1);
});

test("keyboard test mode drives without hands", () => {
  const dc = new DriveControls();
  const kb = { enabled: true, steer: 1, throttle: true, brake: false, turbo: false, horn: false, pressed: [] };
  const { c } = run(dc, vision(null, null), 2, { keyboard: kb });
  assert.ok(c.throttle > 0.95 && c.steer > 0.9);
});

test("HoldTrigger fires once and re-arms", () => {
  const h = new HoldTrigger(500);
  let fires = 0;
  for (let t = 0; t < 2000; t += 16) if (h.update(true, t)) fires++;
  assert.equal(fires, 1);
  h.update(false, 2100);
  for (let t = 2200; t < 3500; t += 16) if (h.update(true, t)) fires++;
  assert.equal(fires, 2);
});

// ---------------- assist (stage 11) ----------------
const carOf = (w) => ({ pos: w.state.pos, heading: w.state.heading, speed: w.state.speed, kmh: w.state.kmh, roadIndex: w.player.roadIndex });

test("STAGE 11: lane-keeping assist pulls an off-centre car back to its lane", async () => {
  const world = await new GameWorld({ seed: 8, themeId: "forest" }).init();
  const assist = new DrivingAssist(); assist.setLevel(3);
  const p = world.road.sample(30, 2.6); // start 2.6 m to the right of the middle lane
  world.vehicle.reset({ x: p.x, z: p.z, heading: p.h }, 20);
  world.player.s = 30; world.player.roadIndex = 15;
  let maxLateLate = 0;
  for (let i = 0; i < 60 * 14; i++) {
    const base = { steer: 0, throttle: 0.5, brake: 0, turbo: false, gear: "D", lights: false, indicator: 0 };
    const res = assist.update(1 / 60, base, vision(g({}), g({})), carOf(world), world.road);
    world.update(1 / 60, res.controls, res.env);
    if (i > 60 * 8) maxLateLate = Math.max(maxLateLate, Math.abs(world.player.lateral - nearest(world.player.lateral)));
  }
  assert.ok(maxLateLate < 0.8, "settled near a lane centre, error " + maxLateLate.toFixed(2) + " m");
});
function nearest(l) { return [-3.6, 0, 3.6].reduce((b, o) => (Math.abs(o - l) < Math.abs(b - l) ? o : b)); }

test("assist off = no steering added", async () => {
  const assist = new DrivingAssist(); assist.setLevel(0);
  const world = await new GameWorld({ seed: 8, themeId: "forest" }).init();
  const res = assist.update(1 / 60, { steer: 0.2, throttle: 0.5, brake: 0, gear: "D" }, vision(g({}), g({})), { ...carOf(world), speed: 20 }, world.road);
  assert.equal(res.controls.steer, 0.2);
});

test("losing both hands: limp mode first, then a safe stop (gentle braking)", async () => {
  const world = await new GameWorld({ seed: 9, themeId: "forest" }).init();
  const assist = new DrivingAssist();
  const car = { ...carOf(world), speed: 25 };
  let res;
  for (let i = 0; i < 60 * 1; i++) res = assist.update(1 / 60, { steer: 0, throttle: 0, brake: 0, gear: "D" }, { left: null, right: null }, car, world.road);
  assert.equal(res.info.mode, "limp");
  for (let i = 0; i < 60 * 2; i++) res = assist.update(1 / 60, { steer: 0, throttle: 0, brake: 0, gear: "D" }, { left: null, right: null }, car, world.road);
  assert.equal(res.info.mode, "safe-stop");
  assert.ok(res.controls.brake >= 0.3 && res.controls.throttle === 0);
  // hands come back -> normal again
  for (let i = 0; i < 60; i++) res = assist.update(1 / 60, { steer: 0, throttle: 0, brake: 0, gear: "D" }, vision(g({}), g({})), car, world.road);
  assert.equal(res.info.mode, "normal");
});

test("poor tracking confidence or one hand = limp mode with a speed cap and no turbo", async () => {
  const world = await new GameWorld({ seed: 9, themeId: "forest" }).init();
  const assist = new DrivingAssist();
  let res;
  const weak = { left: hand(g({}), 0.45), right: hand(g({}), 0.45) };
  for (let i = 0; i < 90; i++) res = assist.update(1 / 60, { steer: 0, throttle: 1, brake: 0, turbo: true, gear: "D" }, weak, { ...carOf(world), speed: 10 }, world.road);
  assert.equal(res.info.mode, "limp");
  assert.ok(res.env.speedCap <= 25 && res.controls.turbo === false);
});

test("shaky steering makes the assist stronger", async () => {
  const world = await new GameWorld({ seed: 9, themeId: "forest" }).init();
  const assist = new DrivingAssist(); assist.setLevel(1);
  let res, before;
  for (let i = 0; i < 60 * 8; i++) {
    const steer = 0.5 * Math.sin(i / 60 * Math.PI * 2 * 1.2); // 2.4 direction changes per second
    res = assist.update(1 / 60, { steer, throttle: 0.4, brake: 0, gear: "D" }, vision(g({}), g({})), { ...carOf(world), speed: 15 }, world.road);
    if (i === 10) before = res.info.strength;
  }
  assert.ok(res.info.jitter > 1.8, "jitter " + res.info.jitter.toFixed(1));
  assert.ok(res.info.strength > before + 0.1, `${before.toFixed(2)} -> ${res.info.strength.toFixed(2)}`);
  void ASSIST_LEVELS; void laneKeepSteer;
});

// ---------------- custom gesture learning ----------------
function fakeHand(pose, noise = 0) {
  const pts = [];
  for (let i = 0; i < 21; i++) {
    const a = (i / 21) * Math.PI * 2 * pose.k;
    pts.push({ x: 0.5 + Math.cos(a) * 0.1 * pose.r + (Math.random() - 0.5) * noise, y: 0.5 + Math.sin(a) * 0.1 * pose.r + i * 0.004 * pose.s + (Math.random() - 0.5) * noise, z: (Math.random() - 0.5) * noise });
  }
  return { status: "tracking", landmarks: pts };
}
test("custom gesture: teach a pose, it is recognised; a different pose is not", () => {
  const cg = new CustomGestures("test.custom");
  const A = { k: 1, r: 1, s: 1 }, B = { k: 3, r: 1.4, s: -2 };
  cg.startTeaching("horn", 0);
  let t = 0;
  while (cg.teaching && t < 20000) { t += 33; cg.update({ right: fakeHand(A, 0.004), left: null }, t); }
  assert.ok(cg.has("horn"), cg.message);
  assert.equal(cg.models.horn.side, "right");
  let hit = 0, miss = 0;
  for (let i = 0; i < 20; i++) { if (cg.update({ right: fakeHand(A, 0.004) }, t += 33).horn) hit++; }
  for (let i = 0; i < 20; i++) { if (cg.update({ right: fakeHand(B, 0.004) }, t += 33).horn) miss++; }
  assert.ok(hit >= 15, "recognised " + hit + "/20");
  assert.equal(miss, 0, "wrong pose recognised " + miss);
  assert.ok(new CustomGestures("test.custom").has("horn"), "it was saved");
  assert.equal(featureVector(fakeHand(A).landmarks).length, 63);
});

// ---------------- challenges and replay ----------------
test("challenges adapt: success raises difficulty, failure lowers it", () => {
  let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const cm = new ChallengeManager("test.skill", rnd);
  const start = cm.skill;
  const c = cm.next();
  assert.ok(c.text.length > 3 && c.target > 0);
  const m = { dt: 1, kmh: 400, distance: 99999, crashes: 0, overtakes: 99, turboSeconds: 999, lateral: 0, hardBrake: false };
  let r; for (let i = 0; i < 5; i++) r = cm.update({ ...m, distance: 99999 + i * 5000 });
  if (r.status !== "done") { for (let i = 0; i < 200; i++) r = cm.update({ ...m, distance: 100000 + i * 10 }); }
  assert.equal(r.status, "done");
  assert.ok(cm.skill > start);
  const after = cm.skill;
  cm.next();
  for (let i = 0; i < 400; i++) r = cm.update({ dt: 1, kmh: 0, distance: 0, crashes: 0, overtakes: 0, turboSeconds: 0, lateral: 9, hardBrake: true });
  assert.equal(r.status, "failed");
  assert.ok(cm.skill < after);
});

test("replay: record a run and play it back as a ghost", () => {
  const rec = new Recorder(); rec.start();
  for (let i = 0; i < 100; i++) rec.update(1 / 20, { pos: { x: i, z: i * 2 }, heading: 0.1 * i, kmh: 50 }, { steer: 0.5, throttle: 1, brake: 0, turbo: false });
  assert.ok(rec.stop() >= 95);
  const ghost = new GhostPlayer(); ghost.load(rec.samples); ghost.play();
  const a = ghost.update(1 / 20), b = ghost.update(1 / 20);
  assert.ok(b.x > a.x && b.z > a.z && Math.abs(b.steer - 0.5) < 0.01);
  let frames = 0; while (ghost.update(1 / 20)) frames++;
  assert.ok(frames > 90 && !ghost.playing);
});
