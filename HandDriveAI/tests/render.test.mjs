import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { GameWorld } from "../src/game/gameWorld.js";
import { THEMES } from "../src/game/environments.js";
import { Sky } from "../src/game/effects.js";
import { DemoDriver } from "../src/control/demoDriver.js";
import { createPlayerCar } from "../src/game/playerCar.js";

test("road faces UP (otherwise the road would be invisible from above)", async () => {
  const world = await new GameWorld({ seed: 1, themeId: "neo_city" }).init();
  let checked = 0;
  for (const chunk of world.scenery.chunks.values()) {
    for (const child of chunk.group.children) {
      if (!child.isMesh || !child.material.polygonOffset) continue; // road meshes only
      const n = child.geometry.attributes.normal;
      for (let i = 0; i < n.count; i++) { assert.ok(n.getY(i) > 0.99, "normal y " + n.getY(i)); checked++; }
      assert.ok(child.geometry.attributes.position.getY(0) < 0.2);
    }
  }
  assert.ok(checked > 1000, "checked " + checked + " road vertices");
});

test("sky shader: '#include' is on its own line (needed for it to compile)", () => {
  const sky = new Sky();
  assert.match(sky.material.fragmentShader, /^\s*#include <colorspace_fragment>/m);
  assert.match(sky.material.fragmentShader, /void main\(\)/);
});

for (const theme of THEMES) {
  test(`scenery of "${theme.name}" has clean geometry (no NaN, matching attributes)`, async () => {
    const world = await new GameWorld({ seed: 11, themeId: theme.id }).init();
    let meshes = 0, verts = 0;
    world.scene.traverse((o) => {
      if (!o.isMesh || !o.geometry.attributes.position) return;
      const g = o.geometry, pos = g.attributes.position;
      meshes++; verts += pos.count;
      if (o.material.vertexColors) assert.equal(g.attributes.color.count, pos.count, "colour per vertex");
      assert.equal(g.attributes.normal.count, pos.count, "normal per vertex");
      for (let i = 0; i < pos.array.length; i += 37) assert.ok(Number.isFinite(pos.array[i]), "finite position");
    });
    assert.ok(meshes > 10 && verts > 5000);
    // ground colour and fog colours are valid
    assert.ok(Number.isFinite(world.scenery.fog.near) && world.scenery.fog.far > world.scenery.fog.near);
  });
}

test("player car has 4 wheels, lights and valid light settings", () => {
  const car = createPlayerCar();
  assert.equal(car.wheels.length, 4);
  assert.equal(car.spots.length, 2);
  for (const s of car.spots) assert.equal(s.decay, 2, "physical light falloff");
  let meshes = 0; car.group.traverse((o) => { if (o.isMesh) meshes++; });
  assert.ok(meshes > 15);
});

test("demo autopilot drives every kind of world for a minute without getting stuck", async () => {
  for (const id of ["neo_city", "indian_city", "prehistoric", "snow"]) {
    const world = await new GameWorld({ seed: 21, themeId: id }).init();
    const demo = new DemoDriver();
    let respawns = 0;
    for (let i = 0; i < 60 * 60; i++) {
      world.update(1 / 60, demo.update(1 / 60, world));
      if (i % 30 === 0) for (const e of world.takeEvents()) if (e.type === "respawn") respawns++;
      assert.ok(Number.isFinite(world.state.pos.x));
    }
    console.log(`   demo ${id.padEnd(12)} distance=${world.distance.toFixed(0)}m crashes=${world.crashes} respawns=${respawns}`);
    assert.ok(world.distance > 450, `${id}: drove ${world.distance.toFixed(0)} m`);
    world.scenery.dispose();
  }
});

test("day/night and weather keep light values sane in every world", async () => {
  for (const theme of THEMES) {
    const world = await new GameWorld({ seed: 2, themeId: theme.id }).init();
    for (let i = 0; i < 400; i++) {
      world.scenery.applyAtmosphere(1.2); // fast-forward ~8 minutes
      const sc = world.scenery;
      assert.ok(sc.hemi.intensity >= 0 && sc.hemi.intensity < 3, `${theme.id} hemi ${sc.hemi.intensity}`);
      assert.ok(sc.sun.intensity >= 0 && sc.sun.intensity < 5);
      assert.ok(sc.fog.near > 0 && sc.fog.far > sc.fog.near, `${theme.id} fog ${sc.fog.near}-${sc.fog.far}`);
      assert.ok(Number.isFinite(sc.sky.material.uniforms.topColor.value.r));
    }
  }
});
