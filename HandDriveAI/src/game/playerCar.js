import * as THREE from "three";
import { CAR } from "./vehicle.js";

const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);

// The player's car. Forward is +Z. The origin is the physics body centre.
export function createPlayerCar() {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xe63946, metalness: 0.15, roughness: 0.45 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x14202e, metalness: 0.3, roughness: 0.2 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.8 });

  const body = box(1.8, 0.55, 4.0, bodyMat);
  body.position.set(0, -0.02, 0);
  const hood = box(1.7, 0.18, 1.3, bodyMat);
  hood.position.set(0, 0.25, 1.25);
  const cabin = box(1.5, 0.5, 1.9, glassMat);
  cabin.position.set(0, 0.52, -0.25);
  const roof = box(1.45, 0.1, 1.5, bodyMat);
  roof.position.set(0, 0.8, -0.25);
  const spoiler = box(1.5, 0.08, 0.35, darkMat);
  spoiler.position.set(0, 0.55, -1.9);
  const bumperF = box(1.85, 0.2, 0.2, darkMat);
  bumperF.position.set(0, -0.2, 2.0);
  const bumperR = box(1.85, 0.2, 0.2, darkMat);
  bumperR.position.set(0, -0.2, -2.0);
  for (const m of [body, hood, cabin, roof, spoiler, bumperF, bumperR]) {
    m.castShadow = true;
    group.add(m);
  }

  // lights
  const headMat = new THREE.MeshBasicMaterial({ color: 0x6b6b5a });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0x5a1010 });
  const blinkL = new THREE.MeshBasicMaterial({ color: 0x4a3a10 });
  const blinkR = new THREE.MeshBasicMaterial({ color: 0x4a3a10 });
  for (const sx of [-0.6, 0.6]) {
    const h = box(0.4, 0.14, 0.08, headMat); h.position.set(sx, 0.05, 2.04); group.add(h);
    const t = box(0.45, 0.14, 0.08, tailMat); t.position.set(sx, 0.12, -2.04); group.add(t);
  }
  for (const [sx, mat] of [[-0.82, blinkL], [0.82, blinkR]]) {
    const f = box(0.2, 0.12, 0.1, mat); f.position.set(sx, 0.0, 2.04); group.add(f);
    const b = box(0.2, 0.12, 0.1, mat); b.position.set(sx, 0.0, -2.04); group.add(b);
  }
  // NOTE: the car faces +Z, so its RIGHT side is the -X side.
  const indicatorLeftMat = blinkR; // +X side is the car's LEFT
  const indicatorRightMat = blinkL; // -X side is the car's RIGHT

  // headlight beams
  const spots = [];
  for (const sx of [-0.6, 0.6]) {
    const s = new THREE.SpotLight(0xfff2d0, 0, 90, 0.6, 0.6, 2);
    s.position.set(sx, 0.1, 2.0);
    s.target.position.set(sx * 0.5, -0.4, 28);
    group.add(s, s.target);
    spots.push(s);
  }

  // wheels: steer pivot -> spin pivot -> tyre
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x1b1b1f, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xb9c0cc, metalness: 0.5, roughness: 0.4 });
  const wheels = [];
  for (let i = 0; i < 4; i++) {
    const steer = new THREE.Group();
    const spin = new THREE.Group();
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(CAR.radius, CAR.radius, 0.28, 14), tyreMat);
    tyre.rotation.z = Math.PI / 2;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(CAR.radius * 0.6, CAR.radius * 0.6, 0.3, 8), rimMat);
    rim.rotation.z = Math.PI / 2;
    tyre.castShadow = true;
    spin.add(tyre, rim);
    steer.add(spin);
    group.add(steer);
    wheels.push({ steer, spin });
  }

  // turbo flame
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa31a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.28, 2.0, 8), flameMat);
  flame.rotation.x = -Math.PI / 2;
  flame.position.set(0, 0.05, -3.0);
  flame.visible = false;
  group.add(flame);

  return {
    group,
    bodyMat,
    wheels,
    spots,
    flame,
    headMat,
    tailMat,
    indicatorLeftMat,
    indicatorRightMat,
  };
}

// Update lights and wheels from the car state
export function updatePlayerCar(car, vehicle, inputs, time) {
  // wheels
  for (let i = 0; i < 4; i++) {
    const w = vehicle.wheelLocal(i);
    const wheel = car.wheels[i];
    wheel.steer.position.set(w.x, w.y, w.z);
    wheel.steer.rotation.y = i < 2 ? vehicle.steerAngle : 0;
    wheel.spin.rotation.x = vehicle.wheelSpin;
  }
  // headlights
  const on = inputs.lights;
  car.headMat.color.set(on ? 0xfffbe0 : 0x6b6b5a);
  for (const s of car.spots) s.intensity = on ? 500 : 0;
  // brake lights
  car.tailMat.color.set(inputs.brake > 0.1 ? 0xff2020 : on ? 0xaa1818 : 0x5a1010);
  // indicators blink 2 times per second
  const blinkOn = Math.floor(time * 2.5) % 2 === 0;
  car.indicatorLeftMat.color.set(inputs.indicator === -1 && blinkOn ? 0xffb300 : 0x4a3a10);
  car.indicatorRightMat.color.set(inputs.indicator === 1 && blinkOn ? 0xffb300 : 0x4a3a10);
  // turbo flame flickers
  car.flame.visible = !!inputs.turboActive;
  if (car.flame.visible) car.flame.scale.set(1, 0.8 + Math.random() * 0.5, 1);
}
