// Procedural, endless road. It is made as a list of points 2 m apart.
// Heading h: forward = (sin h, cos h). Positive curvature = turning LEFT.
// "right" of the road = (-cos h, sin h). Offsets d > 0 are to the right.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const ROAD = {
  halfWidth: 6.5,
  laneOffsets: [-3.6, 0, 3.6], // left, middle, right lane centres
  spacing: 2,
  chunkLength: 60,
};

export class Road {
  constructor(seed = 1) {
    this.seed = seed;
    this.rnd = mulberry32(seed);
    this.pts = [{ s: 0, x: 0, z: 0, h: 0 }];
    this.k = 0;
    this.kFrom = 0;
    this.kTo = 0;
    this.segStart = 0;
    this.segLen = 260; // the first stretch is straight
    this.first = true;
  }

  _newSegment(s) {
    this.kFrom = this.k;
    const straight = this.rnd() < 0.3;
    const sharp = this.rnd() < 0.15;
    const amp = sharp ? 1 / 130 : 1 / 260;
    this.kTo = straight ? 0 : (this.rnd() * 2 - 1) * amp;
    this.segStart = s;
    this.segLen = 150 + this.rnd() * 300;
  }

  ensure(sMax) {
    while (this.pts[this.pts.length - 1].s < sMax) this._step();
  }

  _step() {
    const p = this.pts[this.pts.length - 1];
    if (this.first) {
      if (p.s - this.segStart >= this.segLen) {
        this.first = false;
        this._newSegment(p.s);
      }
    } else if (p.s - this.segStart >= this.segLen) {
      this._newSegment(p.s);
    }
    const t = Math.min(1, (p.s - this.segStart) / Math.max(1, this.segLen * 0.4));
    const e = t * t * (3 - 2 * t);
    this.k = this.first ? 0 : this.kFrom + (this.kTo - this.kFrom) * e;
    const d = ROAD.spacing;
    const hMid = p.h + (this.k * d) / 2;
    this.pts.push({
      s: p.s + d,
      x: p.x + Math.sin(hMid) * d,
      z: p.z + Math.cos(hMid) * d,
      h: p.h + this.k * d,
    });
  }

  // Point on the centre line at distance s (+ optional sideways offset d, positive = right)
  sample(s, d = 0) {
    if (s < 0) s = 0;
    this.ensure(s + 4);
    const i = Math.min(Math.floor(s / ROAD.spacing), this.pts.length - 2);
    const a = this.pts[i];
    const b = this.pts[i + 1];
    const t = (s - a.s) / ROAD.spacing;
    const h = a.h + (b.h - a.h) * t;
    const rx = -Math.cos(h);
    const rz = Math.sin(h);
    return {
      s,
      x: a.x + (b.x - a.x) * t + rx * d,
      z: a.z + (b.z - a.z) * t + rz * d,
      h,
      fx: Math.sin(h),
      fz: Math.cos(h),
      rx,
      rz,
    };
  }

  // Where is a world position relative to the road? hint = last index (speeds up the search)
  project(x, z, hint = 0) {
    const n = this.pts.length;
    let lo = Math.max(0, hint - 40);
    let hi = Math.min(n - 1, hint + 40);
    let best = this._nearest(x, z, lo, hi);
    // if the best point is at the edge of the window, search everything
    if ((best.i === lo && lo > 0) || (best.i === hi && hi < n - 1)) best = this._nearest(x, z, 0, n - 1);
    const p = this.pts[best.i];
    const fx = Math.sin(p.h);
    const fz = Math.cos(p.h);
    const dx = x - p.x;
    const dz = z - p.z;
    return {
      i: best.i,
      s: p.s + dx * fx + dz * fz,
      lateral: dx * -Math.cos(p.h) + dz * Math.sin(p.h), // positive = right of the road centre
      h: p.h,
    };
  }

  _nearest(x, z, lo, hi) {
    let bi = lo;
    let bd = Infinity;
    for (let i = lo; i <= hi; i++) {
      const p = this.pts[i];
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < bd) {
        bd = d;
        bi = i;
      }
    }
    return { i: bi, d: bd };
  }
}

// Smallest angle difference a-b in (-pi, pi]
export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d <= -Math.PI) d += 2 * Math.PI;
  return d;
}
