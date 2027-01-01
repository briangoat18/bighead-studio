// Everything you can see: the building, the desks, the people, the weapons.
import * as THREE from 'three';
// signs and screens in the room are drawn with the label's headline font, so wait for it (briefly) before drawing any
try { await Promise.race([Promise.all([document.fonts.load('700 40px "Barlow Condensed"'), document.fonts.load('600 40px "Barlow Condensed"')]), new Promise((r) => setTimeout(r, 1500))]); } catch (e) { /* the system font stands in */ }
import { EffectComposer } from './vendor/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './vendor/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './vendor/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from './vendor/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from './vendor/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from './vendor/jsm/utils/BufferGeometryUtils.js';
import { rng } from './shared/beat.js';
import PLAQUES from './plaques.js';

export { THREE };
export const HX = 16, HZ = 9, H = 4.6;
export const LOBBY = { x0: -31, x1: -16, z0: -4.5, z1: 4.5 };
export const OFFICE_Z1 = 13; // the CEO office runs from the lobby wall back to here
const DOOR = 1.45;
const ODOOR = { x0: -18.6, x1: -16.6 }; // doorway from the lobby into the CEO office

// ---------- renderer ----------
export const canvas = document.getElementById('scene');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false; // the furniture never moves, so shadows are drawn once
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
export const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0c0708);
export const camera = new THREE.PerspectiveCamera(74, 1, 0.05, 90);
camera.rotation.order = 'YXZ';
scene.add(camera);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

let composer = null, bloom = null;
// 'fast' is the default: no screen effects, modest resolution. 'high' adds glow and a sharper picture.
let quality = localStorage.getItem('beatoffice_gfx') || 'fast';
let scale = 1, pinned = false, dropFn = null;
function buildComposer() {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 2 });
  composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.22, 0.5, 1.1);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
}
export function resize() {
  const ratio = (quality === 'high' ? Math.min(devicePixelRatio, 1.25) : Math.min(devicePixelRatio, 1)) * scale;
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  if (composer) { composer.setPixelRatio(ratio); composer.setSize(innerWidth, innerHeight); }
}
export function setQuality(q, manual = false) {
  quality = q; scale = 1; slow = 0;
  if (manual) pinned = q === 'high'; // the boss asked for high, so stop second guessing
  localStorage.setItem('beatoffice_gfx', q);
  if (q === 'high' && !composer) { try { buildComposer(); } catch (e) { console.warn('post effects off', e); quality = 'fast'; } }
  resize();
}
export const getQuality = () => quality;
export const onQualityDrop = (fn) => { dropFn = fn; };
// Speech bubbles and hit words are drawn on top, after the effects, so they stay crisp.
export const overlay = new THREE.Scene();
let fT = performance.now(), fAcc = 0, fN = 0, slow = 0;
export function render() {
  if (quality === 'high' && composer) composer.render();
  else renderer.render(scene, camera);
  renderer.autoClear = false;
  renderer.clearDepth();
  renderer.render(overlay, camera);
  renderer.autoClear = true;
  // If the frame rate stays low, step the graphics down by itself.
  const now = performance.now(), dt = now - fT; fT = now;
  if (dt < 400 && document.hasFocus()) { fAcc += dt; fN++; }
  if (fAcc > 2000) {
    const fps = (fN * 1000) / fAcc; fAcc = 0; fN = 0;
    slow = fps < 27 ? slow + 1 : 0; // under 27 so a browser capped at 30 is left alone
    if (slow >= 2 && !pinned) {
      if (quality === 'high') { setQuality('fast'); if (dropFn) dropFn('Graphics set to fast for a smoother frame rate'); }
      else if (scale > 0.6) { scale = scale > 0.8 ? 0.75 : 0.55; resize(); }
      slow = 0;
    }
  }
}
addEventListener('resize', resize);
setQuality(quality);

// ---------- helpers ----------
export const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0, ...o });
// marks a material for the realism pass: which kind of surface it is and how often the pattern repeats
export const surf = (m, kind, rx = 1, ry = 1) => { m.userData.surf = [kind, rx, ry]; return m; };
export const discoMats = []; // light strips and tubes, for the disco lights upgrade
const glow = (color, power = 2.2) => { const m = new THREE.MeshBasicMaterial({ color }); m.color.multiplyScalar(power); m.toneMapped = true; return m; };
export const boxes = []; // things you bump into
export const solid = (x0, x1, z0, z1) => boxes.push({ x0, x1, z0, z1 });

function mesh(geo, m, x, y, z, parent = scene, shadow = true) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = shadow; o.receiveShadow = true;
  parent.add(o);
  return o;
}
const box = (w, h, d, m, x, y, z, parent, shadow) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z, parent, shadow);
const rbox = (w, h, d, r, m, x, y, z, parent, shadow) => mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)), m, x, y, z, parent, shadow);
const cyl = (r1, r2, h, m, x, y, z, parent, seg = 18) => mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m, x, y, z, parent);
const ball = (r, m, x, y, z, parent, seg = 18) => mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg - 4)), m, x, y, z, parent);
const cap = (r, len, m, x, y, z, parent) => mesh(new THREE.CapsuleGeometry(r, len, 6, 14), m, x, y, z, parent);

export { mesh, box, rbox, cyl, ball, glow };
export function textTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const g = c.getContext('2d');
  const api = { c, g, t, redraw: (fn) => { g.clearRect(0, 0, w, h); (fn || draw)(g, w, h); t.needsUpdate = true; } };
  if (draw) api.redraw();
  return api;
}
export function fitText(g, str, maxW, size, weight = 800) {
  do { g.font = `${weight} ${size}px Barlow Condensed, system-ui, Helvetica, Arial, sans-serif`; size -= 2; } while (g.measureText(str).width > maxW && size > 10);
}
export function plane(w, h, tex, x, y, z, ry = 0, parent = scene, lit = false) {
  const m = lit ? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }) : new THREE.MeshBasicMaterial({ map: tex, transparent: true });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  o.position.set(x, y, z);
  o.rotation.y = ry;
  parent.add(o);
  return o;
}
function tiled(w, h, rx, ry, draw) {
  const t = textTexture(w, h, draw).t;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  return t;
}
const css = (hex) => '#' + hex.toString(16).padStart(6, '0');

// ---------- procedural textures ----------
function noiseFill(g, w, h, base, spread, n, alpha = 0.5) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const v = Math.floor(Math.random() * spread);
    g.fillStyle = Math.random() < 0.5 ? `rgba(255,255,255,${(v / 255) * alpha})` : `rgba(0,0,0,${(v / 255) * alpha})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
  }
}
const TEX = {
  carpet: (rx, ry) => tiled(256, 256, rx, ry, (g, w, h) => noiseFill(g, w, h, '#6b0d14', 70, 22000, 0.42)),
  concrete: (rx, ry) => tiled(256, 256, rx, ry, (g, w, h) => {
    noiseFill(g, w, h, '#8f95a1', 60, 9000, 0.5);
    g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = 2; g.strokeRect(0, 0, w, h);
  }),
  ceiling: (rx, ry) => tiled(128, 128, rx, ry, (g, w, h) => {
    noiseFill(g, w, h, '#22252c', 40, 1500, 0.5);
    g.strokeStyle = '#3d424d'; g.lineWidth = 4; g.strokeRect(0, 0, w, h);
  }),
  wood: (rx, ry, base = '#c8935a') => tiled(512, 128, rx, ry, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      g.strokeStyle = `rgba(${Math.random() < 0.5 ? '60,30,10' : '255,225,180'},${0.05 + Math.random() * 0.12})`;
      g.lineWidth = 1 + Math.random() * 2;
      const y = Math.random() * h;
      g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + (Math.random() - 0.5) * 12, w * 0.6, y + (Math.random() - 0.5) * 12, w, y); g.stroke();
    }
  }),
  slats: (rx) => tiled(128, 64, rx, 1, (g, w, h) => {
    g.fillStyle = '#17110c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {
      const gr = g.createLinearGradient(i * 32 + 3, 0, i * 32 + 29, 0);
      gr.addColorStop(0, '#a8743f'); gr.addColorStop(0.5, '#d39d63'); gr.addColorStop(1, '#93612f');
      g.fillStyle = gr; g.fillRect(i * 32 + 3, 0, 26, h);
    }
  }),
  fabric: (base) => tiled(128, 128, 2, 1, (g, w, h) => noiseFill(g, w, h, base, 90, 5000, 0.35)),
  peg: (rx, ry) => tiled(64, 64, rx, ry, (g, w, h) => {
    g.fillStyle = '#243c44'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#16262c';
    for (let x = 8; x < w; x += 16) for (let y = 8; y < h; y += 16) { g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); }
  }),
};

const POSTER_WORDS = ['MIDNIGHT', 'NO SKIPS', 'PLATINUM', 'WORLD TOUR', 'THE TAPE', 'VOL. 2', 'SOLD OUT', 'LATE NIGHTS', 'ON REPEAT', 'DELUXE'];
// A framed award plaque: disc, cover tile, engraved plate. The tile is original art unless a cover file is named.
function plaqueTexture(p, n) {
  const r = rng(n * 131 + 7);
  const plat = p.tone === 'platinum';
  let img = null;
  const draw = (g, w, h) => {
    g.fillStyle = '#0b0d14'; g.fillRect(0, 0, w, h);
    g.strokeStyle = plat ? '#c9d0dc' : '#d9a93a'; g.lineWidth = 6; g.strokeRect(14, 14, w - 28, h - 28);
    g.fillStyle = '#141826'; g.fillRect(26, 26, w - 52, h - 52);
    // the disc
    const cx = w * 0.36, cy = 215, R = 150;
    const grad = g.createRadialGradient(cx - 40, cy - 50, 10, cx, cy, R);
    if (plat) { grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.5, '#c4cbd8'); grad.addColorStop(1, '#7d8696'); }
    else { grad.addColorStop(0, '#fff3c0'); grad.addColorStop(0.5, '#e2b23f'); grad.addColorStop(1, '#8f6a17'); }
    g.fillStyle = grad; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = 1.5; for (let k = 54; k < R; k += 7) { g.beginPath(); g.arc(cx, cy, k, 0, 7); g.stroke(); }
    g.fillStyle = '#0b0d14'; g.beginPath(); g.arc(cx, cy, 46, 0, 7); g.fill();
    g.fillStyle = plat ? '#c9d0dc' : '#d9a93a'; g.beginPath(); g.arc(cx, cy, 7, 0, 7); g.fill();
    // the cover tile
    const tx = w - 196, ty = 250, ts = 160;
    if (img) g.drawImage(img, tx, ty, ts, ts);
    else {
      const hue = Math.floor(r() * 360);
      const tg = g.createLinearGradient(tx, ty, tx + ts, ty + ts); tg.addColorStop(0, `hsl(${hue} 75% 48%)`); tg.addColorStop(1, `hsl(${(hue + 70) % 360} 80% 22%)`);
      g.fillStyle = tg; g.fillRect(tx, ty, ts, ts);
      g.fillStyle = 'rgba(255,255,255,.92)'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const words = p.title.toUpperCase().split(' ');
      words.forEach((wd, i) => { fitText(g, wd, ts - 22, 40, 900); g.fillText(wd, tx + ts / 2, ty + ts / 2 + (i - (words.length - 1) / 2) * 40); });
    }
    g.strokeStyle = '#0b0d14'; g.lineWidth = 4; g.strokeRect(tx, ty, ts, ts);
    // the engraved plate
    const py = 440, ph = 200;
    const pg = g.createLinearGradient(0, py, 0, py + ph);
    if (plat) { pg.addColorStop(0, '#e6eaf1'); pg.addColorStop(1, '#a9b1c0'); } else { pg.addColorStop(0, '#f1d27a'); pg.addColorStop(1, '#c0922a'); }
    g.fillStyle = pg; g.fillRect(50, py, w - 100, ph);
    g.fillStyle = '#16130a'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 17px Barlow Condensed, system-ui'; g.fillText('PRESENTED TO BIGHEAD', w / 2, py + 24);
    fitText(g, p.title.toUpperCase(), w - 140, 50, 900); g.fillText(p.title.toUpperCase(), w / 2, py + 72);
    fitText(g, p.artist, w - 140, 26, 700); g.fillText(p.artist, w / 2, py + 116);
    const aw = (p.award || '').toUpperCase(); const mid = aw.indexOf('. ');
    const lines = mid > 0 && aw.length > 34 ? [aw.slice(0, mid), aw.slice(mid + 2)] : [aw];
    lines.forEach((ln, i) => { fitText(g, ln, w - 130, 19, 700); g.fillText(ln, w / 2, py + 152 + i * 24 - (lines.length - 1) * 6); });
  };
  const tex = textTexture(512, 686, draw);
  if (p.image) { const im = new Image(); im.onload = () => { img = im; tex.redraw(draw); }; im.src = p.image; }
  return tex.t;
}
function posterTexture(seed) {
  const r = rng(seed * 7919 + 13);
  const palettes = [['#ff6a3d', '#ffd166', '#1b1035'], ['#16c79a', '#f8f1e0', '#11324d'], ['#7b2cbf', '#ff9e00', '#10002b'], ['#ef476f', '#ffd166', '#073b4c'], ['#00b4d8', '#caf0f8', '#03045e'], ['#f72585', '#4cc9f0', '#240046']];
  const pal = palettes[Math.floor(r() * palettes.length)];
  return textTexture(256, 340, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w * r(), h);
    gr.addColorStop(0, pal[2]); gr.addColorStop(1, pal[0]);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const kind = Math.floor(r() * 4);
    if (kind === 0) { // sun and bars
      g.fillStyle = pal[1]; g.beginPath(); g.arc(w / 2, h * 0.45, 70, 0, 7); g.fill();
      g.fillStyle = pal[2]; for (let i = 0; i < 6; i++) g.fillRect(0, h * 0.45 + i * 14, w, 3 + i * 1.6);
    } else if (kind === 1) { // record
      g.fillStyle = '#0b0b10'; g.beginPath(); g.arc(w / 2, h * 0.42, 86, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.15)'; for (let i = 30; i < 86; i += 8) { g.beginPath(); g.arc(w / 2, h * 0.42, i, 0, 7); g.stroke(); }
      g.fillStyle = pal[1]; g.beginPath(); g.arc(w / 2, h * 0.42, 24, 0, 7); g.fill();
    } else if (kind === 2) { // waveform
      g.fillStyle = pal[1]; for (let i = 0; i < 26; i++) { const bh = 16 + r() * 150; g.fillRect(14 + i * 9, h * 0.45 - bh / 2, 5, bh); }
    } else { // shapes
      for (let i = 0; i < 7; i++) { g.fillStyle = i % 2 ? pal[1] : pal[0]; g.globalAlpha = 0.85; g.beginPath(); g.arc(r() * w, r() * h * 0.75, 18 + r() * 60, 0, 7); g.fill(); }
      g.globalAlpha = 1;
    }
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const word = POSTER_WORDS[Math.floor(r() * POSTER_WORDS.length)];
    fitText(g, word, w - 30, 46, 900); g.fillText(word, w / 2, h - 56);
    g.font = '600 13px Barlow Condensed, system-ui'; g.globalAlpha = 0.8; g.fillText('OUT NOW ON ALL PLATFORMS', w / 2, h - 24); g.globalAlpha = 1;
  }).t;
}

// ---------- shared materials ----------
export const M = {
  wall: mat(0xc3c1c2, { roughness: 0.95 }), navy: mat(0x17090c, { roughness: 0.7 }), trim: mat(0x0a0506, { roughness: 0.5 }),
  dark: mat(0x15171c, { roughness: 0.45 }), plastic: mat(0x1d2027, { roughness: 0.35 }), metal: mat(0xaab0bd, { roughness: 0.3, metalness: 0.85 }),
  white: mat(0xf1f0ec, { roughness: 0.55 }), cubicle: surf(new THREE.MeshStandardMaterial({ map: TEX.fabric('#2c4650'), roughness: 1 }), 'weave', 5, 3),
  cubTrim: mat(0x18252b, { roughness: 0.5 }), wood: surf(new THREE.MeshStandardMaterial({ map: TEX.wood(1, 1), roughness: 0.5 }), 'grain', 1, 1),
  plant: mat(0x2f8f4e, { roughness: 0.7 }), plant2: mat(0x3faa5e, { roughness: 0.7 }), pot: mat(0xf1ede2, { roughness: 0.5 }),
  couch: surf(new THREE.MeshStandardMaterial({ map: TEX.fabric('#27335a'), roughness: 1 }), 'weave', 5, 3),
  gold: mat(0xf2c14e, { roughness: 0.22, metalness: 1 }), chairFab: mat(0x242a36, { roughness: 0.95 }), teal: mat(0x1f3a42, { roughness: 0.55 }),
  screenOff: mat(0x050608, { roughness: 0.15 }), rubber: mat(0x0d0e11, { roughness: 0.9 }),
};

// ---------- the building ----------
export function buildWorld(LABEL) {
  // floors
  const carpet = mesh(new THREE.PlaneGeometry(HX * 2, HZ * 2), surf(new THREE.MeshStandardMaterial({ map: TEX.carpet(20, 11), roughness: 1 }), 'carpet', 60, 33), 0, 0, 0, scene, false);
  carpet.rotation.x = -Math.PI / 2;
  const lw = LOBBY.x1 - LOBBY.x0, ld = LOBBY.z1 - LOBBY.z0, lcx = (LOBBY.x0 + LOBBY.x1) / 2;
  const lobbyFloor = mesh(new THREE.PlaneGeometry(lw + 0.4, ld), surf(new THREE.MeshStandardMaterial({ map: TEX.concrete(6, 6), roughness: 0.35, metalness: 0.1 }), 'tiles', 6, 6), lcx - 0.2, 0, 0, scene, false);
  lobbyFloor.rotation.x = -Math.PI / 2;
  // ceilings: dark tile grid with bright panels
  const ceilMat = new THREE.MeshStandardMaterial({ map: TEX.ceiling(HX * 2 / 1.2, HZ * 2 / 1.2), roughness: 1 });
  const c1 = mesh(new THREE.PlaneGeometry(HX * 2, HZ * 2), ceilMat, 0, H, 0, scene, false); c1.rotation.x = Math.PI / 2;
  const c2 = mesh(new THREE.PlaneGeometry(lw + 0.4, ld), new THREE.MeshStandardMaterial({ map: TEX.ceiling(lw / 1.2, ld / 1.2), roughness: 1 }), lcx - 0.2, H, 0, scene, false); c2.rotation.x = Math.PI / 2;
  const panelMat = glow(0xfdfdff, 1.7);
  const panel = (x, z, w = 2.4, d = 1.2) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), panelMat); p.rotation.x = Math.PI / 2; p.position.set(x, H - 0.012, z); scene.add(p);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.12, d + 0.12), M.metal); f.rotation.x = Math.PI / 2; f.position.set(x, H - 0.006, z); scene.add(f);
  };
  for (let x = -12; x <= 12; x += 6) for (const z of [-6, -2, 2, 6]) panel(x, z);
  for (const x of [-28, -23.5, -19]) for (const z of [-2, 2]) panel(x, z, 1.8, 1.2);

  // walls
  const wallX = (x, z0, z1, m = M.wall, y0 = 0, y1 = H) => box(0.2, y1 - y0, z1 - z0, m, x, (y0 + y1) / 2, (z0 + z1) / 2, scene);
  const wallZ = (z, x0, x1, m = M.wall, y0 = 0, y1 = H) => box(x1 - x0, y1 - y0, 0.2, m, (x0 + x1) / 2, (y0 + y1) / 2, z, scene);
  wallZ(-HZ - 0.1, -HX, HX); wallZ(HZ + 0.1, -HX, HX); wallX(HX + 0.1, -HZ, HZ, M.navy);
  wallX(-HX, -HZ, -DOOR); wallX(-HX, DOOR, HZ); wallX(-HX, -DOOR, DOOR, M.wall, 2.55, H);
  wallZ(LOBBY.z0 - 0.1, LOBBY.x0, LOBBY.x1 - 0.1, M.wall); wallZ(LOBBY.z1 + 0.1, LOBBY.x0, ODOOR.x0, M.navy); wallZ(LOBBY.z1 + 0.1, ODOOR.x0, ODOOR.x1, M.navy, 2.5, H); wallZ(LOBBY.z1 + 0.1, ODOOR.x1, -HX, M.navy); wallX(LOBBY.x0 - 0.1, LOBBY.z0, OFFICE_Z1);
  wallZ(OFFICE_Z1 + 0.1, LOBBY.x0, LOBBY.x1, M.navy);
  solid(-HX - 0.15, -HX + 0.15, -HZ, -DOOR); solid(-HX - 0.15, -HX + 0.15, DOOR, HZ);
  solid(LOBBY.x0 - 1, LOBBY.x1 - 0.1, -HZ - 1, LOBBY.z0); solid(LOBBY.x0 - 1, ODOOR.x0, LOBBY.z1, LOBBY.z1 + 0.2); solid(ODOOR.x1, -HX, LOBBY.z1, LOBBY.z1 + 0.2);
  // door frame
  for (const s of [-1, 1]) box(0.3, 2.55, 0.12, M.trim, -HX, 1.275, s * DOOR, scene);
  box(0.3, 0.12, DOOR * 2 + 0.12, M.trim, -HX, 2.55, 0, scene);
  // trim bands and baseboards
  const band = (len, x, z, ry, y, h, m = M.trim) => { const b = box(len, h, 0.05, m, x, y, z, scene, false); b.rotation.y = ry; };
  for (const [z, ry] of [[-HZ + 0.02, 0], [HZ - 0.02, 0]]) { band(HX * 2, 0, z, ry, H - 0.2, 0.4); band(HX * 2, 0, z, ry, 0.07, 0.14); }
  band(HZ * 2, HX - 0.02, 0, Math.PI / 2, 0.07, 0.14); band(HZ * 2, -HX + 0.12, 0, Math.PI / 2, H - 0.2, 0.4);
  for (const z of [LOBBY.z0 + 0.02, LOBBY.z1 - 0.02]) { band(lw, lcx, z, 0, 0.07, 0.14); band(lw, lcx, z, 0, H - 0.15, 0.3); }
  // LED strips that glow
  const led = glow(0xff1a26, 2.4); discoMats.push(led);
  for (const z of [-HZ + 0.05, HZ - 0.05]) box(HX * 2, 0.035, 0.03, led, 0, H - 0.42, z, scene, false);
  box(0.03, 0.035, HZ * 2, glow(0xf4c95d, 2.2), HX - 0.05, H - 0.42, 0, scene, false);

  // north and south walls: navy panel behind each desk, posters and wood slats between
  const slatMat = (rx) => new THREE.MeshStandardMaterial({ map: TEX.slats(rx), roughness: 0.55 });
  let seed = 1;
  // every wall spot on the floor gets one of the real plaques; spares get the label poster
  const floorPlaques = PLAQUES.map((p, i) => plaqueTexture(p, i));
  const brandPoster = textTexture(400, 536, (g, w, h) => { g.fillStyle = '#0a0506'; g.fillRect(0, 0, w, h); });
  { const img = new Image(); img.onload = () => brandPoster.redraw((g, w, h) => { g.fillStyle = '#0a0506'; g.fillRect(0, 0, w, h); const iw = w - 50, ih = iw * img.height / img.width; g.shadowColor = '#ff1a26'; g.shadowBlur = 24; g.drawImage(img, 25, (h - ih) / 2, iw, ih); g.shadowBlur = 0; }); img.src = 'brand/logo.png'; }
  const wallArt = () => (floorPlaques.length ? floorPlaques.shift() : brandPoster.t);
  for (const z of [-HZ + 0.03, HZ - 0.03]) {
    const face = z < 0 ? 0 : Math.PI;
    for (const x of [-9, -3, 3, 9]) { const p = box(3.0, H - 0.6, 0.04, M.navy, x, (H - 0.6) / 2 + 0.14, z, scene, false); p.receiveShadow = true; }
    for (const x of [-12, -6, 0, 6, 12]) {
      if (x === 0) { const s = mesh(new THREE.PlaneGeometry(2.6, H - 0.74), slatMat(9), x, (H - 0.6) / 2 + 0.14, z + (z < 0 ? 0.03 : -0.03), scene, false); s.rotation.y = face; continue; }
      const fz = z + (z < 0 ? 0.05 : -0.05);
      box(1.12, 1.46, 0.05, M.trim, x, 1.85, fz, scene);
      plane(1.0, 1.34, wallArt(), x, 1.85, fz + (z < 0 ? 0.03 : -0.03), face, scene, true);
    }
  }
  // inside west wall of the floor
  const floorSign = textTexture(1024, 256, (g, w, h) => {
    g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.font = 'italic 900 150px Barlow Condensed, system-ui'; g.fillText('THE FLOOR', 20, h * 0.44);
    g.fillStyle = '#ff3a44'; g.font = '700 40px Barlow Condensed, system-ui'; g.fillText('DESKS 01 TO 08', 26, h * 0.86);
  });
  box(0.04, H - 0.6, 6.6, M.navy, -HX + 0.12, (H - 0.6) / 2 + 0.14, -5.2, scene, false);
  plane(4.6, 1.15, floorSign.t, -HX + 0.15, 2.1, -5.2, Math.PI / 2);
  const s2 = mesh(new THREE.PlaneGeometry(3.0, H - 0.74), slatMat(10), -HX + 0.13, (H - 0.6) / 2 + 0.14, 4.0, scene, false); s2.rotation.y = Math.PI / 2;
  box(0.05, 1.46, 1.12, M.trim, -HX + 0.13, 1.85, 7.2, scene); plane(1.0, 1.34, wallArt(), -HX + 0.17, 1.85, 7.2, Math.PI / 2, scene, true);

  // coffee bar in the corner of the floor
  rbox(0.75, 0.95, 2.6, 0.03, M.teal, -HX + 0.55, 0.475, -7.4, scene); box(0.82, 0.05, 2.7, M.wood, -HX + 0.55, 0.97, -7.4, scene);
  solid(-HX, -HX + 0.98, -8.8, -6.0);
  rbox(0.32, 0.42, 0.3, 0.03, M.plastic, -HX + 0.5, 1.2, -8.0, scene); cyl(0.07, 0.06, 0.14, mat(0x88aacc, { transparent: true, opacity: 0.5, roughness: 0.1 }), -HX + 0.55, 1.06, -8.0, scene);
  for (let i = 0; i < 4; i++) cyl(0.045, 0.038, 0.09, i % 2 ? M.white : mat(0xff6a3d), -HX + 0.45 + (i % 2) * 0.14, 1.04, -7.0 + Math.floor(i / 2) * 0.16, scene, 12);
  // water station on the bar: jug dispenser, cup stack, drip tray
  { const wx = -HX + 0.5, wz = -6.45, glass = mat(0x7fc4ff, { transparent: true, opacity: 0.55, roughness: 0.05 });
    rbox(0.3, 0.34, 0.3, 0.03, M.white, wx, 1.17, wz, scene); cyl(0.13, 0.13, 0.34, glass, wx, 1.52, wz, scene, 20); cyl(0.06, 0.13, 0.06, glass, wx, 1.72, wz, scene, 20);
    box(0.03, 0.05, 0.03, mat(0x2f7fe0), wx + 0.17, 1.2, wz - 0.06, scene, false); box(0.03, 0.05, 0.03, mat(0xe23b3b), wx + 0.17, 1.2, wz + 0.06, scene, false);
    box(0.16, 0.015, 0.2, M.metal, wx + 0.22, 1.005, wz, scene, false);
    for (let i = 0; i < 5; i++) cyl(0.04, 0.032, 0.08, M.white, wx + 0.05, 1.04 + i * 0.016, wz + 0.36, scene, 12);
    const ws = textTexture(256, 64, (g, w, h) => { g.fillStyle = '#0a0506'; g.fillRect(0, 0, w, h); g.fillStyle = '#7fc4ff'; g.font = '900 40px Barlow Condensed, system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('WATER', w / 2, h / 2 + 2); });
    plane(0.6, 0.15, ws.t, -HX + 0.12, 2.0, wz, Math.PI / 2); }
  // water cooler
  rbox(0.36, 1.0, 0.36, 0.04, M.white, -HX + 0.45, 0.5, 2.3, scene); cyl(0.15, 0.15, 0.4, mat(0x9fd3ff, { transparent: true, opacity: 0.55, roughness: 0.05 }), -HX + 0.45, 1.2, 2.3, scene);
  solid(-HX, -HX + 0.7, 2.0, 2.6);

  // lounge
  const rug = mesh(new THREE.CircleGeometry(3.1, 48), mat(0x120608, { roughness: 1 }), 0, 0.006, 0, scene, false); rug.rotation.x = -Math.PI / 2;
  rbox(1.5, 0.08, 0.8, 0.03, M.wood, 0, 0.4, 0, scene);
  for (const [x, z] of [[-0.6, -0.3], [0.6, -0.3], [-0.6, 0.3], [0.6, 0.3]]) cyl(0.025, 0.02, 0.38, M.dark, x, 0.19, z, scene, 8);
  const plaque = cyl(0.2, 0.2, 0.015, M.gold, 0.2, 0.45, 0, scene, 32); plaque.rotation.y = 0.4;
  rbox(0.3, 0.02, 0.22, 0.008, M.dark, -0.35, 0.45, 0.1, scene);
  solid(-0.75, 0.75, -0.4, 0.4);
  for (const s of [-1, 1]) {
    rbox(0.95, 0.3, 2.2, 0.1, M.couch, s * 2.1, 0.3, 0, scene);
    rbox(0.3, 0.7, 2.2, 0.12, M.couch, s * 2.48, 0.55, 0, scene);
    for (const z of [-0.98, 0.98]) rbox(0.95, 0.5, 0.26, 0.1, M.couch, s * 2.1, 0.45, z, scene);
    for (const z of [-0.47, 0.47]) rbox(0.72, 0.16, 0.84, 0.07, M.couch, s * 2.02, 0.5, z, scene);
    solid(s * 2.15 - 0.55, s * 2.15 + 0.55, -1.12, 1.12);
  }
  for (const [x, z, sc] of [[-15, 8, 1.2], [15, 8, 1.2], [15, -8, 1.2], [-3.9, 0, 1], [3.9, 0, 1], [-27.4, 3.7, 1.1]]) makePlant(x, z, sc);

  // ---------- lobby ----------
  // neon label sign on the south wall
  const neon = textTexture(1024, 256, (g, w, h) => {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    fitText(g, LABEL, w - 60, 130, 900);
    g.shadowColor = '#ff1a26'; g.shadowBlur = 26; g.fillStyle = '#ffd0d0'; g.fillText(LABEL, w / 2, h * 0.45); g.fillText(LABEL, w / 2, h * 0.45);
    g.shadowBlur = 0; g.fillStyle = '#ffffff'; g.font = '700 36px Barlow Condensed, system-ui'; g.fillText('MAKE HITS OR GET HIT', w / 2, h * 0.86);
  });
  const neonMesh = plane(6.2, 1.55, neon.t, lcx, 2.15, LOBBY.z1 - 0.02, Math.PI);
  neonMesh.material.color.multiplyScalar(1.9);
  if (LABEL === 'BIGHEAD MUSIC GROUP') {
    // the real logo on the wall, with a red glow behind it and the motto under it
    const logo = textTexture(850, 682);
    const img = new Image();
    img.onload = () => logo.redraw((g, w, h) => { g.shadowColor = '#ff1a26'; g.shadowBlur = 34; g.drawImage(img, 30, 24, w - 60, h - 48); g.shadowBlur = 0; g.drawImage(img, 30, 24, w - 60, h - 48); });
    img.src = 'brand/logo.png';
    neon.redraw((g, w, h) => { g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.font = '700 36px Barlow Condensed, system-ui'; g.fillText('MAKE HITS OR GET HIT', w / 2, h * 0.86); });
    neonMesh.position.y = 1.6;
    plane(2.6, 2.09, logo.t, lcx, 2.32, LOBBY.z1 - 0.03, Math.PI).material.color.multiplyScalar(1.5);
    // and again in the boss's office (the far wall of the floor belongs to the vault)
    plane(2.3, 1.85, logo.t, LOBBY.x0 + 0.03, 2.1, 9, Math.PI / 2).material.color.multiplyScalar(1.4);
  }
  // bench under it
  rbox(3.2, 0.1, 0.5, 0.03, M.wood, lcx, 0.46, LOBBY.z1 - 0.4, scene);
  for (const dx of [-1.3, 1.3]) rbox(0.08, 0.44, 0.44, 0.02, M.dark, lcx + dx, 0.22, LOBBY.z1 - 0.4, scene);
  solid(lcx - 1.65, lcx + 1.65, LOBBY.z1 - 0.7, LOBBY.z1);
  // elevator on the west wall and the incident board
  for (const s of [-1, 1]) box(0.06, 2.3, 0.78, M.metal, LOBBY.x0 + 0.04, 1.15, -2.6 + s * 0.4, scene);
  box(0.08, 2.42, 1.74, M.trim, LOBBY.x0 + 0.02, 1.21, -2.6, scene);
  box(0.04, 0.16, 0.1, glow(0x6ff0b4, 1.8), LOBBY.x0 + 0.06, 1.25, -1.55, scene, false);
  const incident = textTexture(640, 400);
  box(0.06, 1.3, 2.06, M.trim, LOBBY.x0 + 0.03, 1.8, 1.9, scene);
  plane(1.96, 1.2, incident.t, LOBBY.x0 + 0.07, 1.8, 1.9, Math.PI / 2);
  // ---------- the CEO office, through the door at the end of the neon wall ----------
  const OZ = OFFICE_Z1, oz0 = LOBBY.z1 + 0.2, ocz = (oz0 + OZ) / 2, od = OZ - oz0;
  const oFloor = mesh(new THREE.PlaneGeometry(lw + 0.4, od + 0.4), surf(new THREE.MeshStandardMaterial({ map: TEX.wood(8, 5), roughness: 0.45 }), 'planks', (lw + 0.4) / 2.6, (od + 0.4) / 2.6), lcx - 0.2, 0.002, ocz, scene, false);
  oFloor.rotation.x = -Math.PI / 2;
  const oCeil = mesh(new THREE.PlaneGeometry(lw + 0.4, od + 0.4), new THREE.MeshStandardMaterial({ map: TEX.ceiling(lw / 1.2, od / 1.2), roughness: 1 }), lcx - 0.2, H, ocz, scene, false);
  oCeil.rotation.x = Math.PI / 2;
  for (const x of [-28, -23.5, -19]) for (const z of [6.8, 10.9]) panel(x, z, 1.8, 1.2);
  wallX(-HX, HZ, OZ + 0.2); solid(-HX - 0.15, -HX + 3, HZ, OZ + 1);
  // double wooden doors, standing open into the office
  const walnut = surf(new THREE.MeshStandardMaterial({ map: TEX.wood(1, 2, '#6a3d22'), roughness: 0.45 }), 'grain', 1, 2);
  const dmid = (ODOOR.x0 + ODOOR.x1) / 2, dw = ODOOR.x1 - ODOOR.x0, dzw = LOBBY.z1 + 0.1;
  for (const x of [ODOOR.x0, ODOOR.x1]) box(0.16, 2.5, 0.34, walnut, x, 1.25, dzw, scene);
  box(dw + 0.32, 0.16, 0.34, walnut, dmid, 2.58, dzw, scene);
  box(dw + 0.5, 0.05, 0.4, M.gold, dmid, 2.68, dzw, scene, false);
  for (const s of [-1, 1]) {
    const leaf = new THREE.Group();
    leaf.position.set(s < 0 ? ODOOR.x0 + 0.08 : ODOOR.x1 - 0.08, 0, dzw + 0.14);
    leaf.rotation.y = s * 1.2; // swung open
    scene.add(leaf);
    const lw2 = dw / 2 - 0.1;
    box(lw2, 2.42, 0.06, walnut, -s * lw2 / 2, 1.21, 0, leaf);
    for (const y of [0.62, 1.72]) for (const f of [-1, 1]) box(lw2 - 0.24, y < 1 ? 0.8 : 1.0, 0.012, walnut, -s * lw2 / 2, y, f * 0.034, leaf, false);
    for (const f of [-1, 1]) { box(0.035, 0.34, 0.035, M.gold, -s * (lw2 - 0.12), 1.1, f * 0.07, leaf, false); for (const y of [0.96, 1.24]) box(0.035, 0.035, 0.07, M.gold, -s * (lw2 - 0.12), y, f * 0.045, leaf, false); }
    const hx2 = leaf.position.x; solid(Math.min(hx2, hx2 - s * 0.33) - 0.02, Math.max(hx2, hx2 - s * 0.33) + 0.02, dzw + 0.1, dzw + 0.95);
  }
  const ceoSign = textTexture(512, 128, (g, w, h) => {
    g.fillStyle = '#0e0e11'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e9c46a'; g.font = '900 70px Barlow Condensed, system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('CEO OFFICE', w / 2, h / 2 + 3);
  });
  plane(1.5, 0.375, ceoSign.t, (ODOOR.x0 + ODOOR.x1) / 2, 3.0, LOBBY.z1 - 0.02, Math.PI);
  box(lw, 0.035, 0.03, glow(0xf4c95d, 2.2), lcx, H - 0.42, OZ - 0.05, scene, false);
  band(lw, lcx, OZ - 0.02, 0, 0.07, 0.14); band(lw, lcx, oz0 + 0.02, 0, 0.07, 0.14);
  const dx = lcx, dzk = OZ - 2.0; // desk center
  const oRug = mesh(new THREE.CircleGeometry(3.0, 48), mat(0x7a0f16, { roughness: 1 }), dx, 0.008, dzk - 1.6, scene, false); oRug.rotation.x = -Math.PI / 2;
  // the big desk
  rbox(3.0, 0.08, 1.2, 0.02, M.wood, dx, 0.8, dzk, scene);
  for (const s of [-1, 1]) rbox(0.6, 0.76, 1.05, 0.02, M.dark, dx + s * 1.1, 0.38, dzk, scene);
  box(1.6, 0.5, 0.04, M.dark, dx, 0.5, dzk - 0.48, scene);
  solid(dx - 1.55, dx + 1.55, dzk - 0.62, dzk + 0.62);
  const plate = textTexture(512, 110, (g, w, h) => {
    g.fillStyle = '#d9a93a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1b1407'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, 'THE BOSS', w - 40, 76, 900); g.fillText('THE BOSS', w / 2, h / 2 + 3);
  });
  box(0.62, 0.14, 0.06, M.gold, dx, 0.91, dzk - 0.45, scene); plane(0.58, 0.12, plate.t, dx, 0.91, dzk - 0.485, Math.PI);
  rbox(0.42, 0.02, 0.3, 0.008, M.metal, dx - 0.7, 0.85, dzk + 0.05, scene); const lid = rbox(0.42, 0.28, 0.015, 0.006, M.metal, dx - 0.7, 0.98, dzk + 0.22, scene); lid.rotation.x = 0.25;
  const cash = mat(0x4f9a5c, { roughness: 0.8 });
  for (let k = 0; k < 5; k++) rbox(0.17, 0.035, 0.08, 0.006, cash, dx - 1.15 + (k % 2) * 0.19, 0.86 + Math.floor(k / 2) * 0.036, dzk - 0.2, scene);
  // the tins
  const tinTop = textTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#f4f6f8'; g.beginPath(); g.arc(w / 2, h / 2, w / 2, 0, 7); g.fill();
    g.fillStyle = '#12a5b8'; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 14, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.font = 'italic 900 96px Barlow Condensed, system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ZYN', w / 2, h / 2 + 4);
  });
  const zynPos = new THREE.Vector3(dx + 0.65, 0.86, dzk - 0.32);
  const tin = (x, y, z) => { cyl(0.095, 0.095, 0.04, M.white, x, y, z, scene, 28); const lab = mesh(new THREE.CircleGeometry(0.09, 28), new THREE.MeshBasicMaterial({ map: tinTop.t }), x, y + 0.0215, z, scene, false); lab.rotation.x = -Math.PI / 2; lab.rotation.z = Math.PI; };
  tin(-0.12, 0.46, -0.18); tin(0.42, 0.46, 0.22); // on the lounge table too
  tin(zynPos.x, 0.86, zynPos.z); tin(zynPos.x + 0.24, 0.86, zynPos.z + 0.1); tin(zynPos.x + 0.24, 0.9, zynPos.z + 0.1);
  // intercom on the desk
  rbox(0.2, 0.07, 0.16, 0.012, M.plastic, dx + 1.2, 0.875, dzk + 0.1, scene); cyl(0.022, 0.022, 0.02, glow(0xe23b3b, 2.2), dx + 1.24, 0.92, dzk + 0.08, scene, 12);
  box(0.09, 0.004, 0.09, M.metal, dx + 1.15, 0.912, dzk + 0.12, scene, false);
  // basketball hoop on the wall by the door, balls by the couch
  const hx = LOBBY.x0 + 4.6, hoopPos = new THREE.Vector3(hx, 2.55, oz0 + 0.42);
  box(1.15, 0.78, 0.04, M.white, hx, 2.85, oz0 + 0.06, scene); box(0.44, 0.32, 0.045, mat(0xe23b3b), hx, 2.72, oz0 + 0.065, scene, false); box(0.38, 0.26, 0.05, M.white, hx, 2.72, oz0 + 0.066, scene, false);
  const rim = mesh(new THREE.TorusGeometry(0.23, 0.016, 8, 28), mat(0xff6a1a, { roughness: 0.4 }), hx, 2.55, oz0 + 0.42, scene, false); rim.rotation.x = Math.PI / 2;
  const net = mesh(new THREE.CylinderGeometry(0.225, 0.14, 0.34, 12, 3, true), new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.7 }), hx, 2.38, oz0 + 0.42, scene, false);
  box(0.05, 0.05, 0.2, M.metal, hx, 2.55, oz0 + 0.14, scene, false);
  const ballM = mat(0xe2681c, { roughness: 0.85 });
  rbox(0.7, 0.3, 0.4, 0.02, M.dark, hx, 0.15, 10.4, scene); for (const k of [-1, 1]) ball(0.15, ballM, hx + k * 0.17, 0.45, 10.4, scene, 16);
  solid(hx - 0.4, hx + 0.4, 10.15, 10.65);
  // boss chair
  const bz = dzk + 1.0;
  rbox(0.7, 0.14, 0.66, 0.05, M.dark, dx, 0.52, bz, scene); const bb = rbox(0.7, 1.05, 0.14, 0.05, M.dark, dx, 1.1, bz + 0.32, scene); bb.rotation.x = 0.1;
  cyl(0.04, 0.04, 0.4, M.gold, dx, 0.26, bz, scene, 10); cyl(0.3, 0.3, 0.04, M.gold, dx, 0.04, bz, scene, 20);
  for (const s of [-1, 1]) rbox(0.08, 0.06, 0.5, 0.02, M.gold, dx + s * 0.38, 0.74, bz, scene);
  solid(dx - 0.4, dx + 0.4, bz - 0.32, OZ);
  // the real plaques
  const plaqueFrame = mat(0x2a2114, { roughness: 0.4, metalness: 0.4 });
  PLAQUES.slice(0, 5).forEach((p, i) => {
    const x = dx + 3.2 - i * 1.6;
    box(1.12, 1.46, 0.05, plaqueFrame, x, 2.02, OZ - 0.04, scene);
    plane(1.0, 1.34, plaqueTexture(p, i), x, 2.02, OZ - 0.07, Math.PI, scene, true);
  });
  // lounge corner: couch, table, bean bags
  rbox(0.95, 0.3, 2.6, 0.1, M.couch, LOBBY.x0 + 0.6, 0.3, 8.2, scene); rbox(0.3, 0.7, 2.6, 0.12, M.couch, LOBBY.x0 + 0.22, 0.55, 8.2, scene);
  for (const z of [7.0, 9.4]) rbox(0.95, 0.5, 0.26, 0.1, M.couch, LOBBY.x0 + 0.6, 0.45, z, scene);
  solid(LOBBY.x0, LOBBY.x0 + 1.1, 6.8, 9.6);
  rbox(0.7, 0.06, 1.3, 0.02, M.wood, LOBBY.x0 + 2.0, 0.38, 8.2, scene); for (const z of [7.7, 8.7]) cyl(0.03, 0.03, 0.36, M.gold, LOBBY.x0 + 2.0, 0.18, z, scene, 8);
  solid(LOBBY.x0 + 1.65, LOBBY.x0 + 2.35, 7.55, 8.85);
  beanBag(-19.4, 11.6, 0xb3121c); beanBag(-18.0, 10.4, 0x1a1a1e); beanBag(LOBBY.x0 + 2.2, 10.6, 0xe9e6e2);
  tubeLight(LOBBY.x0 + 0.4, OZ - 0.4, 0xff1a26); tubeLight(-HX - 0.5, OZ - 0.4, 0xff1a26); tubeLight(LOBBY.x0 + 0.4, oz0 + 0.4, 0xffe9e2);
  // arcade cabinet on the east wall
  const ax = -HX - 0.55, az = 7.6;
  const cabM = mat(0x3a1f8a, { roughness: 0.5 });
  rbox(0.8, 1.05, 0.82, 0.02, cabM, ax, 0.525, az, scene); rbox(0.5, 0.95, 0.82, 0.02, cabM, ax + 0.15, 1.5, az, scene);
  rbox(0.62, 0.26, 0.86, 0.02, M.dark, ax + 0.09, 2.08, az, scene);
  const marquee = textTexture(256, 64, (g, w, h) => { g.fillStyle = '#ff4fa3'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = 'italic 900 50px Barlow Condensed, system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('PONG', w / 2, h / 2 + 3); });
  const mq = plane(0.8, 0.2, marquee.t, ax - 0.225, 2.08, az, -Math.PI / 2); mq.material.color.multiplyScalar(1.6);
  const pongTex = new THREE.CanvasTexture(document.getElementById('pong')); pongTex.colorSpace = THREE.SRGBColorSpace;
  box(0.04, 0.56, 0.72, M.dark, ax - 0.1, 1.5, az, scene, false);
  const scr = plane(0.64, 0.48, pongTex, ax - 0.125, 1.5, az, -Math.PI / 2); scr.material.color.multiplyScalar(1.3);
  const deck = rbox(0.34, 0.06, 0.82, 0.015, M.dark, ax - 0.5, 1.06, az, scene); deck.rotation.z = 0;
  cyl(0.012, 0.012, 0.1, M.metal, ax - 0.5, 1.13, az - 0.18, scene, 8); ball(0.035, mat(0xe23b3b, { roughness: 0.3 }), ax - 0.5, 1.19, az - 0.18, scene, 12);
  for (const k of [0, 1]) cyl(0.03, 0.03, 0.02, mat(k ? 0xf4c95d : 0x6ff0b4, { roughness: 0.3 }), ax - 0.5, 1.1, az + 0.1 + k * 0.12, scene, 14);
  solid(ax - 0.7, -HX, az - 0.45, az + 0.45);
  // gold speaker that plays the beats you signed
  const jx = LOBBY.x0 + 3.6, jz = OZ - 0.45;
  rbox(0.8, 1.5, 0.6, 0.04, M.dark, jx, 0.75, jz, scene); box(0.84, 0.04, 0.64, M.gold, jx, 1.52, jz, scene);
  for (const [y, r] of [[1.12, 0.2], [0.5, 0.3]]) { const c = cyl(r, r, 0.03, M.gold, jx, y, jz - 0.31, scene, 32); c.rotation.x = Math.PI / 2; const c2 = cyl(r * 0.8, r * 0.8, 0.035, M.rubber, jx, y, jz - 0.315, scene, 32); c2.rotation.x = Math.PI / 2; }
  solid(jx - 0.45, jx + 0.45, jz - 0.35, OZ);
  makePlant(LOBBY.x0 + 0.6, 5.3, 0.9); makePlant(-HX - 0.6, 9.6, 1.1);

  // ---------- more life on the studio floor ----------
  beanBag(-4.6, 2.5, 0xb3121c); beanBag(4.6, -2.5, 0x1a1a1e); beanBag(-4.4, -2.6, 0xe9e6e2); beanBag(4.5, 2.6, 0x7a0f16);
  tubeLight(HX - 0.45, HZ - 0.45, 0xff1a26); tubeLight(HX - 0.45, -HZ + 0.45, 0xffe9e2); tubeLight(-HX + 0.5, HZ - 0.45, 0xff1a26);
  for (const [x, z] of [[-1.2, -0.4], [0, 0.3], [1.2, -0.2]]) { cyl(0.006, 0.006, 0.9, M.dark, x, H - 0.45, z, scene, 6); ball(0.13, glow(0xffe2b0, 2.2), x, H - 0.98, z, scene, 14); }
  for (const s of [-1, 1]) { // speaker stacks by the vault
    rbox(0.7, 1.0, 0.6, 0.03, M.dark, HX - 0.5, 0.5, s * 5.0, scene); rbox(0.6, 0.7, 0.52, 0.03, M.plastic, HX - 0.5, 1.35, s * 5.0, scene);
    for (const [y, r] of [[0.5, 0.26], [1.35, 0.19]]) { const c = cyl(r, r, 0.03, M.rubber, HX - 0.81, y, s * 5.0, scene, 28); c.rotation.z = Math.PI / 2; const c2 = cyl(r * 0.45, r * 0.45, 0.04, M.gold, HX - 0.815, y, s * 5.0, scene, 20); c2.rotation.z = Math.PI / 2; }
    solid(HX - 0.9, HX, s * 5.0 - 0.35, s * 5.0 + 0.35);
  }
  const onAir = textTexture(256, 96, (g, w, h) => { g.fillStyle = '#e23b3b'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = '900 58px Barlow Condensed, system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ON AIR', w / 2, h / 2 + 3); });
  box(0.06, 0.4, 1.0, M.trim, -HX + 0.14, 2.95, 0, scene, false); const oa = plane(0.9, 0.32, onAir.t, -HX + 0.18, 2.95, 0, Math.PI / 2); oa.material.color.multiplyScalar(1.7);

  // ---------- more life in the lobby ----------
  const runner = mesh(new THREE.PlaneGeometry(lw - 2.5, 2.3), mat(0x120608, { roughness: 1 }), lcx + 0.9, 0.006, 0, scene, false); runner.rotation.x = -Math.PI / 2;
  for (const s of [-1, 1]) { // velvet ropes up to the studio door
    for (const x of (s > 0 ? [-22.4, -20.5] : [-20.5, -18.6, -16.7])) { cyl(0.035, 0.035, 0.95, M.gold, x, 0.475, s * 1.55, scene, 12); cyl(0.14, 0.16, 0.04, M.gold, x, 0.02, s * 1.55, scene, 16); ball(0.055, M.gold, x, 0.97, s * 1.55, scene, 10); solid(x - 0.1, x + 0.1, s * 1.55 - 0.1, s * 1.55 + 0.1); }
    const rope = mat(0x9a1f2e, { roughness: 0.8 });
    for (const x of (s > 0 ? [-21.45] : [-19.55, -17.65])) { const rp = cyl(0.022, 0.022, 1.86, rope, x, 0.84, s * 1.55, scene, 8); rp.rotation.z = Math.PI / 2; }
  }
  tubeLight(LOBBY.x0 + 0.4, LOBBY.z0 + 0.4, 0xff1a26); tubeLight(LOBBY.x0 + 0.4, LOBBY.z1 - 0.4, 0xff1a26);
  // vending machine
  const vx = LOBBY.x0 + 2.2, vz = LOBBY.z1 - 0.45;
  rbox(1.1, 1.95, 0.8, 0.03, mat(0xb3261e, { roughness: 0.45 }), vx, 0.975, vz, scene);
  const vend = textTexture(384, 512, (g, w, h) => {
    g.fillStyle = '#0d1422'; g.fillRect(0, 0, w, h);
    const cols = ['#ff7a1a', '#ffd23f', '#3fa7ff', '#39d98a', '#ff4fa3', '#f1f1f1'];
    for (let r = 0; r < 5; r++) { g.fillStyle = '#243049'; g.fillRect(10, 92 + r * 84, w - 20, 6); for (let c = 0; c < 5; c++) { g.fillStyle = r === 0 ? '#ff7a1a' : cols[(r * 2 + c) % 6]; g.fillRect(22 + c * 70, 24 + r * 84, 52, 66); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(22 + c * 70, 24 + r * 84, 52, 12); } }
    g.fillStyle = '#fff'; g.font = '900 15px Barlow Condensed, system-ui'; g.textAlign = 'center'; for (let c = 0; c < 5; c++) g.fillText('PUFFS', 48 + c * 70, 66);
  });
  const vf = plane(0.78, 1.25, vend.t, vx - 0.1, 1.15, vz - 0.405, Math.PI); vf.material.color.multiplyScalar(1.35);
  const vsign = textTexture(256, 64, (g, w, h) => { g.fillStyle = '#fff'; g.font = 'italic 900 46px Barlow Condensed, system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SNACKS', w / 2, h / 2 + 3); });
  plane(0.8, 0.2, vsign.t, vx - 0.1, 1.84, vz - 0.405, Math.PI);
  box(0.16, 0.3, 0.02, M.metal, vx + 0.42, 1.2, vz - 0.405, scene, false); box(0.7, 0.16, 0.02, M.dark, vx - 0.1, 0.3, vz - 0.405, scene, false);
  solid(vx - 0.6, vx + 0.6, vz - 0.45, LOBBY.z1);

  // sign over the door to the floor
  const way = textTexture(768, 128, (g, w, h) => {
    g.fillStyle = '#17090c'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff'; g.font = '800 62px Barlow Condensed, system-ui'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText('STUDIO FLOOR  \u2192', w / 2, h / 2 + 3);
  });
  plane(2.7, 0.45, way.t, -HX - 0.11, 2.92, 0, -Math.PI / 2);

  // lights
  scene.add(new THREE.HemisphereLight(0xf4f6ff, 0x6f74c9, 0.7));
  const sun = new THREE.DirectionalLight(0xffffff, 1.05);
  sun.position.set(-1, 14, 3); sun.target.position.set(-4, 0, 0); scene.add(sun.target);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -30, right: 23, top: 16, bottom: -16, near: 1, far: 30 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 2;
  scene.add(sun);
  return { incident, zyn: zynPos, zyn2: new THREE.Vector3(-0.12, 0.48, -0.18), water: new THREE.Vector3(-HX + 0.55, 1.25, -6.45), cooler: new THREE.Vector3(-HX + 0.45, 1.15, 2.3), pongTex, laptop: new THREE.Vector3(dx - 0.7, 0.98, dzk + 0.1), intercom: new THREE.Vector3(dx + 1.2, 0.9, dzk + 0.1), callSpot: new THREE.Vector3(dx, 0, dzk - 1.9), hoop: hoopPos, balls: new THREE.Vector3(hx, 0.5, 10.4), arcade: new THREE.Vector3(ax - 0.3, 1.4, az), juke: new THREE.Vector3(jx, 1.1, jz - 0.3), vend: new THREE.Vector3(vx, 1.2, vz - 0.4) };
}

function beanBag(x, z, color) {
  const m = mat(color, { roughness: 1 });
  const a = ball(0.56, m, x, 0.27, z, scene, 18); a.scale.set(1, 0.5, 1);
  const b = ball(0.4, m, x + 0.08, 0.46, z + 0.14, scene, 16); b.scale.set(1, 0.62, 0.9);
  solid(x - 0.4, x + 0.4, z - 0.4, z + 0.4);
}
let haloTex = null;
// a glowing tube that stands in a corner, with a soft halo around it
function tubeLight(x, z, color) {
  if (!haloTex) haloTex = textTexture(128, 128, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(0.35, 'rgba(255,255,255,.28)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }).t;
  cyl(0.13, 0.15, 0.05, M.dark, x, 0.025, z, scene, 16);
  const tube = mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.9, 10), glow(color, 2.6), x, 1.0, z, scene, false);
  discoMats.push(tube.material);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.55 }));
  halo.scale.set(2.8, 3.6, 1); halo.position.set(x, 1.15, z); scene.add(halo);
}
function makePlant(x, z, sc = 1) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(sc); scene.add(g);
  cyl(0.24, 0.17, 0.46, M.pot, 0, 0.23, 0, g, 20);
  cyl(0.22, 0.22, 0.02, mat(0x3a2a1c), 0, 0.455, 0, g, 20);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + (i % 2) * 0.3, tilt = 0.25 + (i % 3) * 0.22, len = 0.55 + (i % 4) * 0.13;
    const piv = new THREE.Group(); piv.position.y = 0.45; piv.rotation.set(0, a, 0); g.add(piv);
    const leaf = mesh(new THREE.SphereGeometry(0.5, 10, 8), i % 2 ? M.plant : M.plant2, 0, len / 2, 0, piv);
    leaf.scale.set(0.2, len, 0.045);
    piv.rotation.z = tilt;
  }
  solid(x - 0.27 * sc, x + 0.27 * sc, z - 0.27 * sc, z + 0.27 * sc);
}

// ---------- the vault wall ----------
export function buildVault() {
  const slots = [];
  const head = textTexture(1024, 220, (g, w, h) => {
    g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.font = 'italic 900 130px Barlow Condensed, system-ui'; g.fillText('THE VAULT', 20, h * 0.42);
    g.fillStyle = '#e9c46a'; g.font = '700 34px Barlow Condensed, system-ui'; g.fillText('EVERY BEAT THE BOSS SIGNED', 26, h * 0.86);
  });
  plane(4.2, 0.9, head.t, HX - 0.03, 2.72, 0, -Math.PI / 2);
  for (let i = 0; i < 18; i++) {
    const col = i % 6, row = Math.floor(i / 6);
    const g = new THREE.Group();
    g.position.set(HX - 0.06, 1.98 - row * 0.74, -5 + col * 2);
    rbox(0.03, 0.66, 0.66, 0.01, M.trim, 0.02, 0, 0, g);
    const disc = cyl(0.25, 0.25, 0.015, M.gold, -0.01, 0.04, 0, g, 48); disc.rotation.z = Math.PI / 2;
    const hub = cyl(0.085, 0.085, 0.02, M.dark, -0.012, 0.04, 0, g, 24); hub.rotation.z = Math.PI / 2;
    const tex = textTexture(384, 80);
    plane(0.6, 0.125, tex.t, -0.02, -0.26, 0, -Math.PI / 2, g);
    g.visible = false;
    scene.add(g);
    slots.push({ g, tex, id: null });
  }
  return slots;
}

// ---------- desks ----------
export function buildDesk(seat, i) {
  const g = new THREE.Group();
  g.position.set(seat.x, 0, seat.z);
  g.rotation.y = seat.rot;
  g.updateMatrixWorld(true);
  scene.add(g);
  const r = rng(i * 97 + 5);
  // cubicle
  rbox(2.9, 1.55, 0.09, 0.02, M.cubicle, 0, 0.775, -1.6, g);
  box(2.94, 0.05, 0.12, M.cubTrim, 0, 1.56, -1.6, g);
  for (const s of [-1, 1]) { rbox(0.09, 1.35, 1.7, 0.02, M.cubicle, s * 1.45, 0.675, -0.8, g); box(0.12, 0.05, 1.72, M.cubTrim, s * 1.45, 1.36, -0.8, g); }
  // acoustic foam and sticky notes
  const foam = mat(0x1a2a30, { roughness: 1 });
  for (let k = 0; k < 3; k++) rbox(0.36, 0.36, 0.05, 0.02, foam, -1.1 + k * 0.4, 1.25, -1.53, g, false);
  const notes = [0xffd166, 0xff6a3d, 0x6ff0b4, 0xf8f1e0];
  for (let k = 0; k < 3; k++) { const n = box(0.11, 0.11, 0.004, mat(notes[Math.floor(r() * 4)]), 0.85 + (k % 2) * 0.16, 1.12 + Math.floor(k / 2) * 0.16 + r() * 0.04, -1.55, g, false); n.rotation.z = (r() - 0.5) * 0.3; }
  // desk
  rbox(2.5, 0.05, 1.0, 0.015, M.wood, 0, 0.75, -1.05, g);
  for (const s of [-1, 1]) { box(0.05, 0.72, 0.05, M.dark, s * 1.18, 0.36, -0.62, g); box(0.05, 0.72, 0.05, M.dark, s * 1.18, 0.36, -1.48, g); }
  rbox(0.46, 0.6, 0.62, 0.02, M.white, -0.9, 0.31, -1.1, g);
  for (let k = 0; k < 3; k++) box(0.2, 0.015, 0.01, M.metal, -0.9, 0.14 + k * 0.19, -0.785, g, false);
  // mat, monitor
  rbox(1.25, 0.008, 0.5, 0.003, mat(0x1f2a44, { roughness: 1 }), -0.1, 0.78, -0.92, g, false);
  rbox(1.08, 0.64, 0.045, 0.02, M.plastic, -0.1, 1.33, -1.36, g);
  box(0.07, 0.3, 0.05, M.plastic, -0.1, 0.94, -1.39, g); rbox(0.4, 0.02, 0.24, 0.008, M.plastic, -0.1, 0.785, -1.36, g);
  const screen = textTexture(384, 216);
  const sp = plane(1.02, 0.58, screen.t, -0.1, 1.33, -1.336, 0, g);
  sp.material.color.multiplyScalar(1.25);
  // pc tower with a status light
  rbox(0.24, 0.52, 0.5, 0.02, M.plastic, 0.98, 1.04, -1.2, g);
  const lamp = box(0.02, 0.4, 0.012, glow(0x6ff0b4, 2.6), 0.9, 1.04, -0.947, g, false);
  const ring = mesh(new THREE.TorusGeometry(0.07, 0.008, 8, 24), glow(0xffffff, 1.6), 1.0, 1.14, -0.946, g, false);
  ring.userData.dyn = true; lamp.userData.dyn = true;
  // studio speakers
  for (const x of [-0.82, 0.62]) {
    rbox(0.22, 0.36, 0.24, 0.02, M.plastic, x, 0.96, -1.3, g);
    const c1 = mesh(new THREE.CircleGeometry(0.075, 20), mat(0xf2c14e, { roughness: 0.4, metalness: 0.3 }), x, 0.9, -1.178, g, false);
    const c2 = mesh(new THREE.CircleGeometry(0.03, 14), M.metal, x, 1.06, -1.178, g, false);
  }
  // midi keyboard with real looking keys
  rbox(0.86, 0.045, 0.27, 0.012, M.plastic, -0.1, 0.805, -0.84, g);
  const keysTex = textTexture(512, 96, (c, w, h) => {
    c.fillStyle = '#f4f2ec'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#b9b6ad'; for (let k = 0; k <= 28; k++) c.fillRect(k * (w / 28) - 1, 0, 2, h);
    c.fillStyle = '#111'; for (let k = 0; k < 28; k++) if (![2, 6].includes(k % 7)) c.fillRect((k + 1) * (w / 28) - 6, 0, 12, h * 0.6);
  });
  const kp = mesh(new THREE.PlaneGeometry(0.8, 0.15), new THREE.MeshStandardMaterial({ map: keysTex.t, roughness: 0.3 }), -0.1, 0.829, -0.8, g, false); kp.rotation.x = -Math.PI / 2;
  for (let k = 0; k < 8; k++) cyl(0.012, 0.012, 0.012, k % 3 ? M.metal : mat(0xff6a3d), -0.44 + k * 0.05, 0.833, -0.93, g, 10);
  // mouse, mug, notebook
  rbox(0.06, 0.03, 0.1, 0.014, M.white, 0.55, 0.795, -0.8, g);
  if (r() < 0.75) { cyl(0.042, 0.036, 0.095, r() < 0.5 ? M.white : mat(0xff6a3d), 0.78, 0.825, -0.78, g, 14); const hd = mesh(new THREE.TorusGeometry(0.028, 0.008, 6, 12), M.white, 0.825, 0.825, -0.78, g); }
  if (r() < 0.6) { const nb = rbox(0.2, 0.02, 0.28, 0.006, mat([0xe2542f, 0x2a51c9, 0x1f1f24][Math.floor(r() * 3)]), -0.75, 0.79, -0.72, g); nb.rotation.y = (r() - 0.5) * 0.6; }
  // name sign on top of the cubicle
  for (const s of [-1, 1]) box(0.04, 0.34, 0.04, M.dark, s * 0.6, 1.74, -1.6, g);
  rbox(1.74, 0.62, 0.06, 0.02, M.trim, 0, 2.2, -1.6, g);
  const sign = textTexture(512, 176);
  plane(1.66, 0.56, sign.t, 0, 2.2, -1.565, 0, g);
  const bar = box(1.74, 0.03, 0.065, glow(0x6ff0b4, 2.4), 0, 1.875, -1.6, g, false);
  bar.userData.dyn = true;
  // ready marker and speech bubble
  const mark = new THREE.Mesh(new THREE.OctahedronGeometry(0.13), glow(0xf4c95d, 2.2));
  mark.position.set(0, 2.95, -0.3); mark.visible = false; mark.userData.dyn = true; g.add(mark);
  const bubble = textTexture(640, 256);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubble.t, transparent: true, depthTest: false }));
  sprite.scale.set(1.9, 0.76, 1); sprite.position.copy(g.localToWorld(new THREE.Vector3(0, 2.08, 0.1))); sprite.visible = false; overlay.add(sprite);

  if (seat.rot === 0) { solid(seat.x - 1.5, seat.x + 1.5, -HZ, seat.z - 0.55); solid(seat.x - 0.34, seat.x + 0.34, seat.z - 0.5, seat.z + 0.32); }
  else { solid(seat.x - 1.5, seat.x + 1.5, seat.z + 0.55, HZ); solid(seat.x - 0.34, seat.x + 0.34, seat.z - 0.32, seat.z + 0.5); }
  return { i, g, seat, screen, sign, lamp, ring, bar, mark, bubble, sprite };
}

// ---------- one time bake: glue everything that never moves into a few big meshes ----------
export function bake() {
  scene.updateMatrixWorld(true);
  const groups = new Map();
  (function walk(o) {
    if (!o.visible || o === camera || o.userData.dyn) return;
    if (o.isMesh && !o.children.length && !Array.isArray(o.material) && o.matrixWorld.determinant() > 0) {
      const k = o.material.uuid + (o.castShadow ? 'c' : '') + (o.receiveShadow ? 'r' : '');
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(o);
    }
    for (const c of o.children) walk(c);
  })(scene);
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const geos = list.map((o) => {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n);
      g.morphAttributes = {}; g.clearGroups();
      return g.applyMatrix4(o.matrixWorld);
    });
    if (geos.some((g) => !g.attributes.uv || !g.attributes.normal)) continue;
    const merged = mergeGeometries(geos);
    if (!merged) continue;
    const m = new THREE.Mesh(merged, list[0].material);
    m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow; m.matrixAutoUpdate = false;
    scene.add(m);
    for (const o of list) o.parent.remove(o);
    for (const g of geos) g.dispose();
  }
  renderer.shadowMap.needsUpdate = true;
}

// Same idea for one moving part of a person: its pieces become one mesh per color.
function fuse(node) {
  const groups = new Map();
  for (const o of node.children) {
    if (!o.isMesh || o.children.length || o.userData.dyn) continue;
    o.updateMatrix();
    if (o.matrix.determinant() <= 0) continue;
    if (!groups.has(o.material.uuid)) groups.set(o.material.uuid, []);
    groups.get(o.material.uuid).push(o);
  }
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const geos = list.map((o) => {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n);
      g.clearGroups();
      return g.applyMatrix4(o.matrix);
    });
    if (geos.some((g) => !g.attributes.uv || !g.attributes.normal)) continue;
    const merged = mergeGeometries(geos);
    if (!merged) continue;
    const m = new THREE.Mesh(merged, list[0].material);
    m.receiveShadow = true;
    node.add(m);
    for (const o of list) node.remove(o);
    for (const g of geos) g.dispose();
  }
}

// ---------- people ----------
const BLOB_GEO = new THREE.CircleGeometry(0.5, 24);
const BLOB_MAT = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false });
function faceTexture(skinHex, kind, eye) {
  return textTexture(256, 128, (g, w, h) => {
    g.fillStyle = css(skinHex); g.fillRect(0, 0, w, h);
    const cx = 192, ey = 56;
    g.fillStyle = 'rgba(255,90,90,.2)'; for (const s of [-1, 1]) { g.beginPath(); g.arc(cx + s * 27, 76, 9, 0, 7); g.fill(); }
    g.lineCap = 'round';
    for (const s of [-1, 1]) {
      const x = cx + s * 16;
      if (kind === 'ow') {
        g.strokeStyle = '#1a1210'; g.lineWidth = 3.5; g.beginPath(); g.moveTo(x - s * 7, ey - 6); g.lineTo(x + s * 5, ey); g.lineTo(x - s * 7, ey + 6); g.stroke();
      } else if (kind === 'happy') {
        g.strokeStyle = '#1a1210'; g.lineWidth = 3.5; g.beginPath(); g.arc(x, ey + 3, 7, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
      } else {
        const big = kind === 'scared';
        g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, ey, big ? 9.5 : 7.5, big ? 12 : 9.5, 0, 0, 7); g.fill();
        if (eye != null) { g.fillStyle = css(eye); g.beginPath(); g.arc(x, ey + (big ? 0 : 1), big ? 4.2 : 5.4, 0, 7); g.fill(); }
        g.fillStyle = '#1a1210'; g.beginPath(); g.arc(x, ey + (big ? 0 : 1), eye != null ? 2.6 : big ? 2.8 : 4.6, 0, 7); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 1.5, ey - 1.5, 1.4, 0, 7); g.fill();
      }
      // brows
      g.strokeStyle = '#1a1210'; g.lineWidth = 3.2; g.beginPath();
      if (kind === 'scared') { g.moveTo(x - s * 9, ey - 20); g.lineTo(x + s * 6, ey - 15); }
      else if (kind === 'ow') { g.moveTo(x - s * 9, ey - 13); g.lineTo(x + s * 7, ey - 19); }
      else { g.moveTo(x - 8, ey - 16); g.lineTo(x + 8, ey - 16 - (kind === 'happy' ? 2 : 0)); }
      g.stroke();
    }
    g.strokeStyle = '#1a1210'; g.fillStyle = '#3a1214'; g.lineWidth = 3;
    if (kind === 'ow') { g.beginPath(); g.ellipse(cx, 88, 8, 10, 0, 0, 7); g.fill(); }
    else if (kind === 'happy') { g.beginPath(); g.arc(cx, 80, 12, 0, Math.PI); g.closePath(); g.fill(); g.fillStyle = '#fff'; g.fillRect(cx - 9, 80, 18, 3.5); }
    else if (kind === 'scared') { g.beginPath(); g.moveTo(cx - 11, 88); g.quadraticCurveTo(cx - 5, 82, cx, 88); g.quadraticCurveTo(cx + 5, 94, cx + 11, 88); g.stroke(); }
    else { g.beginPath(); g.arc(cx, 80, 8, Math.PI * 0.15, Math.PI * 0.85); g.stroke(); }
  }).t;
}

const SKIN = [0xf3cfae, 0xe3b089, 0xc98d5e, 0xa0673f, 0x76492b, 0x4f3220];
const TOPS = [0x2f7f6a, 0xe9e9ee, 0xe2542f, 0x3653c4, 0x8a3fb0, 0xe8b93a, 0x23242b, 0xd14f86, 0x4a9bd8, 0x2f8f4e, 0x7a1f2b];
const HAIR = [0x17120f, 0x241710, 0x5a3a22, 0xb88a4a, 0xe3ddd0, 0x9a2a2a, 0x3352c9, 0x17120f, 0xe36fb0];

// Body types. sh shoulders, ch chest, wa waist, hip hips, dp depth front to back, limb thickness, h height.
const BUILDS = [
  { k: 'slim', sh: 0.92, ch: 0.9, wa: 0.82, hip: 0.9, dp: 0.86, limb: 0.88, h: 1.0, belly: 0, bust: 0 },
  { k: 'average', sh: 1.0, ch: 1.0, wa: 0.92, hip: 1.0, dp: 1.0, limb: 1.0, h: 1.0, belly: 0, bust: 0 },
  { k: 'athletic', sh: 1.15, ch: 1.1, wa: 0.86, hip: 0.96, dp: 1.0, limb: 1.14, h: 1.04, belly: 0, bust: 0 },
  { k: 'stocky', sh: 1.1, ch: 1.12, wa: 1.1, hip: 1.08, dp: 1.15, limb: 1.16, h: 0.95, belly: 0.3, bust: 0 },
  { k: 'heavy', sh: 1.12, ch: 1.2, wa: 1.3, hip: 1.2, dp: 1.3, limb: 1.22, h: 0.98, belly: 1, bust: 0 },
  { k: 'tall', sh: 1.0, ch: 0.96, wa: 0.86, hip: 0.94, dp: 0.9, limb: 0.95, h: 1.09, belly: 0, bust: 0 },
  { k: 'curvy', sh: 0.9, ch: 0.98, wa: 0.78, hip: 1.14, dp: 0.95, limb: 0.92, h: 0.96, belly: 0, bust: 1 },
  { k: 'petite', sh: 0.86, ch: 0.9, wa: 0.78, hip: 1.0, dp: 0.88, limb: 0.84, h: 0.92, belly: 0, bust: 0.6 },
];
export function makeActor(look, o = {}) {
  const r = rng(look + 11);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const skinHex = o.skin || pick(SKIN);
  const skin = mat(skinHex, { roughness: 0.65 });
  const top = mat(o.top || pick(TOPS), { roughness: 0.9 });
  const hair = mat(o.hair || pick(HAIR), { roughness: 0.85 });
  const pants = mat(o.pants || pick([0x20242e, 0x2d3a55, 0x4a4038, 0x15171c, 0x6b7280]), { roughness: 0.9 });
  const accent = pick([0xff6a3d, 0x6ff0b4, 0xf4c95d, 0xa99bff, 0xffffff, 0xff4fa3]);
  const hoodie = r() < 0.55, longSleeve = hoodie || r() < 0.4;
  const g = new THREE.Group();

  // chair
  const chair = new THREE.Group(); g.add(chair);
  rbox(0.5, 0.09, 0.5, 0.04, M.chairFab, 0, 0.5, 0, chair);
  const back = rbox(0.46, 0.58, 0.07, 0.03, M.chairFab, 0, 0.95, 0.27, chair); back.rotation.x = 0.08;
  box(0.05, 0.3, 0.04, M.dark, 0, 0.62, 0.27, chair);
  cyl(0.03, 0.03, 0.36, M.metal, 0, 0.28, 0, chair, 10);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    const sp = box(0.3, 0.035, 0.05, M.dark, Math.cos(a) * 0.15, 0.09, Math.sin(a) * 0.15, chair); sp.rotation.y = -a;
    ball(0.035, M.rubber, Math.cos(a) * 0.3, 0.04, Math.sin(a) * 0.3, chair, 10);
  }
  for (const s of [-1, 1]) { box(0.04, 0.2, 0.04, M.dark, s * 0.27, 0.62, 0.05, chair); rbox(0.06, 0.03, 0.3, 0.012, M.dark, s * 0.27, 0.73, 0, chair); }

  // body hangs off a pivot at the hips so it can tumble when knocked out
  const pivot = new THREE.Group(); pivot.position.set(0, 0.62, 0); g.add(pivot);
  const body = new THREE.Group(); body.position.set(0, -0.62, 0); pivot.add(body);
  // every producer gets a build: shoulder, chest, waist and hip widths, depth, limb thickness, height
  const B = (o.build && BUILDS.find((b) => b.k === o.build)) || pick(BUILDS);
  const fit = o.fit || pick(['hoodie', 'hoodie', 'tee', 'tee', 'jacket', 'long', 'jersey']);
  const shorts = o.shorts != null ? o.shorts : o.fit ? false : r() < 0.22, chain = o.fit ? false : r() < 0.35;
  const sleeve = fit === 'tee' ? 'short' : fit === 'jersey' ? 'none' : 'long';
  const inner = mat(pick([0xf1f1f1, 0x1c1c22, 0xb3121c]), { roughness: 0.9 });
  // everything above the hips sits in one group, so height and leaning are a single move
  const upper = new THREE.Group(); upper.position.set(0, 0.62, 0); upper.scale.y = B.h; body.add(upper);
  const Y = (y) => y - 0.62;
  const prof = [[0.05, 0.5], [0.16 * B.hip, 0.54], [0.172 * B.hip, 0.64], [0.158 * B.wa, 0.78], [0.166 * B.ch, 0.92], [0.182 * B.ch, 1.02], [0.2 * B.sh, 1.1], [0.185 * B.sh, 1.15], [0.1, 1.2], [0.058, 1.215]];
  const torso = mesh(new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, Y(y))), 18), top, 0, 0, 0.02, upper);
  torso.scale.set(1, 1, 0.6 * B.dp);
  if (B.belly) { const bl = ball(0.15, top, 0, Y(0.8), -0.05 * B.dp, upper, 14); bl.scale.set(1.05 * B.wa, 0.95, 0.6 + B.belly * 0.45); }
  if (B.bust) { const bu = ball(0.1, top, 0, Y(1.0), -0.055, upper, 14); bu.scale.set(1.5, 0.72, 0.55 + B.bust * 0.3); }
  if (fit === 'hoodie') {
    const hd = ball(0.13, top, 0, Y(1.19), 0.11, upper, 14); hd.scale.set(1.25, 0.7, 0.9);
    cyl(0.085, 0.12, 0.06, top, 0, Y(1.2), 0.02, upper, 16);
    const pk = rbox(0.2 * B.wa, 0.1, 0.03, 0.012, top, 0, Y(0.76), -0.105 * B.dp - B.belly * 0.05, upper); pk.rotation.x = 0.1;
  } else if (fit === 'jacket') {
    const strip = box(0.085, 0.42, 0.02, inner, 0, Y(0.94), -0.112 * B.dp - B.belly * 0.04, upper, false); strip.rotation.x = -0.05;
    for (const sx of [-1, 1]) { const col = box(0.05, 0.1, 0.02, top, sx * 0.055, Y(1.15), -0.085 * B.dp, upper, false); col.rotation.z = sx * 0.5; }
  } else if (fit === 'jersey') {
    box(0.2 * B.ch, 0.025, 0.02, inner, 0, Y(0.99), -0.118 * B.dp, upper, false); box(0.2 * B.ch, 0.025, 0.02, inner, 0, Y(0.94), -0.116 * B.dp, upper, false);
  }
  // neck, and a chain for some
  cyl(0.05, 0.058, 0.11, skin, 0, Y(1.25), 0.012, upper, 12);
  if (chain) { const ch = mesh(new THREE.TorusGeometry(0.085, 0.007, 6, 22), M.gold, 0, Y(1.16), -0.03, upper); ch.rotation.x = 1.15; }
  // two sets of legs: bent for sitting, jointed for walking
  const shoeM = mat(o.shoeColor != null ? o.shoeColor : pick([0xe9e9ee, 0x1c1c22, 0x1c1c22, 0xb3121c, 0x6b4a2e]), { roughness: 0.6 });
  const sockM = mat(0xf1f1f1, { roughness: 1 });
  const lower = shorts ? skin : pants, L = B.limb, hw = 0.098 * B.hip;
  const shoe = (x, y, z, parent) => {
    if (o.shoe === 'slides') { box(0.11, 0.03, 0.255, shoeM, x, y - 0.035, z, parent, false); rbox(0.095, 0.06, 0.21, 0.028, skin, x, y, z - 0.005, parent); rbox(0.115, 0.058, 0.09, 0.02, shoeM, x, y + 0.01, z - 0.05, parent); return; }
    if (o.shoe === 'high') cyl(0.06, 0.056, 0.1, shoeM, x, y + 0.075, z + 0.05, parent, 10);
    if (o.shoe === 'boots') { cyl(0.064, 0.058, 0.17, shoeM, x, y + 0.11, z + 0.05, parent, 10); box(0.118, 0.03, 0.262, M.dark, x, y - 0.052, z, parent, false); }
    rbox(0.105, 0.075, 0.25, 0.034, shoeM, x, y, z, parent); const toe = ball(0.052, shoeM, x, y - 0.004, z - 0.1, parent, 10); toe.scale.set(1, 0.72, 1.2); box(0.11, 0.022, 0.255, M.white, x, y - 0.04, z, parent, false); };
  const sit = new THREE.Group(); body.add(sit);
  const stand = new THREE.Group(); stand.visible = false; body.add(stand);
  const legs = [], shins = [];
  cyl(0.168 * B.hip, 0.15 * B.hip, 0.12, pants, 0, 0.56, 0.0, body, 16).scale.z = 0.66 * B.dp; // seat of the pants
  for (const s of [-1, 1]) {
    const th = cyl(0.066 * L, 0.086 * L, 0.42, pants, s * hw, 0.585, -0.2, sit, 12); th.rotation.x = Math.PI / 2;
    ball(0.066 * L, lower, s * hw, 0.575, -0.41, sit, 10);
    cyl(0.062 * L, 0.046 * L, 0.42, lower, s * hw, 0.36, -0.425, sit, 12);
    if (shorts) cyl(0.05 * L, 0.048 * L, 0.1, sockM, s * hw, 0.19, -0.425, sit, 10);
    shoe(s * hw, 0.075, -0.47, sit);
    const leg = new THREE.Group(); leg.position.set(s * hw, 0.62, 0); stand.add(leg);
    cyl(0.086 * L, 0.066 * L, 0.3, pants, 0, -0.15, 0, leg, 12);
    const shin = new THREE.Group(); shin.position.set(0, -0.3, 0); leg.add(shin);
    ball(0.064 * L, lower, 0, 0, 0, shin, 10);
    cyl(0.062 * L, 0.046 * L, 0.26, lower, 0, -0.13, 0, shin, 12);
    if (shorts) cyl(0.05 * L, 0.048 * L, 0.08, sockM, 0, -0.22, 0, shin, 10);
    shoe(0, -0.245, -0.05, shin);
    legs.push(leg); shins.push(shin);
  }
  // arms: shoulder, upper arm, an elbow that bends, forearm, a hand with a thumb
  const arms = [], fores = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * (0.2 * B.sh + 0.03), Y(1.1), 0.02); upper.add(arm);
    ball(0.07 * L, sleeve === 'none' ? skin : top, 0, 0, 0, arm, 12);
    const up = cyl(0.058 * L, 0.048 * L, 0.27, sleeve === 'long' ? top : skin, 0, -0.105, -0.105, arm, 12); up.rotation.x = 0.785;
    if (sleeve === 'short') { const sl = cyl(0.066 * L, 0.064 * L, 0.13, top, 0, -0.05, -0.05, arm, 12); sl.rotation.x = 0.785; }
    const fore = new THREE.Group(); fore.position.set(0, -0.205, -0.205); arm.add(fore);
    const fm = sleeve === 'long' ? top : skin;
    ball(0.05 * L, fm, 0, 0, 0, fore, 10);
    const fo = cyl(0.048 * L, 0.036 * L, 0.26, fm, -s * 0.015, -0.02, -0.135, fore, 12); fo.rotation.x = 1.42;
    if (sleeve === 'long') { const cf = cyl(0.04 * L, 0.04 * L, 0.03, fit === 'jacket' ? inner : top, -s * 0.028, -0.038, -0.262, fore, 12); cf.rotation.x = 1.42; }
    const palm = rbox(0.07, 0.03, 0.08, 0.013, skin, -s * 0.035, -0.045, -0.31, fore); palm.rotation.x = 0.15;
    const fing = rbox(0.066, 0.024, 0.06, 0.011, skin, -s * 0.035, -0.062, -0.37, fore); fing.rotation.x = 0.5;
    const th = cap(0.012, 0.03, skin, -s * 0.078, -0.05, -0.33, fore); th.rotation.set(1.3, 0, s * 0.5);
    arms.push(arm); fores.push(fore);
  }
  const head = new THREE.Group(); head.position.set(0, Y(1.395), 0); head.scale.set(0.86, 0.86 / B.h, 0.86); upper.add(head);
  const faces = { idle: faceTexture(skinHex, 'idle', o.eyes), ow: faceTexture(skinHex, 'ow', o.eyes), scared: faceTexture(skinHex, 'scared', o.eyes), happy: faceTexture(skinHex, 'happy', o.eyes) };
  const R = 0.158;
  const headMesh = mesh(new THREE.SphereGeometry(R, 32, 24), new THREE.MeshStandardMaterial({ map: faces.idle, roughness: 0.7 }), 0, 0, 0, head);
  headMesh.scale.set(0.92, 1.08, 0.98);
  { const nose = ball(0.024, skin, 0, -0.022, -(R - 0.004), head, 10); nose.scale.set(0.85, 1, 0.9); }
  for (const s of [-1, 1]) ball(0.035, skin, s * 0.15, -0.01, 0.01, head, 10);
  const style = o.hairStyle != null ? o.hairStyle : Math.floor(r() * 7);
  const crop = (cover, tilt, m = hair, extra = 0.012) => { const h = mesh(new THREE.SphereGeometry(R + extra, 26, 16, 0, Math.PI * 2, 0, Math.PI * cover), m, 0, 0.012, 0.012, head); h.rotation.x = tilt; h.scale.set(0.97, 1.05, 1.02); return h; };
  const hatOn = o.hat === 'cap' || o.hat === 'beanie' || o.hat === 'bucket', bare = o.hat ? o.hat !== 'phones' : o.bare;
  let bandR = R + 0.03;
  if (style === 0) crop(0.5, 0.5);
  else if (style === 1 && hatOn) crop(0.56, 0.6, hair, 0.02);
  else if (style === 1) { const af = ball(0.205, hair, 0, 0.085, 0.05, head, 20); af.scale.set(1.08, 0.95, 1); crop(0.5, 0.55); bandR = 0; }
  else if (style === 7) { crop(0.5, 0.5); for (const s of [-1, 1]) for (let k = 0; k < 5; k++) ball(0.03 - k * 0.002, hair, s * (0.142 - k * 0.004), -0.05 - k * 0.048, 0.035, head, 8); }
  else if (style === 2) { crop(0.5, 0.5); ball(0.085, hair, 0, 0.16, 0.1, head, 14); }
  else if (style === 3) { crop(0.52, 0.55); const dr = cap(0.13, 0.2, hair, 0, -0.1, 0.1, head); dr.scale.set(1.1, 1, 0.55); }
  else if (style === 4) { const cm = mat(pick([0x1c1c22, 0xd24b3a, 0xf1f1f1, 0x2a51c9, 0x2f7f6a])); crop(0.47, 0.12, cm, 0.016); const br = rbox(0.22, 0.02, 0.17, 0.008, cm, 0, 0.05, -0.2, head); br.rotation.x = 0.12; crop(0.62, 0.95, hair, 0.006); }
  else if (style === 5) { const bm = mat(pick([0xe2542f, 0x2f7f6a, 0x23242b, 0xe8b93a, 0x8a3fb0]), { roughness: 1 }); crop(0.5, 0.2, bm, 0.02); const fold = mesh(new THREE.TorusGeometry(R + 0.012, 0.028, 8, 28), bm, 0, 0.035, 0.006, head); fold.rotation.x = Math.PI / 2 + 0.2; }
  else crop(0.45, 0.45, mat(skinHex * 1, { roughness: 0.9, color: new THREE.Color(skinHex).multiplyScalar(0.55) }), 0.004);
  // a hat picked in the character builder, in the colour of their top
  if (o.hat === 'cap') { crop(0.47, 0.12, top, 0.024); const br = rbox(0.22, 0.02, 0.17, 0.008, top, 0, 0.05, -0.205, head); br.rotation.x = 0.12; }
  else if (o.hat === 'beanie') { crop(0.5, 0.2, top, 0.028); const fold = mesh(new THREE.TorusGeometry(R + 0.02, 0.028, 8, 28), top, 0, 0.035, 0.006, head); fold.rotation.x = Math.PI / 2 + 0.2; }
  else if (o.hat === 'bucket') { crop(0.4, 0.06, top, 0.026); cyl(R + 0.035, R + 0.105, 0.055, top, 0, 0.055, 0.012, head, 24); }
  // headphones
  const cupM = mat(0x16171c, { roughness: 0.35 });
  if (!bare) for (const s of [-1, 1]) {
    const cu = cyl(0.066, 0.066, 0.055, cupM, s * (R + 0.012), -0.005, 0.005, head, 18); cu.rotation.z = Math.PI / 2;
    const rg = mesh(new THREE.TorusGeometry(0.05, 0.008, 6, 20), mat(accent, { roughness: 0.4 }), s * (R + 0.042), -0.005, 0.005, head); rg.rotation.y = Math.PI / 2;
  }
  if (bare) { /* no headphones */ } else if (bandR) mesh(new THREE.TorusGeometry(bandR, 0.016, 8, 24, Math.PI), cupM, 0, 0, 0.005, head);
  else { const nb = mesh(new THREE.TorusGeometry(R + 0.02, 0.014, 8, 24, Math.PI), cupM, 0, -0.03, 0.01, head); nb.rotation.x = Math.PI / 2; }
  headMesh.userData.dyn = true;
  for (const part of [chair, body, upper, sit, head, ...arms, ...fores, ...legs, ...shins]) fuse(part);
  g.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  const blob = new THREE.Mesh(BLOB_GEO, BLOB_MAT); blob.rotation.x = -Math.PI / 2; blob.position.y = 0.012; g.add(blob);
  return { g, chair, pivot, body, upper, head, headMesh, faces, arms, fores, legs, shins, sit, stand, build: B.k, face: 'idle' };
}
// ---------- Bighead himself, as the fans see him from their desks ----------
function bossFace(skinHex, kind) {
  return textTexture(512, 256, (g, w, h) => {
    g.fillStyle = css(skinHex); g.fillRect(0, 0, w, h);
    const cx = 384, ey = 112, ink = '#2b2f3a', dark = '#17120f';
    g.lineCap = 'round'; g.lineJoin = 'round';
    // short dark beard along the jaw, a moustache and a soul patch
    g.fillStyle = dark;
    g.beginPath(); g.moveTo(cx - 84, 146); g.quadraticCurveTo(cx - 74, 200, cx - 36, 216); g.quadraticCurveTo(cx, 228, cx + 36, 216); g.quadraticCurveTo(cx + 74, 200, cx + 84, 146);
    g.lineTo(cx + 70, 160); g.quadraticCurveTo(cx + 58, 192, cx + 30, 200); g.quadraticCurveTo(cx, 206, cx - 30, 200); g.quadraticCurveTo(cx - 58, 192, cx - 70, 160); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(cx - 28, 166); g.quadraticCurveTo(cx, 154, cx + 28, 166); g.lineTo(cx + 24, 173); g.quadraticCurveTo(cx, 164, cx - 24, 173); g.closePath(); g.fill();
    g.fillRect(cx - 7, 190, 14, 12);
    // mouth
    g.fillStyle = '#5a2a2c'; g.strokeStyle = dark; g.lineWidth = 4;
    if (kind === 'ow') { g.beginPath(); g.ellipse(cx, 178, 13, 15, 0, 0, 7); g.fill(); }
    else if (kind === 'happy') { g.beginPath(); g.moveTo(cx - 22, 172); g.quadraticCurveTo(cx, 192, cx + 22, 172); g.closePath(); g.fill(); g.fillStyle = '#fff'; g.fillRect(cx - 14, 173, 28, 5); }
    else { g.strokeStyle = '#b9837a'; g.lineWidth = 6; g.beginPath(); g.moveTo(cx - 17, 177); g.quadraticCurveTo(cx, 183, cx + 17, 176); g.stroke(); }
    // heavy lidded eyes and thick brows
    for (const s of [-1, 1]) {
      const x = cx + s * 34;
      g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, ey, 15, kind === 'scared' ? 15 : 9, 0, 0, 7); g.fill();
      g.fillStyle = '#3a2a1c'; g.beginPath(); g.arc(x, ey + 1, 7, 0, 7); g.fill();
      g.fillStyle = '#0b0908'; g.beginPath(); g.arc(x, ey + 1, 3.2, 0, 7); g.fill();
      if (kind !== 'scared') { g.fillStyle = css(skinHex); g.fillRect(x - 17, ey - 16, 34, 10); g.strokeStyle = dark; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 15, ey - 5); g.lineTo(x + 15, ey - 5); g.stroke(); }
      g.strokeStyle = dark; g.lineWidth = 8; g.beginPath(); g.moveTo(x - s * 19, ey - 26 - (kind === 'ow' ? -6 : 0)); g.lineTo(x + s * 15, ey - 22 - (kind === 'ow' ? 8 : 0)); g.stroke();
    }
    // face ink: a word over one brow, a note with a swirl on the other side, small marks by the eyes
    g.fillStyle = ink; g.font = '700 13px Georgia, serif'; g.textAlign = 'center'; g.fillText('RATCHETS', cx - 40, 74);
    g.strokeStyle = ink; g.lineWidth = 3.5; g.lineWidth = 3; g.beginPath(); g.arc(cx + 44, 72, 7, 0.4, Math.PI * 1.9); g.stroke();
    g.beginPath(); g.moveTo(cx + 51, 73); g.lineTo(cx + 56, 56); g.lineTo(cx + 66, 60); g.stroke();
    g.beginPath(); g.arc(cx + 44, 72, 3, 0, 7); g.fill();
    g.font = '700 22px Georgia, serif'; g.fillText('2', cx - 66, ey - 8);
    g.font = 'italic 700 11px Georgia, serif'; g.fillText('smile', cx + 66, ey + 30);
  }).t;
}
function inkTexture(skinHex) { // tattoo sleeves and the throat piece
  const t = textTexture(128, 128, (g, w, h) => {
    g.fillStyle = css(skinHex); g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(38,44,58,.85)'; g.fillStyle = 'rgba(38,44,58,.7)'; g.lineWidth = 3;
    const rr = rng(77);
    for (let i = 0; i < 26; i++) { const x = rr() * w, y = rr() * h, q = 6 + rr() * 12; g.beginPath(); if (rr() < 0.5) g.arc(x, y, q, rr() * 6, rr() * 6 + 3.5); else { g.moveTo(x, y); g.lineTo(x + q * 1.4, y + (rr() - 0.5) * 24); g.lineTo(x + q * 0.4, y + q); } rr() < 0.35 ? g.fill() : g.stroke(); }
  });
  t.t.wrapS = t.t.wrapT = THREE.RepeatWrapping; return t.t;
}
// headScale above 1 is the joke: the fans see a Bighead with a big head.
// Pushes a round shape toward a rounded box, so the head reads as a block.
function boxify(geo, R, p = 3.4) {
  const a = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); const len = v.length(); if (!len) continue; v.divideScalar(len); const k = Math.pow(Math.pow(Math.abs(v.x), p) + Math.pow(Math.abs(v.y), p) + Math.pow(Math.abs(v.z), p), -1 / p); v.multiplyScalar(len * k * 0.86); a.setXYZ(i, v.x, v.y, v.z); }
  a.needsUpdate = true; geo.computeVertexNormals(); return geo;
}
export function makeBoss(headScale = 1.85) {
  const skinHex = 0xe6b998;
  const a = makeActor(5150, { skin: skinHex, top: 0x121317, pants: 0x1b2333, hair: 0x17120f, build: 'average', fit: 'tee', hairStyle: 0, bare: true });
  a.chair.visible = false; a.sit.visible = false; a.stand.visible = true;
  a.faces = { idle: bossFace(skinHex, 'idle'), ow: bossFace(skinHex, 'ow'), scared: bossFace(skinHex, 'scared'), happy: bossFace(skinHex, 'happy') };
  a.headMesh.material.map = a.faces.idle; a.headMesh.material.needsUpdate = true;
  a.head.scale.multiplyScalar(headScale); a.head.position.y += 0.05 * headScale;
  a.headMesh.geometry = boxify(a.headMesh.geometry.clone(), 0.158); a.headMesh.scale.set(1.0, 1.04, 0.96);
  // the buzz cut sits tight: shrink the hair cap the base body came with
  a.head.children.filter((m) => m.isMesh && m !== a.headMesh && m.material.color && m.material.color.getHex() === 0x17120f).forEach((m) => a.head.remove(m));
  const buzz = new THREE.Mesh(new THREE.SphereGeometry(0.158 + 0.0035, 30, 16, 0, Math.PI * 2, 0, Math.PI * 0.34), mat(0x1c1613, { roughness: 1 }));
  buzz.geometry.rotateX(0.2); boxify(buzz.geometry, 0.16); buzz.scale.set(1.012, 1.052, 0.972); buzz.position.set(0, 0.002, 0.002); a.head.add(buzz);
  // faded sides and back: a lighter stubble shell that sits lower behind the ears
  const fade = new THREE.Mesh(new THREE.SphereGeometry(0.158 + 0.002, 30, 16, 0, Math.PI * 2, 0, Math.PI * 0.44), mat(0x3d2f28, { roughness: 1 }));
  fade.geometry.rotateX(0.5); boxify(fade.geometry, 0.16); fade.scale.set(1.006, 1.046, 0.966); fade.position.set(0, 0.002, 0.003); a.head.add(fade);
  const ink = new THREE.MeshStandardMaterial({ map: inkTexture(skinHex), roughness: 0.7 });
  const skinC = new THREE.Color(skinHex).getHex();
  for (const part of [...a.fores]) part.children.forEach((m) => { if (m.isMesh && m.material.color.getHex() === skinC) m.material = ink; });
  // throat piece
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.06, 0.1, 14, 1, true), ink); neck.position.set(0, 0.632, 0.012); a.upper.add(neck);
  // silver chain, and red block lettering across the chest
  const silver = mat(0xd9dde3, { roughness: 0.25, metalness: 0.9 });
  const ch = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.008, 6, 26), silver); ch.position.set(0, 0.55, -0.035); ch.rotation.x = 1.2; a.upper.add(ch);
  const tee = textTexture(256, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#d0202b'; g.font = '900 60px Impact, Arial Black, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('BIGHEAD', w / 2, h / 2); }).t;
  const pr = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.13), new THREE.MeshBasicMaterial({ map: tee, transparent: true })); pr.position.set(0, 0.34, -0.128); pr.rotation.y = Math.PI; pr.rotation.x = 0.06; a.upper.add(pr);
  for (const arm of a.arms) arm.rotation.x = -0.9;
  for (const f of a.fores) f.rotation.x = -0.5;
  return a;
}
// A fan's reaction from their seat. Call every frame with the time since it started; false means it is over.
export const EMOTES = { hands: 'HANDS UP', beg: 'BEG', dance: 'DANCE', nod: 'NOD', facepalm: 'FACEPALM' };
export function emotePose(a, k, t) {
  const A = a.arms, F = a.fores, len = 2.6;
  if (t > len || !EMOTES[k]) { A[0].rotation.x = A[1].rotation.x = 0; F[0].rotation.x = F[1].rotation.x = 0; a.head.rotation.x = 0; a.head.rotation.z = 0; a.upper.rotation.z = 0; return false; }
  const e = Math.min(1, t / 0.2) * Math.min(1, (len - t) / 0.3), w = Math.sin(t * 12);
  if (k === 'hands') { A[0].rotation.x = A[1].rotation.x = e * (1.9 + w * 0.12); F[0].rotation.x = F[1].rotation.x = e * 0.3; a.head.rotation.x = -0.25 * e; }
  else if (k === 'beg') { A[0].rotation.x = A[1].rotation.x = e * 0.75; F[0].rotation.x = F[1].rotation.x = e * (0.9 + w * 0.15); a.upper.rotation.x = 0.28 * e + w * 0.03; a.head.rotation.x = -0.2 * e; }
  else if (k === 'dance') { A[0].rotation.x = e * (0.9 + w * 0.5); A[1].rotation.x = e * (0.9 - w * 0.5); F[0].rotation.x = F[1].rotation.x = e * 0.5; a.upper.rotation.z = w * 0.12 * e; a.head.rotation.z = -w * 0.1 * e; }
  else if (k === 'nod') { a.head.rotation.x = e * (0.1 + Math.sin(t * 9) * 0.28); }
  else { A[1].rotation.x = e * 1.5; F[1].rotation.x = e * 1.3; a.head.rotation.x = 0.35 * e; }
  return true;
}
export function setFace(a, kind) {
  if (a.face === kind) return;
  a.face = kind; a.headMesh.material.map = a.faces[kind]; a.headMesh.material.needsUpdate = true;
}

// ---------- weapons ----------
export const WEAPONS = {
  fists: { name: 'Fists', key: '0', verb: 'Slap' },
  chicken: { name: 'Rubber chicken', key: '1', verb: 'Squeak them', melee: true, word: 'SQUEAK!' },
  bat: { name: 'Baseball bat', key: '2', verb: 'Swing', melee: true, lethal: true, word: 'BONK!' },
  pan: { name: 'Frying pan', key: '3', verb: 'Swing', melee: true, lethal: true, word: 'CLANG!' },
  blaster: { name: 'Pink slip blaster', key: '4', verb: 'Fire', lethal: true, word: 'ZAP!' },
};
// Each weapon is built with the grip at the origin and the business end pointing up (+y).
export function makeWeapon(key) {
  const g = new THREE.Group();
  if (key === 'chicken') {
    const y = mat(0xf7d038, { roughness: 0.45 });
    const b = cap(0.07, 0.16, y, 0, 0.3, 0, g); b.scale.set(1, 1, 0.8);
    cap(0.032, 0.14, y, 0, 0.09, 0, g);
    ball(0.055, y, 0, 0.5, -0.01, g, 14);
    const beak = mesh(new THREE.ConeGeometry(0.025, 0.07, 10), mat(0xff8a1f), 0, 0.5, -0.075, g); beak.rotation.x = -Math.PI / 2;
    for (let k = 0; k < 3; k++) ball(0.02, mat(0xe2362f), 0, 0.555 + (k === 1 ? 0.012 : 0), -0.02 + k * 0.022, g, 8);
    for (const s of [-1, 1]) { ball(0.008, M.dark, s * 0.03, 0.515, -0.045, g, 6); const w = ball(0.05, y, s * 0.075, 0.3, 0, g, 10); w.scale.set(0.35, 1, 0.8); const l = cyl(0.008, 0.008, 0.1, mat(0xff8a1f), s * 0.025, -0.03, 0, g, 6); }
  } else if (key === 'bat') {
    const w = new THREE.MeshStandardMaterial({ map: TEX.wood(1, 1, '#d7a86b'), roughness: 0.45 });
    cyl(0.045, 0.022, 0.62, w, 0, 0.5, 0, g, 16); ball(0.045, w, 0, 0.81, 0, g, 14);
    cyl(0.022, 0.02, 0.24, mat(0x1c1c22, { roughness: 1 }), 0, 0.08, 0, g, 12); cyl(0.032, 0.032, 0.025, w, 0, -0.045, 0, g, 12);
  } else if (key === 'pan') {
    cyl(0.018, 0.02, 0.3, mat(0x1c1c22, { roughness: 0.6 }), 0, 0.1, 0, g, 10);
    const iron = mat(0x2a2c31, { roughness: 0.35, metalness: 0.9 });
    const p = cyl(0.17, 0.14, 0.045, iron, 0, 0.42, 0, g, 28); p.rotation.x = Math.PI / 2;
    const inner = cyl(0.15, 0.15, 0.01, mat(0x3a3d44, { roughness: 0.25, metalness: 0.9 }), 0, 0.42, -0.02, g, 28); inner.rotation.x = Math.PI / 2;
  } else if (key === 'blaster') {
    // chunky toy blaster. grip at origin, barrel points forward (-z)
    const pink = mat(0xff4fa3, { roughness: 0.35 }), navy = mat(0x1b2440, { roughness: 0.4 });
    rbox(0.055, 0.15, 0.07, 0.02, navy, 0, 0.0, 0.01, g).rotation.x = -0.2;
    rbox(0.075, 0.1, 0.3, 0.025, pink, 0, 0.12, -0.08, g);
    const br = cyl(0.03, 0.03, 0.14, navy, 0, 0.13, -0.29, g, 14); br.rotation.x = Math.PI / 2;
    const tip = cyl(0.04, 0.034, 0.05, mat(0xff8a1f, { roughness: 0.4 }), 0, 0.13, -0.38, g, 14); tip.rotation.x = Math.PI / 2;
    const coil = mesh(new THREE.TorusGeometry(0.045, 0.012, 8, 20), glow(0x6ff0b4, 2.4), 0, 0.13, -0.2, g, false);
    rbox(0.03, 0.05, 0.12, 0.012, navy, 0, 0.19, -0.05, g);
  }
  return g;
}

export function buildRack() {
  const cx = (LOBBY.x0 + LOBBY.x1) / 2, z = LOBBY.z0;
  mesh(new THREE.PlaneGeometry(7.2, 1.5), new THREE.MeshStandardMaterial({ map: TEX.peg(28, 6), roughness: 0.8 }), cx, 1.85, z + 0.02, scene, false);
  box(7.3, 0.06, 0.08, M.trim, cx, 2.62, z + 0.04, scene); box(7.3, 0.06, 0.08, M.trim, cx, 1.09, z + 0.04, scene);
  rbox(7.3, 0.95, 0.62, 0.02, M.teal, cx, 0.475, z + 0.33, scene); box(7.36, 0.05, 0.68, M.wood, cx, 0.975, z + 0.34, scene);
  for (let c = 0; c < 6; c++) for (let rI = 0; rI < 3; rI++) { rbox(1.1, 0.24, 0.02, 0.008, mat(0x27474f, { roughness: 0.5 }), cx - 3.0 + c * 1.2, 0.2 + rI * 0.28, z + 0.645, scene, false); box(0.26, 0.016, 0.02, M.metal, cx - 3.0 + c * 1.2, 0.28 + rI * 0.28, z + 0.66, scene, false); }
  solid(cx - 3.7, cx + 3.7, z, z + 0.7);
  const head = textTexture(1024, 96, (g, w, h) => { g.fillStyle = '#0e0e11'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff6a3d'; g.font = 'italic 900 64px Barlow Condensed, system-ui'; g.textBaseline = 'middle'; g.fillText('CRASH OUT KIT', 18, h / 2); g.fillStyle = '#fff'; g.font = '600 26px Barlow Condensed, system-ui'; g.textAlign = 'right'; g.fillText('FOR WHEN THE BEATS ARE TRASH', w - 18, h / 2 + 4); });
  plane(7.0, 0.42, head.t, cx, 2.9, z + 0.03, 0);
  const items = [];
  ['chicken', 'bat', 'pan', 'blaster'].forEach((key, k) => {
    const x = cx - 2.55 + k * 1.7;
    const label = textTexture(384, 64, (g, w, h) => { g.fillStyle = '#16262c'; g.fillRect(0, 0, w, h); g.fillStyle = '#e9c46a'; g.fillRect(0, 0, 46, h); g.fillStyle = '#16262c'; g.font = '900 34px Barlow Condensed, system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(WEAPONS[key].key, 23, h / 2 + 2); g.fillStyle = '#fff'; g.font = '800 26px Barlow Condensed, system-ui'; g.textAlign = 'left'; g.fillText(WEAPONS[key].name.toUpperCase(), 58, h / 2 + 2); });
    plane(1.3, 0.21, label.t, x, 2.46, z + 0.03, 0);
    const w = makeWeapon(key);
    w.position.set(x, 1.55, z + 0.14);
    if (key === 'blaster') { w.rotation.y = Math.PI / 2; w.position.set(x - 0.12, 1.7, z + 0.12); w.scale.setScalar(1.35); }
    else if (key === 'chicken') { w.rotation.set(0, Math.PI, -0.5); w.position.set(x - 0.15, 1.55, z + 0.14); w.scale.setScalar(1.15); }
    else { w.rotation.z = -0.55; w.position.set(x - 0.2, 1.42, z + 0.12); }
    scene.add(w);
    for (const dx of [-0.12, 0.12]) cyl(0.012, 0.012, 0.12, M.metal, x + dx, 1.62, z + 0.07, scene, 8).rotation.x = Math.PI / 2;
    items.push({ key, pos: new THREE.Vector3(x, 1.75, z + 0.15), mesh: w });
  });
  return items;
}

// ---------- first person hands ----------
// The boss's own arms. Skin tone is a setting (H cycles it in the game).
const SKIN_TONES = [0xf1c9a5, 0xd9a273, 0xb07a52, 0x8a5a3a, 0x5c3a24];
let skinIdx = Number(localStorage.getItem('beatoffice_skin') ?? 2) % SKIN_TONES.length;
const handSkin = mat(SKIN_TONES[skinIdx], { roughness: 0.62 });
const handNail = mat(0xffffff, { roughness: 0.35 });
const tintNails = () => handNail.color.copy(handSkin.color).lerp(new THREE.Color(0xffe9e0), 0.28);
tintNails();
export function cycleSkin() {
  skinIdx = (skinIdx + 1) % SKIN_TONES.length;
  localStorage.setItem('beatoffice_skin', skinIdx);
  handSkin.color.setHex(SKIN_TONES[skinIdx]); tintNails();
}
export function makeHand(side) {
  const g = new THREE.Group();
  const sleeveM = mat(0x14161b, { roughness: 1 }), ribM = mat(0x0c0d11, { roughness: 0.9 });
  const add = (geo, m, x, y, z, parent = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o; };
  // palm, thumb pad, knuckles
  add(new RoundedBoxGeometry(0.092, 0.036, 0.104, 4, 0.016), handSkin, 0, 0, 0);
  const pad = add(new THREE.SphereGeometry(0.03, 14, 10), handSkin, -side * 0.028, -0.008, 0.022); pad.scale.set(1, 0.7, 1.25);
  // fingers: three joints each, index next to the thumb
  const spec = [[0.038, 0.025, 0.021, 0.0108, -0.002], [0.042, 0.028, 0.022, 0.0112, -0.006], [0.039, 0.026, 0.021, 0.0106, -0.003], [0.03, 0.02, 0.018, 0.0092, 0.004]];
  const fingers = [];
  spec.forEach(([l1, l2, l3, r, zoff], k) => {
    const x = -side * (0.034 - k * 0.0225);
    add(new THREE.SphereGeometry(r * 1.2, 10, 8), handSkin, x, 0.011, -0.047 + zoff);
    const joints = []; let parent = g, z = -0.049 + zoff;
    [l1, l2, l3].forEach((len, j) => {
      const piv = new THREE.Group(); piv.position.set(j ? 0 : x, 0, z); if (!j) piv.rotation.y = -x * 2.4; parent.add(piv);
      const rr = r * (1 - j * 0.07);
      const seg = add(new THREE.CapsuleGeometry(rr, len, 4, 10), handSkin, 0, 0, -len / 2, piv); seg.rotation.x = Math.PI / 2;
      if (j === 2) add(new RoundedBoxGeometry(rr * 1.25, 0.003, rr * 1.35, 2, 0.0014), handNail, 0, rr * 0.86, -len * 0.62, piv);
      joints.push(piv); parent = piv; z = -len;
    });
    if ((side > 0 && k === 2) || (side < 0 && k === 3)) { const ring = add(new THREE.TorusGeometry(r + 0.002, 0.0032, 8, 20), M.gold, 0, 0, -0.016, joints[0]); }
    fingers.push(joints);
  });
  // thumb: two joints
  const t1 = new THREE.Group(); t1.position.set(-side * 0.044, -0.004, 0.018); t1.rotation.order = 'YXZ'; t1.rotation.y = side * 0.85; g.add(t1);
  const ts1 = add(new THREE.CapsuleGeometry(0.0128, 0.034, 4, 10), handSkin, 0, 0, -0.017, t1); ts1.rotation.x = Math.PI / 2;
  const t2 = new THREE.Group(); t2.position.z = -0.036; t1.add(t2);
  const ts2 = add(new THREE.CapsuleGeometry(0.0118, 0.026, 4, 10), handSkin, 0, 0, -0.013, t2); ts2.rotation.x = Math.PI / 2;
  add(new RoundedBoxGeometry(0.017, 0.004, 0.02, 2, 0.0018), handNail, 0, 0.0102, -0.018, t2);
  // wrist and forearm
  const wrist = add(new THREE.CylinderGeometry(0.041, 0.034, 0.13, 18), handSkin, 0, -0.002, 0.108); wrist.rotation.x = Math.PI / 2; wrist.scale.set(1.18, 1, 0.84);
  // hoodie sleeve with a ribbed cuff
  const cuff = add(new THREE.CylinderGeometry(0.053, 0.05, 0.05, 20), ribM, 0, -0.002, 0.185); cuff.rotation.x = Math.PI / 2; cuff.scale.set(1.12, 1, 0.9);
  const sleeve = add(new THREE.CylinderGeometry(0.082, 0.056, 0.52, 20), sleeveM, 0, -0.006, 0.465); sleeve.rotation.x = Math.PI / 2; sleeve.scale.set(1.1, 1, 0.92);
  // jewelry: watch on the left, chain on the right
  if (side < 0) {
    const band = add(new THREE.CylinderGeometry(0.0395, 0.0385, 0.024, 20), M.gold, 0, -0.002, 0.118); band.rotation.x = Math.PI / 2; band.scale.set(1.18, 1, 0.84);
    add(new THREE.CylinderGeometry(0.026, 0.026, 0.009, 24), M.gold, 0, 0.033, 0.118);
    add(new THREE.CylinderGeometry(0.021, 0.021, 0.0095, 24), mat(0x0b1020, { roughness: 0.15 }), 0, 0.0335, 0.118);
  } else {
    for (const z of [0.105, 0.122]) { const ch = add(new THREE.TorusGeometry(0.0375, 0.0045, 8, 26), M.gold, 0, -0.002, z); ch.scale.set(1.2, 0.86, 1); }
  }
  fuse(g);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  camera.add(g);
  g.userData.fingers = fingers; g.userData.thumb = [t1, t2]; g.userData.side = side;
  curlHand(g, 0.1);
  return g;
}
// curl 0 is an open hand, 1 is a fist
export function curlHand(hand, curl) {
  hand.userData.fingers.forEach((j, k) => {
    const c = curl * (1 + k * 0.04);
    j[0].rotation.x = -0.1 - c * 1.3; j[1].rotation.x = -0.12 - c * 1.5; j[2].rotation.x = -0.08 - c * 1.0;
  });
  const [t1, t2] = hand.userData.thumb;
  t1.rotation.x = -0.15 - curl * 0.55; t1.rotation.y = hand.userData.side * (0.85 - curl * 0.35); t2.rotation.x = -0.1 - curl * 0.7;
}
