// The penthouse: a second floor above the studio. A host with an energy drink, blackjack, craps,
// and a couch facing a big screen. It sits far off to the side of the studio, and the elevator moves you between them.
import { THREE, scene, camera, canvas, mat, surf, mesh, box, rbox, cyl, ball, glow, plane, textTexture, makeActor } from './world.js';

export const PX = 300; // the middle of the room, far from the studio so neither floor draws the other
const W = 11, D = 7, H = 4.4;
const SEAT_BJ = { x: PX - 1, z: -1.75, yaw: 0, pitch: -0.4, eye: 1.45 };
const SPOT_CRAPS = { x: PX - 1.7, z: 3.6, yaw: -Math.PI / 2, pitch: -0.3, eye: 1.68 };
const SEAT_COUCH = { x: PX + 6.55, z: -3.5, yaw: -Math.PI / 2, pitch: 0.15, eye: 1.05 };
const SCREEN = { x: PX + W - 0.12, y: 1.75, z: -3.5, w: 3.4, h: 1.9125 }; // dead center in front of the couch
const $ = (id) => document.getElementById(id);
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');

export function buildPenthouse(api) {
  // this floor has its own materials, so the game can skip drawing it while you are downstairs
  const P = {
    floor: mat(0x1a1014, { roughness: 0.35, metalness: 0.2 }), rug: mat(0x4a0f18, { roughness: 1 }), wall: mat(0x2a2230, { roughness: 0.9 }), trim: mat(0x0b0a0e, { roughness: 0.5 }),
    gold: mat(0xe9c46a, { roughness: 0.25, metalness: 1 }), felt: mat(0x0f5a3c, { roughness: 1 }), felt2: mat(0x7a1420, { roughness: 1 }), wood: mat(0x3a2418, { roughness: 0.5 }),
    couch: mat(0x3b2a55, { roughness: 1 }), dark: mat(0x101116, { roughness: 0.4 }), metal: mat(0xb9bfcc, { roughness: 0.3, metalness: 0.85 }), plant: mat(0x2f8f4e, { roughness: 0.7 }),
    pot: mat(0x22202a, { roughness: 0.5 }), white: mat(0xf1f0ec, { roughness: 0.6 }), can: mat(0x19d3a2, { roughness: 0.3, metalness: 0.6 }), glass: mat(0x9fdcff, { roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.25 }),
  };
  surf(P.floor, 'marble', 11, 7); surf(P.rug, 'carpet', 26, 17); surf(P.felt, 'felt', 3, 3); surf(P.felt2, 'felt', 3, 3); surf(P.couch, 'weave', 5, 3); surf(P.wood, 'grain', 1, 1);
  const boxes = [];
  const solid = (x0, x1, z0, z1) => boxes.push({ x0: PX + x0, x1: PX + x1, z0, z1 });
  const B = (w, h, d, m, x, y, z) => box(w, h, d, m, PX + x, y, z, scene, false);
  const R = (w, h, d, r, m, x, y, z) => rbox(w, h, d, r, m, PX + x, y, z, scene, false);
  const flat = (w, d, m, x, y, z) => { const o = mesh(new THREE.PlaneGeometry(w, d), m, PX + x, y, z, scene, false); o.rotation.x = -Math.PI / 2; return o; };

  // ---------- the room ----------
  flat(W * 2, D * 2, P.floor, 0, 0, 0);
  flat(13, 8.6, P.rug, 0, 0.004, 0);
  const ceil = flat(W * 2, D * 2, P.trim, 0, H, 0); ceil.rotation.x = Math.PI / 2;
  B(W * 2, H, 0.2, P.wall, 0, H / 2, D + 0.1); B(0.2, H, D * 2, P.wall, -W - 0.1, H / 2, 0); B(0.2, H, D * 2, P.wall, W + 0.1, H / 2, 0);
  // the whole north wall is glass over the city
  const sky = textTexture(1024, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#05060d'); gr.addColorStop(0.7, '#171a3a'); gr.addColorStop(1, '#3a1d3f'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 90; i++) { g.fillStyle = 'rgba(255,255,255,' + (0.3 + r() * 0.6) + ')'; g.fillRect(r() * w, r() * h * 0.45, 1.5, 1.5); }
    for (let x = 0; x < w;) { const bw = 18 + r() * 40, bh = 40 + r() * 150; g.fillStyle = '#07080e'; g.fillRect(x, h - bh, bw, bh); for (let yy = h - bh + 6; yy < h - 4; yy += 9) for (let xx = x + 4; xx < x + bw - 4; xx += 7) if (r() < 0.45) { g.fillStyle = r() < 0.8 ? '#f6d98a' : '#8fd6ff'; g.fillRect(xx, yy, 3, 4); } x += bw + 2; }
  });
  plane(W * 2, H, sky.t, PX, H / 2, -D - 0.02, 0);
  for (let i = -4; i <= 4; i++) B(0.07, H, 0.1, P.trim, i * (W / 4.5), H / 2, -D + 0.05);
  B(W * 2, 0.12, 0.14, P.gold, 0, 0.06, -D + 0.07); B(W * 2, 0.1, 0.14, P.gold, 0, H - 0.05, -D + 0.07);
  B(W * 2, 0.1, 0.05, P.gold, 0, 0.05, D - 0.02); B(0.05, 0.1, D * 2, P.gold, W - 0.02, 0.05, 0); B(0.05, 0.1, D * 2, P.gold, -W + 0.02, 0.05, 0);
  B(W * 2, 0.05, 0.03, glow(0xf6d98a, 1.4), 0, 3.1, D - 0.02); B(0.03, 0.05, D * 2, glow(0xf6d98a, 1.4), W - 0.02, 3.1, 0); B(0.03, 0.05, D * 2, glow(0xf6d98a, 1.4), -W + 0.02, 3.1, 0);
  for (const x of [-3.6, -1.2, 1.2, 3.6, 6]) { B(0.9, 0.9, 0.05, P.trim, x, 1.95, D - 0.03); const d = cyl(0.3, 0.3, 0.02, P.gold, PX + x, 1.95, D - 0.07, scene, 28); d.rotation.x = Math.PI / 2; const c = cyl(0.09, 0.09, 0.025, P.felt2, PX + x, 1.95, D - 0.075, scene, 16); c.rotation.x = Math.PI / 2; }
  // gold light lines in the ceiling and a sign over the elevator
  for (const z of [-4.2, 0, 4.2]) B(W * 2 - 2, 0.04, 0.1, glow(0xf6d98a, 1.7), 0, H - 0.03, z);
  const sign = textTexture(512, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#f6d98a'; g.font = 'italic 800 84px Barlow Condensed, system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('THE PENTHOUSE', w / 2, h / 2 + 4); });
  plane(3.2, 0.8, sign.t, PX - W + 0.03, 3.25, 0, Math.PI / 2);
  // elevator doors on the west wall
  B(0.08, 2.42, 1.74, P.trim, -W + 0.02, 1.21, 0); for (const s of [-1, 1]) B(0.06, 2.3, 0.78, P.metal, -W + 0.05, 1.15, s * 0.4);
  B(0.04, 0.16, 0.1, glow(0x6ff0b4, 1.8), -W + 0.07, 1.25, 1.05);
  // plants
  for (const [x, z] of [[-W + 0.8, -D + 0.8], [W - 0.8, D - 0.8], [-W + 0.8, D - 0.8], [2.6, -D + 0.8]]) { cyl(0.26, 0.2, 0.5, P.pot, PX + x, 0.25, z, scene, 14); ball(0.42, P.plant, PX + x, 0.95, z, scene, 10); ball(0.3, P.plant, PX + x + 0.15, 1.35, z - 0.1, scene, 10); solid(x - 0.3, x + 0.3, z - 0.3, z + 0.3); }

  // ---------- energy drink fridge (no alcohol up here) ----------
  R(1.5, 2.0, 0.7, 0.05, P.dark, -7.6, 1.0, D - 0.4); B(1.3, 1.7, 0.04, P.glass, -7.6, 1.05, D - 0.77); B(1.34, 1.74, 0.02, glow(0x19d3a2, 0.9), -7.6, 1.05, D - 0.45);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) cyl(0.05, 0.05, 0.17, r % 2 ? P.can : P.gold, PX - 8.1 + c * 0.2, 0.36 + r * 0.42, D - 0.62, scene, 10);
  const brand = textTexture(256, 64, (g, w, h) => { g.fillStyle = '#0b0a0e'; g.fillRect(0, 0, w, h); g.fillStyle = '#19d3a2'; g.font = 'italic 900 44px Barlow Condensed, system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('BIG VOLT', w / 2, h / 2 + 3); });
  plane(1.3, 0.3, brand.t, PX - 7.6, 2.18, D - 0.78, Math.PI);
  solid(-8.4, -6.8, D - 0.85, D);

  // ---------- blackjack ----------
  const bj = { x: PX - 1, z: -3.1, y: 0.96 };
  const top = mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.1, 40, 1, false, -Math.PI / 2, Math.PI), P.felt, bj.x, bj.y - 0.05, bj.z - 0.55, scene, false); top.userData.dyn = true;
  const rim = mesh(new THREE.TorusGeometry(1.5, 0.06, 8, 40, Math.PI), P.gold, bj.x, bj.y, bj.z - 0.55, scene, false); rim.rotation.x = Math.PI / 2; rim.userData.dyn = true;
  B(2.9, 0.1, 0.16, P.wood, -1, bj.y - 0.05, bj.z - 0.6); cyl(0.32, 0.45, bj.y - 0.1, P.trim, bj.x, (bj.y - 0.1) / 2, bj.z + 0.1, scene, 16);
  for (const dx of [-1, 0, 1]) { cyl(0.19, 0.19, 0.07, P.couch, bj.x + dx * 0.78, 0.66, SEAT_BJ.z + (dx ? -0.16 : 0.12), scene, 16); cyl(0.04, 0.16, 0.64, P.metal, bj.x + dx * 0.78, 0.32, SEAT_BJ.z + (dx ? -0.16 : 0.12), scene, 10); }
  solid(-2.5, 0.5, -3.75, -2.1);
  // ---------- craps ----------
  const cr = { x: PX + 1, z: 3.6, y: 0.9 };
  R(4.2, 0.16, 1.7, 0.06, P.wood, 1, cr.y - 0.1, cr.z); B(3.9, 0.02, 1.4, P.felt2, 1, cr.y - 0.01, cr.z);
  for (const [w, d, x, z] of [[4.2, 0.1, 1, cr.z - 0.8], [4.2, 0.1, 1, cr.z + 0.8], [0.1, 1.7, 3.05, cr.z]]) B(w, 0.26, d, P.wood, x, cr.y + 0.1, z);
  for (const [x, z] of [[-0.7, cr.z - 0.6], [2.7, cr.z - 0.6], [-0.7, cr.z + 0.6], [2.7, cr.z + 0.6]]) B(0.14, cr.y - 0.18, 0.14, P.trim, x, (cr.y - 0.18) / 2, z);
  const lay = textTexture(512, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#f6d98a'; g.lineWidth = 4; g.strokeRect(10, 10, w - 20, h - 20); g.fillStyle = '#f6d98a'; g.font = '800 46px Barlow Condensed, system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('PASS LINE', w / 2, h / 2 + 3); });
  const layM = plane(1.24, 0.31, lay.t, cr.x - 1.55, cr.y + 0.005, cr.z, 0); layM.rotation.set(-Math.PI / 2, -Math.PI / 2, 0, 'YXZ');
  for (const s of [-1, 1]) B(3.3, 0.006, 0.02, P.gold, 1.2, cr.y + 0.004, cr.z + s * 0.58);
  solid(-1.15, 3.15, cr.z - 0.9, cr.z + 0.9);
  // ---------- the lounge: couch dead center on the screen ----------
  B(0.1, SCREEN.h + 0.16, SCREEN.w + 0.16, P.trim, W - 0.06, SCREEN.y, SCREEN.z);
  const scr = textTexture(512, 288, (g, w, h) => { g.fillStyle = '#05060a'; g.fillRect(0, 0, w, h); g.fillStyle = '#f6d98a'; g.font = '800 40px Barlow Condensed, system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('PENTHOUSE TV', w / 2, h / 2 - 22); g.fillStyle = '#9a96a0'; g.font = '600 24px Barlow Condensed, system-ui'; g.fillText('Grab the remote on the table to put on a video', w / 2, h / 2 + 26); });
  const screenMesh = plane(SCREEN.w, SCREEN.h, scr.t, SCREEN.x, SCREEN.y, SCREEN.z, -Math.PI / 2); screenMesh.userData.dyn = true;
  const cz = SEAT_COUCH.z, cx = 6.2;
  R(0.95, 0.42, 2.7, 0.1, P.couch, cx, 0.3, cz); R(0.3, 0.8, 2.7, 0.1, P.couch, cx - 0.42, 0.62, cz); for (const s of [-1, 1]) R(0.95, 0.62, 0.3, 0.1, P.couch, cx, 0.42, cz + s * 1.38);
  for (const s of [-0.6, 0.6]) R(0.75, 0.16, 1.1, 0.06, P.couch, cx + 0.08, 0.56, cz + s);
  solid(cx - 0.6, cx + 0.5, cz - 1.55, cz + 1.55);
  R(0.7, 0.06, 1.4, 0.02, P.wood, 8.1, 0.44, cz); for (const [a, b] of [[-0.28, -0.6], [0.28, -0.6], [-0.28, 0.6], [0.28, 0.6]]) B(0.05, 0.42, 0.05, P.trim, 8.1 + a, 0.21, cz + b);
  solid(7.7, 8.5, cz - 0.75, cz + 0.75);
  cyl(0.05, 0.05, 0.17, P.can, PX + 8.0, 0.555, cz - 0.42, scene, 10); cyl(0.05, 0.05, 0.17, P.gold, PX + 8.15, 0.555, cz - 0.3, scene, 10);
  cyl(0.07, 0.07, 0.03, P.white, PX + 8.05, 0.485, cz + 0.42, scene, 18); R(0.06, 0.02, 0.18, 0.008, P.dark, 8.2, 0.48, cz + 0.05);

  // ---------- the people who work up here ----------
  const person = (look, o, x, z, ry) => { const a = makeActor(look, o); a.sit.visible = false; a.stand.visible = true; a.chair.visible = false; api.standPose(a); a.g.position.set(PX + x, 0, z); a.g.rotation.y = ry; a.g.userData.dyn = true; scene.add(a.g); return a; };
  const HOST_HOME = { x: -8.3, z: 1.5 };
  const host = person(7311, { skin: 0xc98d5e, top: 0x121317, pants: 0x121317, hair: 0x1a1210, build: 'slim', fit: 'jacket', hairStyle: 3, bare: true, shoe: 'high', shoeColor: 0x121317, shorts: false }, HOST_HOME.x, HOST_HOME.z, -Math.PI / 2);
  const bow = box(0.1, 0.04, 0.03, P.gold, 0, 0.5, -0.13, host.upper, false); bow.userData.dyn = true;
  const tray = new THREE.Group(); const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.015, 20), P.metal); const tc = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.12, 12), P.can); tc.position.y = 0.068; tray.add(tr, tc); tray.position.set(0.24, 1.08, -0.3); host.g.add(tray);
  const dealer = person(4402, { skin: 0xe3b089, top: 0xf1f0ec, pants: 0x121317, hair: 0x2a1a12, build: 'average', fit: 'long', hairStyle: 0, bare: true, shorts: false }, -1, -4.75, Math.PI);
  const vest = box(0.36, 0.42, 0.24, P.dark, 0, 0.3, 0, dealer.upper, false); vest.userData.dyn = true;
  const stick = person(9120, { skin: 0x76492b, top: 0x7a1420, pants: 0x121317, hair: 0x120d0b, build: 'tall', fit: 'long', hairStyle: 0, bare: true, shorts: false }, 1, 5.3, 0);
  for (const a of [host, dealer, stick]) solid(a.g.position.x - PX - 0.3, a.g.position.x - PX + 0.3, a.g.position.z - 0.3, a.g.position.z + 0.3);
  const hostBox = boxes[boxes.length - 3];

  // ---------- cards and dice ----------
  const cardTex = new Map();
  const cardFace = (c) => {
    if (!cardTex.has(c)) cardTex.set(c, textTexture(96, 136, (g, w, h) => {
      g.fillStyle = c === 'back' ? '#7a1420' : '#f7f4ee'; g.fillRect(0, 0, w, h);
      if (c === 'back') { g.strokeStyle = '#e9c46a'; g.lineWidth = 6; g.strokeRect(9, 9, w - 18, h - 18); g.fillStyle = '#e9c46a'; g.font = '900 54px Barlow Condensed, system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('B', w / 2, h / 2 + 4); return; }
      const suit = c.slice(-1), rank = c.slice(0, -1); g.fillStyle = suit === '\u2665' || suit === '\u2666' ? '#c8102e' : '#111';
      g.font = '800 58px Barlow Condensed, system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(rank, w / 2, 44); g.font = '54px serif'; g.fillText(suit, w / 2, 98);
    }).t);
    return cardTex.get(c);
  };
  const cards = [];
  const layCard = (c, x, z, i) => {
    let m = cards.find((q) => !q.visible);
    if (!m) { m = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.27), new THREE.MeshBasicMaterial({ color: 0xdddddd })); m.rotation.x = -Math.PI / 2; m.userData.dyn = true; scene.add(m); cards.push(m); }
    m.material.map = cardFace(c); m.material.needsUpdate = true; m.position.set(x, bj.y + 0.012 + i * 0.002, z); m.visible = true; m.userData.drop = 1;
  };
  const dice = [0, 1].map((k) => {
    const g = new THREE.Group(); g.userData.dyn = true;
    const faces = [1, 6, 2, 5, 3, 4].map((n) => new THREE.MeshStandardMaterial({ roughness: 0.4, map: textTexture(64, 64, (c, w) => { c.fillStyle = '#f7f4ee'; c.fillRect(0, 0, w, w); c.fillStyle = '#c8102e'; const at = { 1: [[32, 32]], 2: [[18, 18], [46, 46]], 3: [[16, 16], [32, 32], [48, 48]], 4: [[18, 18], [46, 18], [18, 46], [46, 46]], 5: [[16, 16], [48, 16], [32, 32], [16, 48], [48, 48]], 6: [[18, 14], [46, 14], [18, 32], [46, 32], [18, 50], [46, 50]] }[n]; for (const [x, y] of at) { c.beginPath(); c.arc(x, y, 6.5, 0, 7); c.fill(); } }).t }));
    const cube = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), faces); g.add(cube); g.userData.cube = cube;
    g.position.set(cr.x - 0.9 + k * 0.24, cr.y + 0.08, cr.z + 0.25); scene.add(g); return g;
  });
  const FACE_UP = { 1: [0, Math.PI / 2], 6: [0, -Math.PI / 2], 2: [0, 0], 5: [Math.PI, 0], 3: [-Math.PI / 2, 0], 4: [Math.PI / 2, 0] }; // [x turn, z turn] that puts that number on top

  // ---------- state ----------
  let here = false, pose = null, game = null, greeted = false, hostT = -1, ride = null, tv = '', bank = 0;
  const ui = $('pent'), tvFrame = $('pent-tv');
  const say = (who, line) => api.toast(who + ': ' + line);
  const panel = (html) => { ui.innerHTML = html; };
  const sit = (s) => { pose = s; api.place(s.x, s.z, s.yaw, s.pitch); };
  const pay = (d) => { bank = Math.max(0, bank + d); if (d) api.pay(d); };
  const btn = (k, label, on = true) => `<button data-k="${k}"${on ? '' : ' disabled'}><kbd>${k === 'Escape' ? 'Esc' : k.toUpperCase()}</kbd>${label}</button>`;
  const bets = (b) => [100, 500, 1000, 5000].map((v, i) => `<button data-k="${i + 1}" class="${b === v ? 'on' : ''}"${v > bank ? ' disabled' : ''}><kbd>${i + 1}</kbd>${money(v)}</button>`).join('');
  ui.addEventListener('click', (e) => { const b = e.target.closest('button[data-k]'); if (b && !b.disabled) key(b.dataset.k); });

  // ---------- blackjack ----------
  const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'], SUITS = ['\u2660', '\u2665', '\u2666', '\u2663'];
  const total = (h) => { let t = 0, aces = 0; for (const c of h) { const r = c.slice(0, -1); if (r === 'A') { aces++; t += 11; } else t += 'JQK'.includes(r) || r === '10' ? 10 : +r; } while (t > 21 && aces--) t -= 10; return t; };
  const drawBj = () => {
    for (const m of cards) m.visible = false;
    const G = game; G.dealer.forEach((c, i) => layCard(i === 1 && G.phase === 'play' ? 'back' : c, bj.x - 0.12 * (G.dealer.length - 1) + i * 0.24, bj.z - 0.22, i));
    G.hand.forEach((c, i) => layCard(c, bj.x - 0.12 * (G.hand.length - 1) + i * 0.24, bj.z + 0.5, i));
    const you = G.hand.length ? total(G.hand) : 0, dl = G.phase === 'play' ? '?' : G.dealer.length ? total(G.dealer) : 0;
    panel(`<div class="p-top"><b>BLACKJACK</b><span>Bank ${money(bank)}</span><span>Bet ${money(G.bet)}</span>${G.hand.length ? `<span>You ${you}</span><span>Dealer ${dl}</span>` : ''}</div>`
      + (G.msg ? `<div class="p-msg ${G.tone || ''}">${G.msg}</div>` : '')
      + `<div class="p-btns">${G.phase === 'play' ? btn('h', 'Hit') + btn('s', 'Stand') + btn('d', 'Double', G.hand.length === 2 && bank >= G.bet) : G.phase === 'bet' ? bets(G.bet) + btn('e', 'Deal', bank >= G.bet && G.bet > 0) : ''}${G.phase !== 'play' && G.phase !== 'wait' ? btn('Escape', 'Leave the table') : ''}</div>`);
  };
  const bjEnd = (msg, tone, win) => { const G = game; G.phase = 'bet'; G.msg = msg; G.tone = tone; if (win) pay(win); if (tone === 'good') api.sfx('cash'); else if (tone === 'bad') api.sfx('reject'); if (G.bet > bank) G.bet = [5000, 1000, 500, 100].find((v) => v <= bank) || 0; if (!bank) G.msg += ' The label is out of money.'; drawBj(); };
  const bjDealer = () => {
    const G = game; G.phase = 'wait'; drawBj();
    const step = () => {
      if (game !== G) return;
      if (total(G.dealer) < 17) { G.dealer.push(G.deck.pop()); api.sfx('blip'); drawBj(); setTimeout(step, 650); return; }
      const y = total(G.hand), d = total(G.dealer), stake = G.bet * (G.doubled ? 2 : 1);
      if (d > 21) bjEnd('Dealer busts with ' + d + '. You win ' + money(stake) + '.', 'good', stake * 2);
      else if (y > d) bjEnd(y + ' beats ' + d + '. You win ' + money(stake) + '.', 'good', stake * 2);
      else if (y === d) bjEnd('Push at ' + y + '. Your bet comes back.', '', stake);
      else bjEnd('Dealer has ' + d + '. You lose ' + money(stake) + '.', 'bad', 0);
    };
    setTimeout(step, 600);
  };
  const bjKey = (k) => {
    const G = game;
    if (G.phase === 'bet') {
      if ('1234'.includes(k) && k.length === 1) { const v = [100, 500, 1000, 5000][+k - 1]; if (v <= bank) { G.bet = v; api.sfx('blip'); drawBj(); } }
      else if ((k === 'e' || k === 'Enter') && G.bet > 0 && bank >= G.bet) {
        pay(-G.bet); G.doubled = false; G.msg = ''; G.deck = []; for (const s of SUITS) for (const r of RANKS) G.deck.push(r + s); for (let i = G.deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [G.deck[i], G.deck[j]] = [G.deck[j], G.deck[i]]; }
        G.hand = [G.deck.pop(), G.deck.pop()]; G.dealer = [G.deck.pop(), G.deck.pop()]; G.phase = 'play'; api.sfx('pickup');
        const y = total(G.hand), d = total(G.dealer);
        if (y === 21 && d === 21) { G.phase = 'done'; bjEnd('Both blackjack. Push.', '', G.bet); }
        else if (y === 21) { G.phase = 'done'; bjEnd('Blackjack! Pays 3 to 2. You win ' + money(G.bet * 1.5) + '.', 'good', G.bet * 2.5); say('Dealer', 'Blackjack. Of course it is.'); }
        else drawBj();
      } else if (k === 'Escape') leave();
    } else if (G.phase === 'play') {
      if (k === 'h' || k === 'd') {
        if (k === 'd') { if (G.hand.length !== 2 || bank < G.bet) return; pay(-G.bet); G.doubled = true; }
        G.hand.push(G.deck.pop()); api.sfx('blip');
        const y = total(G.hand);
        if (y > 21) { G.phase = 'done'; bjEnd('Bust with ' + y + '. You lose ' + money(G.bet * (G.doubled ? 2 : 1)) + '.', 'bad', 0); }
        else if (k === 'd' || y === 21) bjDealer(); else drawBj();
      } else if (k === 's') bjDealer();
    }
  };

  // ---------- craps ----------
  const drawCraps = () => {
    const G = game;
    panel(`<div class="p-top"><b>CRAPS</b><span>Bank ${money(bank)}</span><span>Bet ${money(G.bet)}</span><span>${G.point ? 'Point is ' + G.point : 'Come out roll'}</span></div>`
      + (G.msg ? `<div class="p-msg ${G.tone || ''}">${G.msg}</div>` : '')
      + `<div class="p-btns">${G.rolling ? '' : (G.point ? '' : bets(G.bet)) + btn('e', G.point ? 'Roll for the point' : 'Roll the dice', G.point || (G.bet > 0 && bank >= G.bet)) + (G.point ? '' : btn('Escape', 'Leave the table'))}</div>`);
  };
  const crapsLand = (a, b) => {
    const G = game, n = a + b; G.rolling = false; let tone = '', msg = 'Rolled ' + a + ' and ' + b + ': ' + n + '. ';
    if (!G.point) {
      if (n === 7 || n === 11) { msg += 'Winner! You win ' + money(G.bet) + '.'; tone = 'good'; pay(G.bet * 2); }
      else if (n === 2 || n === 3 || n === 12) { msg += 'Craps. You lose ' + money(G.bet) + '.'; tone = 'bad'; }
      else { G.point = n; msg += 'The point is ' + n + '. Roll it again before a 7.'; }
    } else if (n === G.point) { msg += 'Hit the point! You win ' + money(G.bet) + '.'; tone = 'good'; pay(G.bet * 2); G.point = 0; }
    else if (n === 7) { msg += 'Seven out. You lose ' + money(G.bet) + '.'; tone = 'bad'; G.point = 0; }
    else msg += 'Still chasing ' + G.point + '.';
    if (tone === 'good') { api.sfx('cash'); say('Stickman', 'Pay the boss.'); } else if (tone === 'bad') api.sfx('reject'); else api.sfx('thud');
    if (!G.point && G.bet > bank) G.bet = [5000, 1000, 500, 100].find((v) => v <= bank) || 0;
    G.msg = msg; G.tone = tone; drawCraps();
  };
  const crapsKey = (k) => {
    const G = game; if (G.rolling) return;
    if (!G.point && '1234'.includes(k) && k.length === 1) { const v = [100, 500, 1000, 5000][+k - 1]; if (v <= bank) { G.bet = v; api.sfx('blip'); drawCraps(); } }
    else if (k === 'e' || k === 'Enter' || k === 'r') {
      if (!G.point) { if (!(G.bet > 0 && bank >= G.bet)) return; pay(-G.bet); }
      G.rolling = true; G.msg = ''; G.roll = { t: 0, a: 1 + Math.floor(Math.random() * 6), b: 1 + Math.floor(Math.random() * 6), spin: [0, 1].map(() => [6 + Math.random() * 8, 6 + Math.random() * 8, Math.random() * 6]), end: [0, 1].map((i) => [cr.x - 0.55 + Math.random() * 0.7, cr.z - 0.35 + i * 0.5 + Math.random() * 0.2]) };
      api.sfx('whoosh'); drawCraps();
    } else if (k === 'Escape' && !G.point) leave();
  };

  // ---------- the couch and its screen ----------
  const ytId = (s) => { const m = String(s).match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([A-Za-z0-9_-]{11})/) || String(s).trim().match(/^([A-Za-z0-9_-]{11})$/); return m ? m[1] : ''; };
  const setTv = (id) => { tv = id; tvFrame.src = id ? 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0&playsinline=1&iv_load_policy=3&enablejsapi=1&origin=' + encodeURIComponent(location.origin) : 'about:blank'; tvFrame.style.display = id ? 'block' : 'none'; };
  tvFrame.addEventListener('load', () => { if (!tv || !tvFrame.contentWindow) return; const post = (o) => tvFrame.contentWindow.postMessage(JSON.stringify(o), 'https://www.youtube-nocookie.com'); post({ event: 'listening', id: 2, channel: 'widget' }); setTimeout(() => post({ event: 'command', func: 'playVideo', args: [] }), 700); });
  const drawTv = () => panel(`<div class="p-top"><b>PENTHOUSE TV</b><span>Paste a YouTube link</span></div><div class="p-row"><input id="pent-link" placeholder="https://www.youtube.com/watch?v=..." autocomplete="off" spellcheck="false"><button data-k="Enter">Play</button></div><div class="p-btns">${tv ? btn('x', 'Turn it off') : ''}${btn('Escape', 'Back')}</div>`);
  const tvKey = (k) => {
    if (k === 'Enter') { const id = ytId($('pent-link').value); if (!id) { api.toast('That does not look like a YouTube link', true); return; } setTv(id); leave(true); api.toast('Now playing on the big screen'); }
    else if (k === 'x' && document.activeElement !== $('pent-link')) { setTv(''); leave(true); api.toast('Screen off'); }
    else if (k === 'Escape') leave(true);
  };

  function key(k) { if (!game) return; if (game.kind === 'bj') bjKey(k); else if (game.kind === 'craps') crapsKey(k); else tvKey(k); }
  function leave(keepSeat) {
    const was = game; game = null; ui.innerHTML = ''; for (const m of cards) m.visible = false;
    if (was && was.kind !== 'tv') { pose = null; api.place(was.kind === 'bj' ? SEAT_BJ.x : SPOT_CRAPS.x - 0.5, was.kind === 'bj' ? SEAT_BJ.z + 0.9 : SPOT_CRAPS.z, was.kind === 'bj' ? 0 : -Math.PI / 2, 0); }
    if (!keepSeat && was && was.kind === 'tv') pose = null;
    api.setMode('play');
  }

  // ---------- press E on something up here ----------
  function use(id) {
    if (ride) return;
    if (id === 'up' || id === 'down') { ride = { t: 0, to: id === 'up' ? 1 : 0, moved: false }; $('lift').classList.add('show'); $('lift-n').textContent = id === 'up' ? 'S' : 'PH'; api.sfx('whoosh'); return; }
    if (id === 'host') { if (api.drink()) { say('Host', 'Fresh one for you, boss.'); } return; }
    if (id === 'fridge') { if (api.drink()) api.toast('Big Volt. Ice cold'); return; }
    if (id === 'zyn') { api.zyn(); return; }
    bank = api.money();
    if (id === 'bj') { sit(SEAT_BJ); game = { kind: 'bj', phase: 'bet', bet: bank >= 500 ? 500 : 100, hand: [], dealer: [], msg: bank ? 'Place your bet.' : 'The label is out of money. Sign something first.' }; api.setMode('pent'); say('Dealer', 'Welcome back, boss. Good luck.'); drawBj(); }
    else if (id === 'craps') { sit(SPOT_CRAPS); game = { kind: 'craps', bet: bank >= 500 ? 500 : 100, point: 0, msg: bank ? 'Place your bet on the pass line.' : 'The label is out of money. Sign something first.' }; api.setMode('pent'); say('Stickman', 'New shooter coming out.'); drawCraps(); }
    else if (id === 'couch') { sit(SEAT_COUCH); api.sfx('thud'); api.toast('Kicking back. The remote, the drinks and the Zyns are on the table. Move to get up'); }
    else if (id === 'remote') { if (!pose) sit(SEAT_COUCH); game = { kind: 'tv' }; api.setMode('pent'); drawTv(); setTimeout(() => { const i = $('pent-link'); if (i) i.focus(); }, 60); }
  }
  const V = (x, y, z) => new THREE.Vector3(PX + x, y, z);
  const spots = [
    { key: 'pent', id: 'down', pos: V(-W + 0.3, 1.3, 0), name: () => 'Elevator', verb: 'Ride down to the studio' },
    { key: 'pent', id: 'host', pos: new THREE.Vector3(), name: () => 'Host', verb: 'Get an energy drink' },
    { key: 'pent', id: 'fridge', pos: V(-7.6, 1.2, D - 0.8), name: () => 'Big Volt fridge', verb: 'Grab an energy drink' },
    { key: 'pent', id: 'bj', pos: V(-1, 1.0, -2.6), name: () => 'Blackjack', verb: 'Take a seat' },
    { key: 'pent', id: 'craps', pos: V(-0.6, 1.0, 3.6), name: () => 'Craps', verb: 'Step up and shoot' },
    { key: 'pent', id: 'couch', pos: V(6.3, 0.7, cz), name: () => 'Couch', verb: 'Sit down' },
    { key: 'pent', id: 'remote', pos: V(8.2, 0.5, cz + 0.05), name: () => 'Remote', verb: tvVerb },
    { key: 'pent', id: 'fridge', pos: V(8.07, 0.56, cz - 0.36), name: () => 'Big Volt', verb: 'Crack one open' },
    { key: 'pent', id: 'zyn', pos: V(8.05, 0.5, cz + 0.42), name: () => 'Zyn', verb: 'Pop one' },
  ];
  function tvVerb() { return tv ? 'Change the video' : 'Put on a video'; }
  Object.defineProperty(spots[6], 'verb', { get: tvVerb });
  const hostSpot = spots[1];

  function collide(me) {
    const r = 0.36, c = (v, a, b) => Math.min(b, Math.max(a, v));
    me.x = c(me.x, PX - W + r, PX + W - r); me.z = c(me.z, -D + r, D - r);
    for (const b of boxes) {
      const cx2 = c(me.x, b.x0, b.x1), cz2 = c(me.z, b.z0, b.z1), dx = me.x - cx2, dz = me.z - cz2, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) { const d = Math.sqrt(d2); me.x = cx2 + (dx / d) * r; me.z = cz2 + (dz / d) * r; }
      else { const l = me.x - b.x0, rr = b.x1 - me.x, t = me.z - b.z0, bt = b.z1 - me.z, m = Math.min(l, rr, t, bt); if (m === l) me.x = b.x0 - r; else if (m === rr) me.x = b.x1 + r; else if (m === t) me.z = b.z0 - r; else me.z = b.z1 + r; }
    }
  }

  const corner = new THREE.Vector3();
  function update(dt, t, me) {
    // the ride: fade out, count the floor, move, fade in
    if (ride) {
      ride.t += dt;
      if (!ride.moved && ride.t > 0.7) { ride.moved = true; here = !!ride.to; pose = null; if (here) api.place(PX - W + 1.3, 0, -Math.PI / 2, 0); else { api.place(-29.7, -2.6, -Math.PI / 2, 0); setTv(''); } api.setFloor(ride.to); $('lift-n').textContent = ride.to ? 'PH' : 'S'; }
      if (ride.t > 1.5 && !ride.ding) { ride.ding = true; api.sfx('ready'); }
      if (ride.t > 1.9) { $('lift').classList.remove('show'); const up = ride.to; ride = null; if (up && !greeted) { greeted = true; hostT = 0; } else if (up) say('Host', 'Welcome back, boss.'); }
    }
    if (!here) return;
    // the host walks over with the drink the first time, then goes back to her spot
    const hp = host.g.position;
    if (hostT >= 0) {
      hostT += dt;
      const out = Math.min(1, hostT / 1.3), back = Math.max(0, Math.min(1, (hostT - 4.2) / 1.3)), k = out - back;
      hp.x = PX + HOST_HOME.x + k * 0.5; hp.z = HOST_HOME.z - k * 0.9;
      if ((out < 1 && hostT > 0) || (back > 0 && back < 1)) api.stride(host, hostT * 9, 0.5); else api.standPose(host);
      if (hostT > 1.4 && !host.said) { host.said = true; say('Host', 'Welcome to the penthouse, boss. Your Big Volt.'); api.drink(); }
      if (hostT > 5.6) { hostT = -1; api.standPose(host); }
    }
    hostBox.x0 = hp.x - 0.3; hostBox.x1 = hp.x + 0.3; hostBox.z0 = hp.z - 0.3; hostBox.z1 = hp.z + 0.3; hostSpot.pos.set(hp.x, 1.25, hp.z);
    for (const a of [host, dealer, stick]) {
      if (a === host && hostT >= 0 && hostT < 1.3) { a.g.rotation.y = Math.atan2(-(me.x - hp.x), -(me.z - hp.z)); continue; }
      const want = Math.atan2(-(me.x - a.g.position.x), -(me.z - a.g.position.z)); let d = want - a.g.rotation.y; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      const lim = a === host ? 9 : 0.7, home = a === dealer ? Math.PI : a === stick ? 0 : want; let off = want - home; while (off > Math.PI) off -= Math.PI * 2; while (off < -Math.PI) off += Math.PI * 2;
      const goal = a === host ? want : home + Math.max(-lim, Math.min(lim, off)); d = goal - a.g.rotation.y; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      a.g.rotation.y += d * Math.min(1, dt * 4); a.head.rotation.x = Math.sin(t * 1.3 + a.g.position.z) * 0.03;
    }
    for (const m of cards) if (m.visible && m.userData.drop > 0) { m.userData.drop = Math.max(0, m.userData.drop - dt * 5); m.position.y = bj.y + 0.012 + m.userData.drop * 0.25; }
    // the dice fly down the table, bounce once and settle with the rolled numbers up
    if (game && game.kind === 'craps' && game.roll) {
      const r = game.roll; r.t += dt; const u = Math.min(1, r.t / 1.15);
      dice.forEach((g, i) => {
        const sx = cr.x - 1.7, sz = cr.z, ex = r.end[i][0], ez = r.end[i][1], e = 1 - Math.pow(1 - u, 2);
        g.position.x = sx + (ex - sx) * e; g.position.z = sz + (ez - sz) * e;
        g.position.y = cr.y + 0.08 + (u < 0.62 ? Math.sin((u / 0.62) * Math.PI) * 0.75 : Math.sin(((u - 0.62) / 0.38) * Math.PI) * 0.16);
        const f = FACE_UP[i ? r.b : r.a], k = 1 - u;
        g.userData.cube.rotation.set(f[0] + r.spin[i][0] * k * k * 3, 0, f[1] + r.spin[i][1] * k * k * 3); g.rotation.y = r.spin[i][2] + k * 9;
      });
      if (u >= 1) { const a = r.a, b = r.b; game.roll = null; crapsLand(a, b); }
    }
    // the video sits exactly on the wall screen from any angle: its four corners are followed every frame
    if (tv) {
      const w = canvas.clientWidth, h = canvas.clientHeight, q = []; let ok = me.x < SCREEN.x - 0.8;
      for (const [sy, sz] of [[1, -1], [1, 1], [-1, 1], [-1, -1]]) { corner.set(SCREEN.x - 0.03, SCREEN.y + sy * SCREEN.h / 2, SCREEN.z + sz * SCREEN.w / 2).project(camera); if (corner.z > 1 || corner.z < -1) ok = false; q.push((corner.x * 0.5 + 0.5) * w, (-corner.y * 0.5 + 0.5) * h); }
      tvFrame.style.visibility = ok ? 'visible' : 'hidden';
      if (ok) {
        const [x0, y0, x1, y1, x2, y2, x3, y3] = q, dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3, det = dx1 * dy2 - dx2 * dy1;
        const g = (sx * dy2 - dx2 * sy) / det, hh = (dx1 * sy - sx * dy1) / det, TW = 854, TH = 480;
        const a = x1 - x0 + g * x1, b = x3 - x0 + hh * x3, d = y1 - y0 + g * y1, e = y3 - y0 + hh * y3;
        tvFrame.style.transform = `matrix3d(${a / TW},${d / TW},0,${g / TW},${b / TH},${e / TH},0,${hh / TH},0,0,1,0,${x0},${y0},0,1)`;
      }
    }
  }
  return {
    spots, use, key, update, collide, leave,
    upSpot: { key: 'pent', id: 'up', pos: new THREE.Vector3(-30.7, 1.3, -2.6), name: () => 'Elevator', verb: 'Ride up to the penthouse' },
    boxes, sky: sky.t, get here() { return here; }, get pose() { return pose; }, get riding() { return !!ride; },
    stand() { if (pose && !game) { const wasCouch = pose === SEAT_COUCH; pose = null; if (wasCouch) api.place(SEAT_COUCH.x + 0.95, SEAT_COUCH.z + 1.1, -Math.PI / 2, 0); } },
    dbg: { SEAT_COUCH, SCREEN, dice, get game() { return game; }, setTv, go(up) { use(up ? 'up' : 'down'); } },
  };
}
