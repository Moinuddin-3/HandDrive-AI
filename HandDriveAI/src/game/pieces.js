import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Builds scenery out of simple shapes, then MERGES everything into 1-2 meshes.
// Fewer meshes = far fewer draw calls = a faster game.

const templates = {};
function template(kind) {
  if (templates[kind]) return templates[kind];
  let g;
  switch (kind) {
    case "box": g = new THREE.BoxGeometry(1, 1, 1); break;
    case "cyl": g = new THREE.CylinderGeometry(1, 1, 1, 8); break;
    case "cone": g = new THREE.ConeGeometry(1, 1, 8); break;
    case "pyr": g = new THREE.ConeGeometry(1, 1, 4); g.rotateY(Math.PI / 4); break;
    case "sphere": g = new THREE.SphereGeometry(1, 7, 5); break;
    case "ico": g = new THREE.IcosahedronGeometry(1, 0); break;
    case "oct": g = new THREE.OctahedronGeometry(1, 0); break;
    case "torus": g = new THREE.TorusGeometry(1, 0.08, 6, 20); break;
    case "disc": g = new THREE.CylinderGeometry(1, 1, 1, 16); break;
    default: throw new Error("unknown piece " + kind);
  }
  const flat = g.index ? g.toNonIndexed() : g;
  flat.deleteAttribute("uv");
  templates[kind] = flat;
  return flat;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _c = new THREE.Color();

export class PieceBuilder {
  constructor() {
    this.lit = [];
    this.unlit = [];
    this.count = 0;
  }

  // kind, colour (hex), centre [x,y,z], size [sx,sy,sz], options { rx, ry, rz, unlit }
  add(kind, color, x, y, z, sx, sy, sz, o = {}) {
    const g = template(kind).clone();
    _e.set(o.rx || 0, o.ry || 0, o.rz || 0, "YXZ");
    _q.setFromEuler(_e);
    _m.compose(new THREE.Vector3(x, y, z), _q, new THREE.Vector3(sx, sy, sz));
    g.applyMatrix4(_m);
    _c.set(color);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      col[i * 3] = _c.r;
      col[i * 3 + 1] = _c.g;
      col[i * 3 + 2] = _c.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    (o.unlit ? this.unlit : this.lit).push(g);
    this.count++;
    return this;
  }

  box(color, x, y, z, w, h, d, o) { return this.add("box", color, x, y, z, w, h, d, o); }
  cyl(color, x, y, z, r, h, o) { return this.add("cyl", color, x, y, z, r, h, r, o); }
  cone(color, x, y, z, r, h, o) { return this.add("cone", color, x, y, z, r, h, r, o); }
  pyr(color, x, y, z, r, h, o) { return this.add("pyr", color, x, y, z, r, h, r, o); }
  sphere(color, x, y, z, rx, ry = rx, rz = rx, o) { return this.add("sphere", color, x, y, z, rx, ry, rz, o); }
  ico(color, x, y, z, rx, ry = rx, rz = rx, o) { return this.add("ico", color, x, y, z, rx, ry, rz, o); }
  oct(color, x, y, z, rx, ry = rx, rz = rx, o) { return this.add("oct", color, x, y, z, rx, ry, rz, o); }
  torus(color, x, y, z, r, o) { return this.add("torus", color, x, y, z, r, r, r, o); }
  disc(color, x, y, z, r, h, o) { return this.add("disc", color, x, y, z, r, h, r, o); }

  // Merge all pieces into one or two meshes. Returns a THREE.Group.
  build(litMaterial, unlitMaterial) {
    const group = new THREE.Group();
    for (const [list, material] of [[this.lit, litMaterial], [this.unlit, unlitMaterial]]) {
      if (list.length === 0) continue;
      const merged = mergeGeometries(list, false);
      for (const g of list) g.dispose();
      merged.computeBoundingSphere();
      group.add(new THREE.Mesh(merged, material));
    }
    return group;
  }
}

export function disposeGroup(group) {
  group.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
  });
}

// Shared materials (colours come from the vertex colours)
export const litMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
export const unlitMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
