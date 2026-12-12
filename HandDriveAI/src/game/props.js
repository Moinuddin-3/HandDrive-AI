import * as THREE from "three";

// Scenery recipes. Every prop is built from simple shapes into a PieceBuilder (pb).
// r = seeded random function, (x, z) = position on the ground, c = { theme, h (road heading), side }

const _c = new THREE.Color();
export function jitter(hex, r, amount = 0.12) {
  _c.set(hex);
  _c.offsetHSL(0, 0, (r() - 0.5) * amount);
  return _c.getHex();
}
const pick = (list, r) => list[Math.floor(r() * list.length) % list.length];
const range = (r, a, b) => a + r() * (b - a);

// ---------- dinosaurs (also used as "traffic" in the prehistoric world) ----------
export function dinoModel(pb, kind, x, y, z, scale, rotY, color) {
  const s = scale;
  const rot = (lx, ly, lz) => {
    const cs = Math.cos(rotY), sn = Math.sin(rotY);
    return [x + (lx * cs + lz * sn) * s, y + ly * s, z + (-lx * sn + lz * cs) * s];
  };
  const add = (fn, ...a) => fn.apply(pb, a);
  const dark = jitter(color, () => 0.2, 0.3);
  if (kind === "bronto") {
    let p = rot(0, 3.8, 0); pb.sphere(color, p[0], p[1], p[2], 2.2 * s, 2.0 * s, 4.2 * s, { ry: rotY });
    for (const [lx, lz] of [[-1.3, 2.2], [1.3, 2.2], [-1.3, -2.2], [1.3, -2.2]]) {
      p = rot(lx, 1.5, lz); pb.cyl(dark, p[0], p[1], p[2], 0.55 * s, 3.0 * s);
    }
    p = rot(0, 6.4, 5.4); pb.cyl(color, p[0], p[1], p[2], 0.55 * s, 6.0 * s, { rx: -0.35, ry: rotY });
    p = rot(0, 9.0, 6.6); pb.sphere(color, p[0], p[1], p[2], 0.8 * s, 0.7 * s, 1.1 * s, { ry: rotY });
    p = rot(0, 3.4, -6.6); pb.cone(color, p[0], p[1], p[2], 0.9 * s, 6.0 * s, { rx: 1.45, ry: rotY });
  } else {
    // "rex": two strong legs, big head, small arms, long tail
    let p = rot(0, 3.4, 0); pb.sphere(color, p[0], p[1], p[2], 1.7 * s, 2.0 * s, 3.0 * s, { ry: rotY });
    for (const lx of [-0.9, 0.9]) { p = rot(lx, 1.5, 0.3); pb.cyl(dark, p[0], p[1], p[2], 0.6 * s, 3.0 * s); }
    p = rot(0, 5.4, 2.8); pb.box(color, p[0], p[1], p[2], 1.5 * s, 1.5 * s, 2.8 * s, { ry: rotY });
    p = rot(0, 4.5, 2.8); pb.box(dark, p[0], p[1], p[2], 1.3 * s, 0.4 * s, 2.5 * s, { ry: rotY });
    for (const lx of [-0.9, 0.9]) { p = rot(lx, 3.5, 1.9); pb.cyl(dark, p[0], p[1], p[2], 0.14 * s, 0.9 * s, { rx: 0.6, ry: rotY }); }
    p = rot(0, 3.5, -4.5); pb.cone(color, p[0], p[1], p[2], 1.1 * s, 5.5 * s, { rx: 1.4, ry: rotY });
  }
  void add;
}

// ---------- recipes ----------
export const PROPS = {
  // ----- cities -----
  tower: { range: [10, 55], fn(pb, r, x, z) {
    const w = range(r, 9, 17), d = range(r, 9, 17), h = range(r, 35, 120);
    pb.box(jitter(0x27324a, r, 0.15), x, h / 2, z, w, h, d);
    const band = pick([0x66e6ff, 0xff4fd8, 0x7dff9a, 0xffd34d], r);
    for (let y = 7; y < h - 2; y += 8) {
      pb.box(band, x, y, z + d / 2 + 0.06, w * 0.9, 1, 0.1, { unlit: true });
      pb.box(band, x, y, z - d / 2 - 0.06, w * 0.9, 1, 0.1, { unlit: true });
      pb.box(band, x + w / 2 + 0.06, y, z, 0.1, 1, d * 0.9, { unlit: true });
      pb.box(band, x - w / 2 - 0.06, y, z, 0.1, 1, d * 0.9, { unlit: true });
    }
    pb.box(band, x, h + 0.6, z, w * 0.6, 1.2, d * 0.6, { unlit: true });
    if (r() < 0.5) pb.cyl(0xb0b8c4, x, h + 6, z, 0.3, 12);
  } },
  pod: { range: [10, 50], fn(pb, r, x, z) {
    const rad = range(r, 4, 7), h = range(r, 25, 70);
    pb.cyl(jitter(0x34435f, r, 0.1), x, h / 2, z, rad, h);
    const col = pick([0x66e6ff, 0xff4fd8], r);
    for (let y = 5; y < h; y += 6) pb.disc(col, x, y, z, rad + 0.15, 0.5, { unlit: true });
    pb.sphere(0x9fb4d0, x, h + rad * 0.4, z, rad, rad * 0.7, rad);
  } },
  slab: { range: [8, 45], fn(pb, r, x, z) {
    const w = range(r, 14, 26), d = range(r, 10, 16), h = range(r, 10, 22);
    pb.box(jitter(0x3b4a66, r, 0.12), x, h / 2, z, w, h, d);
    pb.box(0x66e6ff, x, h * 0.55, z + d / 2 + 0.06, w * 0.92, h * 0.5, 0.1, { unlit: true });
    pb.box(0x66e6ff, x, h * 0.55, z - d / 2 - 0.06, w * 0.92, h * 0.5, 0.1, { unlit: true });
  } },
  indianBuilding: { range: [8, 40], fn(pb, r, x, z) {
    const pal = [0xf4a261, 0xe76f51, 0x2a9d8f, 0xe9c46a, 0xf28482, 0x84a59d, 0xffb703, 0x8ecae6, 0xd4a5d9];
    const w = range(r, 8, 13), d = range(r, 8, 12), floors = 2 + Math.floor(r() * 4), fh = 3.2, h = floors * fh;
    const col = pick(pal, r);
    pb.box(col, x, h / 2, z, w, h, d);
    for (let f = 0; f < floors; f++) {
      const y = f * fh + 1.9;
      for (let i = -1; i <= 1; i++) {
        pb.box(0x2b3a55, x + i * (w / 3.3), y, z + d / 2 + 0.05, 1.3, 1.4, 0.1);
        pb.box(0x2b3a55, x + i * (w / 3.3), y, z - d / 2 - 0.05, 1.3, 1.4, 0.1);
      }
      pb.box(jitter(col, r, 0.3), x, f * fh + 0.4, z + d / 2 + 0.5, w + 0.3, 0.3, 1.1);
    }
    pb.box(jitter(col, r, 0.2), x, h + 0.4, z, w + 0.4, 0.8, d + 0.4);
    if (r() < 0.6) pb.cyl(0x3d6f9e, x + w * 0.25, h + 1.8, z, 1.0, 2.2);
    if (r() < 0.35) pb.box(pick([0xff4d6d, 0x00b4d8, 0xffd60a], r), x, h * 0.65, z + d / 2 + 0.2, w * 0.7, 1.6, 0.2, { unlit: true });
  } },
  stall: { range: [2.5, 14], fn(pb, r, x, z) {
    const a = pick([0xff595e, 0xffca3a, 0x8ac926, 0x1982c4, 0x6a4c93], r);
    pb.box(0xd8c7a3, x, 1.3, z, 4, 2.6, 3);
    pb.box(a, x, 2.9, z + 1.7, 4.4, 0.25, 1.6, { rx: 0.3 });
    pb.box(0xffffff, x, 2.9, z + 1.9, 1.1, 0.26, 1.7, { rx: 0.3 });
  } },
  temple: { range: [14, 55], fn(pb, r, x, z) {
    const col = pick([0xfff1dc, 0xffd9a0, 0xf4c7a1], r);
    pb.box(col, x, 1.5, z, 9, 3, 9);
    pb.box(col, x, 4.5, z, 6.5, 3, 6.5);
    pb.box(col, x, 7.5, z, 4.5, 3, 4.5);
    pb.pyr(0xe08a3c, x, 11.2, z, 3.4, 4.4);
    pb.cyl(0xffc300, x, 14, z, 0.18, 1.6);
    pb.box(0xff7b00, x + 4.8, 5, z, 0.1, 1.4, 2, { unlit: true });
  } },
  hut: { range: [6, 55], fn(pb, r, x, z) {
    const wall = pick([0xc9a27a, 0xf2e2c4, 0xe6a5a1, 0xb7c9a0], r);
    pb.box(wall, x, 1.3, z, 4.2, 2.6, 4.2);
    pb.pyr(pick([0x8a6d3b, 0xa65e3a], r), x, 3.6, z, 3.7, 2.2, { ry: 0 });
    pb.box(0x4a3426, x, 1.0, z + 2.12, 1.0, 2.0, 0.1);
  } },
  haystack: { range: [6, 50], fn(pb, r, x, z) {
    pb.cyl(0xd9b44a, x, 1.2, z, 1.8, 2.4);
    pb.cone(0xd9b44a, x, 3.1, z, 1.9, 1.6);
  } },
  billboard: { range: [3, 20], fn(pb, r, x, z) {
    pb.cyl(0x555a66, x, 3.5, z, 0.2, 7);
    pb.box(pick([0xff4d6d, 0x00b4d8, 0xffd60a, 0x7dff9a], r), x, 8, z, 6, 3, 0.25, { unlit: true });
  } },
  lamp: { range: [1.5, 3], fn(pb, r, x, z, c) {
    const glow = c.theme.lampColor ?? 0xffe9a0;
    pb.cyl(0x5a606b, x, 4, z, 0.12, 8);
    pb.box(glow, x, 8.2, z, 0.9, 0.25, 0.9, { unlit: true });
  } },

  // ----- plants -----
  palm: { range: [6, 60], fn(pb, r, x, z) {
    const h = range(r, 7, 12), lean = range(r, -0.15, 0.15);
    pb.cyl(0x8b6a43, x, h / 2, z, 0.35, h, { rz: lean });
    const tx = x - Math.sin(lean) * h / 2, ty = h;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      pb.box(jitter(0x2f8f3a, r, 0.2), tx + Math.cos(a) * 1.6, ty - 0.2, z + Math.sin(a) * 1.6, 3.6, 0.1, 0.8, { ry: -a, rz: 0.4 });
    }
  } },
  tree: { range: [7, 70], fn(pb, r, x, z) {
    const h = range(r, 3, 6), top = range(r, 2.5, 4.2);
    pb.cyl(0x6b4a2b, x, h / 2, z, range(r, 0.35, 0.6), h);
    const leaf = jitter(pick([0x2f8f3a, 0x3da34d, 0x5aa83a], r), r, 0.15);
    pb.sphere(leaf, x, h + top * 0.5, z, top, top * 0.85, top);
    pb.sphere(jitter(leaf, r, 0.2), x + top * 0.6, h + top * 0.2, z + top * 0.2, top * 0.7);
  } },
  jungleTree: { range: [7, 60], fn(pb, r, x, z) {
    const h = range(r, 14, 24);
    pb.cyl(0x5a4129, x, h / 2, z, range(r, 0.7, 1.1), h);
    pb.sphere(jitter(0x2e7d32, r, 0.2), x, h + 1, z, 5.5, 2.2, 5.5);
    pb.sphere(jitter(0x388e3c, r, 0.2), x + 3, h - 1, z - 2, 4, 1.8, 4);
    pb.cyl(0x2e7d32, x + 1.5, h * 0.6, z + 0.9, 0.12, h * 0.6);
  } },
  pine: { range: [7, 70], fn(pb, r, x, z, c) {
    const h = range(r, 7, 14), snowy = c.theme.snowy;
    pb.cyl(0x5a3d26, x, 1.2, z, 0.4, 2.4);
    const green = jitter(0x2d6a4f, r, 0.15);
    for (let i = 0; i < 4; i++) {
      const ry = 2.2 + i * (h / 5), rad = (h / 3.2) * (1 - i * 0.2);
      pb.cone(green, x, ry + h / 8, z, rad, h / 3.4);
      if (snowy) pb.cone(0xf4f8fb, x, ry + h / 8 + h * 0.05, z, rad * 0.78, h / 3.8);
    }
  } },
  fern: { range: [6, 45], fn(pb, r, x, z) {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      pb.box(jitter(0x3f9b3a, r, 0.2), x + Math.cos(a) * 1.3, 1.1, z + Math.sin(a) * 1.3, 3, 0.08, 0.7, { ry: -a, rz: 0.7 });
    }
  } },
  log: { range: [5, 40], fn(pb, r, x, z) {
    pb.cyl(0x6b4a2b, x, 0.6, z, 0.6, range(r, 4, 8), { rx: Math.PI / 2, ry: r() * 3 });
  } },
  cactus: { range: [6, 60], fn(pb, r, x, z) {
    const h = range(r, 3, 5.5), g = jitter(0x3c8d40, r, 0.12);
    pb.cyl(g, x, h / 2, z, 0.38, h);
    if (r() < 0.8) { pb.cyl(g, x + 0.8, h * 0.55, z, 0.25, 1.6, { rz: Math.PI / 2 }); pb.cyl(g, x + 1.6, h * 0.75, z, 0.25, 1.6); }
    if (r() < 0.6) { pb.cyl(g, x - 0.8, h * 0.4, z, 0.25, 1.4, { rz: Math.PI / 2 }); pb.cyl(g, x - 1.5, h * 0.6, z, 0.25, 1.4); }
  } },

  // ----- rocks, hills, terrain -----
  rock: { range: [5, 70], fn(pb, r, x, z, c) {
    const s = range(r, 0.8, 3.2), col = jitter(c.theme.rockColor ?? 0x8a8d91, r, 0.2);
    pb.ico(col, x, s * 0.45, z, s * 1.2, s * 0.8, s, { ry: r() * 3 });
    if (r() < 0.5) pb.ico(jitter(col, r, 0.2), x + s, s * 0.3, z + s * 0.4, s * 0.6, s * 0.45, s * 0.55);
  } },
  mountain: { range: [110, 380], fn(pb, r, x, z, c) {
    const rad = range(r, 60, 140), h = range(r, 70, 190), col = jitter(c.theme.rockColor ?? 0x7d8590, r, 0.12);
    pb.cone(col, x, h / 2, z, rad, h);
    pb.cone(0xf5f8fb, x, h * 0.84, z, rad * 0.28, h * 0.32);
  } },
  dune: { range: [18, 130], fn(pb, r, x, z, c) {
    pb.sphere(jitter(c.theme.groundColor ?? 0xe0b872, r, 0.1), x, 0.3, z, range(r, 14, 32), range(r, 3, 7), range(r, 14, 30));
  } },
  pyramid: { range: [120, 300], fn(pb, r, x, z) {
    const s = range(r, 40, 80);
    pb.pyr(0xd9b26a, x, s / 2, z, s, s);
  } },
  snowdrift: { range: [6, 50], fn(pb, r, x, z) {
    pb.sphere(0xffffff, x, 0.2, z, range(r, 3, 7), range(r, 0.9, 1.8), range(r, 3, 6));
  } },
  snowman: { range: [8, 40], fn(pb, r, x, z) {
    pb.sphere(0xffffff, x, 1, z, 1.1); pb.sphere(0xffffff, x, 2.5, z, 0.85); pb.sphere(0xffffff, x, 3.6, z, 0.6);
    pb.cone(0xff7a1a, x, 3.6, z + 0.65, 0.12, 0.7, { rx: Math.PI / 2 });
    pb.box(0x222222, x - 0.2, 3.75, z + 0.52, 0.12, 0.12, 0.1); pb.box(0x222222, x + 0.2, 3.75, z + 0.52, 0.12, 0.12, 0.1);
  } },
  crater: { range: [8, 120], fn(pb, r, x, z, c) {
    const rad = range(r, 4, 16);
    pb.disc(jitter(c.theme.groundColor ?? 0x777777, r, 0.2), x, 0.04, z, rad, 0.06);
    pb.disc(jitter(c.theme.groundColor ?? 0x777777, r, 0.3), x, 0.06, z, rad * 0.65, 0.06);
  } },
  crystal: { range: [6, 60], fn(pb, r, x, z, c) {
    const col = c.theme.crystalColor ?? 0x9a7bff;
    const n = 3 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const h = range(r, 1.5, 5);
      pb.oct(col, x + range(r, -1.2, 1.2), h * 0.6, z + range(r, -1.2, 1.2), 0.5, h, 0.5, { rz: range(r, -0.3, 0.3), unlit: true });
    }
  } },
  antenna: { range: [8, 50], fn(pb, r, x, z) {
    pb.cyl(0xb8bcc4, x, 5, z, 0.2, 10);
    pb.cone(0xdfe3ea, x, 10.4, z, 1.4, 0.8, { rx: Math.PI });
    pb.box(0xff3b30, x, 10.9, z, 0.3, 0.3, 0.3, { unlit: true });
  } },

  // ----- volcano world -----
  lavaRock: { range: [5, 60], fn(pb, r, x, z) {
    const s = range(r, 1.2, 3.5);
    pb.ico(jitter(0x2b2220, r, 0.1), x, s * 0.5, z, s * 1.1, s * 0.9, s);
    for (let i = 0; i < 3; i++) pb.box(0xff6a00, x + range(r, -s, s) * 0.6, s * range(r, 0.3, 0.9), z + range(r, -s, s) * 0.6, 0.12, 0.5, 0.5, { unlit: true, ry: r() * 3 });
  } },
  lavaPool: { range: [8, 70], fn(pb, r, x, z) {
    pb.disc(0xff5a00, x, 0.08, z, range(r, 3, 9), 0.08, { unlit: true });
  } },
  volcano: { range: [140, 380], fn(pb, r, x, z) {
    const rad = range(r, 80, 130), h = range(r, 90, 150);
    pb.cone(0x2a211e, x, h / 2, z, rad, h);
    pb.cone(0xff6a00, x, h + 3, z, rad * 0.16, 8, { unlit: true });
  } },

  // ----- underwater world -----
  coral: { range: [5, 55], fn(pb, r, x, z) {
    const col = pick([0xff6f91, 0xff9671, 0xffc75f, 0xd65db1, 0x845ec2], r);
    pb.cyl(jitter(col, r, 0.2), x, 1, z, 0.4, 2);
    for (let i = 0; i < 4; i++) {
      pb.cyl(col, x + range(r, -0.8, 0.8), 2 + i * 0.4, z + range(r, -0.8, 0.8), 0.2, range(r, 1.5, 3), { rz: range(r, -0.7, 0.7), rx: range(r, -0.7, 0.7) });
    }
    pb.sphere(col, x, 0.5, z, 1.3, 0.6, 1.3);
  } },
  seaweed: { range: [4, 50], fn(pb, r, x, z) {
    for (let i = 0; i < 4; i++) pb.cyl(jitter(0x2e9d5b, r, 0.2), x + range(r, -0.8, 0.8), 2.6, z + range(r, -0.8, 0.8), 0.14, range(r, 4, 9), { rz: range(r, -0.15, 0.15) });
  } },
  dome: { range: [12, 55], fn(pb, r, x, z) {
    const rad = range(r, 6, 10);
    pb.cyl(0x3b6b86, x, 1, z, rad, 2);
    pb.sphere(0x8fd8f5, x, 2, z, rad, rad * 0.75, rad);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28; pb.box(0xffe9a0, x + Math.cos(a) * rad * 0.7, 2.6, z + Math.sin(a) * rad * 0.7, 0.6, 0.6, 0.6, { unlit: true }); }
  } },

  // ----- space + sky worlds -----
  ringGate: { range: [0, 0], onRoad: true, fn(pb, r, x, z, c) {
    const col = pick([0x00e5ff, 0xff4fd8, 0x7dff9a], r);
    pb.torus(col, x, 8, z, 11, { ry: c.h, unlit: true });
  } },
  asteroid: { range: [20, 160], fn(pb, r, x, z) {
    const s = range(r, 3, 14), y = range(r, -10, 40);
    pb.ico(jitter(0x6b6460, r, 0.2), x, y, z, s * 1.2, s * 0.8, s, { ry: r() * 3 });
  } },
  planet: { range: [260, 520], fn(pb, r, x, z) {
    const s = range(r, 60, 130), y = range(r, 60, 200);
    const col = pick([0xd9825b, 0x6fa8dc, 0xb39ddb, 0xe6c07b], r);
    pb.sphere(col, x, y, z, s, s, s, { unlit: true });
    if (r() < 0.5) pb.torus(0xe8d8b0, x, y, z, s * 1.6, { rx: 1.2, unlit: true });
  } },
  island: { range: [35, 120], fn(pb, r, x, z) {
    const rad = range(r, 14, 32), y = range(r, -25, 18);
    pb.cyl(0x5aa84a, x, y, z, rad, 3);
    pb.cone(0x7a5a3e, x, y - 3 - rad * 0.5, z, rad * 0.95, rad, { rx: Math.PI });
    for (let i = 0; i < 3; i++) {
      const a = r() * 6.28, d = r() * rad * 0.6;
      pb.cyl(0x6b4a2b, x + Math.cos(a) * d, y + 3, z + Math.sin(a) * d, 0.3, 3);
      pb.sphere(0x3da34d, x + Math.cos(a) * d, y + 5.2, z + Math.sin(a) * d, 2.2, 1.9, 2.2);
    }
  } },
  cloud: { range: [15, 170], fn(pb, r, x, z) {
    const y = range(r, -40, 45), n = 4 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) pb.sphere(0xffffff, x + range(r, -9, 9), y + range(r, -1.5, 1.5), z + range(r, -6, 6), range(r, 4, 8), range(r, 2.5, 4), range(r, 4, 7), { unlit: true });
  } },

  // ----- prehistoric -----
  bronto: { range: [20, 70], fn(pb, r, x, z) { dinoModel(pb, "bronto", x, 0, z, range(r, 1.1, 1.8), r() * 6.28, jitter(0x6f8f5a, r, 0.2)); } },
  rex: { range: [20, 70], fn(pb, r, x, z) { dinoModel(pb, "rex", x, 0, z, range(r, 1.0, 1.5), r() * 6.28, jitter(0x8a6a3a, r, 0.2)); } },
};

// Hazards you can crash into. kind -> visual + physics shape.
export const HAZARDS = {
  cone: { dynamic: true, mass: 4, shape: { t: "cyl", hh: 0.35, r: 0.3 }, visual(pb) {
    pb.cone(0xff7a1a, 0, 0.35, 0, 0.32, 0.7); pb.cyl(0xffffff, 0, 0.3, 0, 0.2, 0.18); pb.box(0x222222, 0, 0.02, 0, 0.7, 0.04, 0.7);
  } },
  barrier: { dynamic: false, shape: { t: "box", hx: 1.5, hy: 0.45, hz: 0.25 }, visual(pb) {
    pb.box(0xffffff, 0, 0.45, 0, 3, 0.9, 0.5); pb.box(0xe63946, -0.9, 0.45, 0.01, 0.6, 0.9, 0.52); pb.box(0xe63946, 0.3, 0.45, 0.01, 0.6, 0.9, 0.52);
  } },
  crate: { dynamic: true, mass: 90, shape: { t: "box", hx: 0.6, hy: 0.6, hz: 0.6 }, visual(pb) {
    pb.box(0xb98a52, 0, 0.6, 0, 1.2, 1.2, 1.2); pb.box(0x8a6238, 0, 0.6, 0, 1.25, 0.2, 1.25);
  } },
  barrel: { dynamic: true, mass: 40, shape: { t: "cyl", hh: 0.5, r: 0.45 }, visual(pb) {
    pb.cyl(0x2f6fb5, 0, 0.5, 0, 0.45, 1); pb.cyl(0xdddddd, 0, 0.5, 0, 0.47, 0.15);
  } },
  rock: { dynamic: false, shape: { t: "box", hx: 0.9, hy: 0.7, hz: 0.9 }, visual(pb) {
    pb.ico(0x7b7f86, 0, 0.7, 0, 1.2, 0.9, 1.1);
  } },
  ice: { dynamic: true, mass: 120, shape: { t: "box", hx: 0.7, hy: 0.5, hz: 0.7 }, visual(pb) {
    pb.box(0xbfe6ff, 0, 0.5, 0, 1.4, 1, 1.4, { ry: 0.4 });
  } },
  crystal: { dynamic: false, shape: { t: "box", hx: 0.7, hy: 0.9, hz: 0.7 }, visual(pb) {
    pb.oct(0xb28bff, 0, 1, 0, 0.7, 1.2, 0.7, { unlit: true });
  } },
  log: { dynamic: true, mass: 160, shape: { t: "box", hx: 1.4, hy: 0.4, hz: 0.4 }, visual(pb) {
    pb.cyl(0x6b4a2b, 0, 0.4, 0, 0.4, 2.8, { rz: Math.PI / 2 });
  } },
};
