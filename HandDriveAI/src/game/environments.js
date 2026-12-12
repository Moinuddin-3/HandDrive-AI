// Every world is just data. Add a new world by adding one more entry here.
//
// sky: { top:[day,night], horizon:[day,night] }   fog: { near, far }
// props: [[propName, weight], ...]   density = props per 60 m of road
// gravity: m/s^2 (Earth 9.81)   drag/grip: multipliers
// traffic.styles: [[vehicleStyle, weight], ...]

export const THEMES = [
  {
    id: "neo_city", name: "Neo City", emoji: "🌆", blurb: "Futuristic smart city with neon towers and hover traffic.",
    sky: { top: [0x3a8fd8, 0x05081c], horizon: [0xbfe6ff, 0x1a1f4a] }, fog: { near: 60, far: 520 },
    light: { sun: 0xfff1d6, sunIntensity: 2.6, hemi: 1.0, hemiSky: 0xbfdcff, hemiGround: 0x30384a },
    ground: 0x262c38, road: { color: 0x1c2028, line: 0xe8eefc, edge: 0x00e5ff, glow: 0x00e5ff },
    time: 0.85, cycle: true, gravity: 9.81, drag: 1, grip: 1,
    props: [["tower", 5], ["pod", 3], ["slab", 3], ["billboard", 1.5], ["lamp", 3]], density: 18, lampColor: 0x66e6ff,
    hazards: ["barrier", "cone"], hazardRate: 0.4, traffic: { density: 0.9, styles: [["hover", 4], ["car", 2], ["truck", 1]] },
    portal: 0x00e5ff,
  },
  {
    id: "indian_city", name: "Indian City", emoji: "🏙️", blurb: "Busy, colourful streets with rickshaws, shops and temples.",
    sky: { top: [0x6fb6f0, 0x0b1230], horizon: [0xf3dcc0, 0x2a2540] }, fog: { near: 50, far: 460 },
    light: { sun: 0xffe3b3, sunIntensity: 2.7, hemi: 1.1, hemiSky: 0xcfe6ff, hemiGround: 0x6d5a48 },
    ground: 0x7a6e60, road: { color: 0x3a3a3e, line: 0xffffff, edge: 0xffd23f },
    time: 0.45, cycle: true, weather: true, gravity: 9.81, drag: 1, grip: 1,
    props: [["indianBuilding", 6], ["stall", 3], ["tree", 2], ["temple", 0.7], ["billboard", 1], ["lamp", 3]], density: 20, lampColor: 0xffd27a,
    hazards: ["crate", "barrel", "cone"], hazardRate: 0.45, traffic: { density: 1.3, styles: [["rickshaw", 4], ["car", 3], ["bus", 1], ["truck", 1]] },
    portal: 0xff9f1c,
  },
  {
    id: "indian_village", name: "Indian Village", emoji: "🛖", blurb: "Quiet village road past huts, palms, fields and a small temple.",
    sky: { top: [0x78bdf2, 0x0a1230], horizon: [0xd9efff, 0x26304a] }, fog: { near: 60, far: 480 },
    light: { sun: 0xfff0c9, sunIntensity: 2.6, hemi: 1.1, hemiSky: 0xcfe9ff, hemiGround: 0x7a6a3a },
    ground: 0x93a653, road: { color: 0x58503f, line: 0xe8e0c8, edge: 0xcfc4a0 },
    time: 0.42, cycle: true, weather: true, gravity: 9.81, drag: 1, grip: 0.95,
    props: [["hut", 5], ["palm", 5], ["tree", 3], ["haystack", 2], ["temple", 0.4], ["rock", 0.5]], density: 15,
    hazards: ["crate", "barrel"], hazardRate: 0.3, traffic: { density: 0.5, styles: [["rickshaw", 3], ["car", 2], ["truck", 1]] },
    portal: 0x7bd88f,
  },
  {
    id: "mountains", name: "Mountain Pass", emoji: "🏔️", blurb: "High mountain road with pines, rocks and huge peaks.",
    sky: { top: [0x4f95dd, 0x070b1f], horizon: [0xcfe5ff, 0x1c2a44] }, fog: { near: 80, far: 650 },
    light: { sun: 0xfff6e0, sunIntensity: 2.8, hemi: 1.0, hemiSky: 0xbddcff, hemiGround: 0x4b5a3c },
    ground: 0x6c7d58, road: { color: 0x3e4247, line: 0xffffff, edge: 0xffffff },
    time: 0.5, cycle: true, weather: true, gravity: 9.81, drag: 1, grip: 1, rockColor: 0x7d8590,
    props: [["mountain", 1.4], ["pine", 5], ["rock", 2.5]], density: 14,
    hazards: ["rock", "cone"], hazardRate: 0.4, traffic: { density: 0.6, styles: [["car", 4], ["truck", 1]] },
    portal: 0xbcd7ff,
  },
  {
    id: "forest", name: "Deep Forest", emoji: "🌲", blurb: "Misty green forest with ferns, trees and fallen logs.",
    sky: { top: [0x7fc4a8, 0x06140f], horizon: [0xd4efdf, 0x16322a] }, fog: { near: 25, far: 330 },
    light: { sun: 0xfff2c8, sunIntensity: 2.2, hemi: 1.2, hemiSky: 0xd1f0dd, hemiGround: 0x2e4a2a },
    ground: 0x2f5d34, road: { color: 0x3b3a36, line: 0xe8e8d0, edge: 0xcfd6b8 },
    time: 0.5, cycle: true, weather: true, gravity: 9.81, drag: 1, grip: 0.97,
    props: [["tree", 6], ["pine", 3], ["fern", 3], ["rock", 1], ["log", 1]], density: 24,
    hazards: ["log", "rock"], hazardRate: 0.4, traffic: { density: 0.5, styles: [["car", 3], ["truck", 1]] },
    portal: 0x7bd88f,
  },
  {
    id: "underwater", name: "Underwater City", emoji: "🌊", blurb: "A glowing road on the sea floor with coral and domes.",
    sky: { top: [0x0b6e99, 0x04283d], horizon: [0x2fa8c9, 0x06415f] }, fog: { near: 4, far: 150 },
    light: { sun: 0xbfeaff, sunIntensity: 1.8, hemi: 1.4, hemiSky: 0x6fd0f0, hemiGround: 0x1c5a73 },
    ground: 0xc9b37a, road: { color: 0x2a3d4a, line: 0xcfeeff, edge: 0x7dffe6, glow: 0x7dffe6 },
    time: 0.5, cycle: false, gravity: 9.81, drag: 1.7, grip: 0.9, particles: "bubbles",
    props: [["coral", 5], ["seaweed", 5], ["dome", 2], ["rock", 1.5], ["crystal", 1]], density: 22, crystalColor: 0x7dffe6, rockColor: 0x6d8a96,
    hazards: ["rock", "barrel"], hazardRate: 0.35, traffic: { density: 0.6, styles: [["hover", 3], ["car", 1]] },
    portal: 0x7dffe6,
  },
  {
    id: "mars", name: "Mars", emoji: "🔴", blurb: "Red dusty planet. Low gravity: your car floats over bumps!",
    sky: { top: [0xb77a52, 0x1a0e0a], horizon: [0xe3b189, 0x3a2118] }, fog: { near: 50, far: 420 },
    light: { sun: 0xffd9b3, sunIntensity: 2.4, hemi: 0.9, hemiSky: 0xe6b894, hemiGround: 0x6a3320 },
    ground: 0xb5532f, road: { color: 0x4a3a35, line: 0xffe9d6, edge: 0xffb27a },
    time: 0.5, cycle: true, gravity: 4.5, drag: 1, grip: 0.95, particles: "dust",
    props: [["rock", 6], ["crater", 3], ["crystal", 0.8], ["mountain", 0.5]], density: 14, rockColor: 0x8a4a35, crystalColor: 0xffb27a,
    hazards: ["rock", "crystal"], hazardRate: 0.4, traffic: { density: 0.3, styles: [["rover", 4]] },
    portal: 0xff7a45,
  },
  {
    id: "moon", name: "The Moon", emoji: "🌙", blurb: "Grey craters, black sky and very low gravity.",
    sky: { top: [0x000004, 0x000004], horizon: [0x05060c, 0x05060c] }, fog: { near: 300, far: 1400 },
    light: { sun: 0xffffff, sunIntensity: 3.2, hemi: 0.35, hemiSky: 0x9fb0d0, hemiGround: 0x333333 },
    ground: 0x9a9a9a, road: { color: 0x4d4d52, line: 0xffffff, edge: 0xffffff },
    time: 0.5, cycle: false, gravity: 2.4, drag: 1, grip: 0.9, stars: true, backdrop: "earth",
    props: [["crater", 6], ["rock", 4], ["antenna", 0.5]], density: 12, rockColor: 0xa8a8a8,
    hazards: ["rock"], hazardRate: 0.4, traffic: { density: 0.25, styles: [["rover", 4]] },
    portal: 0xdfe6ff,
  },
  {
    id: "space_highway", name: "Space Highway", emoji: "🚀", blurb: "A glowing road floating among planets and asteroids.",
    sky: { top: [0x000008, 0x000008], horizon: [0x070a1c, 0x070a1c] }, fog: { near: 400, far: 1600 },
    light: { sun: 0xdfe8ff, sunIntensity: 2.6, hemi: 0.7, hemiSky: 0x8fa6ff, hemiGround: 0x2a2f55 },
    ground: 0x05060d, road: { color: 0x12162b, line: 0xe8eefc, edge: 0xff4fd8, glow: 0xff4fd8 },
    time: 0.5, cycle: false, gravity: 9.81, drag: 1, grip: 1, stars: true, noGround: true, walls: true,
    props: [["ringGate", 1.6], ["asteroid", 4], ["planet", 0.5]], density: 9,
    hazards: ["barrier", "crystal"], hazardRate: 0.35, traffic: { density: 0.6, styles: [["hover", 5]] },
    portal: 0xff4fd8,
  },
  {
    id: "sky_islands", name: "Sky Islands", emoji: "☁️", blurb: "A road in the clouds between floating islands.",
    sky: { top: [0x3f8fe0, 0x0a1030], horizon: [0xdff0ff, 0x28305a] }, fog: { near: 120, far: 800 },
    light: { sun: 0xfff3d6, sunIntensity: 2.9, hemi: 1.1, hemiSky: 0xcfe6ff, hemiGround: 0xa9c7e8 },
    ground: 0xdff0ff, road: { color: 0x4a5163, line: 0xffffff, edge: 0xffe27a, glow: 0xffe27a },
    time: 0.5, cycle: true, gravity: 9.81, drag: 1, grip: 1, noGround: true, walls: true,
    props: [["island", 3], ["cloud", 5]], density: 10,
    hazards: ["crate", "barrier"], hazardRate: 0.3, traffic: { density: 0.5, styles: [["car", 3], ["hover", 2]] },
    portal: 0xffe27a,
  },
  {
    id: "snow", name: "Snowfield", emoji: "❄️", blurb: "Icy road in falling snow. Less grip: drive gently!",
    sky: { top: [0x9fb9d2, 0x0b1224], horizon: [0xe3edf6, 0x2b3a52] }, fog: { near: 15, far: 280 },
    light: { sun: 0xf0f6ff, sunIntensity: 2.2, hemi: 1.3, hemiSky: 0xe8f1fb, hemiGround: 0xaebfd0 },
    ground: 0xf4f8fb, road: { color: 0x575d66, line: 0xffffff, edge: 0xbfe6ff },
    time: 0.5, cycle: true, gravity: 9.81, drag: 1, grip: 0.72, particles: "snow", snowy: true, rockColor: 0xaab4be,
    props: [["pine", 6], ["snowdrift", 3], ["rock", 1], ["snowman", 0.4]], density: 16,
    hazards: ["ice", "cone"], hazardRate: 0.4, traffic: { density: 0.5, styles: [["car", 3], ["truck", 1]] },
    portal: 0xbfe6ff,
  },
  {
    id: "desert", name: "Desert", emoji: "🏜️", blurb: "Long dunes, cacti and ancient pyramids in the heat.",
    sky: { top: [0x4f9be0, 0x0a0f24], horizon: [0xf7e2b0, 0x3a3048] }, fog: { near: 70, far: 520 },
    light: { sun: 0xffeab8, sunIntensity: 3.0, hemi: 1.0, hemiSky: 0xf5e6c4, hemiGround: 0xb98f4f },
    ground: 0xe0b872, groundColor: 0xe0b872, road: { color: 0x544a42, line: 0xfff1c8, edge: 0xffd27a },
    time: 0.5, cycle: true, gravity: 9.81, drag: 1, grip: 0.95, particles: "dust", rockColor: 0xb8895a,
    props: [["dune", 4], ["cactus", 4], ["rock", 2], ["pyramid", 0.25]], density: 12,
    hazards: ["rock", "barrel"], hazardRate: 0.35, traffic: { density: 0.4, styles: [["car", 3], ["truck", 2]] },
    portal: 0xffd27a,
  },
  {
    id: "volcano", name: "Volcano Land", emoji: "🌋", blurb: "Dark rock, glowing lava pools and drifting embers.",
    sky: { top: [0x3b1612, 0x120505], horizon: [0xc2552a, 0x4a1a0c] }, fog: { near: 25, far: 340 },
    light: { sun: 0xff9a5c, sunIntensity: 1.9, hemi: 0.9, hemiSky: 0xff9d6a, hemiGround: 0x2a1410 },
    ground: 0x1d1613, road: { color: 0x2c2523, line: 0xffd7a8, edge: 0xff6a00, glow: 0xff6a00 },
    time: 0.5, cycle: false, gravity: 9.81, drag: 1, grip: 0.95, particles: "embers",
    props: [["lavaRock", 5], ["lavaPool", 3], ["volcano", 0.6], ["crystal", 0.4]], density: 14, crystalColor: 0xff6a00,
    hazards: ["rock", "crystal"], hazardRate: 0.45, traffic: { density: 0.3, styles: [["car", 3]] },
    portal: 0xff6a00,
  },
  {
    id: "prehistoric", name: "Prehistoric World", emoji: "🦕", blurb: "Giant ferns, jungle trees and dinosaurs wandering the road.",
    sky: { top: [0x78c08a, 0x08140c], horizon: [0xdcf0c4, 0x1d3322] }, fog: { near: 30, far: 380 },
    light: { sun: 0xfff0c0, sunIntensity: 2.4, hemi: 1.2, hemiSky: 0xd6f0c8, hemiGround: 0x3a5a2e },
    ground: 0x4f7a3a, road: { color: 0x5a4a38, line: 0xe8dcc0, edge: 0xd7c8a0 },
    time: 0.45, cycle: true, weather: true, gravity: 9.81, drag: 1, grip: 0.95,
    props: [["fern", 6], ["jungleTree", 4], ["bronto", 0.9], ["rex", 0.6], ["rock", 1], ["volcano", 0.15]], density: 20,
    hazards: ["log", "rock"], hazardRate: 0.4, traffic: { density: 0.7, styles: [["dino", 5], ["car", 1]] },
    portal: 0x9be15d,
  },
];

export const THEME_BY_ID = Object.fromEntries(THEMES.map((t) => [t.id, t]));

// Portals lead around this circle of worlds
export function nextTheme(id) {
  const i = THEMES.findIndex((t) => t.id === id);
  return THEMES[(i + 1) % THEMES.length];
}
