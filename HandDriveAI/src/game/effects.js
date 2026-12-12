import * as THREE from "three";

// ---------- gradient sky dome (follows the camera) ----------
export class Sky {
  constructor() {
    this.material = new THREE.ShaderMaterial({
      uniforms: { topColor: { value: new THREE.Color(0x3a8fd8) }, horizonColor: { value: new THREE.Color(0xbfe6ff) } },
      vertexShader: [
        "varying vec3 vDir;",
        "void main() {",
        "  vDir = normalize(position);",
        "  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);",
        "}",
      ].join("\n"),
      fragmentShader: [
        "uniform vec3 topColor;",
        "uniform vec3 horizonColor;",
        "varying vec3 vDir;",
        "void main() {",
        "  float t = smoothstep(-0.05, 0.7, vDir.y);",
        "  gl_FragColor = vec4(mix(horizonColor, topColor, t), 1.0);",
        "  #include <colorspace_fragment>",
        "}",
      ].join("\n"),
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 14), this.material);
    this.mesh.renderOrder = -10;
    this.mesh.frustumCulled = false;
  }
  setColors(top, horizon) {
    this.material.uniforms.topColor.value.copy(top);
    this.material.uniforms.horizonColor.value.copy(horizon);
  }
  follow(pos) {
    this.mesh.position.copy(pos);
  }
}

// ---------- stars ----------
export class Stars {
  constructor(count = 1400) {
    const pos = new Float32Array(count * 3);
    let seed = 12345;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < count; i++) {
      const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      pos.set([Math.cos(a) * s * 850, Math.abs(u) * 850 * 0.95 + 20, Math.sin(a) * s * 850], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.material = new THREE.PointsMaterial({ color: 0xffffff, size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
    this.points = new THREE.Points(g, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = -9;
  }
  setOpacity(o) {
    this.material.opacity = o;
    this.points.visible = o > 0.01;
  }
  follow(pos) {
    this.points.position.copy(pos);
  }
}

// ---------- falling / rising particles around the camera ----------
const MODES = {
  snow: { n: 900, size: 0.28, color: 0xffffff, opacity: 0.9, vy: -2.6, sway: 0.8, blend: false },
  rain: { n: 1200, size: 0.1, color: 0xaecdf0, opacity: 0.55, vy: -28, sway: 0.05, blend: false },
  bubbles: { n: 500, size: 0.4, color: 0xcff6ff, opacity: 0.5, vy: 1.3, sway: 0.5, blend: false },
  dust: { n: 500, size: 0.6, color: 0xd9b48a, opacity: 0.28, vy: 0.1, sway: 2.5, blend: false },
  embers: { n: 450, size: 0.32, color: 0xff7a1a, opacity: 0.9, vy: 3.0, sway: 1.2, blend: true },
};
const BOX = { x: 70, y: 36, z: 70 };

export class ParticleField {
  constructor() {
    this.mode = null;
    this.points = null;
    this.time = 0;
  }

  setMode(mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    if (this.points) {
      this.points.geometry.dispose();
      this.points.material.dispose();
      this.points.parent && this.points.parent.remove(this.points);
      this.points = null;
    }
    if (!mode) return;
    const m = MODES[mode];
    const pos = new Float32Array(m.n * 3);
    for (let i = 0; i < m.n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * BOX.x;
      pos[i * 3 + 1] = Math.random() * BOX.y;
      pos[i * 3 + 2] = (Math.random() - 0.5) * BOX.z;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: m.color, size: m.size, transparent: true, opacity: m.opacity, depthWrite: false,
      blending: m.blend ? THREE.AdditiveBlending : THREE.NormalBlending, sizeAttenuation: true,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.pending = true;
  }

  attach(scene) {
    this.scene = scene;
  }

  // Keep particles in a box that follows the camera; wrap around the edges.
  update(dt, camPos) {
    if (!this.points) return;
    if (this.pending && this.scene) {
      this.scene.add(this.points);
      this.pending = false;
    }
    this.time += dt;
    const m = MODES[this.mode];
    const a = this.points.geometry.attributes.position;
    const arr = a.array;
    const cx = camPos.x, cz = camPos.z;
    for (let i = 0; i < m.n; i++) {
      const k = i * 3;
      arr[k] += Math.sin(this.time * 0.7 + i) * m.sway * dt;
      arr[k + 1] += m.vy * dt;
      arr[k + 2] += Math.cos(this.time * 0.6 + i * 1.3) * m.sway * dt;
      // wrap relative to the camera
      let rx = arr[k] - cx, rz = arr[k + 2] - cz;
      if (rx > BOX.x / 2) rx -= BOX.x; else if (rx < -BOX.x / 2) rx += BOX.x;
      if (rz > BOX.z / 2) rz -= BOX.z; else if (rz < -BOX.z / 2) rz += BOX.z;
      arr[k] = cx + rx;
      arr[k + 2] = cz + rz;
      if (arr[k + 1] < camPos.y - 6) arr[k + 1] += BOX.y;
      else if (arr[k + 1] > camPos.y + BOX.y - 6) arr[k + 1] -= BOX.y;
    }
    a.needsUpdate = true;
  }

  dispose() {
    this.setMode(null);
  }
}

// ---------- far-away planets / Earth that stay in the same spot in the sky ----------
export class Backdrop {
  constructor() {
    this.group = new THREE.Group();
    this.group.frustumCulled = false;
  }
  setKind(kind) {
    for (const c of [...this.group.children]) {
      this.group.remove(c);
      c.geometry && c.geometry.dispose();
    }
    if (kind === "earth") {
      const sea = new THREE.Mesh(new THREE.SphereGeometry(110, 24, 16), new THREE.MeshBasicMaterial({ color: 0x2f6fbf, fog: false }));
      const land = new THREE.Mesh(new THREE.SphereGeometry(111, 8, 6), new THREE.MeshBasicMaterial({ color: 0x3f9a58, fog: false, wireframe: false }));
      land.scale.set(1, 0.55, 1); land.rotation.set(0.5, 1.0, 0.2);
      const cloud = new THREE.Mesh(new THREE.SphereGeometry(113, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, transparent: true, opacity: 0.25 }));
      this.group.add(sea, land, cloud);
      this.group.position.set(-500, 330, 700);
    }
    this.group.visible = !!kind;
  }
  follow(pos) {
    if (!this.group.visible) return;
    const o = this.group.userData.offset || (this.group.userData.offset = this.group.position.clone());
    this.group.position.set(pos.x + o.x, o.y, pos.z + o.z);
  }
}
