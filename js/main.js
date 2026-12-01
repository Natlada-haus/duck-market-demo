import * as THREE from "three";

/* ตลาดริมบึง — first animated 3D playable
   Light on CPU: no shadows, low-seg meshes, pixel ratio cap. */

const ITEMS = {
  mango:   { id: "mango",   name: "มะม่วง",    price: 20, color: 0xF0C14A },
  banana:  { id: "banana",  name: "กล้วย",     price: 15, color: 0xF5D76E },
  greens:  { id: "greens",  name: "ผักบุ้ง",   price: 10, color: 0x5B8F4E },
  tomato:  { id: "tomato",  name: "มะเขือเทศ", price: 15, color: 0xD4543C },
  egg:     { id: "egg",     name: "ไข่",       price: 10, color: 0xF7F1DE },
  bun:     { id: "bun",     name: "ขนมปัง",    price: 15, color: 0xE6C089 },
  coconut: { id: "coconut", name: "มะพร้าว",   price: 20, color: 0x8FBF6A },
};
const GUESTS = [
  { id: "mek", name: "น้องเมฆ", wants: ["mango", "greens"], pay: 50,
    arrive: "สวัสดีครับ! ขอมะม่วงลูกนึง กับผักบุ้งกำนึงนะครับ",
    payLine: "แบงก์ห้าสิบครับ ทอนด้วยนะ",
    leave: "ขอบคุณครับ! พรุ่งนี้มาใหม่นะ" },
  { id: "som", name: "คุณส้ม", wants: ["bun", "egg"], pay: 50,
    arrive: "มื้อเช้าวันนี้ ขอขนมปังกับไข่หน่อยค่ะ",
    payLine: "ห้าสิบนะคะ ไม่ต้องรีบเลย",
    leave: "หอมขนมปังทั้งทางเลยค่ะ ขอบคุณนะคะ" },
  { id: "pai", name: "พี่ไผ่", wants: ["banana", "tomato"], pay: 100,
    arrive: "ฝนตกพอดีเลย แวะซื้อกล้วยกับมะเขือเทศหน่อย",
    payLine: "มีแต่แบงก์ร้อย ขอโทษทีนะ",
    leave: "ร้านนี้อุ่นดีจัง เดี๋ยวมาอีก", rain: true },
  { id: "nam", name: "น้องน้ำ", wants: ["coconut", "banana"], pay: 50,
    arrive: "วันนี้มีมะพร้าวด้วยเหรอ ขอมะพร้าวกับกล้วยนะครับ",
    payLine: "ห้าสิบนะครับ ทอนด้วย",
    leave: "หอมจัง ขอบคุณครับ", unlock: "coconut" },
];
const DENOMS = [1, 5, 10, 20, 50, 100];
const KEY = "taladrimbung-demo";
const $ = (id) => document.getElementById(id);
const money = (n) =>
  `<span class="money" aria-label="${n} บาท"><span class="thb" aria-hidden="true"></span>${n}</span>`;

const save = {
  read() { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } },
  write(p) { localStorage.setItem(KEY, JSON.stringify({ ...save.read(), ...p })); },
};
const coconutOn = () => !!save.read().coconut;
const itemIds = () => coconutOn()
  ? ["mango","banana","greens","tomato","egg","bun","coconut"]
  : ["mango","banana","greens","tomato","egg","bun"];

/* ---------- sound ---------- */
const sfx = {
  ctx: null,
  ok() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!sfx.ctx) sfx.ctx = new AC();
      if (sfx.ctx.state === "suspended") sfx.ctx.resume();
      return sfx.ctx;
    } catch { return null; }
  },
  tone(freq, dur, type, vol, delay) {
    const ctx = sfx.ok();
    if (!ctx) return;
    const t = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.08, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  },
  bell() { sfx.tone(880, 0.35, "sine", 0.09, 0); sfx.tone(1320, 0.45, "sine", 0.05, 0.08); },
  thunk() { sfx.tone(220, 0.08, "triangle", 0.05, 0); },
  ding() { sfx.tone(988, 0.18, "sine", 0.07, 0); sfx.tone(1318, 0.28, "sine", 0.05, 0.06); },
};

/* ---------- state ---------- */
let state = null;

function newDayState(day) {
  const ids = itemIds();
  const shelf = {}, crate = {};
  ids.forEach((id) => { shelf[id] = 0; crate[id] = 2; });
  const guests = GUESTS.filter((g) => !g.unlock || coconutOn()).slice();
  for (let i = guests.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [guests[i], guests[j]] = [guests[j], guests[i]];
  }
  return {
    day, guests, customer: -1, served: 0, baht: 0, exactAll: true,
    shelf, crate, cratePick: null, handed: [], tutDone: false,
    step: "shutter", tillTotal: 0, tillPaid: 0, tillNeed: 0, tillGiven: 0,
    phase: "เช้า",
  };
}

/* ---------- three ---------- */
const canvas = $("view");
const renderer = new THREE.WebGLRenderer({
  canvas, antialias: false, powerPreference: "low-power", alpha: false,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setClearColor(0xB7D0C6, 1);
renderer.shadowMap.enabled = false;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xB7D0C6, 14, 26);
const camera = new THREE.PerspectiveCamera(42, 1, 0.15, 40);
const clock = new THREE.Clock();

const world = {
  owner: null,
  customer: null,
  shutter: null,
  signMesh: null,
  signMat: null,
  water: null,
  pads: [],
  slots: {},   // id -> { basket, items: Mesh[] }
  crates: {},  // id -> { box, items: Mesh[] }
  clickables: [],
};

function std(color, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color, roughness: 0.78, metalness: 0, ...extra,
  });
}

const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sph: new THREE.SphereGeometry(1, 10, 8),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
  cone: new THREE.ConeGeometry(1, 1, 8),
  plane: new THREE.PlaneGeometry(1, 1),
  torus: new THREE.TorusGeometry(0.16, 0.03, 6, 12),
};

function mesh(geo, mat, x, y, z, sx, sy, sz) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x || 0, y || 0, z || 0);
  if (sx != null) m.scale.set(sx, sy == null ? sx : sy, sz == null ? sx : sz);
  m.castShadow = false;
  m.receiveShadow = false;
  return m;
}

/* ----- ducks from primitives ----- */
function makeDuck({ cap = 0xC46C4A, clothes = 0x6B8F6A, scarf = null, scale = 1 } = {}) {
  const g = new THREE.Group();
  const down = 0xF3E0C2, bill = 0xF0A03C, cheek = 0xF3B3A6;
  const body = mesh(GEO.sph, std(down), 0, 0.38, 0, 0.36, 0.32, 0.32);
  const head = mesh(GEO.sph, std(down), 0, 0.78, 0.06, 0.24, 0.23, 0.23);
  const beak = mesh(GEO.box, std(bill), 0, 0.72, 0.28, 0.16, 0.08, 0.16);
  const eyeL = mesh(GEO.sph, std(0x2A2018), -0.1, 0.84, 0.22, 0.035);
  const eyeR = mesh(GEO.sph, std(0x2A2018), 0.1, 0.84, 0.22, 0.035);
  const chL = mesh(GEO.sph, std(cheek), -0.16, 0.74, 0.18, 0.05, 0.04, 0.04);
  const chR = mesh(GEO.sph, std(cheek), 0.16, 0.74, 0.18, 0.05, 0.04, 0.04);
  const hat = mesh(GEO.cyl, std(cap), 0, 0.98, 0.02, 0.2, 0.1, 0.2);
  const brim = mesh(GEO.cyl, std(cap), 0, 0.94, 0.02, 0.28, 0.03, 0.28);
  const shirt = mesh(GEO.cyl, std(clothes), 0, 0.28, 0, 0.32, 0.28, 0.3);
  const footL = mesh(GEO.box, std(bill), -0.12, 0.05, 0.1, 0.12, 0.05, 0.18);
  const footR = mesh(GEO.box, std(bill), 0.12, 0.05, 0.1, 0.12, 0.05, 0.18);
  g.add(body, head, beak, eyeL, eyeR, chL, chR, hat, brim, shirt, footL, footR);
  if (scarf != null) {
    g.add(mesh(GEO.torus, std(scarf), 0, 0.58, 0.04, 1, 1, 1));
  }
  g.scale.setScalar(scale);
  g.userData = { baseY: 0, phase: Math.random() * 6, walk: null, shake: 0 };
  return g;
}

/* ----- item props ----- */
function makeItem(id) {
  const g = new THREE.Group();
  const it = ITEMS[id];
  if (id === "mango") {
    const m = mesh(GEO.sph, std(it.color), 0, 0.07, 0, 0.08, 0.11, 0.07);
    const m2 = mesh(GEO.sph, std(0xE8B43A), 0.06, 0.06, 0.02, 0.07, 0.09, 0.06);
    const leaf = mesh(GEO.cone, std(0x5B8F4E), -0.02, 0.16, 0, 0.03, 0.07, 0.02);
    leaf.rotation.z = 0.5;
    g.add(m, m2, leaf);
  } else if (id === "banana") {
    for (let i = 0; i < 3; i++) {
      const b = mesh(GEO.cyl, std(it.color), (i - 1) * 0.045, 0.08, 0, 0.03, 0.18, 0.03);
      b.rotation.z = (i - 1) * 0.35;
      b.rotation.x = 0.35;
      g.add(b);
    }
    g.add(mesh(GEO.sph, std(0x6B8F4E), 0, 0.16, -0.02, 0.04));
  } else if (id === "greens") {
    for (let i = 0; i < 5; i++) {
      const c = mesh(GEO.cone, std(i % 2 ? 0x6FA05E : 0x4E7A42),
        (i - 2) * 0.035, 0.1, (i % 2) * 0.02, 0.03, 0.2, 0.03);
      c.rotation.z = (i - 2) * 0.15;
      g.add(c);
    }
  } else if (id === "tomato") {
    g.add(mesh(GEO.sph, std(it.color), -0.04, 0.06, 0, 0.06));
    g.add(mesh(GEO.sph, std(0xC44732), 0.05, 0.055, 0.02, 0.055));
    g.add(mesh(GEO.sph, std(0x4E7A42), 0, 0.12, 0, 0.02, 0.02, 0.02));
  } else if (id === "egg") {
    const carton = mesh(GEO.box, std(0xE8D2A8), 0, 0.03, 0, 0.2, 0.04, 0.12);
    g.add(carton);
    g.add(mesh(GEO.sph, std(it.color), -0.05, 0.08, 0, 0.04, 0.055, 0.04));
    g.add(mesh(GEO.sph, std(0xFFF8E8), 0.05, 0.08, 0, 0.04, 0.055, 0.04));
  } else if (id === "bun") {
    g.add(mesh(GEO.sph, std(it.color), 0, 0.06, 0, 0.1, 0.06, 0.1));
    g.add(mesh(GEO.sph, std(0xC9955A), 0, 0.09, 0, 0.07, 0.03, 0.07));
  } else if (id === "coconut") {
    g.add(mesh(GEO.sph, std(it.color), 0, 0.08, 0, 0.09));
    g.add(mesh(GEO.cyl, std(0xF3E0C2), 0.02, 0.1, 0.06, 0.05, 0.02, 0.05));
  }
  return g;
}

function setClick(obj, click) {
  obj.userData.click = click;
  world.clickables.push(obj);
}

/* ----- shop, pond, shelves ----- */
function buildWorld() {
  // lights — cheap, no shadows
  scene.add(new THREE.HemisphereLight(0xF0E4C8, 0x7A8A68, 1.05));
  const sun = new THREE.DirectionalLight(0xFFE6C0, 1.15);
  sun.position.set(-2, 6, 4);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xDDE8FF, 0.35);
  fill.position.set(3, 2, -2);
  scene.add(fill);

  // outside ground + pond (behind the window, +Z)
  const groundOut = mesh(GEO.box, std(0x8FA978), 0, -0.2, 8, 22, 0.4, 16);
  scene.add(groundOut);
  const water = mesh(GEO.cyl, std(0x5A9B96, { roughness: 0.28, metalness: 0.08 }), 0, 0.02, 8.4, 5.4, 0.06, 5.4);
  scene.add(water);
  world.water = water;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = 1.3 + (i % 3) * 0.7;
    const pad = mesh(GEO.cyl, std(i % 2 ? 0x5B8F4E : 0x6FA05E), Math.cos(a) * r, 0.07, 8.4 + Math.sin(a) * r, 0.35, 0.03, 0.35);
    scene.add(pad);
    world.pads.push(pad);
    if (i % 2 === 0) {
      const fl = mesh(GEO.sph, std(0xF3B3C8), Math.cos(a) * r, 0.12, 8.4 + Math.sin(a) * r, 0.07);
      scene.add(fl);
      world.pads.push(fl);
    }
  }
  // far bank / sky hint
  scene.add(mesh(GEO.box, std(0xC9D9C8), 0, 4, 16, 24, 8, 0.4));

  // shop floor
  scene.add(mesh(GEO.box, std(0xC9A078), 0, -0.06, 0.2, 7.2, 0.12, 6.6));
  scene.add(mesh(GEO.box, std(0xB48A5A), 0, 0.005, 0.2, 6.6, 0.02, 6.0)); // rug-ish planks

  const wall = std(0xF3E4C8);
  const wood = std(0xA67C52);
  const woodDark = std(0x8A623C);

  // side walls
  scene.add(mesh(GEO.box, wall, -3.55, 1.5, 0.2, 0.16, 3.0, 6.6));
  scene.add(mesh(GEO.box, wall, 3.55, 1.5, 0.2, 0.16, 3.0, 6.6));
  // front wall with door gap (camera side, -Z): left, right, lintel
  scene.add(mesh(GEO.box, wall, -2.35, 1.5, -3.1, 2.5, 3.0, 0.16));
  scene.add(mesh(GEO.box, wall, 2.35, 1.5, -3.1, 2.5, 3.0, 0.16));
  scene.add(mesh(GEO.box, wall, 0, 2.55, -3.1, 2.3, 0.9, 0.16));
  scene.add(mesh(GEO.box, woodDark, 0, 2.05, -3.18, 2.2, 0.12, 0.08)); // door lintel
  // back wall with window gap (+Z)
  scene.add(mesh(GEO.box, wall, -2.55, 1.5, 3.4, 2.1, 3.0, 0.16));
  scene.add(mesh(GEO.box, wall, 2.55, 1.5, 3.4, 2.1, 3.0, 0.16));
  scene.add(mesh(GEO.box, wall, 0, 0.45, 3.4, 3.0, 0.9, 0.16)); // sill wall
  scene.add(mesh(GEO.box, wall, 0, 2.7, 3.4, 3.0, 0.6, 0.16)); // lintel wall
  // window frame
  scene.add(mesh(GEO.box, wood, 0, 1.55, 3.42, 3.05, 0.08, 0.1));
  scene.add(mesh(GEO.box, wood, 0, 0.92, 3.42, 3.05, 0.1, 0.12));
  scene.add(mesh(GEO.box, wood, -1.5, 1.7, 3.42, 0.08, 1.6, 0.1));
  scene.add(mesh(GEO.box, wood, 1.5, 1.7, 3.42, 0.08, 1.6, 0.1));
  scene.add(mesh(GEO.box, wood, 0, 1.7, 3.42, 0.06, 1.6, 0.08));
  // ceiling
  scene.add(mesh(GEO.box, std(0xEFE0C4), 0, 3.08, 0.2, 7.2, 0.1, 6.6));

  // counter + till
  scene.add(mesh(GEO.box, wood, 0.6, 0.5, -0.15, 2.2, 1.0, 0.9));
  scene.add(mesh(GEO.box, woodDark, 0.6, 1.02, -0.15, 2.3, 0.08, 1.0));
  const till = mesh(GEO.box, std(0x8B5A3A), 1.2, 1.2, -0.15, 0.55, 0.28, 0.4);
  scene.add(till);
  scene.add(mesh(GEO.box, std(0xF3E0B8), 1.2, 1.36, -0.02, 0.4, 0.04, 0.12));

  // hanging sign (3D)
  const sign = mesh(GEO.box, std(0xE8C4A8), 0, 2.35, -2.7, 0.7, 0.4, 0.06);
  world.signMesh = sign;
  world.signMat = sign.material;
  scene.add(sign);
  scene.add(mesh(GEO.cyl, woodDark, 0, 2.6, -2.7, 0.02, 0.2, 0.02));

  // shutter — simple wood slat panel that lifts
  const shutter = new THREE.Group();
  const slatMat = std(0xC9A078);
  for (let i = 0; i < 10; i++) {
    shutter.add(mesh(GEO.box, slatMat, 0, 0.15 + i * 0.28, 0, 2.15, 0.22, 0.08));
  }
  shutter.position.set(0, 0.1, -3.0);
  world.shutter = shutter;
  world.shutterOpen = 0; // 0 closed, 1 open
  scene.add(shutter);

  // shelves: left wall, 2 rows x 3 cols (plus optional coconut on a side stand)
  const shelfIds = ["mango", "banana", "greens", "tomato", "egg", "bun"];
  buildShelfGrid(-2.85, 0.85, 0.4, shelfIds, "shelf");
  // crates on the floor in front of shelves, same 2x3
  buildCrateGrid(-1.85, 0, 0.15, shelfIds);
  // coconut stand (hidden until unlocked)
  buildShelfGrid(2.55, 0.85, 1.2, ["coconut"], "shelf");
  buildCrateGrid(2.2, 0, 1.2, ["coconut"]);

  // owner behind the counter
  const owner = makeDuck({ cap: 0xC46C4A, clothes: 0x6B8F6A, scale: 1 });
  owner.position.set(0.15, 0, 0.55);
  owner.rotation.y = Math.PI; // faces the entrance / customer
  owner.userData.baseY = 0;
  world.owner = owner;
  scene.add(owner);

  // customer — starts outside the door, hidden until a guest arrives
  const cust = makeDuck({ cap: 0x7A9EC4, clothes: 0xD9A06A, scarf: 0xE07A6A, scale: 0.95 });
  cust.position.set(0, 0, -4.2);
  cust.visible = false;
  cust.userData.baseY = 0;
  world.customer = cust;
  scene.add(cust);
}

function buildShelfGrid(x, y, z, ids, kind) {
  const cols = Math.min(3, ids.length);
  const wood = std(0xA67C52);
  const boardW = cols * 0.7 + 0.2;
  // uprights + boards (2 rows)
  scene.add(mesh(GEO.box, wood, x, 1.35, z, 0.1, 1.9, 0.1));
  scene.add(mesh(GEO.box, wood, x, 0.7, z, 0.7, 0.08, cols === 1 ? 0.5 : 2.15));
  scene.add(mesh(GEO.box, wood, x, 1.35, z, 0.7, 0.08, cols === 1 ? 0.5 : 2.15));

  ids.forEach((id, i) => {
    const row = ids.length === 1 ? 0 : (i < 3 ? 1 : 0); // top row first 3
    const col = ids.length === 1 ? 0 : (i % 3);
    const pz = ids.length === 1 ? z : z - 0.7 + col * 0.7;
    const py = y + row * 0.65;
    const basket = mesh(GEO.cyl, std(0xD2B48C), x + 0.18, py, pz, 0.2, 0.08, 0.2);
    scene.add(basket);
    const items = [];
    const prop = makeItem(id);
    prop.position.set(x + 0.18, py + 0.04, pz);
    prop.visible = false;
    scene.add(prop);
    items.push(prop);
    const hit = mesh(GEO.box, std(0xFFFFFF, { transparent: true, opacity: 0 }), x + 0.18, py + 0.12, pz, 0.4, 0.4, 0.4);
    scene.add(hit);
    setClick(hit, { type: "shelf", id });
    world.slots[id] = { basket, items, hit, mat: basket.material };
  });
}

function buildCrateGrid(x, y, z, ids) {
  ids.forEach((id, i) => {
    const row = ids.length === 1 ? 0 : (i < 3 ? 0 : 1);
    const col = ids.length === 1 ? 0 : (i % 3);
    const px = x + (ids.length === 1 ? 0 : 0);
    const pz = ids.length === 1 ? z : z - 0.7 + col * 0.7 + row * 0.05;
    // two rows of crates closer to the player (slightly toward -Z and +X)
    const cx = x + (row === 0 ? 0 : 0.55);
    const cz = ids.length === 1 ? z : z - 0.7 + col * 0.7;
    const box = mesh(GEO.box, std(0x8A623C), cx, 0.16, cz, 0.42, 0.28, 0.42);
    scene.add(box);
    // open top lip
    scene.add(mesh(GEO.box, std(0xA67C52), cx, 0.3, cz, 0.44, 0.04, 0.44));
    const props = [];
    for (let k = 0; k < 2; k++) {
      const p = makeItem(id);
      p.position.set(cx + (k - 0.5) * 0.1, 0.3, cz);
      p.visible = false;
      scene.add(p);
      props.push(p);
    }
    const hit = mesh(GEO.box, std(0xFFFFFF, { transparent: true, opacity: 0 }), cx, 0.28, cz, 0.5, 0.5, 0.5);
    scene.add(hit);
    setClick(hit, { type: "crate", id });
    world.crates[id] = { box, items: props, hit, mat: box.material };
  });
}

/* ---------- camera (orbit pan + pinch zoom) ---------- */
const cam = {
  az: 0.28, el: 0.38, dist: 7.0,
  target: new THREE.Vector3(0.1, 1.05, 0.1),
  minEl: 0.14, maxEl: 0.7, minD: 4.2, maxD: 10.5,
  auto: true, // gentle orbit on the title
};

function applyCam() {
  const { az, el, dist, target } = cam;
  camera.position.set(
    target.x + Math.sin(az) * Math.cos(el) * dist,
    target.y + Math.sin(el) * dist,
    target.z + Math.cos(az) * Math.cos(el) * dist
  );
  camera.lookAt(target);
}

function resize() {
  const w = Math.max(1, canvas.clientWidth || window.innerWidth);
  const h = Math.max(1, canvas.clientHeight || window.innerHeight);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

/* ---------- pointer: drag orbit, pinch zoom, tap to stock/serve ---------- */
const pointers = new Map();
let downX = 0, downY = 0, dragging = false, pinch0 = 0, dist0 = 0;
const SLOP = 12;

function ndcFromEvent(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) / r.width) * 2 - 1,
    y: -((e.clientY - r.top) / r.height) * 2 + 1,
  };
}

function pinchDist() {
  const pts = [...pointers.values()];
  if (pts.length < 2) return 0;
  const dx = pts[0].x - pts[1].x, dy = pts[0].y - pts[1].y;
  return Math.hypot(dx, dy);
}

canvas.addEventListener("pointerdown", (e) => {
  cam.auto = false;
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  downX = e.clientX; downY = e.clientY; dragging = false;
  if (pointers.size === 2) {
    pinch0 = pinchDist();
    dist0 = cam.dist;
  }
  sfx.ok();
});

canvas.addEventListener("pointermove", (e) => {
  if (!pointers.has(e.pointerId)) return;
  const prev = pointers.get(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2 && pinch0 > 0) {
    const d = pinchDist();
    cam.dist = Math.min(cam.maxD, Math.max(cam.minD, dist0 * (pinch0 / d)));
    return;
  }
  const dx = e.clientX - downX, dy = e.clientY - downY;
  if (dx * dx + dy * dy > SLOP * SLOP) dragging = true;
  if (dragging && pointers.size === 1) {
    cam.az -= (e.clientX - prev.x) * 0.007;
    cam.el = Math.min(cam.maxEl, Math.max(cam.minEl, cam.el + (e.clientY - prev.y) * 0.005));
  }
});

function endPointer(e) {
  const wasDrag = dragging;
  const n = pointers.size;
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch0 = 0;
  if (n === 1 && !wasDrag && pointers.size === 0) {
    onTap(e);
  }
  if (pointers.size === 0) dragging = false;
}
canvas.addEventListener("pointerup", endPointer);
canvas.addEventListener("pointercancel", endPointer);

canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  cam.auto = false;
  cam.dist = Math.min(cam.maxD, Math.max(cam.minD, cam.dist + e.deltaY * 0.012));
}, { passive: false });

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

function onTap(e) {
  if (!state || state.step === "till" || state.step === "day") return;
  const p = ndcFromEvent(e);
  ndc.set(p.x, p.y);
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(world.clickables, false);
  if (!hits.length) {
    // tapping the 3D sign / shutter area to open
    if (state.step === "shutter") {
      const sx = e.clientX, sy = e.clientY;
      void sx; void sy;
      // also allow tap anywhere near the entrance — handled by button; ignore
    }
    return;
  }
  const click = hits[0].object.userData.click;
  if (!click) return;
  if (click.type === "crate") pickCrate(click.id);
  else if (click.type === "shelf") {
    if (state.cratePick === click.id) stock(click.id);
    else if (state.cratePick && state.cratePick !== click.id) {
      $("order-hint").textContent = "แตะช่อง «" + ITEMS[state.cratePick].name + "» ที่ว่างอยู่";
      syncWorld();
    } else {
      handItem(click.id);
    }
  }
}

/* ---------- UI helpers ---------- */
function show(id) {
  ["scr-title", "scr-shop", "scr-till", "scr-day"].forEach((s) => {
    $(s).classList.toggle("on", s === id);
  });
}
let toastT = 0;
function toast(msg) {
  const el = $("event-toast");
  el.textContent = msg;
  el.classList.remove("hide");
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.add("hide"), 1500);
}
function hideToast() { $("event-toast").classList.add("hide"); clearTimeout(toastT); }

function setSign(open) {
  $("shop-sign").textContent = open ? "เปิด" : "ปิด";
  $("shop-sign").className = "sign " + (open ? "open" : "closed");
  if (world.signMat) world.signMat.color.set(open ? 0x7FCBB3 : 0xE8C4A8);
}

function walkTo(duck, x, z, then, speed) {
  duck.userData.walk = { x, z, then, speed: speed || 1.35 };
}

function syncWorld() {
  if (!state) return;
  const ids = Object.keys(ITEMS);
  ids.forEach((id) => {
    const slot = world.slots[id];
    const crate = world.crates[id];
    const unlocked = itemIds().includes(id);
    if (slot) {
      const n = state.shelf[id] || 0;
      slot.items.forEach((m) => { m.visible = unlocked && n > 0; });
      slot.hit.visible = unlocked;
      slot.basket.visible = unlocked;
      const empty = n <= 0;
      const match = empty && state.cratePick === id;
      slot.mat.emissive = new THREE.Color(match ? 0x2A8F7A : (empty ? 0x4A3020 : 0x000000));
      slot.mat.emissiveIntensity = match ? 0.55 : (empty ? 0.08 : 0);
    }
    if (crate) {
      const n = state.crate[id] || 0;
      crate.items.forEach((m, k) => { m.visible = unlocked && k < n; });
      crate.hit.visible = unlocked;
      crate.box.visible = unlocked;
      const sel = state.cratePick === id;
      crate.mat.emissive = new THREE.Color(sel ? 0x2A8F7A : 0x000000);
      crate.mat.emissiveIntensity = sel ? 0.5 : 0;
    }
  });
}

/* ---------- game flow ---------- */
function startDay(dayNum) {
  const prev = save.read();
  const day = dayNum || prev.day || 1;
  state = newDayState(day);
  save.write({ justClosed: false, day, coconut: coconutOn() });
  $("hud-day").innerHTML = "วัน " + state.day + "  ·  <span id=\"hud-phase\">เช้า</span>";
  $("hud-baht").innerHTML = money(0);
  $("hud-phase") && ($("hud-phase").textContent = "เช้า");
  setSign(false);
  world.shutterOpen = 0;
  world.customer.visible = false;
  hideToast();
  $("order-card").classList.add("hide");
  $("cam-fab").classList.remove("hide");
  $("btn-open-shutter").classList.remove("hide");
  show("scr-shop");
  cam.auto = false;
  cam.az = 0.22; cam.el = 0.36; cam.dist = 7.0;
  syncWorld();
}

function openShop() {
  if (!state || state.step !== "shutter") return;
  world.shutterOpen = 1;
  setSign(true);
  sfx.bell();
  $("btn-open-shutter").classList.add("hide");
  state.step = "shop";
  setTimeout(nextCustomer, 700);
}

function nextCustomer() {
  if (!state) return;
  state.customer += 1;
  state.handed = [];
  state.cratePick = null;
  if (state.customer >= state.guests.length) {
    closeShop();
    return;
  }
  const c = state.guests[state.customer];
  const phase = c.rain ? "ฝน" : (state.customer === 0 ? "เช้า" : (state.customer === state.guests.length - 1 ? "เย็น" : "สาย"));
  state.phase = phase;
  const el = $("hud-phase");
  if (el) el.textContent = phase;
  // tint via renderer clear / fog (light)
  if (c.rain) renderer.setClearColor(0x9BB0B0, 1);
  else if (phase === "เย็น") renderer.setClearColor(0xD4B08A, 1);
  else renderer.setClearColor(0xB7D0C6, 1);

  const duck = world.customer;
  duck.visible = true;
  duck.position.set(0, 0, -4.2);
  duck.rotation.y = 0;
  walkTo(duck, 0.2, -1.35, () => {
    $("order-who").textContent = c.name;
    $("order-speech").textContent = c.arrive;
    $("order-hint").textContent = state.tutDone
      ? "แตะสินค้าบนชั้นให้ลูกค้า  ·  ถ้าว่าง ให้เติมจากลังก่อน"
      : "แตะของในลัง แล้วแตะช่องว่างบนชั้น";
    renderWants();
    $("order-card").classList.remove("hide");
    syncWorld();
  });
}

function renderWants() {
  const c = state.guests[state.customer];
  $("order-wants").innerHTML = c.wants.map((id) => {
    const it = ITEMS[id];
    const got = state.handed.includes(id) ? " got" : "";
    return `<div class="want${got}"><span>${it.name}</span></div>`;
  }).join("");
}

function pickCrate(id) {
  if (!state || state.step !== "shop") return;
  if (!itemIds().includes(id)) return;
  if ((state.crate[id] || 0) <= 0) {
    $("order-hint").textContent = "ลังนี้หมดแล้ว";
    sfx.thunk();
    return;
  }
  state.cratePick = id;
  sfx.thunk();
  $("order-hint").textContent = "แตะช่อง «" + ITEMS[id].name + "» ที่ว่างอยู่บนชั้น";
  syncWorld();
}

function stock(id) {
  if (!state || state.cratePick !== id) return false;
  if ((state.crate[id] || 0) <= 0) return false;
  state.crate[id] -= 1;
  state.shelf[id] = (state.shelf[id] || 0) + 1;
  state.cratePick = null;
  state.tutDone = true;
  sfx.thunk();
  $("order-hint").textContent = "แตะสินค้าบนชั้นให้ลูกค้า";
  syncWorld();
  return true;
}

function reactWrong(msg) {
  $("order-hint").textContent = msg;
  world.owner.userData.shake = 0.45;
  sfx.thunk();
}

function handItem(id) {
  if (!state || state.step !== "shop") return false;
  const c = state.guests[state.customer];
  if (!c) return false;
  if ((state.shelf[id] || 0) <= 0) {
    reactWrong("ชั้นว่างแล้ว หยิบจากลังมาเติมก่อนนะ");
    return false;
  }
  if (!c.wants.includes(id) || state.handed.includes(id)) {
    reactWrong("อันนี้ไม่ได้สั่งนะ ลองดูใหม่อีกที");
    return false;
  }
  state.shelf[id] -= 1;
  state.handed.push(id);
  sfx.ding();
  renderWants();
  syncWorld();
  if (c.wants.every((w) => state.handed.includes(w))) {
    $("order-hint").textContent = "ได้ครบแล้ว  ·  ไปคิดเงินที่ลิ้นชัก";
    setTimeout(openTill, 450);
  }
  return true;
}

function openTill() {
  const c = state.guests[state.customer];
  const total = c.wants.reduce((s, id) => s + ITEMS[id].price, 0);
  state.tillTotal = total;
  state.tillPaid = c.pay;
  state.tillNeed = c.pay - total;
  state.tillGiven = 0;
  state.step = "till";
  $("till-who").textContent = c.name;
  $("till-speech").textContent = c.payLine;
  $("till-total").innerHTML = money(total);
  $("till-paid").innerHTML = money(c.pay);
  $("till-change").innerHTML = money(state.tillNeed);
  $("till-need").innerHTML = "ทอน  " + money(state.tillNeed);
  $("denoms").innerHTML = DENOMS.map((n) =>
    `<button type="button" class="denom" data-baht="${n}" data-testid="baht-${n}">${money(n)}</button>`
  ).join("");
  updateTillHelper();
  $("order-card").classList.add("hide");
  show("scr-till");
  // ease camera toward the till
  cam.target.set(1.0, 1.15, -0.1);
  cam.dist = 5.2;
  cam.az = -0.15; cam.el = 0.32;
}

function updateTillHelper() {
  const need = state.tillNeed, got = state.tillGiven;
  $("till-given").innerHTML = money(got);
  const ok = got === need;
  const btn = $("btn-till-ok");
  btn.disabled = !ok;
  btn.classList.toggle("is-off", !ok);
  const h = $("till-helper");
  if (got === 0) h.textContent = "นับเงินทอนให้ครบ";
  else if (got < need) h.innerHTML = "ยังขาด " + money(need - got);
  else if (got > need) h.textContent = "ทอนเกินไปนิด กด \"นับใหม่\" ได้เลย";
  else h.textContent = "ทอนพอดีเป๊ะ!";
}

function addChange(n) {
  state.tillGiven += n;
  updateTillHelper();
}

function finishTill() {
  if (state.tillGiven !== state.tillNeed) {
    if (state.tillGiven > state.tillNeed) {
      $("till-helper").textContent = "ทอนเกินไปนิด กด \"นับใหม่\" ได้เลย";
    } else {
      $("till-helper").innerHTML = "ยังขาด " + money(state.tillNeed - state.tillGiven);
    }
    return;
  }
  if (state.tillGiven === state.tillNeed) {
    /* exact */
  } else {
    state.exactAll = false;
  }
  const c = state.guests[state.customer];
  const total = state.tillTotal;
  state.baht += total;
  state.served += 1;
  $("hud-baht").innerHTML = money(state.baht);
  sfx.ding();
  toast("กริ๊ง! ได้ถุงกระดาษแล้ว");
  show("scr-shop");
  $("cam-fab").classList.remove("hide");
  state.step = "shop";
  cam.target.set(0.1, 1.05, 0.1);
  cam.dist = 7.0;
  cam.az = 0.22; cam.el = 0.36;
  $("order-speech").textContent = c.leave;
  $("order-card").classList.remove("hide");
  walkTo(world.customer, 0, -4.4, () => {
    world.customer.visible = false;
    $("order-card").classList.add("hide");
    hideToast();
    setTimeout(nextCustomer, 400);
  }, 1.5);
}

function closeShop() {
  state.step = "day";
  hideToast();
  $("order-card").classList.add("hide");
  $("cam-fab").classList.add("hide");
  $("btn-open-shutter").classList.add("hide");
  world.shutterOpen = 0;
  setSign(false);
  sfx.bell();
  const goalN = state.guests.length;
  const stars = state.served >= goalN ? (state.exactAll ? 3 : 2) : 1;
  $("day-title").textContent = "สรุปวัน " + state.day;
  $("day-goal").textContent = "เป้าหมาย  ·  เสิร์ฟลูกค้า " + goalN + " คน";
  $("day-stars").innerHTML = [1, 2, 3].map((i) =>
    `<img src="assets/img/star-${i <= stars ? "on" : "off"}.png" alt="">`
  ).join("");
  $("day-stats").innerHTML = [
    ["ลูกค้า", state.served + " คน"],
    ["รายได้", money(state.baht)],
  ].map(([a, b]) => `<li><span>${a}</span><b>${b}</b></li>`).join("");
  $("day-stamp").textContent = state.day === 1
    ? "วันแรกผ่านไปด้วยดี ลูกค้า " + state.served + " คนยิ้มกลับบ้าน"
    : "วันที่ " + state.day + " ก็อบอุ่นดี";
  const un = $("day-unlock");
  if (state.day === 1 && !coconutOn()) {
    un.textContent = "ปลดล็อกแล้ว  ·  พรุ่งนี้ร้านจะมีมะพร้าว";
    un.classList.remove("hide");
    save.write({ coconut: true, day: 2, justClosed: true });
  } else {
    un.classList.add("hide");
    save.write({ day: state.day + 1, justClosed: true, coconut: coconutOn() });
  }
  setTimeout(() => show("scr-day"), 700);
}

function replayTomorrow() {
  startDay(); // closeShop already saved the next day number
}

/* ---------- tick ---------- */
function tick(dt) {
  const t = clock.elapsedTime;
  // title auto orbit
  if (cam.auto) {
    cam.az = 0.28 + Math.sin(t * 0.18) * 0.35;
  }
  // shutter lift
  if (world.shutter) {
    const dest = world.shutterOpen ? 3.2 : 0.1;
    world.shutter.position.y += (dest - world.shutter.position.y) * Math.min(1, dt * 3);
  }
  // water / pads
  if (world.water) world.water.position.y = 0.02 + Math.sin(t * 0.7) * 0.015;
  world.pads.forEach((p, i) => {
    p.position.y = (p.userData.base != null ? p.userData.base : (p.geometry === GEO.sph ? 0.12 : 0.07))
      + Math.sin(t * 0.8 + i) * 0.012;
  });
  // ducks
  [world.owner, world.customer].forEach((d) => {
    if (!d || !d.visible) return;
    const u = d.userData;
    if (u.walk) {
      const dx = u.walk.x - d.position.x;
      const dz = u.walk.z - d.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.06) {
        d.position.x = u.walk.x;
        d.position.z = u.walk.z;
        const then = u.walk.then;
        u.walk = null;
        if (then) then();
      } else {
        const sp = u.walk.speed * dt;
        d.position.x += (dx / dist) * Math.min(sp, dist);
        d.position.z += (dz / dist) * Math.min(sp, dist);
        d.rotation.y = Math.atan2(dx, dz);
      }
      d.position.y = u.baseY + Math.abs(Math.sin(t * 10)) * 0.04;
    } else {
      d.position.y = u.baseY + Math.sin(t * 2.2 + u.phase) * 0.03;
      d.rotation.y += Math.sin(t * 1.1 + u.phase) * 0.0008;
    }
    if (u.shake > 0) {
      u.shake -= dt;
      d.rotation.z = Math.sin(t * 28) * 0.12;
      if (u.shake <= 0) d.rotation.z = 0;
    }
  });
}

let raf = 0;
function loop() {
  raf = requestAnimationFrame(loop);
  const dt = Math.min(0.05, clock.getDelta());
  tick(dt);
  applyCam();
  renderer.render(scene, camera);
}

/* ---------- bind ---------- */
function bindTap(root, selector, fn) {
  if (!root) return;
  let sx, sy, id = null;
  root.addEventListener("pointerdown", (e) => {
    const t = e.target.closest(selector);
    if (!t || t.disabled) return;
    sx = e.clientX; sy = e.clientY; id = t;
  });
  root.addEventListener("pointerup", (e) => {
    const t = e.target.closest(selector);
    if (!t || t !== id) { id = null; return; }
    const dx = e.clientX - sx, dy = e.clientY - sy;
    id = null;
    if (dx * dx + dy * dy > 144) return;
    e.preventDefault();
    fn(t, e);
  });
  root.addEventListener("pointercancel", () => { id = null; });
}

$("btn-start").addEventListener("click", () => { sfx.ok(); startDay(); });
$("btn-replay").addEventListener("click", () => { sfx.ok(); replayTomorrow(); });
$("btn-open-shutter").addEventListener("click", openShop);
$("shop-sign").addEventListener("click", () => {
  if (state && state.step === "shutter") openShop();
});
bindTap($("denoms"), "[data-baht]", (btn) => addChange(Number(btn.dataset.baht)));
$("btn-till-reset").addEventListener("click", () => {
  state.tillGiven = 0;
  updateTillHelper();
});
$("btn-till-ok").addEventListener("click", finishTill);

window.addEventListener("resize", resize);
// expose a tiny hook for light QA without heavy driving
window.__demo = {
  startDay, openShop, pickCrate, stock, handItem, state: () => state,
};

buildWorld();
if (!coconutOn()) {
  ["coconut"].forEach((id) => {
    const slot = world.slots[id], crate = world.crates[id];
    if (slot) { slot.items.forEach((m) => { m.visible = false; }); slot.hit.visible = false; slot.basket.visible = false; }
    if (crate) { crate.items.forEach((m) => { m.visible = false; }); crate.hit.visible = false; crate.box.visible = false; }
  });
}
resize();
applyCam();
loop();
