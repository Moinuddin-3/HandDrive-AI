const SIDE_COLORS = { left: "#00e5ff", right: "#ffb300" };

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Call AFTER drawHands (it does not clear the canvas).
// options = { mirror, calibration }
export function drawWheel(ctx, wheel, options) {
  const { width, height } = ctx.canvas;

  if (wheel.valid) drawWheelShape(ctx, wheel, options.mirror, width, height);
  drawSteerBar(ctx, wheel, width, height);
  if (options.calibration && options.calibration.running) drawCalibration(ctx, options.calibration, width);
}

function drawWheelShape(ctx, wheel, mirror, width, height) {
  const toPx = (p) => ({ x: (mirror ? 1 - p.x : p.x) * width, y: p.y * height });
  const leftPx = toPx(wheel.leftPos);
  const rightPx = toPx(wheel.rightPos);

  // Direction of the wheel bar, always pointing to the right of the screen
  let dx = rightPx.x - leftPx.x;
  let dy = rightPx.y - leftPx.y;
  if (dx < 0) {
    dx = -dx;
    dy = -dy;
  }
  const theta = Math.atan2(dy, dx);
  const cx = (leftPx.x + rightPx.x) / 2;
  const cy = (leftPx.y + rightPx.y) / 2;
  const r = Math.max(Math.hypot(rightPx.x - leftPx.x, rightPx.y - leftPx.y) / 2, 40);

  const point = (angle, radius) => ({ x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius });

  ctx.save();
  ctx.lineCap = "round";

  // Rim
  ctx.strokeStyle = "rgba(0, 229, 255, 0.75)";
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 12, 0, Math.PI * 2);
  ctx.stroke();

  // Spokes: right, left and bottom (like a real wheel)
  ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
  ctx.lineWidth = 9;
  for (const spokeAngle of [theta, theta + Math.PI, theta + Math.PI / 2]) {
    const end = point(spokeAngle, r - 6);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
  }

  // Red marker at the top of the wheel (12 o'clock)
  const m1 = point(theta - Math.PI / 2, r - 14);
  const m2 = point(theta - Math.PI / 2, r + 14);
  ctx.strokeStyle = "#ff5252";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(m1.x, m1.y);
  ctx.lineTo(m2.x, m2.y);
  ctx.stroke();

  // Hub
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(cx, cy, 15, 0, Math.PI * 2);
  ctx.fill();

  // Grip points where the hands hold the wheel
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#ffffff";
  for (const [p, color] of [
    [leftPx, SIDE_COLORS.left],
    [rightPx, SIDE_COLORS.right],
  ]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawSteerBar(ctx, wheel, width, height) {
  const barW = Math.min(440, width * 0.5);
  const barH = 18;
  const x0 = width / 2 - barW / 2;
  const y0 = height - 44;
  const percent = Math.round(wheel.steer * 100);

  // Background
  ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
  roundRect(ctx, x0 - 10, y0 - 40, barW + 20, barH + 54, 12);
  ctx.fill();

  // Text
  ctx.textAlign = "center";
  ctx.font = "bold 18px 'Segoe UI', sans-serif";
  if (wheel.valid || Math.abs(wheel.steer) > 0.01) {
    let label = `STEER ${percent > 0 ? "+" : ""}${percent}%`;
    if (percent > 0) label = label + "  →";
    if (percent < 0) label = "←  " + label;
    ctx.fillStyle = "#e8eefc";
    ctx.fillText(label, width / 2, y0 - 12);
  } else {
    ctx.fillStyle = "#ffb300";
    ctx.fillText(wheel.reason || "No wheel", width / 2, y0 - 12);
  }
  ctx.textAlign = "start";

  // Track
  ctx.fillStyle = "#26324d";
  roundRect(ctx, x0, y0, barW, barH, 9);
  ctx.fill();

  // Fill from the centre
  const half = barW / 2;
  const fillW = Math.abs(wheel.steer) * half;
  ctx.fillStyle = wheel.valid ? "#3ddc84" : "#8b97b3";
  if (wheel.steer >= 0) ctx.fillRect(x0 + half, y0, fillW, barH);
  else ctx.fillRect(x0 + half - fillW, y0, fillW, barH);

  // Centre tick
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x0 + half - 1.5, y0 - 4, 3, barH + 8);
}

function drawCalibration(ctx, cal, width) {
  const boxW = Math.min(760, width - 40);
  const x0 = width / 2 - boxW / 2;
  const y0 = 20;

  ctx.fillStyle = "rgba(0, 0, 0, 0.75)";
  roundRect(ctx, x0, y0, boxW, 116, 14);
  ctx.fill();

  ctx.textAlign = "center";
  ctx.fillStyle = "#00e5ff";
  ctx.font = "bold 26px 'Segoe UI', sans-serif";
  ctx.fillText(cal.title, width / 2, y0 + 40, boxW - 30);

  ctx.fillStyle = cal.phase === "hold" ? "#3ddc84" : "#ffb300";
  ctx.font = "bold 22px 'Segoe UI', sans-serif";
  ctx.fillText(cal.sub, width / 2, y0 + 76);
  ctx.textAlign = "start";

  // Progress bar
  const px = x0 + 24;
  const pw = boxW - 48;
  ctx.fillStyle = "#26324d";
  roundRect(ctx, px, y0 + 92, pw, 10, 5);
  ctx.fill();
  ctx.fillStyle = cal.phase === "hold" ? "#3ddc84" : "#ffb300";
  roundRect(ctx, px, y0 + 92, Math.max(pw * cal.progress, 1), 10, 5);
  ctx.fill();
}
