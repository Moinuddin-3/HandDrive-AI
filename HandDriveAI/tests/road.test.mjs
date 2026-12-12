import test from "node:test";
import assert from "node:assert/strict";
import { Road, ROAD, angleDiff } from "../src/game/road.js";

test("road starts straight along +Z and is endless", () => {
  const road = new Road(7);
  const a = road.sample(100);
  assert.ok(Math.abs(a.x) < 1e-6 && Math.abs(a.h) < 1e-6, "first 250 m is straight");
  const far = road.sample(20000);
  assert.ok(far.s === 20000 && isFinite(far.x) && isFinite(far.z));
});

test("same seed gives the same road, different seed a different road", () => {
  const a = new Road(5).sample(3000), b = new Road(5).sample(3000), c = new Road(6).sample(3000);
  assert.equal(a.x, b.x);
  assert.ok(Math.abs(a.x - c.x) > 1 || Math.abs(a.z - c.z) > 1);
});

test("road is smooth: curvature stays gentle (radius >= 120 m)", () => {
  const road = new Road(3);
  road.ensure(30000);
  let maxK = 0;
  for (let i = 1; i < road.pts.length; i++) maxK = Math.max(maxK, Math.abs(angleDiff(road.pts[i].h, road.pts[i - 1].h)) / ROAD.spacing);
  assert.ok(maxK < 1 / 120, "max curvature 1/" + (1 / maxK).toFixed(0));
});

test("project() finds the right distance and side", () => {
  const road = new Road(11);
  road.ensure(5000);
  for (const s of [10, 500, 1234, 4000]) {
    const right = road.sample(s, 3.6); // 3.6 m to the RIGHT
    const p = road.project(right.x, right.z, Math.floor(s / 2));
    assert.ok(Math.abs(p.s - s) < 0.6, `s ${p.s.toFixed(1)} vs ${s}`);
    assert.ok(Math.abs(p.lateral - 3.6) < 0.1, `lateral ${p.lateral.toFixed(2)}`);
    const left = road.sample(s, -3.6);
    assert.ok(road.project(left.x, left.z, Math.floor(s / 2)).lateral < -3.4);
  }
});

test("project() recovers when the hint is far away", () => {
  const road = new Road(2);
  road.ensure(3000);
  const p = road.sample(2500, 0);
  assert.ok(Math.abs(road.project(p.x, p.z, 10).s - 2500) < 1);
});
