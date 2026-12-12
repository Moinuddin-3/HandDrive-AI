import { THEMES } from "./environments.js";
import { ASSIST_LEVELS } from "../control/assist.js";

const $ = (root, sel) => root.querySelector(sel);

// All on-screen game displays (speed, bars, messages, challenge and the menu).
export class Hud {
  constructor(container, handlers) {
    this.h = handlers;
    this.root = document.createElement("div");
    this.root.className = "hud";
    this.root.innerHTML = `
      <div class="hud-top-left">
        <div class="hud-world" id="hudWorld">-</div>
        <div class="hud-sub" id="hudDistance">0.00 km</div>
      </div>
      <div class="hud-top-right" id="hudChallenge">
        <div class="ch-title">Challenge</div>
        <div class="ch-text" id="chText">-</div>
        <div class="ch-bar"><div id="chBar"></div></div>
        <div class="ch-time" id="chTime"></div>
      </div>
      <div class="hud-center">
        <div class="hud-toast" id="hudToast"></div>
        <div class="hud-big" id="hudBig"></div>
      </div>
      <div class="hud-bottom">
        <div class="hud-pedals">
          <div class="pedal"><span>BRAKE</span><div class="pbar"><div id="pBrake" class="pfill brake"></div></div></div>
          <div class="pedal"><span>THROTTLE</span><div class="pbar"><div id="pThrottle" class="pfill throttle"></div></div></div>
        </div>
        <div class="hud-speed">
          <div class="speed-num" id="hudSpeed">0</div>
          <div class="speed-unit">km/h</div>
          <div class="speed-gear" id="hudGear">D</div>
          <div class="turbo-wrap"><span>TURBO</span><div class="pbar wide"><div id="pTurbo" class="pfill turbo"></div></div></div>
        </div>
        <div class="hud-icons">
          <div class="steer-ico" id="hudWheel">◎</div>
          <div class="icons-row">
            <span id="icoLeft" class="ico">◀</span><span id="icoLights" class="ico">💡</span><span id="icoRight" class="ico">▶</span>
          </div>
          <div class="badge" id="hudAssist">Assist</div>
          <div class="badge" id="hudTrack">Tracking</div>
        </div>
      </div>
      <div class="hud-start" id="hudStart"></div>
      <div class="hud-fade" id="hudFade"></div>
      <div class="gcursor" id="gCursor"></div>
      <div class="menu hidden" id="menu">
        <div class="menu-box">
          <h2>Paused</h2>
          <p class="menu-help">Move your <b>right index finger</b> to point, <b>pinch</b> to click. Or use the mouse.</p>
          <div class="menu-row">
            <button data-gesture class="mbtn primary" id="mResume">▶ Resume</button>
            <button data-gesture class="mbtn" id="mRespawn">↺ Put car on road</button>
          </div>
          <h3>Hand controls</h3>
          <div class="cheat">
            <span>🛞 Both hands</span><span>steer</span>
            <span>🖐 Right fingers</span><span>gas (0 to 5)</span>
            <span>🤏 Right pinch</span><span>turbo</span>
            <span>✊ Left fist</span><span>brake</span>
            <span>🤏 Left pinch</span><span>lights</span>
            <span>☝ Left 1 / 2 fingers</span><span>indicators (hold)</span>
            <span>🤟 Left 3 fingers</span><span>reverse (hold, stopped)</span>
            <span>🤏🤏 Both pinch</span><span>this menu (hold)</span>
          </div>
          <h3>Assist level</h3>
          <div class="menu-row" id="mAssist"></div>
          <h3>Go to world</h3>
          <div class="world-grid" id="mWorlds"></div>
        </div>
      </div>`;
    container.appendChild(this.root);

    const worlds = $(this.root, "#mWorlds");
    for (const t of THEMES) {
      const b = document.createElement("button");
      b.className = "mbtn world";
      b.setAttribute("data-gesture", "");
      b.dataset.world = t.id;
      b.innerHTML = `<span class="we">${t.emoji}</span><span class="wn">${t.name}</span>`;
      b.title = t.blurb;
      b.addEventListener("click", () => this.h.onWorld(t.id));
      worlds.appendChild(b);
    }
    const assist = $(this.root, "#mAssist");
    ASSIST_LEVELS.forEach((l, i) => {
      const b = document.createElement("button");
      b.className = "mbtn";
      b.setAttribute("data-gesture", "");
      b.textContent = l.name;
      b.dataset.level = String(i);
      b.addEventListener("click", () => this.h.onAssist(i));
      assist.appendChild(b);
    });
    $(this.root, "#mResume").addEventListener("click", () => this.h.onResume());
    $(this.root, "#mRespawn").addEventListener("click", () => this.h.onRespawn());

    this.el = {};
    for (const id of ["hudWorld", "hudDistance", "hudSpeed", "hudGear", "pBrake", "pThrottle", "pTurbo", "hudWheel", "icoLeft", "icoLights", "icoRight", "hudAssist", "hudTrack",
      "hudToast", "hudBig", "chText", "chBar", "chTime", "hudChallenge", "hudStart", "hudFade", "gCursor", "menu"]) this.el[id] = $(this.root, "#" + id);
    this.last = {};
    this.toastTimer = 0;
  }

  // set text only when it changes (cheaper)
  text(id, value) {
    if (this.last[id] !== value) { this.el[id].textContent = value; this.last[id] = value; }
  }
  cls(id, name, on) {
    const key = id + ":" + name;
    if (this.last[key] !== on) { this.el[id].classList.toggle(name, on); this.last[key] = on; }
  }

  toast(message, ms = 2200) {
    this.el.hudToast.textContent = message;
    this.el.hudToast.classList.add("show");
    this.toastTimer = ms / 1000;
  }
  big(message) { this.el.hudBig.textContent = message || ""; }

  fade(color) {
    const f = this.el.hudFade;
    f.style.background = color;
    f.classList.remove("go");
    void f.offsetWidth;
    f.classList.add("go");
  }

  showStart(html) {
    this.el.hudStart.innerHTML = html || "";
    this.el.hudStart.style.display = html ? "flex" : "none";
  }

  setMenu(open, assistLevel, themeId) {
    this.el.menu.classList.toggle("hidden", !open);
    if (open) {
      this.root.querySelectorAll("#mAssist .mbtn").forEach((b) => b.classList.toggle("on", Number(b.dataset.level) === assistLevel));
      this.root.querySelectorAll("#mWorlds .mbtn").forEach((b) => b.classList.toggle("on", b.dataset.world === themeId));
    }
  }

  setCursor(c) {
    const e = this.el.gCursor;
    e.style.display = c.active ? "block" : "none";
    e.style.left = c.x * 100 + "%";
    e.style.top = c.y * 100 + "%";
    e.classList.toggle("pinch", c.pinching);
  }

  update(d, dt) {
    this.text("hudWorld", `${d.theme.emoji} ${d.theme.name}${d.weather !== "clear" ? " · " + d.weather : ""}${d.night ? " · night" : ""}`);
    this.text("hudDistance", (d.distance / 1000).toFixed(2) + " km");
    this.text("hudSpeed", String(Math.round(d.kmh)));
    this.text("hudGear", d.gear === "R" ? "R" : "D");
    this.cls("hudGear", "reverse", d.gear === "R");
    this.el.pBrake.style.width = Math.round(d.brake * 100) + "%";
    this.el.pThrottle.style.width = Math.round(d.throttle * 100) + "%";
    this.el.pTurbo.style.width = Math.round(d.turboMeter * 100) + "%";
    this.cls("pTurbo", "active", d.turbo);
    this.el.hudWheel.style.transform = `rotate(${(d.steer * 90).toFixed(0)}deg)`;
    const blink = Math.floor(d.time * 2.5) % 2 === 0;
    this.cls("icoLeft", "on", d.indicator === -1 && blink);
    this.cls("icoRight", "on", d.indicator === 1 && blink);
    this.cls("icoLights", "on", d.lights);

    const modeText = { normal: "Assist: " + d.assist.level, limp: "⚠ Limp mode (weak tracking)", "safe-stop": "⛔ Safe stop (no hands)", keyboard: "Keyboard test mode", demo: "Demo drive (autopilot)" }[d.assist.mode];
    this.text("hudAssist", modeText);
    this.cls("hudAssist", "warn", d.assist.mode === "limp" || d.assist.mode === "safe-stop");
    this.cls("hudAssist", "boost", d.assist.strength > 0.6 && d.assist.mode === "normal");
    this.text("hudTrack", d.assist.mode === "keyboard" ? "⌨ keyboard" : d.assist.mode === "demo" ? "👁 demo" : `✋ ${Math.round(d.assist.confidence * 100)}%`);
    this.cls("hudTrack", "bad", d.assist.confidence < 0.6 && d.assist.mode !== "keyboard" && d.assist.mode !== "demo");

    const c = d.challenge;
    if (c) {
      this.text("chText", c.status === "done" ? "✔ Done! " + c.text : c.status === "failed" ? "✖ Failed: " + c.text : c.text);
      this.el.chBar.style.width = Math.min(100, (c.progress / c.target) * 100) + "%";
      this.text("chTime", c.status === "active" ? `${Math.max(0, Math.ceil(c.timeLeft))} s` : "");
      this.cls("hudChallenge", "done", c.status === "done");
      this.cls("hudChallenge", "failed", c.status === "failed");
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.el.hudToast.classList.remove("show");
    }
  }
}
