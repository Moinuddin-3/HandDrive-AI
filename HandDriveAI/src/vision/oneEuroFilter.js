// One Euro filter: smooth when slow, responsive when fast.

function alphaFor(cutoffHz, dt) {
  const tau = 1 / (2 * Math.PI * cutoffHz);
  return 1 / (1 + tau / dt);
}

class LowPass {
  constructor() {
    this.value = null;
  }
  filter(x, alpha) {
    this.value = this.value === null ? x : alpha * x + (1 - alpha) * this.value;
    return this.value;
  }
  reset() {
    this.value = null;
  }
}

export class OneEuro {
  constructor(minCutoff, beta, dCutoff) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.xFilter = new LowPass();
    this.dxFilter = new LowPass();
    this.prev = null;
    this.lastT = null;
  }

  filter(value, tSec) {
    if (this.lastT === null) {
      this.lastT = tSec;
      this.prev = value;
      return this.xFilter.filter(value, 1);
    }
    const dt = Math.max(tSec - this.lastT, 0.001);
    this.lastT = tSec;

    const speed = (value - this.prev) / dt;
    this.prev = value;

    const smoothSpeed = this.dxFilter.filter(speed, alphaFor(this.dCutoff, dt));
    const cutoff = this.minCutoff + this.beta * Math.abs(smoothSpeed);
    return this.xFilter.filter(value, alphaFor(cutoff, dt));
  }

  reset() {
    this.xFilter.reset();
    this.dxFilter.reset();
    this.prev = null;
    this.lastT = null;
  }
}

// Smooths all 21 landmarks (x, y, z) of ONE hand.
export class LandmarkSmoother {
  constructor({ minCutoff, beta, dCutoff }) {
    this.filters = [];
    for (let i = 0; i < 21; i++) {
      this.filters.push({
        x: new OneEuro(minCutoff, beta, dCutoff),
        y: new OneEuro(minCutoff, beta, dCutoff),
        z: new OneEuro(minCutoff, beta, dCutoff),
      });
    }
  }

  smooth(landmarks, tSec) {
    return landmarks.map((p, i) => ({
      x: this.filters[i].x.filter(p.x, tSec),
      y: this.filters[i].y.filter(p.y, tSec),
      z: this.filters[i].z.filter(p.z, tSec),
    }));
  }

  reset() {
    for (const f of this.filters) {
      f.x.reset();
      f.y.reset();
      f.z.reset();
    }
  }
}
