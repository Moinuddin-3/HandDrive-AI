import test from "node:test";
import assert from "node:assert/strict";
import { drive } from "./helpers.mjs";

test("car settles on its wheels", async () => {
  const { state } = await drive({ seconds: 1 });
  assert.ok(state.wheelsOnGround === 4, "all 4 wheels touch the ground");
  assert.ok(Math.abs(state.pos.y - 0.62) < 0.15, "body height is about " + state.pos.y);
  assert.ok(state.speed < 0.2);
});

test("full throttle accelerates forward and reaches a sensible top speed", async () => {
  const six = await drive({ seconds: 6, input: () => ({ throttle: 1 }) });
  assert.ok(six.state.kmh > 60 && six.state.kmh < 110, "speed after 6 s = " + six.state.kmh.toFixed(0));
  assert.ok(six.state.pos.z > 40, "moves along +Z");
  const top = await drive({ seconds: 30, input: () => ({ throttle: 1 }) });
  assert.ok(top.state.kmh > 140 && top.state.kmh < 190, "top speed = " + top.state.kmh.toFixed(0));
});

test("turbo is faster than normal", async () => {
  const a = await drive({ seconds: 30, input: () => ({ throttle: 1 }) });
  const b = await drive({ seconds: 30, input: () => ({ throttle: 1, turbo: true }) });
  assert.ok(b.state.kmh > a.state.kmh + 30, `${a.state.kmh.toFixed(0)} vs turbo ${b.state.kmh.toFixed(0)}`);
});

test("steer +1 turns RIGHT, steer -1 turns LEFT", async () => {
  const r = await drive({ speed0: 12, seconds: 3, input: () => ({ throttle: 0.4, steer: 1 }) });
  const l = await drive({ speed0: 12, seconds: 3, input: () => ({ throttle: 0.4, steer: -1 }) });
  // facing +Z, the car's right-hand side is -X
  assert.ok(r.state.pos.x < -2, "right turn moved to -X: " + r.state.pos.x.toFixed(1));
  assert.ok(l.state.pos.x > 2, "left turn moved to +X: " + l.state.pos.x.toFixed(1));
  assert.ok(r.state.heading < -0.2, "heading decreases on a right turn");
});

test("braking stops the car in a reasonable time without hopping", async () => {
  const { state, log } = await drive({ speed0: 30, seconds: 6, input: () => ({ brake: 1 }) });
  assert.ok(state.kmh < 3, "stopped: " + state.kmh.toFixed(1) + " km/h");
  assert.ok(log.maxUp < 0.9, "no big hop: " + log.maxUp.toFixed(2));
});

test("hard braking while steering at speed does not spin out", async () => {
  const { state, log } = await drive({ speed0: 40, seconds: 4, input: () => ({ brake: 1, steer: 1 }) });
  assert.ok(log.maxSlide < 4, "slide " + log.maxSlide.toFixed(1));
  assert.ok(log.maxYaw < 2, "yaw " + log.maxYaw.toFixed(2));
  assert.ok(state.upY > 0.95, "still upright");
});

test("full lock at high speed stays stable", async () => {
  for (const v of [10, 25, 40, 55]) {
    const { state, log } = await drive({ speed0: v, seconds: 3, input: () => ({ throttle: 0.5, steer: 1 }) });
    assert.ok(log.maxSlide < 3, `v=${v} slide ${log.maxSlide.toFixed(1)}`);
    assert.ok(state.upY > 0.95, `v=${v} upright`);
  }
});

test("reverse gear drives backwards and is speed-limited", async () => {
  const { state } = await drive({ seconds: 8, input: () => ({ throttle: 1, gear: "R" }) });
  assert.ok(state.speed < -3 && state.speed > -14, "reverse speed " + state.speed.toFixed(1));
});

test("speed cap (limp mode) limits speed", async () => {
  const { state } = await drive({ seconds: 20, input: () => ({ throttle: 1 }), env: { speedCap: 15 } });
  assert.ok(state.speed < 17, "capped speed " + state.speed.toFixed(1));
});

test("off-road slowing and coasting reduce speed", async () => {
  const a = await drive({ speed0: 30, seconds: 4, input: () => ({}) });
  const b = await drive({ speed0: 30, seconds: 4, input: () => ({}), env: { rollDecel: 3 } });
  assert.ok(b.state.speed < a.state.speed - 3, `${a.state.speed.toFixed(1)} vs ${b.state.speed.toFixed(1)}`);
});
