// Lets your RIGHT hand work like a mouse in the menus:
// the index fingertip moves the cursor, and a pinch is a click.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class GestureCursor {
  constructor() {
    this.x = 0.5;
    this.y = 0.5;
    this.active = false;
    this.pinching = false;
    this.wasPinching = false;
    this.clicked = false;
  }

  // state.right = right hand, mirror = is the camera shown as a mirror?
  update(state, mirror = true) {
    const hand = state && state.right;
    this.clicked = false;
    if (!hand || !hand.landmarks) {
      this.active = false;
      this.pinching = false;
      this.wasPinching = false;
      return this;
    }
    const tip = hand.landmarks[8];
    // use the middle part of the camera picture for the whole screen
    let nx = (tip.x - 0.15) / 0.7;
    const ny = (tip.y - 0.1) / 0.65;
    if (mirror) nx = 1 - nx;
    this.x += (clamp(nx, 0, 1) - this.x) * 0.35;
    this.y += (clamp(ny, 0, 1) - this.y) * 0.35;
    this.active = true;
    const pinch = !!(hand.gesture && hand.gesture.isPinch);
    this.pinching = pinch;
    this.clicked = pinch && !this.wasPinching;
    this.wasPinching = pinch;
    return this;
  }
}
