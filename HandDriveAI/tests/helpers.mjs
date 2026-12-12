// Shared helpers for the tests (not part of the game).
import { RAPIER, initPhysics } from "../src/game/physics.js";
import { VehiclePhysics, DEFAULT_ENV } from "../src/game/vehicle.js";

export async function makeFlatWorld() {
  await initPhysics();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = 1 / 60;
  world.createCollider(RAPIER.ColliderDesc.cuboid(4000, 0.5, 4000).setTranslation(0, -0.5, 0).setFriction(1));
  return world;
}

export async function drive({ speed0 = 0, seconds = 5, input = () => ({}), env = {} }) {
  const world = await makeFlatWorld();
  const car = new VehiclePhysics(world);
  for (let i = 0; i < 90; i++) { car.update(1 / 60, { steer: 0, throttle: 0, brake: 0, gear: "D" }, DEFAULT_ENV); world.step(); }
  if (speed0) car.reset({ x: 0, z: 0, heading: 0 }, speed0);
  const log = { maxSlide: 0, maxYaw: 0, maxUp: 0 };
  for (let t = 0; t < seconds * 60; t++) {
    const time = t / 60;
    const inp = { steer: 0, throttle: 0, brake: 0, turbo: false, gear: "D", ...input(time, car.state) };
    car.update(1 / 60, inp, { ...DEFAULT_ENV, ...env });
    world.step();
    const s = car.readState();
    log.maxSlide = Math.max(log.maxSlide, Math.abs(s.lateralSpeed));
    log.maxYaw = Math.max(log.maxYaw, Math.abs(s.yawRate));
    log.maxUp = Math.max(log.maxUp, s.pos.y);
  }
  return { car, state: car.readState(), log };
}
