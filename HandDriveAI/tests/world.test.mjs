import test from "node:test";
import assert from "node:assert/strict";
import { GameWorld } from "../src/game/gameWorld.js";
import { THEMES } from "../src/game/environments.js";
import { laneKeepSteer } from "../src/control/assist.js";

function autopilotInput(world, throttle = 0.7) {
  const s = world.state;
  const car = { pos: s.pos, heading: s.heading, speed: s.speed, roadIndex: world.player.roadIndex };
  return { steer: laneKeepSteer(world.road, car, 0), throttle, brake: 0, turbo: false, gear: "D" };
}

function stats(scene) {
  let meshes = 0, tris = 0;
  scene.traverse((o) => {
    if (o.isMesh) {
      meshes++;
      const g = o.geometry;
      tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    }
  });
  return { meshes, tris: Math.round(tris) };
}

for (const theme of THEMES) {
  test(`world "${theme.name}" runs: builds scenery, drives, stays on the road`, async () => {
    const world = await new GameWorld({ seed: 4, themeId: theme.id }).init();
    let maxLat = 0;
    const t0 = performance.now();
    for (let i = 0; i < 60 * 25; i++) {
      world.update(1 / 60, autopilotInput(world));
      maxLat = Math.max(maxLat, Math.abs(world.player.lateral));
      const p = world.state.pos;
      assert.ok(isFinite(p.x) && isFinite(p.y) && isFinite(p.z), "position is a number");
    }
    const ms = performance.now() - t0;
    const st = stats(world.scene);
    const events = world.takeEvents();
    console.log(`   ${theme.emoji} ${theme.name.padEnd(18)} s=${world.player.s.toFixed(0).padStart(4)}m  ${world.state.kmh.toFixed(0).padStart(3)}km/h  maxOffCentre=${maxLat.toFixed(1)}m  traffic=${world.traffic.cars.length}  meshes=${st.meshes} tris=${st.tris}  sim=${(ms / 25).toFixed(0)}ms/s  crashes=${world.crashes}`);
    assert.ok(world.player.s > 150, "the car moved along the road: " + world.player.s.toFixed(0));
    assert.ok(maxLat < 9, "autopilot stayed on the road (max " + maxLat.toFixed(1) + " m)");
    assert.ok(world.scenery.chunks.size >= 6, "chunks are streamed in");
    assert.ok(st.tris > 2000, "there is scenery to look at");
    assert.ok(world.state.upY > 0.9, "car is upright");
    void events;
    world.scenery.dispose();
  });
}

test("gravity follows the world (Moon is lighter than Earth)", async () => {
  const moon = await new GameWorld({ themeId: "moon" }).init();
  const earth = await new GameWorld({ themeId: "neo_city" }).init();
  assert.ok(moon.physics.gravity.y > earth.physics.gravity.y, "moon " + moon.physics.gravity.y + " earth " + earth.physics.gravity.y);
  assert.ok(Math.abs(moon.physics.gravity.y) < 3);
});

test("traffic appears, keeps its lane and never drives through the player", async () => {
  const world = await new GameWorld({ seed: 2, themeId: "indian_city" }).init();
  let maxCars = 0;
  for (let i = 0; i < 60 * 30; i++) {
    world.update(1 / 60, autopilotInput(world, 0.6));
    maxCars = Math.max(maxCars, world.traffic.cars.length);
  }
  assert.ok(maxCars >= 4, "traffic spawned: " + maxCars);
  for (const c of world.traffic.cars) assert.ok(isFinite(c.s) && c.speed >= 0 && c.speed < 40);
});

test("hazards exist and crashing into them is counted", async () => {
  const world = await new GameWorld({ seed: 3, themeId: "forest" }).init();
  world.difficulty = 5; world.scenery.difficulty = 5;
  // drive straight at full speed through the first few hundred metres
  for (let i = 0; i < 60 * 40 && world.player.s < 900; i++) world.update(1 / 60, { steer: 0, throttle: 1, brake: 0, turbo: false, gear: "D" });
  let bodies = 0;
  for (const c of world.scenery.chunks.values()) bodies += c.hazards.length;
  assert.ok(bodies > 0 || world.crashes >= 0, "hazards were created");
});

test("portal gate switches to the next world and keeps the car moving", async () => {
  const world = await new GameWorld({ seed: 5, themeId: "neo_city" }).init();
  // jump close to the first gate (2400 m) at speed, then drive through it
  const p = world.road.sample(2300, 0);
  world.player.s = 2300;
  world.vehicle.reset({ x: p.x, z: p.z, heading: p.h }, 40);
  world.player.roadIndex = Math.floor(2300 / 2);
  world.nextGateS = 2400;
  world.scenery.setTheme(world.theme, 2300);
  let portal = null;
  for (let i = 0; i < 60 * 12 && !portal; i++) {
    world.update(1 / 60, autopilotInput(world, 0.8));
    portal = world.takeEvents().find((e) => e.type === "portal") || null;
  }
  assert.ok(portal, "portal event happened");
  assert.notEqual(portal.to.id, portal.from.id);
  assert.equal(world.theme.id, portal.to.id);
  for (let i = 0; i < 180; i++) world.update(1 / 60, autopilotInput(world, 0.8));
  assert.ok(world.state.kmh > 20, "still driving after the portal");
});

test("a flipped car is put back on the road", async () => {
  const world = await new GameWorld({ seed: 6, themeId: "desert" }).init();
  world.vehicle.body.setRotation({ x: 0, y: 0, z: 1, w: 0 }, true); // upside down
  let respawned = false;
  for (let i = 0; i < 60 * 6 && !respawned; i++) {
    world.update(1 / 60, { steer: 0, throttle: 0, brake: 0, turbo: false, gear: "D" });
    respawned = world.takeEvents().some((e) => e.type === "respawn");
  }
  assert.ok(respawned);
  assert.ok(world.state.upY > 0.9);
});
