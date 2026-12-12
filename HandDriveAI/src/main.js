import { CONFIG } from "./config.js";
import { startCamera, stopCamera, listCameras, describeCameraError } from "./vision/camera.js";
import { createHandTracker } from "./vision/handTracker.js";
import { HandManager, emptyHandState } from "./vision/handManager.js";
import { drawHands, clearCanvas } from "./vision/handOverlay.js";
import { GestureRecognizer } from "./gestures/gestureRecognizer.js";
import { CustomGestures, CUSTOM_ACTIONS } from "./gestures/customGestures.js";
import { GestureCursor } from "./gestures/gestureCursor.js";
import { VirtualWheel } from "./steering/virtualWheel.js";
import { SteeringCalibration } from "./steering/steeringCalibration.js";
import { drawWheel } from "./steering/wheelOverlay.js";
import { DriveControls, KeyboardInput } from "./control/driveControls.js";
import { DrivingAssist, ASSIST_LEVELS } from "./control/assist.js";
import { DemoDriver } from "./control/demoDriver.js";
import { Game } from "./game/game.js";
import { THEMES } from "./game/environments.js";

const $ = (id) => document.getElementById(id);

// ---------- page elements ----------
const stage = $("stage");
const video = $("video");
const canvas = $("overlay");
const ctx = canvas.getContext("2d");
const placeholder = $("placeholder");
const startBtn = $("startBtn");
const stopBtn = $("stopBtn");
const cameraSelect = $("cameraSelect");
const el = {};
for (const id of ["mirrorToggle", "landmarkToggle", "wheelToggle", "smoothToggle", "rawToggle", "perfToggle", "perfNote", "statCamera", "statModel", "statLeft", "statRight",
  "statBoth", "statFps", "statMs", "hint", "wheelStatus", "wheelAngle", "wheelSteer", "calState", "calRange", "calBtn", "calResetBtn", "calBar", "calMessage",
  "gestLeft", "gestRight", "pinchLeft", "pinchRight", "gestureDebug", "errorBox", "worldSelect", "assistSelect", "trafficRange", "shadowToggle", "soundToggle",
  "kbToggle", "extraToggle", "teachHorn", "teachLights", "forgetCustom", "teachMsg", "teachBar", "customList", "recBtn", "stopRecBtn", "playBtn", "menuBtn",
  "respawnBtn", "gameFps"]) el[id] = $(id);
const gameBox = $("game");

// ---------- modules ----------
const manager = new HandManager(CONFIG.tracking, CONFIG.swapHandedness);
const recognizer = new GestureRecognizer(CONFIG.gestures);
const virtualWheel = new VirtualWheel(CONFIG.steering);
const calibration = new SteeringCalibration(CONFIG.steering);
virtualWheel.setProfile(calibration.getProfile());
const driveControls = new DriveControls();
const assist = new DrivingAssist();
const customGestures = new CustomGestures();
const cursor = new GestureCursor();
const keyboard = new KeyboardInput(window);
const demo = new DemoDriver();
let game = null;

// ---------- state ----------
let stream = null;
let tracker = null;
let running = false;
let lastVideoTime = -1;
let lastState = { ...emptyHandState(), wheel: null, gestures: { left: null, right: null } };
let frameCount = 0, lastFpsTime = performance.now(), avgMs = 0, lowFpsSeconds = 0;
let gameFrames = 0, gameFpsTime = performance.now();
let mirror = CONFIG.mirrorView, showDrawing = true, showWheel = true, showRaw = false;
let menuOpen = false;
let hoverEl = null;
let lastStartHtml = null;
let perfMode = false;
try { perfMode = localStorage.getItem("handdrive.perfMode") === "1"; } catch (e) { /* ignore */ }

const setStatus = (e, text, cls = "") => { e.textContent = text; e.className = cls; };
const showError = (m) => { el.errorBox.textContent = m; el.errorBox.classList.remove("hidden"); };
const hideError = () => el.errorBox.classList.add("hidden");
const applyMirror = () => stage.classList.toggle("mirrored", mirror);

// ---------- overlay canvas follows the size of the small camera picture ----------
function syncOverlaySize() {
  const w = Math.max(2, Math.round(stage.clientWidth)), h = Math.max(2, Math.round(stage.clientHeight));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
}
new ResizeObserver(syncOverlaySize).observe(stage);
stage.addEventListener("click", () => stage.classList.toggle("big"));

// ---------- camera start / stop ----------
async function start() {
  startBtn.disabled = true;
  hideError();
  if (game) game.audio.start();
  try {
    setStatus(el.statCamera, "Asking permission...", "warn");
    stream = await startCamera(video, perfMode ? CONFIG.camera.lowRes : CONFIG.camera, cameraSelect.value);
  } catch (err) {
    console.error(err);
    setStatus(el.statCamera, "Error", "bad");
    showError(describeCameraError(err));
    startBtn.disabled = false;
    return;
  }
  stream.getVideoTracks()[0].addEventListener("ended", () => { if (running) { showError("The camera was disconnected."); stop(); } });
  await fillCameraList();

  const aspect = video.videoWidth / video.videoHeight;
  stage.style.aspectRatio = `${video.videoWidth} / ${video.videoHeight}`;
  syncOverlaySize();
  recognizer.setAspect(aspect);
  virtualWheel.setAspect(aspect);
  placeholder.classList.add("hidden");
  setStatus(el.statCamera, `On (${video.videoWidth}x${video.videoHeight})`, "ok");

  if (!tracker) {
    try {
      setStatus(el.statModel, "Loading...", "warn");
      tracker = await createHandTracker(CONFIG.mediapipe);
    } catch (err) {
      console.error(err);
      setStatus(el.statModel, "Error", "bad");
      showError(err.message + " Check your internet connection, then run: npm run setup");
      stop();
      return;
    }
  }
  setStatus(el.statModel, `Ready (${tracker.delegate}, ${tracker.source})`, "ok");

  manager.reset(); recognizer.reset(); virtualWheel.reset(); driveControls.reset();
  lowFpsSeconds = 0;
  running = true;
  stopBtn.disabled = false;
  lastVideoTime = -1;
}

function stop() {
  running = false;
  stopCamera(stream, video);
  stream = null;
  manager.reset(); recognizer.reset(); virtualWheel.reset();
  if (calibration.running) calibration.cancel();
  clearCanvas(ctx);
  placeholder.classList.remove("hidden");
  setStatus(el.statCamera, "Off");
  setStatus(el.statFps, "0");
  setStatus(el.statMs, "-");
  el.perfNote.classList.add("hidden");
  lastState = { ...emptyHandState(), wheel: null, gestures: { left: null, right: null } };
  updatePanel(lastState);
  el.hint.textContent = "Press Start camera.";
  startBtn.disabled = false;
  stopBtn.disabled = true;
}

async function fillCameraList() {
  try {
    const cameras = await listCameras();
    const activeId = stream.getVideoTracks()[0].getSettings().deviceId;
    cameraSelect.replaceChildren();
    cameras.forEach((cam, i) => {
      const o = document.createElement("option");
      o.value = cam.deviceId;
      o.textContent = cam.label || `Camera ${i + 1}`;
      cameraSelect.appendChild(o);
    });
    if (activeId) cameraSelect.value = activeId;
  } catch (err) { console.warn("Could not list cameras", err); }
}

// ---------- vision step (runs when the camera gives a new picture) ----------
function visionStep(nowMs) {
  lastVideoTime = video.currentTime;
  const t0 = performance.now();
  const result = tracker.landmarker.detectForVideo(video, t0);
  const ms = performance.now() - t0;
  avgMs = avgMs === 0 ? ms : avgMs * 0.9 + ms * 0.1;

  const state = manager.update(result, nowMs);
  recognizer.update(state, nowMs);
  const wheel = virtualWheel.update(state, nowMs);
  calibration.update(wheel.angleDeg, wheel.valid, nowMs);
  virtualWheel.setProfile(calibration.getProfile());
  state.wheel = wheel;
  lastState = state;

  if (showDrawing) drawHands(ctx, state, { mirror, showRaw }); else clearCanvas(ctx);
  if (showWheel) drawWheel(ctx, wheel, { mirror, calibration: calibration.status });
  updatePanel(state);

  frameCount++;
  const now = performance.now();
  if (now - lastFpsTime >= 1000) {
    setStatus(el.statFps, String(frameCount), frameCount >= 20 ? "ok" : "warn");
    setStatus(el.statMs, `${avgMs.toFixed(1)} ms`);
    if (!perfMode && frameCount < CONFIG.performance.lowFpsThreshold) lowFpsSeconds++; else lowFpsSeconds = 0;
    el.perfNote.classList.toggle("hidden", lowFpsSeconds < CONFIG.performance.lowFpsSeconds);
    frameCount = 0;
    lastFpsTime = now;
  }
}

// ---------- panel ----------
function describeHand(e, hand) {
  if (!hand) setStatus(e, "Not seen", "muted");
  else if (hand.status === "holding") setStatus(e, `Holding (${(hand.lostMs / 1000).toFixed(1)}s)`, "warn");
  else setStatus(e, `Tracking ${Math.round(hand.score * 100)}%`, "ok");
}
function describeGesture(textEl, pinchEl, gesture) {
  if (!gesture) { setStatus(textEl, "-", "muted"); setStatus(pinchEl, "-", "muted"); return; }
  setStatus(textEl, gesture.text, "ok");
  setStatus(pinchEl, `${Math.round(gesture.pinchStrength * 100)}%`, gesture.isPinch ? "ok" : "muted");
}
function debugLine(label, g) {
  if (!g) return `${label}: -`;
  const d = g.debug, f = (n) => n.toFixed(2);
  return `${label}: index ${f(d.index)}  middle ${f(d.middle)}  ring ${f(d.ring)}  pinky ${f(d.pinky)}\n       thumb ${f(d.thumb)}  pinch ${f(d.pinch)}`;
}
function updateSteeringPanel(wheel) {
  if (!wheel) { setStatus(el.wheelStatus, "-", "muted"); setStatus(el.wheelAngle, "-", "muted"); setStatus(el.wheelSteer, "0%", "muted"); }
  else {
    if (wheel.valid) setStatus(el.wheelStatus, "Hands on wheel", "ok"); else setStatus(el.wheelStatus, wheel.reason || "No wheel", "warn");
    if (wheel.valid) setStatus(el.wheelAngle, `${wheel.relativeDeg.toFixed(0)}°`, ""); else setStatus(el.wheelAngle, "-", "muted");
    const p = Math.round(wheel.steer * 100);
    setStatus(el.wheelSteer, `${p > 0 ? "+" : ""}${p}%`, p === 0 ? "muted" : "ok");
  }
  const cal = calibration.status, profile = calibration.getProfile();
  setStatus(el.calState, cal.calibrated ? "Yes (saved)" : "No (defaults)", cal.calibrated ? "ok" : "warn");
  setStatus(el.calRange, `L ${profile.maxLeftDeg.toFixed(0)}° / R ${profile.maxRightDeg.toFixed(0)}°`, "");
  el.calBtn.textContent = cal.running ? "Cancel calibration" : "Calibrate steering";
  el.calBar.style.width = cal.running ? `${Math.round(cal.progress * 100)}%` : "0%";
  if (cal.message) el.calMessage.textContent = cal.message;
}
function updatePanel(state) {
  describeHand(el.statLeft, state.left);
  describeHand(el.statRight, state.right);
  setStatus(el.statBoth, state.bothTracking ? "Yes" : "No", state.bothTracking ? "ok" : "warn");
  const g = state.gestures || { left: null, right: null };
  describeGesture(el.gestLeft, el.pinchLeft, g.left);
  describeGesture(el.gestRight, el.pinchRight, g.right);
  el.gestureDebug.textContent = debugLine("Left ", g.left) + "\n" + debugLine("Right", g.right);
  updateSteeringPanel(state.wheel);
  if (!running) return;
  if (state.bothTracking) el.hint.textContent = "Both hands tracked. Steer like a wheel, fingers up = gas, left fist = brake.";
  else if (state.bothAvailable) el.hint.textContent = "A hand was lost for a moment. Holding its last position.";
  else if (state.left) el.hint.textContent = "Left hand tracked. Show your right hand too.";
  else if (state.right) el.hint.textContent = "Right hand tracked. Show your left hand too.";
  else el.hint.textContent = "No hands seen. Show both hands to the camera in good light.";
}

// ---------- menu ----------
function setMenu(open) {
  menuOpen = open;
  if (game) game.setPaused(open);
  if (!open && hoverEl) { hoverEl.classList.remove("hover"); hoverEl = null; }
}
function updateMenuCursor() {
  if (!game) return;
  cursor.update(menuOpen ? lastState : null, mirror);
  game.hud.setCursor(menuOpen ? cursor : { active: false, x: 0, y: 0, pinching: false });
  if (!menuOpen || !cursor.active) return;
  const rect = gameBox.getBoundingClientRect();
  const target = document.elementFromPoint(rect.left + cursor.x * rect.width, rect.top + cursor.y * rect.height);
  const btn = target && target.closest ? target.closest("[data-gesture]") : null;
  if (btn !== hoverEl) {
    if (hoverEl) hoverEl.classList.remove("hover");
    if (btn) btn.classList.add("hover");
    hoverEl = btn;
  }
  if (cursor.clicked && btn) btn.click();
}

// ---------- the main loop: camera -> controls -> assist -> game -> screen ----------
let lastFrame = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - lastFrame) / 1000, 0.1);
  lastFrame = now;
  if (!game) return;

  if (running && tracker && video.readyState >= 2 && video.currentTime !== lastVideoTime) visionStep(now);

  const kb = keyboard.read();
  const custom = customGestures.update({ left: lastState.left, right: lastState.right }, now);
  updateTeachPanel();

  const speed = game.world.state.speed;
  const controls = driveControls.update(dt, lastState, now, { speed, custom, keyboard: kb });
  for (const e of controls.events) game.hud.toast(e, 1600);
  if (controls.pause) { setMenu(!menuOpen); }

  const inputActive = running || kb.enabled;
  const s = game.world.state;
  const car = { pos: s.pos, heading: s.heading, speed: s.speed, kmh: s.kmh, roadIndex: game.world.player.roadIndex };
  let final = controls, env = {}, info;
  if (inputActive) {
    const res = assist.update(dt, controls, lastState, car, game.world.road, { keyboard: kb.enabled && !running });
    final = res.controls; env = res.env; info = res.info;
  } else {
    // nobody is driving yet: the car drives itself (demo) so the world looks alive
    final = demo.update(dt, game.world);
    info = { mode: "demo", confidence: 1, strength: 0, jitter: 0, level: ASSIST_LEVELS[assist.level].name };
  }
  if (menuOpen) final = { ...final, throttle: 0, brake: 1 };

  const startHtml = !inputActive
    ? `<div class="start-card"><h2>🏎️ HandDrive AI</h2><p>Click <b>Start camera</b> (right side), show both hands, and steer like a wheel.</p><p class="small">The car is driving itself for now. Try the worlds in the list on the right!</p><p class="small">No camera? Tick <b>Keyboard test mode</b>: arrows/WASD, Space = brake, Shift = turbo.</p></div>`
    : "";
  if (startHtml !== lastStartHtml) { game.hud.showStart(startHtml); lastStartHtml = startHtml; }

  game.update(dt, final, env, info);
  game.render();
  updateMenuCursor();

  gameFrames++;
  if (now - gameFpsTime > 1000) { el.gameFps.textContent = `${gameFrames} fps`; gameFrames = 0; gameFpsTime = now; }
}

// ---------- teaching custom gestures ----------
function updateTeachPanel() {
  const cg = customGestures;
  el.teachMsg.textContent = cg.message || "Teach the game your own gesture (a horn, for example).";
  el.teachBar.style.width = cg.teaching ? `${Math.round(cg.progress * 100)}%` : "0%";
  const have = Object.keys(CUSTOM_ACTIONS).filter((a) => cg.has(a)).map((a) => `${CUSTOM_ACTIONS[a]} (${cg.models[a].side} hand)`);
  el.customList.textContent = have.length ? "Learned: " + have.join(", ") : "Nothing learned yet.";
}
function teach(action) {
  if (!running) { customGestures.message = "Start the camera first."; return; }
  customGestures.startTeaching(action, performance.now());
}

// ---------- settings wiring ----------
function fillSelects() {
  for (const t of THEMES) {
    const o = document.createElement("option");
    o.value = t.id; o.textContent = `${t.emoji} ${t.name}`;
    el.worldSelect.appendChild(o);
  }
  ASSIST_LEVELS.forEach((l, i) => {
    const o = document.createElement("option");
    o.value = String(i); o.textContent = l.name;
    el.assistSelect.appendChild(o);
  });
  el.assistSelect.value = String(assist.level);
}

function applyPerf() {
  if (!game) return;
  game.setQuality({ shadows: perfMode ? false : el.shadowToggle.checked, pixelRatio: perfMode ? 1 : Math.min(window.devicePixelRatio || 1, 1.5) });
}

function wire() {
  startBtn.addEventListener("click", start);
  stopBtn.addEventListener("click", stop);
  el.calBtn.addEventListener("click", () => {
    if (calibration.running) calibration.cancel();
    else if (!running) el.calMessage.textContent = "Start the camera first, then press Calibrate.";
    else calibration.start(performance.now());
  });
  el.calResetBtn.addEventListener("click", () => { calibration.reset(); virtualWheel.setProfile(calibration.getProfile()); updateSteeringPanel(null); });

  el.mirrorToggle.checked = mirror;
  el.mirrorToggle.addEventListener("change", () => { mirror = el.mirrorToggle.checked; applyMirror(); });
  el.landmarkToggle.addEventListener("change", () => { showDrawing = el.landmarkToggle.checked; });
  el.wheelToggle.addEventListener("change", () => { showWheel = el.wheelToggle.checked; });
  el.smoothToggle.checked = CONFIG.tracking.smoothing.enabled;
  el.smoothToggle.addEventListener("change", () => manager.setSmoothing(el.smoothToggle.checked));
  el.rawToggle.addEventListener("change", () => { showRaw = el.rawToggle.checked; });
  el.perfToggle.checked = perfMode;
  el.perfToggle.addEventListener("change", async () => {
    perfMode = el.perfToggle.checked;
    try { localStorage.setItem("handdrive.perfMode", perfMode ? "1" : "0"); } catch (e) { /* ignore */ }
    applyPerf();
    if (running) { stop(); await start(); }
  });
  cameraSelect.addEventListener("change", async () => { if (running) { stop(); await start(); } });

  el.worldSelect.addEventListener("change", () => game && game.goToWorld(el.worldSelect.value));
  el.assistSelect.addEventListener("change", () => assist.setLevel(Number(el.assistSelect.value)));
  el.trafficRange.addEventListener("input", () => game && game.setTrafficDensity(Number(el.trafficRange.value)));
  el.shadowToggle.addEventListener("change", applyPerf);
  el.soundToggle.addEventListener("change", () => game && game.audio.setMuted(!el.soundToggle.checked));
  el.kbToggle.addEventListener("change", () => { keyboard.enabled = el.kbToggle.checked; if (keyboard.enabled && game) game.audio.start(); });
  el.extraToggle.addEventListener("change", () => { driveControls.cfg.extraGestures = el.extraToggle.checked; });
  el.teachHorn.addEventListener("click", () => teach("horn"));
  el.teachLights.addEventListener("click", () => teach("lights"));
  el.forgetCustom.addEventListener("click", () => { for (const a of Object.keys(CUSTOM_ACTIONS)) customGestures.forget(a); customGestures.message = "Forgot all taught gestures."; });
  el.recBtn.addEventListener("click", () => game && game.startRecording());
  el.stopRecBtn.addEventListener("click", () => game && game.stopRecording());
  el.playBtn.addEventListener("click", () => game && game.playGhost());
  el.menuBtn.addEventListener("click", () => setMenu(!menuOpen));
  el.respawnBtn.addEventListener("click", () => game && game.respawn());
  window.addEventListener("keydown", (e) => { if (e.code === "Escape" && !keyboard.enabled) setMenu(!menuOpen); });

  // safety: when you come back to the tab, forget old hand positions so the wheel never jumps
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && running) { manager.reset(); recognizer.reset(); virtualWheel.reset(); driveControls.reset(); lastVideoTime = -1; }
  });
  window.addEventListener("error", (e) => showError("Unexpected error: " + e.message));
  window.addEventListener("unhandledrejection", (e) => showError("Unexpected error: " + ((e.reason && e.reason.message) || e.reason)));
}

function findProblems() {
  const p = [];
  if (!window.isSecureContext) p.push("this page must be opened with https:// (or localhost) for the camera to work");
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) p.push("this browser has no camera access (use the latest Chrome or Edge)");
  if (typeof WebAssembly !== "object") p.push("this browser does not support WebAssembly");
  return p;
}

// ---------- start everything ----------
async function boot() {
  applyMirror();
  window.addEventListener("pointerdown", () => game && game.audio.start(), { once: true });
  fillSelects();
  wire();
  updateSteeringPanel(null);
  const problems = findProblems();
  if (problems.length) { showError("Cannot start the camera: " + problems.join("; ") + "."); startBtn.disabled = true; }

  gameBox.innerHTML = '<div class="loading">Loading the 3D world and physics...</div>';
  try {
    game = new Game(gameBox, {
      onAssist: (i) => { assist.setLevel(i); el.assistSelect.value = String(i); },
      onMenuClose: () => setMenu(false),
      getAssistLevel: () => assist.level,
      createRenderer: window.__handdriveTestRenderer, // undefined in the real app
    });
    gameBox.querySelector(".loading")?.remove();
    await game.init("neo_city");
    el.worldSelect.value = game.world.theme.id;
    applyPerf();
    game.setTrafficDensity(Number(el.trafficRange.value));
    window.__game = game; // handy for experiments in the browser console
  } catch (err) {
    console.error(err);
    gameBox.innerHTML = `<div class="loading bad">Could not start the 3D game: ${err.message}<br>Try the latest Chrome or Edge, and make sure hardware acceleration is on.</div>`;
    showError("3D game failed: " + err.message);
    return;
  }
  requestAnimationFrame(frame);
}
boot();
