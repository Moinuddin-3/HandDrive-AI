import { RAPIER } from "./physics.js";

// Car numbers found by simulation tests (see tests/vehicle.test.mjs).
// The car faces +Z. Steering "+1" means turn RIGHT.
export const CAR = {
  mass: 1200,
  halfX: 0.9,
  halfY: 0.35,
  halfZ: 2.0,
  comY: -0.2, // low centre of mass = stable braking and cornering
  wheelX: 0.85,
  wheelZ: 1.3,
  connY: 0.1,
  rest: 0.3,
  radius: 0.36,
  engine: 1350, // newtons per wheel (all-wheel drive)
  turbo: 1.7,
  drag: 2.0,
  brake: 60,
  rearBrake: 0.35,
  grip: 10.5,
  restY: 0.62, // height of the body centre when standing on the ground
  reverseMax: 9,
};

export function maxSteerAngle(speed) {
  // Big steering at parking speed, small at high speed (stays stable)
  return Math.max(0.035, 0.45 / (1 + (speed / 8) ** 2));
}

export const DEFAULT_ENV = {
  powerMul: 1,
  speedCap: 1000, // m/s, used by limp mode
  dragMul: 1,
  gripMul: 1,
  rollDecel: 0, // extra slowing (off-road), m/s^2
};

export class VehiclePhysics {
  constructor(world, spawn = { x: 0, z: 0, heading: 0 }) {
    this.world = world;
    const q = headingQuat(spawn.heading);
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(spawn.x, CAR.restY + 0.05, spawn.z)
        .setRotation(q)
        .setCanSleep(false)
        .setLinearDamping(0.02)
        .setAngularDamping(1.2)
        .setAdditionalMassProperties(
          CAR.mass,
          { x: 0, y: CAR.comY, z: 0 },
          { x: 1700, y: 1900, z: 900 },
          { x: 0, y: 0, z: 0, w: 1 }
        )
    );
    this.collider = world.createCollider(
      RAPIER.ColliderDesc.cuboid(CAR.halfX, CAR.halfY, CAR.halfZ)
        .setDensity(0)
        .setFriction(0.3)
        .setRestitution(0.05)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
      this.body
    );
    this.controller = world.createVehicleController(this.body);
    const layout = [
      [-CAR.wheelX, CAR.wheelZ],
      [CAR.wheelX, CAR.wheelZ],
      [-CAR.wheelX, -CAR.wheelZ],
      [CAR.wheelX, -CAR.wheelZ],
    ];
    for (const [x, z] of layout) {
      this.controller.addWheel({ x, y: CAR.connY, z }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, CAR.rest, CAR.radius);
    }
    for (let i = 0; i < 4; i++) {
      this.controller.setWheelSuspensionStiffness(i, 30);
      this.controller.setWheelSuspensionCompression(i, 2.4);
      this.controller.setWheelSuspensionRelaxation(i, 3.0);
      this.controller.setWheelMaxSuspensionTravel(i, 0.25);
      this.controller.setWheelMaxSuspensionForce(i, 100000);
      this.controller.setWheelFrictionSlip(i, CAR.grip);
      this.controller.setWheelSideFrictionStiffness(i, 1.0);
    }
    this.lastGrip = 1;
    this.wheelSpin = 0;
    this.steerAngle = 0;
    this.state = this.readState();
  }

  reset({ x, z, heading }, speed = 0) {
    this.body.setTranslation({ x, y: CAR.restY + 0.05, z }, true);
    this.body.setRotation(headingQuat(heading), true);
    this.body.setLinvel({ x: Math.sin(heading) * speed, y: 0, z: Math.cos(heading) * speed }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.wheelSpin = 0;
    this.state = this.readState();
  }

  // input: { steer(-1..1, +right), throttle(0..1), brake(0..1), turbo(bool), gear("D"|"R") }
  update(dt, input, env = DEFAULT_ENV) {
    const body = this.body;
    const lv = body.linvel();
    const f = this.forward();
    const fs = lv.x * f.x + lv.z * f.z;
    const speed = Math.hypot(lv.x, lv.z);

    // --- engine ---
    let engine = 0;
    if (input.gear === "R") {
      engine = fs > -CAR.reverseMax ? -input.throttle * CAR.engine * 0.5 : 0;
    } else {
      const boost = input.turbo && input.throttle > 0.05 ? CAR.turbo : 1;
      engine = fs < env.speedCap ? input.throttle * CAR.engine * boost * env.powerMul : 0;
    }

    // --- brakes (front-biased) and steering (reduced while braking hard) ---
    const brake = input.brake * CAR.brake;
    const cut = 1 - 0.6 * input.brake * Math.min(1, Math.abs(fs) / 15);
    const angle = -input.steer * maxSteerAngle(Math.abs(fs)) * cut;
    this.steerAngle = angle;

    if (Math.abs(env.gripMul - this.lastGrip) > 0.001) {
      for (let i = 0; i < 4; i++) this.controller.setWheelFrictionSlip(i, CAR.grip * env.gripMul);
      this.lastGrip = env.gripMul;
    }
    for (let i = 0; i < 4; i++) {
      this.controller.setWheelEngineForce(i, engine);
      this.controller.setWheelBrake(i, i < 2 ? brake : brake * CAR.rearBrake);
    }
    this.controller.setWheelSteering(0, angle);
    this.controller.setWheelSteering(1, angle);

    // --- air drag, coasting and off-road slowing (applied as impulses) ---
    if (speed > 0.01) {
      let force = CAR.drag * env.dragMul * speed * speed + env.rollDecel * CAR.mass; // newtons
      if (input.throttle < 0.02 && input.brake < 0.02) force += 0.6 * CAR.mass; // engine braking
      const impulse = Math.min(force * dt, speed * CAR.mass); // never reverses the motion
      const k = impulse / speed;
      body.applyImpulse({ x: -lv.x * k, y: 0, z: -lv.z * k }, true);
    }

    this.controller.updateVehicle(dt);
    this.wheelSpin += (fs / CAR.radius) * dt;
  }

  forward() {
    const q = this.body.rotation();
    return { x: 2 * (q.x * q.z + q.w * q.y), y: 2 * (q.y * q.z - q.w * q.x), z: 1 - 2 * (q.x * q.x + q.y * q.y) };
  }

  readState() {
    const p = this.body.translation();
    const q = this.body.rotation();
    const lv = this.body.linvel();
    const f = this.forward();
    const fs = lv.x * f.x + lv.z * f.z;
    const lat = lv.x * f.z - lv.z * f.x;
    let contact = 0;
    for (let i = 0; i < 4; i++) if (this.controller.wheelIsInContact(i)) contact++;
    this.state = {
      pos: { x: p.x, y: p.y, z: p.z },
      quat: { x: q.x, y: q.y, z: q.z, w: q.w },
      forward: { x: f.x, z: f.z },
      heading: Math.atan2(f.x, f.z),
      speed: fs, // signed, m/s (negative = reversing)
      kmh: Math.abs(fs) * 3.6,
      lateralSpeed: lat,
      yawRate: this.body.angvel().y,
      upY: 1 - 2 * (q.x * q.x + q.z * q.z),
      wheelsOnGround: contact,
    };
    return this.state;
  }

  // Visual position of wheel i relative to the body (for drawing)
  wheelLocal(i) {
    const layout = [
      [-CAR.wheelX, CAR.wheelZ],
      [CAR.wheelX, CAR.wheelZ],
      [-CAR.wheelX, -CAR.wheelZ],
      [CAR.wheelX, -CAR.wheelZ],
    ][i];
    let len = this.controller.wheelSuspensionLength(i);
    if (typeof len !== "number" || !isFinite(len)) len = CAR.rest;
    return { x: layout[0], y: CAR.connY - len, z: layout[1] };
  }
}

export function headingQuat(heading) {
  return { x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) };
}
