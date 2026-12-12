// Runs the REAL index.html + main.js inside a simulated browser (jsdom) with a fake renderer.
// Needs jsdom (npm install --no-save jsdom). Skipped automatically if it is not installed.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

let JSDOM = null;
try { ({ JSDOM } = await import("jsdom")); } catch (e) { /* not installed */ }

test("whole app: boots, drives with the keyboard, menu, worlds, lights, ghost replay", { skip: !JSDOM && "jsdom not installed" }, async () => {
  const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8")
    .replace(/<script[^>]*src=[^>]*><\/script>/, "").replace(/<link rel="stylesheet"[^>]*>/, "");
  const dom = new JSDOM(html, { url: "http://localhost:5173/", pretendToBeVisual: true });
  const w = dom.window;
  const define = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  define("window", w); define("document", w.document); define("localStorage", w.localStorage);
  define("navigator", w.navigator); define("HTMLElement", w.HTMLElement);
  Object.defineProperty(w, "isSecureContext", { value: true });
  Object.defineProperty(w.navigator, "mediaDevices", { value: { getUserMedia: async () => { throw new Error("no camera in tests"); }, enumerateDevices: async () => [] } });
  class RO { observe() {} disconnect() {} }
  define("ResizeObserver", RO); w.ResizeObserver = RO;
  let frameCb = null;
  const raf = (f) => { frameCb = f; return 1; };
  define("requestAnimationFrame", raf); w.requestAnimationFrame = raf;
  w.document.elementFromPoint = () => null;
  w.HTMLCanvasElement.prototype.getContext = function () {
    return new Proxy({ canvas: this }, { get: (t, k) => (k in t ? t[k] : k === "measureText" ? () => ({ width: 10 }) : () => {}), set: () => true });
  };
  const canvases = [];
  w.__handdriveTestRenderer = () => {
    const c = w.document.createElement("canvas");
    canvases.push(c);
    return { domElement: c, shadowMap: { enabled: false, type: 0 }, setPixelRatio() {}, setSize() {}, render() { this.rendered = (this.rendered || 0) + 1; } };
  };

  await import("../src/main.js");
  const t0 = Date.now();
  while (!w.__game && Date.now() - t0 < 30000) await new Promise((r) => setTimeout(r, 50));
  const game = w.__game;
  assert.ok(game, "game started");
  assert.ok(frameCb, "main loop is running");

  let now = 1000;
  const run = (seconds) => { for (let i = 0; i < seconds * 60; i++) { now += 1000 / 60; frameCb(now); } };
  const $ = (id) => w.document.getElementById(id);
  const key = (code, type = "keydown") => w.dispatchEvent(new w.KeyboardEvent(type, { code, bubbles: true, cancelable: true }));

  // 1) before any input: the start card is shown and the car drives itself (demo)
  run(8);
  assert.ok($("hudStart").innerHTML.includes("Start camera"), "start card shown");
  assert.ok(game.world.player.s > 60, "demo autopilot moved the car: s=" + game.world.player.s.toFixed(0));
  assert.ok($("hudAssist").textContent.includes("Demo"), "demo badge: " + $("hudAssist").textContent);

  // 2) keyboard test mode: drive
  $("kbToggle").checked = true; $("kbToggle").dispatchEvent(new w.Event("change"));
  key("ArrowUp");
  run(6);
  assert.ok($("hudAssist").textContent.includes("Keyboard"), "keyboard badge: " + $("hudAssist").textContent);
  assert.ok(game.world.state.kmh > 25, "car accelerates: " + game.world.state.kmh.toFixed(0));
  assert.equal($("hudStart").style.display, "none", "start card hidden");
  assert.ok(Number($("hudSpeed").textContent) > 20, "HUD speed: " + $("hudSpeed").textContent);
  assert.ok(parseFloat($("pThrottle").style.width) > 90, "throttle bar");

  // 3) steering and turbo
  const before = game.world.state.heading;
  key("ShiftLeft"); key("ArrowRight"); run(1.5);
  assert.ok($("pTurbo").classList.contains("active") || game.world.state.kmh > 40, "turbo active");
  key("ArrowRight", "keyup"); key("ShiftLeft", "keyup");
  assert.notEqual(game.world.state.heading, before);

  // 4) lights toggle shows a toast
  key("KeyL"); run(0.2);
  assert.ok($("hudToast").textContent.includes("Headlights ON"), "toast: " + $("hudToast").textContent);

  // 5) brake
  key("ArrowUp", "keyup"); key("ArrowDown"); run(4);
  assert.ok(game.world.state.kmh < 5, "stopped: " + game.world.state.kmh.toFixed(1));
  key("ArrowDown", "keyup");

  // 6) menu with Escape (keyboard mode uses the 'pause' one-shot key), then pick a world
  key("Escape"); run(0.3);
  assert.ok(game.paused && !$("menu").classList.contains("hidden"), "menu is open");
  const moonBtn = w.document.querySelector('[data-world="moon"]');
  assert.ok(moonBtn);
  moonBtn.click(); run(0.5);
  assert.equal(game.world.theme.id, "moon");
  assert.ok(!game.paused, "menu closed after choosing a world");
  assert.ok(game.world.physics.gravity.y > -3, "moon gravity");
  assert.ok($("hudWorld").textContent.includes("Moon"));

  // 7) world select in the side panel
  $("worldSelect").value = "snow"; $("worldSelect").dispatchEvent(new w.Event("change")); run(0.5);
  assert.equal(game.world.theme.id, "snow");
  assert.ok(game.world.scenery.particles.mode === "snow");

  // 8) recording and ghost replay
  $("recBtn").click(); key("ArrowUp"); run(3); key("ArrowUp", "keyup");
  $("stopRecBtn").click();
  assert.ok(game.recorder.samples.length > 40, "recorded " + game.recorder.samples.length);
  $("playBtn").click(); run(1.5);
  assert.ok(game.ghost.group.visible, "ghost car is visible");

  // 9) challenge panel works, reset car works, nothing crashed, no error banner
  assert.ok($("chText").textContent.length > 3, "challenge: " + $("chText").textContent);
  $("respawnBtn").click(); run(0.5);
  assert.ok(game.world.state.upY > 0.9);
  assert.ok($("errorBox").classList.contains("hidden"), "no error banner: " + $("errorBox").textContent);

  // 10) performance mode switches quality
  $("perfToggle").checked = true; $("perfToggle").dispatchEvent(new w.Event("change")); run(0.2);
  assert.equal(game.quality.shadows, false);
  assert.ok(game.renderer.rendered > 100, "renderer was called every frame");
});
