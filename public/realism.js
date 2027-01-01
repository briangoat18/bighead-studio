// The realism pass: surface bumps and shine, soft shading where things meet the floor, light shafts, dust in the air,
// a reflection on the penthouse floor and a final color grade. Everything here is built once and is cheap to draw,
// so it stays on for phones too. Add ?real=0 to the address to see the game without it.
import { THREE, scene, camera, H } from './world.js';
import { PX } from './penthouse.js';

export const REAL = !/[?&]real=0\b/.test(location.search);
const rnd = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const cnv = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// ---------- surfaces ----------
// Each kind paints a height picture (white is high). The bump map and the shine map are worked out from it.
const KINDS = {
  carpet: { size: 256, bump: 2.2, lo: 0.9, hi: 1, draw(g, s, r) { g.fillStyle = '#808080'; g.fillRect(0, 0, s, s); for (let i = 0; i < 26000; i++) { const v = Math.floor(r() * 255); g.fillStyle = `rgba(${v},${v},${v},.55)`; g.fillRect(r() * s, r() * s, 1.6, 1.6); } } },
  felt: { size: 128, bump: 0.9, lo: 0.88, hi: 1, draw(g, s, r) { g.fillStyle = '#808080'; g.fillRect(0, 0, s, s); for (let i = 0; i < 9000; i++) { const v = Math.floor(r() * 255); g.fillStyle = `rgba(${v},${v},${v},.4)`; g.fillRect(r() * s, r() * s, 1.3, 1.3); } } },
  weave: { size: 128, bump: 1.8, lo: 0.82, hi: 1, draw(g, s, r) { for (let y = 0; y < s; y += 4) for (let x = 0; x < s; x += 4) { const v = ((x + y) / 4) % 2 ? 175 : 85, j = Math.floor(v + (r() - 0.5) * 50); g.fillStyle = `rgb(${j},${j},${j})`; g.fillRect(x, y, 4, 4); } } },
  grain: { size: 256, bump: 1.1, lo: 0.3, hi: 0.62, draw(g, s, r) { g.fillStyle = '#909090'; g.fillRect(0, 0, s, s); for (let i = 0; i < 150; i++) { const v = r() < 0.5 ? 40 : 215, y = r() * s; g.strokeStyle = `rgba(${v},${v},${v},${0.1 + r() * 0.22})`; g.lineWidth = 0.6 + r() * 1.6; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(s * 0.3, y + (r() - 0.5) * 9, s * 0.6, y + (r() - 0.5) * 9, s, y); g.stroke(); } } },
  tiles: { size: 256, bump: 1.4, lo: 0.16, hi: 0.5, draw(g, s, r) { g.fillStyle = '#c0c0c0'; g.fillRect(0, 0, s, s); for (let i = 0; i < 5000; i++) { const v = Math.floor(120 + r() * 120); g.fillStyle = `rgba(${v},${v},${v},.35)`; g.fillRect(r() * s, r() * s, 2, 2); } g.strokeStyle = '#303030'; g.lineWidth = 5; g.strokeRect(0, 0, s, s); },
    rough(g, s, r) { blotch(g, s, r, 26); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(0, 0, s, s); } },
  marble: { size: 512, bump: 0.8, lo: 0.1, hi: 0.34, draw(g, s, r) { g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, s, s); g.strokeStyle = '#2a2a2a'; g.lineWidth = 4; g.strokeRect(0, 0, s, s); },
    rough(g, s, r) { blotch(g, s, r, 40); g.strokeStyle = '#fff'; g.lineWidth = 5; g.strokeRect(0, 0, s, s); },
    color(g, s, r) {
      g.fillStyle = '#15090d'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 26; i++) { const x = r() * s, y = r() * s, rad = 40 + r() * 120, gr = g.createRadialGradient(x, y, 2, x, y, rad); gr.addColorStop(0, `rgba(${r() < 0.5 ? '70,30,44' : '40,18,30'},.5)`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); }
      for (let i = 0; i < 14; i++) { let x = r() * s, y = r() * s; g.strokeStyle = `rgba(233,196,106,${0.1 + r() * 0.22})`; g.lineWidth = 0.6 + r() * 1.4; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 9; k++) { x += (r() - 0.3) * 70; y += (r() - 0.5) * 60; g.lineTo(x, y); } g.stroke(); }
      g.strokeStyle = 'rgba(0,0,0,.75)'; g.lineWidth = 3; g.strokeRect(0, 0, s, s);
    } },
  planks: { size: 512, bump: 1.5, lo: 0.26, hi: 0.6, draw(g, s, r) { planks(g, s, r, false); }, color(g, s, r) { planks(g, s, r, true); } },
};
function blotch(g, s, r, n) { g.fillStyle = '#6a6a6a'; g.fillRect(0, 0, s, s); for (let i = 0; i < n; i++) { const x = r() * s, y = r() * s, rad = s * (0.08 + r() * 0.2), v = r() < 0.5 ? 0 : 255, gr = g.createRadialGradient(x, y, 1, x, y, rad); gr.addColorStop(0, `rgba(${v},${v},${v},.5)`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = gr; g.fillRect(0, 0, s, s); } }
// floorboards: eight rows, ends staggered. The same layout is drawn twice, once as color and once as height.
function planks(g, s, r, color) {
  const rows = 8, rh = s / rows, TONES = ['#b98452', '#c8935a', '#a9743f', '#d2a06a', '#bd8a55'];
  for (let i = 0; i < rows; i++) {
    let x = -r() * s * 0.5;
    while (x < s) {
      const len = s * (0.35 + r() * 0.4), tone = TONES[Math.floor(r() * TONES.length)], lift = 150 + Math.floor(r() * 60);
      g.fillStyle = color ? tone : `rgb(${lift},${lift},${lift})`; g.fillRect(x, i * rh, len, rh);
      for (let k = 0; k < 9; k++) { const y = i * rh + 2 + r() * (rh - 4), a = 0.06 + r() * 0.14, dark = r() < 0.5; g.strokeStyle = color ? `rgba(${dark ? '60,30,10' : '255,225,180'},${a})` : `rgba(${dark ? '40,40,40' : '230,230,230'},${a * 1.6})`; g.lineWidth = 0.7 + r() * 1.4; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + len * 0.3, y + (r() - 0.5) * 5, x + len * 0.6, y + (r() - 0.5) * 5, x + len, y); g.stroke(); }
      g.fillStyle = color ? 'rgba(20,10,4,.7)' : '#1c1c1c'; g.fillRect(x + len - 1.5, i * rh, 2.5, rh);
      x += len;
    }
    g.fillStyle = color ? 'rgba(20,10,4,.75)' : '#1c1c1c'; g.fillRect(0, i * rh - 1, s, 2.5);
  }
}
const built = new Map();
function surface(kind) {
  if (built.has(kind)) return built.get(kind);
  const K = KINDS[kind], s = K.size, hc = cnv(s), hg = hc.getContext('2d', { willReadFrequently: true });
  K.draw(hg, s, rnd(11));
  const hd = hg.getImageData(0, 0, s, s).data, at = (x, y) => hd[(((y + s) % s) * s + ((x + s) % s)) * 4] / 255;
  const nc = cnv(s), ng = nc.getContext('2d'), nd = ng.createImageData(s, s);
  const rc = cnv(s), rg = rc.getContext('2d', { willReadFrequently: true });
  if (K.rough) K.rough(rg, s, rnd(23)); else { rg.filter = 'invert(1)'; rg.drawImage(hc, 0, 0); rg.filter = 'none'; }
  const rd = rg.getImageData(0, 0, s, s);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const i = (y * s + x) * 4, dx = (at(x - 1, y) - at(x + 1, y)) * K.bump, dy = (at(x, y + 1) - at(x, y - 1)) * K.bump, l = Math.hypot(dx, dy, 1);
    nd.data[i] = (dx / l * 0.5 + 0.5) * 255; nd.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; nd.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; nd.data[i + 3] = 255;
    const v = (K.lo + (K.hi - K.lo) * (rd.data[i] / 255)) * 255; rd.data[i] = rd.data[i + 1] = rd.data[i + 2] = v; rd.data[i + 3] = 255;
  }
  ng.putImageData(nd, 0, 0); rg.putImageData(rd, 0, 0);
  let color = null;
  if (K.color) { const cc = cnv(s); K.color(cc.getContext('2d'), s, rnd(11)); color = new THREE.CanvasTexture(cc); color.colorSpace = THREE.SRGBColorSpace; }
  const out = { normal: new THREE.CanvasTexture(nc), rough: new THREE.CanvasTexture(rc), color };
  built.set(kind, out); return out;
}
function dress(m) {
  const [kind, rx, ry] = m.userData.surf, S = surface(kind);
  const use = (t) => { const c = t.clone(); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(rx, ry); c.anisotropy = 4; c.needsUpdate = true; return c; };
  m.normalMap = use(S.normal); m.roughnessMap = use(S.rough); m.roughness = 1;
  if (S.color) { m.map = use(S.color); m.color.set(0xffffff); }
  m.needsUpdate = true;
}

// ---------- soft shading where things meet the floor ----------
function contactShade(list) {
  const c = cnv(64), g = c.getContext('2d'), img = g.createImageData(64, 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const e = Math.min(x, y, 63 - x, 63 - y) / 20, a = Math.min(1, e); img.data[(y * 64 + x) * 4 + 3] = a * a * (3 - 2 * a) * 255; }
  g.putImageData(img, 0, 0);
  const pos = [], uv = [], pad = 0.38;
  for (const b of list) {
    const w = b.x1 - b.x0, d = b.z1 - b.z0; if (w <= 0 || d <= 0 || (w > 6 && d > 6)) continue;
    const x0 = b.x0 - pad, x1 = b.x1 + pad, z0 = b.z0 - pad, z1 = b.z1 + pad, y = 0.012;
    pos.push(x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0); uv.push(0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.userData.dyn = true; m.renderOrder = 1; scene.add(m); return m;
}

// ---------- light shafts ----------
let shaftTex = null;
function shaftMat(color, opacity) {
  if (!shaftTex) {
    const c = cnv(64, 128), g = c.getContext('2d'), img = g.createImageData(64, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) { const side = Math.sin((x / 63) * Math.PI), down = Math.pow(1 - y / 127, 1.6); const i = (y * 64 + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = side * side * down * 255; }
    g.putImageData(img, 0, 0); shaftTex = new THREE.CanvasTexture(c);
  }
  return new THREE.MeshBasicMaterial({ map: shaftTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
}
// a four sided shaft of light that widens on the way down: (x, top y, z), top size, bottom size, height
function shaft(pos, uv, x, y, z, tw, td, bw, bd, h) {
  const T = [[-tw, -td], [tw, -td], [tw, td], [-tw, td]], B = [[-bw, -bd], [bw, -bd], [bw, bd], [-bw, bd]];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4;
    pos.push(x + T[i][0] / 2, y, z + T[i][1] / 2, x + B[i][0] / 2, y - h, z + B[i][1] / 2, x + B[j][0] / 2, y - h, z + B[j][1] / 2, x + T[i][0] / 2, y, z + T[i][1] / 2, x + B[j][0] / 2, y - h, z + B[j][1] / 2, x + T[j][0] / 2, y, z + T[j][1] / 2);
    uv.push(0, 1, 0, 0, 1, 0, 0, 1, 1, 0, 1, 1);
  }
}
function shaftMesh(pos, uv, color, opacity) {
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const m = new THREE.Mesh(geo, shaftMat(color, opacity)); m.userData.dyn = true; m.renderOrder = 3; scene.add(m); return m;
}

// ---------- dust in the air ----------
let dust = null; const DUST = 200, BOX = [12, 3.2, 12];
function makeDust() {
  const c = cnv(32), g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  const r = rnd(5), pos = new Float32Array(DUST * 3), vel = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST * 3; i++) { pos[i] = r() * BOX[i % 3]; vel[i] = (r() - 0.5) * (i % 3 === 1 ? 0.03 : 0.07); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  dust = new THREE.Points(geo, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 0.03, sizeAttenuation: true, color: 0xfff1dc, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false }));
  dust.frustumCulled = false; dust.userData = { dyn: true, vel, base: pos.slice() }; dust.renderOrder = 4; scene.add(dust);
}

let floorNow = '';
// called every frame
export function tick(dt, t, inPent) {
  if (!REAL) return;
  const f = inPent ? 'pent' : 'studio';
  if (f !== floorNow) { floorNow = f; document.body.dataset.floor = f; }
  if (!dust) return;
  const a = dust.geometry.attributes.position, p = a.array, b = dust.userData.base, v = dust.userData.vel, cx = camera.position.x, cz = camera.position.z;
  for (let i = 0; i < DUST; i++) {
    const k = i * 3;
    b[k] += v[k] * dt; b[k + 1] += v[k + 1] * dt; b[k + 2] += v[k + 2] * dt;
    // each speck lives in a box that follows you around, so there is always dust nearby and never more than this many
    p[k] = cx + ((((b[k] - cx) % BOX[0]) + BOX[0]) % BOX[0]) - BOX[0] / 2;
    p[k + 1] = 0.25 + (((b[k + 1] % BOX[1]) + BOX[1]) % BOX[1]);
    p[k + 2] = cz + ((((b[k + 2] - cz) % BOX[2]) + BOX[2]) % BOX[2]) - BOX[2] / 2;
  }
  a.needsUpdate = true;
}

// Call once, after the building is made and before it is glued together.
export function addRealism({ boxes, pent }) {
  if (!REAL) return;
  document.body.classList.add('real');
  const seen = new Set();
  scene.traverse((o) => { const m = o.material; if (m && !Array.isArray(m) && m.userData.surf && !seen.has(m)) { seen.add(m); try { dress(m); } catch (e) { console.warn('surface skipped', e); } } });
  contactShade(boxes.concat(pent.boxes || []));
  // the studio: every other ceiling panel throws a soft shaft, and the three pendants over the middle
  { const pos = [], uv = []; let n = 0;
    for (let x = -12; x <= 12; x += 6) for (const z of [-6, -2, 2, 6]) if (n++ % 2 === 0) shaft(pos, uv, x, H - 0.02, z, 2.4, 1.2, 4.4, 3.0, H - 0.3);
    shaftMesh(pos, uv, 0xfff2e0, 0.085);
    const p2 = [], u2 = []; for (const [x, z] of [[-1.2, -0.4], [0, 0.3], [1.2, -0.2]]) shaft(p2, u2, x, H - 0.98, z, 0.2, 0.2, 1.9, 1.9, H - 1.0);
    shaftMesh(p2, u2, 0xffd9a0, 0.14); }
  // the penthouse: gold light falling from the ceiling lines, and the city glow coming in through the glass
  { const W = 11, D = 7, PH = 4.4, pos = [], uv = [];
    for (const z of [-4.2, 0, 4.2]) shaft(pos, uv, PX, PH - 0.05, z, W * 2 - 2, 0.1, W * 2 - 2, 2.2, PH - 0.6);
    shaftMesh(pos, uv, 0xf6d98a, 0.08);
    const p2 = [], u2 = [];
    for (let i = -4; i < 4; i += 2) { const x0 = PX + i * (W / 4.5) + 0.2, x1 = PX + (i + 1) * (W / 4.5) - 0.2; // slanted sheets from the top of the window down onto the floor
      p2.push(x0, PH - 0.2, -D + 0.1, x0 - 0.4, 0.02, -D + 4.6, x1 + 0.4, 0.02, -D + 4.6, x0, PH - 0.2, -D + 0.1, x1 + 0.4, 0.02, -D + 4.6, x1, PH - 0.2, -D + 0.1); u2.push(0, 1, 0, 0, 1, 0, 0, 1, 1, 0, 1, 1); }
    shaftMesh(p2, u2, 0x8f9cff, 0.13);
    // the skyline mirrored in the polished floor under the glass
    if (pent.sky) {
      const t = pent.sky.clone(); t.wrapT = THREE.RepeatWrapping; t.repeat.y = -1; t.offset.y = 1; t.needsUpdate = true;
      const fade = cnv(4, 64), fg = fade.getContext('2d'), gr = fg.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#000'); fg.fillStyle = gr; fg.fillRect(0, 0, 4, 64);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, 3.6), new THREE.MeshBasicMaterial({ map: t, alphaMap: new THREE.CanvasTexture(fade), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
      m.rotation.x = -Math.PI / 2; m.position.set(PX, 0.014, -D + 1.8); m.userData.dyn = true; m.renderOrder = 2; scene.add(m);
    }
  }
  makeDust();
}
