// Driving challenges that are made on the fly and get harder or easier with your results.
// (Rule-based and adaptive. No online AI is used.)

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const TEMPLATES = [
  { id: "speed", make: (k) => { const kmh = Math.round((90 + 90 * k) / 10) * 10; return { text: `Reach ${kmh} km/h`, target: kmh, unit: "km/h", time: 60 }; } },
  { id: "clean", make: (k) => { const m = Math.round((500 + 1500 * k) / 50) * 50; return { text: `Drive ${m} m without crashing`, target: m, unit: "m", time: 120 }; } },
  { id: "overtake", make: (k) => { const n = 2 + Math.round(5 * k); return { text: `Overtake ${n} cars`, target: n, unit: "cars", time: 90 }; } },
  { id: "turbo", make: (k) => { const s = Math.round(3 + 7 * k); return { text: `Use turbo for ${s} seconds`, target: s, unit: "s", time: 75 }; } },
  { id: "lane", make: (k) => { const s = Math.round(12 + 30 * k); return { text: `Stay in your lane for ${s} seconds`, target: s, unit: "s", time: s + 25 }; } },
  { id: "smooth", make: (k) => { const m = Math.round((400 + 900 * k) / 50) * 50; return { text: `Drive ${m} m without braking hard`, target: m, unit: "m", time: 110 }; } },
];

export class ChallengeManager {
  constructor(storageKey = "handdrive.skill.v1", rnd = Math.random) {
    this.key = storageKey;
    this.rnd = rnd;
    this.skill = this.load(); // 0..1
    this.current = null;
    this.completed = 0;
    this.failed = 0;
    this.lastId = null;
  }
  load() {
    try { const v = parseFloat(localStorage.getItem(this.key)); return isFinite(v) ? clamp(v, 0, 1) : 0.3; } catch (e) { return 0.3; }
  }
  save() { try { localStorage.setItem(this.key, String(this.skill)); } catch (e) { /* ignore */ } }

  next() {
    const options = TEMPLATES.filter((t) => t.id !== this.lastId);
    const tpl = options[Math.floor(this.rnd() * options.length) % options.length];
    const spec = tpl.make(this.skill);
    this.lastId = tpl.id;
    this.current = { id: tpl.id, ...spec, progress: 0, timeLeft: spec.time, status: "active", baseline: null, level: Math.round(this.skill * 10) };
    return this.current;
  }

  // metrics: { dt, kmh, distance, crashes, overtakes, turboSeconds, lateral (m, from nearest lane centre), hardBrake (bool) }
  update(m) {
    let c = this.current;
    if (!c) c = this.next();
    if (c.status !== "active") return c;
    c.timeLeft -= m.dt;
    if (!c.baseline) c.baseline = { distance: m.distance, crashes: m.crashes, overtakes: m.overtakes, turbo: m.turboSeconds };
    const b = c.baseline;

    switch (c.id) {
      case "speed": c.progress = Math.max(c.progress, m.kmh); break;
      case "clean":
        if (m.crashes > b.crashes) { b.distance = m.distance; b.crashes = m.crashes; c.progress = 0; }
        else c.progress = m.distance - b.distance;
        break;
      case "overtake": c.progress = m.overtakes - b.overtakes; break;
      case "turbo": c.progress = m.turboSeconds - b.turbo; break;
      case "lane":
        if (Math.abs(m.lateral) < 1.6 && m.kmh > 20) c.progress += m.dt; else c.progress = Math.max(0, c.progress - m.dt * 2);
        break;
      case "smooth":
        if (m.hardBrake) { b.distance = m.distance; c.progress = 0; } else c.progress = m.distance - b.distance;
        break;
    }
    if (c.progress >= c.target) {
      c.status = "done";
      this.completed++;
      this.skill = clamp(this.skill + 0.08, 0, 1);
      this.save();
    } else if (c.timeLeft <= 0) {
      c.status = "failed";
      this.failed++;
      this.skill = clamp(this.skill - 0.05, 0, 1);
      this.save();
    }
    return c;
  }
}
