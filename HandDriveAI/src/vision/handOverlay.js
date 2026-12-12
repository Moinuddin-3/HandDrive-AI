const SIDE_COLORS = { Left: "#00e5ff", Right: "#ffb300" };

const FINGERS = [
  { color: "#ff6b6b", ids: [0, 1, 2, 3, 4] }, // thumb
  { color: "#ffd93d", ids: [0, 5, 6, 7, 8] }, // index
  { color: "#6bcb77", ids: [0, 9, 10, 11, 12] }, // middle
  { color: "#4d96ff", ids: [0, 13, 14, 15, 16] }, // ring
  { color: "#c77dff", ids: [0, 17, 18, 19, 20] }, // pinky
];
const PALM = [0, 1, 5, 9, 13, 17];
const KNUCKLES = [5, 9, 13, 17];
const TIPS = [4, 8, 12, 16, 20];

export function clearCanvas(ctx) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
}

function clamp(v, min, max) {
  return Math.min(Math.max(v, min), max);
}

// state = result of HandManager.update() (+ gestures)
// options = { mirror: true/false, showRaw: true/false }
export function drawHands(ctx, state, options) {
  const { width, height } = ctx.canvas;
  ctx.clearRect(0, 0, width, height);

  for (const hand of state.hands) {
    const holding = hand.status === "holding";
    const sideColor = SIDE_COLORS[hand.side];
    const gesture = hand.gesture || null;

    const toPixels = (p) => ({
      x: (options.mirror ? 1 - p.x : p.x) * width,
      y: p.y * height,
    });
    const pts = hand.landmarks.map(toPixels);

    ctx.save();
    ctx.globalAlpha = holding ? 0.35 : 1;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.setLineDash(holding ? [8, 8] : []);

    // Palm fill
    ctx.beginPath();
    PALM.forEach((id, i) => (i === 0 ? ctx.moveTo(pts[id].x, pts[id].y) : ctx.lineTo(pts[id].x, pts[id].y)));
    ctx.closePath();
    ctx.fillStyle = sideColor + "33";
    ctx.fill();

    // Knuckle line across the palm
    ctx.strokeStyle = "#c8d0e0";
    ctx.lineWidth = 3;
    ctx.beginPath();
    KNUCKLES.forEach((id, i) => (i === 0 ? ctx.moveTo(pts[id].x, pts[id].y) : ctx.lineTo(pts[id].x, pts[id].y)));
    ctx.stroke();

    // Fingers, each with its own colour
    for (const finger of FINGERS) {
      ctx.strokeStyle = finger.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      finger.ids.forEach((id, i) => (i === 0 ? ctx.moveTo(pts[id].x, pts[id].y) : ctx.lineTo(pts[id].x, pts[id].y)));
      ctx.stroke();
    }

    // Joints
    ctx.setLineDash([]);
    ctx.fillStyle = "#ffffff";
    pts.forEach((p, id) => {
      if (TIPS.includes(id)) return;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
    });

    // Big fingertips
    FINGERS.forEach((finger) => {
      const tip = pts[finger.ids[4]];
      ctx.fillStyle = finger.color;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });

    // Pinch line between thumb tip and index tip
    if (gesture) {
      const a = pts[4];
      const b = pts[8];
      const pinching = gesture.isPinch;
      ctx.strokeStyle = pinching ? "#3ddc84" : "rgba(255, 255, 255, 0.4)";
      ctx.lineWidth = pinching ? 6 : 3;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      if (pinching) {
        ctx.fillStyle = "#3ddc84";
        ctx.beginPath();
        ctx.arc((a.x + b.x) / 2, (a.y + b.y) / 2, 10, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Wrist ring in the hand's colour
    ctx.strokeStyle = sideColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, 12, 0, Math.PI * 2);
    ctx.stroke();

    // Raw MediaPipe dots (red) for comparison
    if (options.showRaw && hand.raw) {
      ctx.fillStyle = "#ff2d2d";
      for (const rawPoint of hand.raw) {
        const p = toPixels(rawPoint);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Label with the gesture name
    let text;
    if (holding) text = `${hand.side} - holding`;
    else if (gesture) text = `${hand.side} - ${gesture.text}`;
    else text = hand.side;

    ctx.font = "bold 18px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    const labelX = clamp(pts[0].x, 90, width - 90);
    const labelY = clamp(pts[0].y + 40, 24, height - 14);
    const boxWidth = ctx.measureText(text).width + 16;
    ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
    ctx.fillRect(labelX - boxWidth / 2, labelY - 18, boxWidth, 26);
    ctx.fillStyle = sideColor;
    ctx.fillText(text, labelX, labelY);
    ctx.textAlign = "start";
  }
}
