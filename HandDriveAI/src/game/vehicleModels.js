import * as THREE from "three";
import { PieceBuilder, litMaterial, unlitMaterial } from "./pieces.js";
import { dinoModel, jitter } from "./props.js";

// Traffic vehicles. Each builder returns { group, size:{hx,hy,hz}, speed:[min,max] } (m/s).
// All face +Z with the origin on the ground at the centre of the vehicle.

const PALETTE = [0xe63946, 0x1d6fe0, 0xf4d35e, 0x2a9d8f, 0xf1f1f1, 0x222831, 0xff7f11, 0x8d5cf6, 0x9aa5b1, 0x2ecc71];
const pickColor = (r) => PALETTE[Math.floor(r() * PALETTE.length) % PALETTE.length];

function wheelsFor(pb, positions, radius = 0.36) {
  for (const [x, z] of positions) pb.cyl(0x15161a, x, radius, z, radius, 0.3, { rz: Math.PI / 2 });
}

const BUILDERS = {
  car(r) {
    const pb = new PieceBuilder();
    const c = pickColor(r);
    pb.box(c, 0, 0.62, 0, 1.8, 0.6, 4.0);
    pb.box(jitter(c, r, 0.1), 0, 1.1, -0.2, 1.55, 0.55, 2.1);
    pb.box(0x14202e, 0, 1.12, -0.2, 1.58, 0.35, 1.9);
    pb.box(0xff2a2a, -0.6, 0.7, -2.02, 0.45, 0.14, 0.06, { unlit: true });
    pb.box(0xff2a2a, 0.6, 0.7, -2.02, 0.45, 0.14, 0.06, { unlit: true });
    pb.box(0xfff3c4, -0.6, 0.66, 2.02, 0.4, 0.14, 0.06, { unlit: true });
    pb.box(0xfff3c4, 0.6, 0.66, 2.02, 0.4, 0.14, 0.06, { unlit: true });
    wheelsFor(pb, [[-0.85, 1.3], [0.85, 1.3], [-0.85, -1.3], [0.85, -1.3]]);
    return { pb, size: { hx: 0.9, hy: 0.65, hz: 2.0 }, speed: [14, 26], length: 4.2 };
  },
  truck(r) {
    const pb = new PieceBuilder();
    const c = pickColor(r);
    pb.box(c, 0, 1.4, 3.2, 2.3, 2.2, 2.2);
    pb.box(0x14202e, 0, 1.9, 4.28, 2.0, 0.8, 0.06);
    pb.box(pick3(r, [0xf1f1f1, 0xc9ced6, 0x6b7a8f]), 0, 1.9, -1.1, 2.4, 2.8, 6.8);
    pb.box(0xff2a2a, -0.8, 0.8, -4.52, 0.5, 0.2, 0.06, { unlit: true });
    pb.box(0xff2a2a, 0.8, 0.8, -4.52, 0.5, 0.2, 0.06, { unlit: true });
    wheelsFor(pb, [[-1.0, 3.6], [1.0, 3.6], [-1.0, -2.6], [1.0, -2.6], [-1.0, -3.8], [1.0, -3.8]], 0.5);
    return { pb, size: { hx: 1.2, hy: 1.7, hz: 4.5 }, speed: [10, 18], length: 9.4 };
  },
  bus(r) {
    const pb = new PieceBuilder();
    const c = pick3(r, [0xe63946, 0xffb703, 0x1d6fe0, 0x2a9d8f]);
    pb.box(c, 0, 1.75, 0, 2.5, 2.9, 10);
    pb.box(0x14202e, 0, 2.2, 0, 2.54, 0.9, 9.2, { unlit: false });
    pb.box(0xfff3c4, -0.8, 0.8, 5.02, 0.4, 0.2, 0.06, { unlit: true });
    pb.box(0xfff3c4, 0.8, 0.8, 5.02, 0.4, 0.2, 0.06, { unlit: true });
    wheelsFor(pb, [[-1.2, 3.4], [1.2, 3.4], [-1.2, -3.4], [1.2, -3.4]], 0.5);
    return { pb, size: { hx: 1.3, hy: 1.75, hz: 5.0 }, speed: [9, 15], length: 10.4 };
  },
  hover(r) {
    const pb = new PieceBuilder();
    const c = pick3(r, [0x6c7a96, 0xe8eefc, 0x2b3550, 0xff4fd8, 0x00b4d8]);
    const glow = pick3(r, [0x00e5ff, 0xff4fd8, 0x7dff9a]);
    pb.box(c, 0, 0.9, 0, 1.9, 0.4, 4.4);
    pb.sphere(0x1b2a3a, 0, 1.2, -0.2, 0.9, 0.45, 1.5);
    pb.disc(glow, 0, 0.55, 0, 1.15, 0.08, { unlit: true });
    pb.box(glow, 0, 0.95, -2.22, 1.6, 0.1, 0.06, { unlit: true });
    pb.box(0xffffff, 0, 0.95, 2.22, 1.2, 0.1, 0.06, { unlit: true });
    return { pb, size: { hx: 0.95, hy: 0.7, hz: 2.2 }, speed: [18, 32], length: 4.6 };
  },
  rickshaw(r) {
    const pb = new PieceBuilder();
    const c = pick3(r, [0xf4c20d, 0x2fa84f, 0xf4c20d]);
    pb.box(c, 0, 0.8, -0.2, 1.4, 1.0, 2.0);
    pb.box(0x1a1a1a, 0, 1.55, -0.3, 1.5, 0.12, 2.2);
    pb.box(c, 0, 0.85, 1.2, 0.7, 0.9, 0.9);
    pb.box(0xfff3c4, 0, 0.9, 1.67, 0.3, 0.2, 0.05, { unlit: true });
    pb.box(0xff2a2a, 0, 0.8, -1.22, 0.5, 0.15, 0.05, { unlit: true });
    wheelsFor(pb, [[0, 1.3], [-0.7, -0.9], [0.7, -0.9]], 0.3);
    return { pb, size: { hx: 0.8, hy: 0.85, hz: 1.7 }, speed: [8, 14], length: 3.4 };
  },
  rover(r) {
    const pb = new PieceBuilder();
    pb.box(0xdfe3ea, 0, 1.0, 0, 2.0, 0.7, 3.6);
    pb.box(0x2b3a55, 0, 1.6, -0.6, 1.8, 0.1, 1.8);
    pb.cyl(0xb8bcc4, 0.6, 2.0, 1.0, 0.06, 1.2);
    pb.box(0xffb703, 0, 1.4, 1.7, 0.6, 0.3, 0.3, { unlit: true });
    wheelsFor(pb, [[-1.15, 1.4], [1.15, 1.4], [-1.15, 0], [1.15, 0], [-1.15, -1.4], [1.15, -1.4]], 0.45);
    return { pb, size: { hx: 1.1, hy: 0.9, hz: 1.9 }, speed: [8, 14], length: 4.0 };
  },
  dino(r) {
    const pb = new PieceBuilder();
    const kind = r() < 0.6 ? "bronto" : "rex";
    dinoModel(pb, kind, 0, 0, 0, kind === "bronto" ? 0.65 : 0.85, 0, jitter(kind === "bronto" ? 0x6f8f5a : 0x8a6a3a, r, 0.25));
    return { pb, size: { hx: 1.3, hy: 1.6, hz: kind === "bronto" ? 3.2 : 2.4 }, speed: [3, 7], length: 7 };
  },
};
function pick3(r, list) { return list[Math.floor(r() * list.length) % list.length]; }

const cache = new Map();
export function buildVehicle(style, r) {
  const key = style + ":" + Math.floor(r() * 6); // a few variants per style, shared geometry
  let entry = cache.get(key);
  if (!entry) {
    const seeded = seedRandom(key);
    const built = (BUILDERS[style] || BUILDERS.car)(seeded);
    entry = { group: built.pb.build(litMaterial, unlitMaterial), size: built.size, speed: built.speed, length: built.length };
    cache.set(key, entry);
  }
  const group = entry.group.clone(); // shares geometry and materials
  return { group, size: entry.size, speed: entry.speed, length: entry.length };
}

function seedRandom(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const VEHICLE_STYLES = Object.keys(BUILDERS);
void THREE;
