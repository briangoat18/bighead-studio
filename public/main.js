import { buildPenthouse } from './penthouse.js';
import { addRealism, tick as realTick } from './realism.js';
import {
  THREE, HX, HZ, LOBBY, OFFICE_Z1, M, scene, overlay, camera, bake, onQualityDrop, cycleSkin, discoMats, canvas, render, setQuality, getQuality, boxes, textTexture, fitText,
  H, buildWorld, buildVault, buildDesk, buildRack, makeActor, setFace, makeWeapon, makeHand, curlHand, WEAPONS, emotePose, EMOTES,
} from './world.js';
import { clean } from './shared/clean.js';
import { cleanChar, charOpts } from './shared/char.js';
import * as acct from './account.js';
import { clips, loadClip, Player, exportWav, exportSong, exportTape, audioStream, liveStream, download, sfx, audio, listKits, loadKit, addKitFiles, kitState, setFloorKit, setProducerKit, removeKit, kitSounds, setSound, kitOverrides, previewSound } from './audio.js';
import { connectTwitch } from './twitch.js';
import { Studio } from './shared/studio.js';
import { DRUMS, fileSafe, beatToMidi } from './shared/beat.js';
import { createPong } from './pong.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const UP = new THREE.Vector3(0, 1, 0);

// ---------- label name ----------
const params = new URLSearchParams(location.search);
if (params.get('label')) localStorage.setItem('beatoffice_label', params.get('label').slice(0, 28));
const LABEL = (localStorage.getItem('beatoffice_label') || 'BIGHEAD MUSIC GROUP').toUpperCase();
if (LABEL === 'BIGHEAD MUSIC GROUP') document.body.classList.add('bmg');
$('label-name').textContent = LABEL;
$('start-title').textContent = LABEL;
document.title = 'Bighead Studio';
// phones get a landing page: the 3D game needs a keyboard and mouse, but sending a beat does not
if (matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 820 && !sessionStorage.getItem('bhs_desktop')) document.body.classList.add('phone');
$('phone-skip').addEventListener('click', () => { sessionStorage.setItem('bhs_desktop', '1'); document.body.classList.remove('phone'); });

// ---------- studio connection (server, or in browser if there is no server) ----------
let local = null;
let state = null;
async function pull() {
  if (!local) {
    try {
      const r = await fetch('/api/state', { cache: 'no-store' });
      if (!r.ok) throw new Error('no server');
      state = await r.json();
      return;
    } catch (e) {
      if (state) return; // server hiccup, keep the last state
      let saved = null;
      try { saved = JSON.parse(localStorage.getItem('beatoffice_state')); } catch (e2) { /* fresh */ }
      local = new Studio({ saved, workSeconds: 60, onChange: () => saveLocal() });
      setInterval(() => local.tick(), 500);
    }
  }
  state = local.snapshot();
}
// ---------- the save follows the login ----------
// The studio is always kept in this browser. When someone is signed in it is also kept on their account,
// so the roster, the vault, the money and who has which sound kit come back on any phone or computer.
let syncOn = false, syncFrozen = false, syncTimer = null, syncDirty = false, syncLast = '';
function saveLocal() {
  if (syncFrozen || !local) return;
  try { localStorage.setItem('beatoffice_state', JSON.stringify(local.s)); } catch (e) { /* storage full or private mode */ }
  if (syncOn) { syncDirty = true; if (!syncTimer) syncTimer = setTimeout(pushSave, 20000); }
}
async function pushSave() {
  clearTimeout(syncTimer); syncTimer = null;
  const u = acct.current();
  if (!syncOn || !syncDirty || !u || !local || syncFrozen) return;
  syncDirty = false;
  const body = JSON.stringify({ studio: local.s, kits: { floor: localStorage.getItem('bhs_kit') || '', by: localStorage.getItem('bhs_kit_by') || '{}' } });
  if (body === syncLast) return;
  const r = await acct.call('POST', '/api/save', { save: body });
  if (r.ok) { syncLast = body; localStorage.setItem('bhs_sync', JSON.stringify({ u: u.id, at: r.at })); }
  else syncDirty = true; // try again on the next change
}
async function syncSave() {
  const u = acct.current(); syncOn = false;
  if (!u || !acct.API || !local) return;
  const r = await acct.call('GET', '/api/save');
  if (r.error) return; // cannot reach the account right now: keep playing from this browser
  let mark = {}; try { mark = JSON.parse(localStorage.getItem('bhs_sync')) || {}; } catch (e) { /* first time */ }
  const seen = mark.u === u.id ? mark.at : 0, other = mark.u != null && mark.u !== u.id;
  if ((r.save && r.at > seen) || (!r.save && other)) {
    // the account has a newer studio than this browser (or this browser holds someone else's): load the account's
    syncFrozen = true;
    try {
      if (r.save) { const j = JSON.parse(r.save); localStorage.setItem('beatoffice_state', JSON.stringify(j.studio)); if (j.kits) { localStorage.setItem('bhs_kit', j.kits.floor || ''); localStorage.setItem('bhs_kit_by', j.kits.by || '{}'); } }
      else { localStorage.removeItem('beatoffice_state'); localStorage.removeItem('bhs_kit'); localStorage.removeItem('bhs_kit_by'); }
      localStorage.setItem('bhs_sync', JSON.stringify({ u: u.id, at: r.at || 0 }));
      location.reload(); return;
    } catch (e) { syncFrozen = false; }
  }
  syncOn = true; syncDirty = true; pushSave();
}
document.addEventListener('visibilitychange', () => { if (document.hidden && syncDirty) pushSave(); });

async function act(type, id, payload = {}) {
  if (local) local.act(type, id, payload);
  else await fetch('/api/act', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type, id, ...payload }) }).catch(() => {});
  await pull();
  onState();
}

// ---------- build the world ----------
const world = buildWorld(LABEL);
const vaultSlots = buildVault();
const rack = buildRack();
const SEATS = [...Array(8)].map((_, i) => ({ x: -9 + (i % 4) * 6, z: i < 4 ? -7 : 7, rot: i < 4 ? 0 : Math.PI }));
const desks = SEATS.map((seat, i) => Object.assign(buildDesk(seat, i), { actor: null, id: null, signKey: '', lineAt: 0, bubbleUntil: 0, turn: 0, slapT: 0, dropT: 1, leaving: [], exit: null }));
const STATUS_COLOR = { working: 0x6ff0b4, revising: 0xa99bff, reported: 0xf4c95d, empty: 0xff5a4a };
const handL = makeHand(-1), handR = makeHand(1);
// the penthouse, one elevator ride up
const pent = buildPenthouse({
  standPose: (a) => standPose(a), stride: (a, ph, amt) => stride(a, ph, amt), toast: (m, bad) => toast(m, bad), sfx: (n) => sfx(n),
  setMode: (m) => setMode(m), place(x, z, yaw, pitch) { me.x = x; me.z = z; me.yaw = yaw; me.pitch = pitch; }, setFloor() {},
  money: () => (state ? state.money : 0), pay: (d) => act('casino', 0, { delta: d }),
  drink: () => { if (!startEat('volt')) return false; sfx('pickup'); return true; }, zyn: () => { if (startEat('zyn')) sfx('pickup'); },
});
addRealism({ boxes, pent });
bake();

function syncVault() {
  vaultSlots.forEach((s, i) => {
    const b = state.vault[i];
    if (!b) { s.g.visible = false; s.id = null; return; }
    if (s.id === b.id) return;
    s.id = b.id; s.g.visible = true;
    s.tex.redraw((g, w, h) => {
      g.fillStyle = '#0e0e11'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      fitText(g, b.title, w - 20, 34); g.fillText(b.title, w / 2, 26);
      g.fillStyle = '#e9c46a'; g.font = '600 22px Barlow Condensed, system-ui'; g.fillText(b.by + '  ' + b.bpm + ' BPM', w / 2, 60);
    });
  });
}
let incidentKey = '';
function drawIncident() {
  const s = state.stats, key = JSON.stringify(s);
  if (key === incidentKey) return;
  incidentKey = key;
  world.incident.redraw((g, w, h) => {
    g.fillStyle = '#f4f1e6'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c0392b'; g.fillRect(0, 0, w, 70);
    g.fillStyle = '#fff'; g.font = '900 34px Barlow Condensed, system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('HUMAN RESOURCES NOTICE', w / 2, 37);
    g.fillStyle = '#1b1b1f'; g.font = '700 26px Barlow Condensed, system-ui'; g.fillText('DAYS SINCE THE BOSS CRASHED OUT', w / 2, 108);
    g.font = '900 120px Barlow Condensed, system-ui'; g.fillStyle = '#c0392b'; g.fillText('0', w / 2, 190);
    g.fillStyle = '#1b1b1f'; g.font = '600 24px Barlow Condensed, system-ui'; g.textAlign = 'left';
    const rows = [['Beats signed', s.shipped], ['Beats sent back', s.rejected], ['Producers fired', s.fired], ['Crash outs', s.crashouts || 0], ['Rage quits', s.quits], ['Slaps on record', s.slaps]];
    rows.forEach(([k, v], i) => { const x = 50 + (i % 2) * 290, y = 276 + Math.floor(i / 2) * 40; g.fillText(k, x, y); g.textAlign = 'right'; g.font = '900 24px Barlow Condensed, system-ui'; g.fillText(v, x + 250, y); g.textAlign = 'left'; g.font = '600 24px Barlow Condensed, system-ui'; });
  });
}

function drawBubble(g, w, h, str) {
  g.font = '700 38px Barlow Condensed, system-ui, Helvetica, Arial, sans-serif';
  const words = str.split(' '); const lines = []; let cur = '';
  for (const wd of words) { if (g.measureText(cur + ' ' + wd).width > w - 70 && cur) { lines.push(cur); cur = wd; } else cur = cur ? cur + ' ' + wd : wd; }
  lines.push(cur);
  const use = lines.slice(0, 4);
  if (lines.length > 4) use[3] = use[3].replace(/.{3}$/, '...');
  const bh = use.length * 44 + 30, top = h - bh - 24;
  g.fillStyle = '#f5f1ea'; g.strokeStyle = '#111114'; g.lineWidth = 6;
  g.beginPath(); g.roundRect(8, top, w - 16, bh, 24); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(w / 2 - 22, top + bh - 3); g.lineTo(w / 2, h - 4); g.lineTo(w / 2 + 22, top + bh - 3); g.fill();
  g.beginPath(); g.moveTo(w / 2 - 22, top + bh); g.lineTo(w / 2, h - 4); g.lineTo(w / 2 + 22, top + bh); g.stroke();
  g.fillStyle = '#111114'; g.textAlign = 'center'; g.textBaseline = 'middle';
  use.forEach((l, i) => g.fillText(l, w / 2, top + 15 + 22 + i * 44));
}

function drawSign(d, p) {
  const key = p.empty ? 'empty' : p.name + p.tag + p.status;
  if (d.signKey === key) return;
  d.signKey = key;
  d.sign.redraw((g, w, h) => {
    g.fillStyle = '#0e0e11'; g.fillRect(0, 0, w, h);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (p.empty) { g.fillStyle = '#ff6a3d'; g.font = '800 60px Barlow Condensed, system-ui'; g.fillText('NOW HIRING', w / 2, h / 2); return; }
    g.fillStyle = '#fff'; g.font = '800 72px Barlow Condensed, system-ui'; g.fillText(p.name, w / 2, 64);
    g.fillStyle = p.status === 'reported' ? '#e9c46a' : '#c9c6cf'; g.font = '600 38px Barlow Condensed, system-ui';
    g.fillText(p.status === 'reported' ? (p.sub ? 'Ready for review' : 'Beat ready for review') : p.status === 'waiting' ? (p.again ? 'One more chance' : 'Signed. Picking the next one') : p.tag, w / 2, 132);
  });
}

function drawRoll(g, W, Hh, beat, layers, pos, compact = false) {
  g.fillStyle = '#0a0a0d'; g.fillRect(0, 0, W, Hh);
  if (!beat) return;
  const total = beat.bars * 16;
  const left = compact ? 0 : 92, pad = compact ? 6 : 14;
  const gw = W - left - pad, sw = gw / total;
  const drumH = compact ? Hh * 0.5 : Hh * 0.4, top = pad;
  const rh = (drumH - pad) / DRUMS.length;
  for (let s = 0; s <= total; s += 4) {
    g.fillStyle = s % 16 === 0 ? 'rgba(255,255,255,.2)' : 'rgba(255,255,255,.06)';
    g.fillRect(left + s * sw, top, 1, Hh - top - pad);
  }
  const colors = { kick: '#ff6a3d', snare: '#e9c46a', clap: '#ffd9a0', hat: '#39d98a', openhat: '#9af7d0', perc: '#7db5ff', cowbell: '#ff8fd0' };
  DRUMS.forEach((name, ri) => {
    const y = top + ri * rh;
    if (!compact) { g.fillStyle = '#8e9ab8'; g.font = '600 13px Barlow Condensed, system-ui'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(name === 'openhat' ? 'open hat' : name, 14, y + rh / 2); }
    const row = beat.drums[name];
    for (let s = 0; s < total; s++) {
      const ch = row[s];
      if (ch === '.') { if (!compact) { g.fillStyle = 'rgba(255,255,255,.035)'; g.fillRect(left + s * sw + 1, y + 2, sw - 2, rh - 4); } continue; }
      g.fillStyle = layers >= 1 ? colors[name] : '#2a3655';
      g.globalAlpha = ch === 'X' ? 1 : 0.8;
      if (ch === 'r') { g.fillRect(left + s * sw + 1, y + 2, sw / 2 - 1.5, rh - 4); g.fillRect(left + s * sw + sw / 2 + 0.5, y + 2, sw / 2 - 1.5, rh - 4); }
      else g.fillRect(left + s * sw + 1, y + 2, sw - 2, rh - 4);
      g.globalAlpha = 1;
    }
  });
  const ny = top + drumH + pad, nh = Hh - ny - pad;
  const all = [...beat.bass.map((n) => n[1]), ...beat.melody.notes.map((n) => n[1]), ...beat.chords.notes.flatMap((n) => n[1])];
  if (all.length) {
    const lo = Math.min(...all) - 1, hi = Math.max(...all) + 1, span = Math.max(12, hi - lo);
    const yOf = (m) => ny + nh - ((m - lo) / span) * nh;
    const th = clamp(nh / span, 3, 12);
    const note = (s, m, len, color, on) => { g.fillStyle = on ? color : '#2a3655'; g.fillRect(left + s * sw + 1, yOf(m) - th / 2, Math.max(2, len * sw - 2), th); };
    for (const [s, ms, len] of beat.chords.notes) for (const m of ms) note(s, m, len, 'rgba(169,155,255,.55)', layers >= 3);
    for (const [s, m, len] of beat.bass) note(s, m, len, '#ff6a3d', layers >= 2);
    for (const [s, m, len] of beat.melody.notes) note(s, m, len, '#7de3ff', layers >= 3);
    if (!compact) {
      g.font = '600 13px Barlow Condensed, system-ui'; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillStyle = '#7de3ff'; g.fillText('melody', 14, ny + 14);
      g.fillStyle = '#a99bff'; g.fillText('chords', 14, ny + nh / 2);
      g.fillStyle = '#ff6a3d'; g.fillText('808', 14, ny + nh - 12);
    }
  }
  if (pos != null) { g.fillStyle = '#fff'; g.fillRect(left + pos * gw - 1, top - 4, 2, Hh - top - pad + 8); }
}

function drawMonitor(d, p, t) {
  d.screen.redraw((g, w, h) => {
    g.fillStyle = '#0a0a0d'; g.fillRect(0, 0, w, h);
    if (!p || p.empty) { g.fillStyle = '#2a3655'; g.font = '700 26px Barlow Condensed, system-ui'; g.textAlign = 'center'; g.fillText('NO SIGNAL', w / 2, h / 2); return; }
    if (p.beat) {
      const loop = p.beat.bars * 16 * (60 / p.beat.bpm / 4);
      g.save(); g.translate(0, 44); drawRoll(g, w, h - 74, p.beat, p.layers, (t % loop) / loop, true); g.restore();
    }
    g.fillStyle = p.status === 'reported' ? '#e9c46a' : '#111114'; g.fillRect(0, 0, w, 44);
    g.fillStyle = p.status === 'reported' ? '#111114' : '#fff'; g.font = '800 22px Barlow Condensed, system-ui'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText(p.status === 'reported' ? 'READY  ' + (p.beat ? p.beat.title : '') : p.stageName, 12, 23);
    if (p.beat) { g.textAlign = 'right'; g.font = '700 18px Barlow Condensed, system-ui'; g.fillText(p.beat.bpm + ' BPM', w - 12, 23); }
    g.fillStyle = '#1d0e11'; g.fillRect(0, h - 26, w, 26);
    g.fillStyle = p.status === 'revising' ? '#ffffff' : '#e3131f'; g.fillRect(0, h - 26, w * p.progress, 26);
    if (!p.beat) {
      g.fillStyle = '#8e9ab8'; g.font = '600 20px Barlow Condensed, system-ui'; g.textAlign = 'center';
      g.fillText((p.sub ? 'picking the next one' : 'browsing drum kits') + '.'.repeat(1 + (Math.floor(t * 2) % 3)), w / 2, h / 2);
    }
  });
}

// comic hit words
const pops = [...Array(5)].map(() => {
  const tex = textTexture(384, 192);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.t, transparent: true, depthTest: false }));
  sp.visible = false; overlay.add(sp);
  return { tex, sp, t: 1 };
});
function pop(pos, word, color = '#ffd166') {
  const p = pops.find((x) => x.t >= 1) || pops[0];
  p.tex.redraw((g, w, h) => {
    g.translate(w / 2, h / 2); g.rotate(-0.12);
    g.fillStyle = color; g.strokeStyle = '#111114'; g.lineWidth = 8;
    g.beginPath();
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, r = i % 2 ? 62 : 92; g.lineTo(Math.cos(a) * r * 1.8, Math.sin(a) * r * 0.95); }
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#111114'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, word, 240, 70, 900); g.fillText(word, 0, 4);
    g.setTransform(1, 0, 0, 1, 0, 0);
  });
  p.sp.position.copy(pos); p.t = 0; p.sp.visible = true;
}
// blaster shots
const shots = [];
const shotGeo = new THREE.SphereGeometry(0.06, 10, 8);
const shotMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff4fa3).multiplyScalar(3) });

// ---------- player ----------
const me = { x: -22.6, z: 0, yaw: -Math.PI / 2, pitch: 0, bob: 0, swing: -1, swingHit: false, walked: 0, shake: 0, recoil: 0 };
const keys = {};
const TOUCH = matchMedia('(pointer: coarse)').matches || /[?&]touch=1/.test(location.search); // phones and tablets get on screen controls
const stick = { f: 0, st: 0 };
let mode = 'start'; // start, play, viewer, talk, board
let locked = false, everLocked = false;
let target = null;      // desk the boss is looking at up close
let aimTarget = null;   // desk in the blaster sights
let rackTarget = null;  // weapon on the wall the boss is looking at
let confirmFire = null;
let zynTarget = false, zyns = 0, zynAt = 0, dizzy = 0, dizzyFor = 0;
let volts = 0, voltAt = 0, hyper = 0, hyperFor = 0; // energy drinks: three and you are bouncing off the walls
let deskMuted = false, voicesMuted = false;
let firstState = true, lastScene = 0, lastEvent = 0, lastDirector = 0, lastNews = 0;
const owned = new Set();
let weapon = 'fists';
let held = null;

function equip(key) {
  if (key !== 'fists' && !owned.has(key)) { toast('Grab the ' + WEAPONS[key].name.toLowerCase() + ' from the wall in the lobby'); return; }
  weapon = key;
  if (held) { handR.remove(held); held = null; }
  if (key !== 'fists') {
    held = makeWeapon(key);
    if (key === 'bat' && state && state.upgrades.goldbat) held.traverse((o) => { if (o.isMesh) o.material = M.gold; });
    held.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    if (key === 'blaster') { held.position.set(0, -0.03, -0.02); held.rotation.x = -0.16; }
    else { held.position.set(0, -0.03, -0.035); held.rotation.x = -0.25; if (key === 'chicken') { held.rotation.y = Math.PI; held.scale.setScalar(0.72); } }
    handR.add(held);
  }
  curlHand(handR, key === 'fists' ? 0 : 1);
  const w = $('weapon');
  if (key === 'fists') w.classList.remove('show');
  else { w.innerHTML = `<b>${WEAPONS[key].name}</b><i>/</i>Left click to use<i>/</i>0 for fists`; w.classList.add('show'); }
}

function collide() {
  if (pent.here) { pent.collide(me); return; }
  const r = 0.36;
  me.x = clamp(me.x, LOBBY.x0 + r, HX - r); me.z = clamp(me.z, -HZ + r, (me.x < -HX ? OFFICE_Z1 : HZ) - r);
  for (const b of boxes) {
    const cx = clamp(me.x, b.x0, b.x1), cz = clamp(me.z, b.z0, b.z1);
    const dx = me.x - cx, dz = me.z - cz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    if (d2 > 1e-8) { const d = Math.sqrt(d2); me.x = cx + (dx / d) * r; me.z = cz + (dz / d) * r; }
    else {
      const l = me.x - b.x0, rr = b.x1 - me.x, t = me.z - b.z0, bt = b.z1 - me.z, m = Math.min(l, rr, t, bt);
      if (m === l) me.x = b.x0 - r; else if (m === rr) me.x = b.x1 + r; else if (m === t) me.z = b.z0 - r; else me.z = b.z1 + r;
    }
  }
}

// ---------- overlays ----------
const show = (id, on) => $(id).classList.toggle('show', on);
function setMode(m) {
  mode = m;
  if (m !== 'viewer') { if (m === 'talk') ytCmd('pauseVideo'); else ytSync(null); }
  show('start', m === 'start'); show('viewer', m === 'viewer'); show('talk', m === 'talk'); show('board', m === 'board'); show('arcade', m === 'arcade'); show('shop', m === 'shop'); show('call', m === 'call'); show('card', m === 'card'); show('cine', m === 'scene'); show('pent', m === 'pent');
  $('crosshair').style.display = m === 'play' ? 'block' : 'none';
  document.body.dataset.mode = m;
  if (m === 'play' && !TOUCH) { const p = canvas.requestPointerLock && canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); }
  else if (document.pointerLockElement) document.exitPointerLock();
  for (const k in keys) keys[k] = false;
}
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
  if (locked) everLocked = true;
  else if (mode === 'play' && everLocked) { $('start-btn').textContent = 'Back to the floor'; setMode('start'); }
});
document.addEventListener('mousemove', (e) => {
  if (!locked || mode !== 'play') return;
  me.yaw -= e.movementX * 0.0022;
  me.pitch = clamp(me.pitch - e.movementY * 0.0022, -1.25, 1.25);
});
$('start-btn').addEventListener('click', () => { audio(); setMode('play'); });

onQualityDrop((msg) => toast(msg));
let toastTimer = null;
function toast(msg, bad = false) {
  const t = $('toast'); t.textContent = msg; t.className = 'show' + (bad ? ' bad' : '');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.className = ''), 1900);
}
let subTimer = null;
function subtitle(name, line, ms = 4200) {
  const s = $('subtitle'); s.innerHTML = ''; const b = document.createElement('b'); b.textContent = name; s.append(b, line);
  s.classList.toggle('you', name === 'YOU');
  s.classList.add('show'); clearTimeout(subTimer); subTimer = setTimeout(() => s.classList.remove('show'), ms);
}

// ---------- voices: the boss talks into the mic, producers talk back out loud ----------
const viewPlayer = new Player();
const deskPlayer = new Player();
let duck = 1;
function setDuck(v) { duck = v; if (viewPlayer.playing) viewPlayer.setVolume(v * (mode === 'viewer' ? viewVol : 1)); }

let voices = [];
const NOVELTY = /Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Deranged|Hysterical|Pipe|Grandma|Grandpa/i;
function loadVoices() { voices = (window.speechSynthesis ? speechSynthesis.getVoices() : []).filter((v) => /^en/i.test(v.lang) && !NOVELTY.test(v.name)); }
if (window.speechSynthesis) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
let speaking = 0;
let recOn = false;
function sayAloud(p, text, important) {
  if (!window.speechSynthesis || voicesMuted || !text) return;
  if (!important && (speechSynthesis.speaking || speechSynthesis.pending)) return;
  if (important) speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  if (voices.length) u.voice = voices[p.look % voices.length];
  u.pitch = 0.65 + ((p.look >> 4) % 10) / 10 * 0.9;
  u.rate = 1.1;
  u.onstart = () => { speaking++; setDuck(0.3); };
  u.onend = u.onerror = () => { speaking = Math.max(0, speaking - 1); if (!speaking && !recOn) setDuck(1); };
  speechSynthesis.speak(u);
}

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, recText = '', recTo = null;
function micShow(on) {
  const m = $('mic');
  m.classList.toggle('show', on);
  if (on) { m.innerHTML = ''; m.append(Object.assign(document.createElement('b'), { textContent: recTo ? 'TALKING TO ' + recTo.name.toUpperCase() : 'TALKING TO THE WHOLE FLOOR' }), recText || 'Listening...'); }
}
function voiceTarget() {
  if (mode === 'viewer') { const p = state.seats[viewSeat]; return p && !p.empty ? p : null; }
  if (target) { const p = state.seats[target.i]; if (p && !p.empty) return p; }
  let best = null, bd = 6;
  for (const d of desks) { const p = state.seats[d.i]; if (!p || p.empty) continue; const q = dpos(d); const dist = Math.hypot(q.x - me.x, q.z - me.z); if (dist < bd) { bd = dist; best = p; } }
  return best;
}
function startVoice() {
  if (recOn) return;
  if (!SR) { toast('Voice needs Chrome or Edge. Press F to type instead', true); return; }
  recTo = voiceTarget(); recText = '';
  if (window.speechSynthesis) speechSynthesis.cancel();
  rec = new SR();
  rec.lang = 'en-US'; rec.continuous = true; rec.interimResults = true;
  rec.onresult = (e) => { let s = ''; for (const r of e.results) s += r[0].transcript; recText = s.trim(); micShow(true); };
  rec.onerror = (e) => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') toast('Allow the microphone for this page, then hold V again', true);
    else if (e.error === 'network') toast('Speech to text could not reach the internet', true);
  };
  rec.onend = () => {
    recOn = false; micShow(false); if (!speaking) setDuck(1);
    const text = recText.trim();
    if (!text) return;
    subtitle('YOU', text, 3000);
    if (recTo) act('talk', recTo.id, { text });
    else act('announce', 0, { text });
  };
  try { rec.start(); recOn = true; setDuck(0.25); micShow(true); } catch (e) { recOn = false; }
}
function stopVoice() { if (rec && recOn) { try { rec.stop(); } catch (e) { /* already stopped */ } } }

// ---------- beat sheet ----------
let viewSeat = -1, viewId = null, viewVault = null;
const rollCtx = $('roll').getContext('2d');
function openViewer(i) {
  votes.clear();
  const p = state.seats[i];
  if (!p || p.empty) return;
  viewSeat = i; viewId = p.id; confirmFire = null;
  deskPlayer.stop();
  setMode('viewer');
  viewAt = 0; viewPlayer.ended = false;
  renderViewer();
  // a staff beat starts on its own; a fan's submission waits for you to press play
  if (p.beat && !p.beat.clip) deckPlay();
  else renderViewer();
}
// ---------- the deck: play, pause, skip and scrub the beat on the sheet ----------
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let viewAt = 0, viewVol = 1, seekDrag = false;
// A fan can send a YouTube link in place of a file. The video plays in YouTube's own embedded player,
// and the deck drives it with the player's message commands, so no outside script is loaded.
const ytOf = (b) => b && typeof b.clip === 'string' && b.clip.startsWith('yt:') ? b.clip.split(':')[1] : '';
const scLinks = new Map(); // SoundCloud links are too long for a clip id, so they are kept here
const emOf = (b) => b && typeof b.clip === 'string' && /^(sp|sc):/.test(b.clip) ? b.clip.slice(0, 2) : '';
function emSrc(b) {
  if (emOf(b) === 'sp') return 'https://open.spotify.com/embed/' + b.clip.split(':')[1] + '?theme=0';
  if (emOf(b) === 'sc' && scLinks.has(b.clip)) return 'https://w.soundcloud.com/player/?url=' + encodeURIComponent('https://soundcloud.com/' + scLinks.get(b.clip)) + '&auto_play=false&visual=true&hide_related=true&show_comments=false&show_teaser=false';
  return '';
}
const yt = { id: '', key: '', time: 0, dur: 0, state: -1, err: 0 };
const ytFrame = $('yt');
function ytCmd(func, args = []) { if (yt.id && ytFrame.contentWindow) ytFrame.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), 'https://www.youtube-nocookie.com'); }
function ytSync(b) {
  const id = ytOf(b), em = id ? '' : emSrc(b), key = id || em ? b.id : '';
  if (key === yt.key) return;
  yt.id = id; yt.key = key; yt.time = 0; yt.dur = 0; yt.state = -1; yt.err = 0;
  $('rollbox').classList.toggle('video', !!id || !!em); $('viewer').classList.toggle('embed', !!em);
  ytFrame.src = em ? em : id ? 'https://www.youtube-nocookie.com/embed/' + id + '?enablejsapi=1&controls=0&rel=0&playsinline=1&fs=0&iv_load_policy=3&origin=' + encodeURIComponent(location.origin) : 'about:blank';
}
ytFrame.addEventListener('load', () => { if (yt.id) { ytFrame.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), 'https://www.youtube-nocookie.com'); ytCmd('setVolume', [Math.round(viewVol * 100)]); } });
addEventListener('message', (e) => {
  if (e.origin !== 'https://www.youtube-nocookie.com' || e.source !== ytFrame.contentWindow) return;
  let d; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (x) { return; }
  if (!d) return;
  if (d.event === 'onError' || (d.info && typeof d.info === 'number' && d.event === 'onError')) { yt.err = 1; toast('YouTube will not let that video play here. Ask them for a file', true); return; }
  const i = d.info; if (!i || typeof i !== 'object') return;
  if (typeof i.currentTime === 'number') yt.time = i.currentTime;
  if (typeof i.duration === 'number' && i.duration > 0) yt.dur = i.duration;
  if (typeof i.playerState === 'number') { const was = yt.state; yt.state = i.playerState; if (was !== yt.state && mode === 'viewer') renderViewer(); }
});
const deckOn = () => (yt.id ? yt.state === 1 || yt.state === 3 : viewPlayer.playing);
const mmss = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
function deckBeat() { const p = state && state.seats[viewSeat]; return p && !p.empty ? p : null; }
function deckLen(b) { if (!b) return 0; if (ytOf(b)) return yt.dur; if (b.clip) { const buf = clips.get(b.clip); return buf ? buf.duration : b.seconds || 0; } return b.bars * 16 * (60 / b.bpm / 4); }
function deckPlay() { const p = deckBeat(); if (!p || !p.beat || emOf(p.beat)) return; if (ytOf(p.beat)) { deskPlayer.stop(); ytCmd('playVideo'); return; } if (viewAt >= deckLen(p.beat) - 0.1) viewAt = 0; viewPlayer.ended = false; viewPlayer.play(p.beat, { layers: p.layers, volume: duck * viewVol, offset: p.beat.clip ? viewAt : 0, loop: !p.beat.clip }); renderViewer(); }
function deckPause() { const p = deckBeat(); if (yt.id) { ytCmd('pauseVideo'); return; } if (viewPlayer.playing) viewAt = p && p.beat && p.beat.clip ? viewPlayer.time() : 0; viewPlayer.stop(); renderViewer(); }
function deckToggle() { deckOn() ? deckPause() : deckPlay(); }
function deckSeek(sec) { const p = deckBeat(); if (!p || !p.beat) return; if (yt.id) { yt.time = Math.max(0, Math.min((yt.dur || 1e5) - 1, sec)); ytCmd('seekTo', [yt.time, true]); return; } const on = viewPlayer.playing; viewAt = Math.max(0, Math.min(deckLen(p.beat) - 0.1, sec)); if (on) deckPlay(); }
function deckNow() { return yt.id ? yt.time : viewPlayer.playing ? viewPlayer.time() : viewAt; }
$('d-play').addEventListener('click', deckToggle);
$('v-acts').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !b.disabled) window.dispatchEvent(new KeyboardEvent('keydown', { key: b.dataset.key })); });
$('d-back').addEventListener('click', () => deckSeek(0));
$('d-rw').addEventListener('click', () => deckSeek(deckNow() - 10));
$('d-ff').addEventListener('click', () => deckSeek(deckNow() + 10));
$('d-seek').addEventListener('pointerdown', () => { seekDrag = true; });
$('d-seek').addEventListener('change', (e) => { seekDrag = false; const p = deckBeat(); if (p && p.beat) deckSeek(e.target.value / 1000 * deckLen(p.beat)); e.target.blur(); });
$('d-vol').addEventListener('input', (e) => { viewVol = e.target.value / 100; ytCmd('setVolume', [Math.round(viewVol * 100)]); if (viewPlayer.playing) viewPlayer.setVolume(duck * viewVol); });
$('d-vol').addEventListener('change', (e) => e.target.blur());
for (const id of ['d-play', 'd-back', 'd-rw', 'd-ff']) $(id).addEventListener('click', (e) => e.currentTarget.blur());
// a fan's file shows as its waveform: played part lit, the rest dim. Click it to jump there.
const peaksOf = new Map();
function drawWave(g, w, h, b, pos) {
  let pk = peaksOf.get(b.clip);
  const buf = clips.get(b.clip);
  if (!pk && buf) { const d = buf.getChannelData(0), n = 220, step = Math.floor(d.length / n) || 1; pk = []; let top = 0.001; for (let i = 0; i < n; i++) { let m = 0; for (let j = i * step; j < (i + 1) * step && j < d.length; j += 16) { const v = Math.abs(d[j]); if (v > m) m = v; } pk.push(m); if (m > top) top = m; } pk = pk.map((v) => v / top); if (peaksOf.size > 30) peaksOf.clear(); peaksOf.set(b.clip, pk); }
  g.fillStyle = '#0a0a0d'; g.fillRect(0, 0, w, h);
  if (!pk) { g.fillStyle = '#9a97a0'; g.font = '600 30px Barlow Condensed, system-ui'; g.textAlign = 'center'; g.fillText('Audio is not loaded in this tab', w / 2, h / 2); return; }
  const pad = 40, bw = (w - pad * 2) / pk.length, mid = h / 2;
  pk.forEach((v, i) => { const x = pad + i * bw, bh = Math.max(4, v * (h * 0.38)); g.fillStyle = i / pk.length < pos ? '#ff3b47' : '#2c2c36'; g.fillRect(x, mid - bh, Math.max(1, bw - 1.5), bh * 2); });
  const px = pad + pos * (w - pad * 2); g.fillStyle = '#fff'; g.fillRect(px - 1.5, 40, 3, h - 80);
}
$('roll').addEventListener('click', (e) => { const p = deckBeat(); if (!p || !p.beat || !p.beat.clip) return; const r = e.currentTarget.getBoundingClientRect(), f = ((e.clientX - r.left) / r.width * 1100 - 40) / 1020; deckSeek(Math.max(0, Math.min(1, f)) * deckLen(p.beat)); });
function deckFrame() {
  const p = deckBeat(), b = p && p.beat, len = deckLen(b);
  if (viewPlayer.ended) { viewPlayer.ended = false; viewAt = 0; renderViewer(); }
  const now = Math.min(len, deckNow());
  $('d-now').textContent = mmss(now); $('d-len').textContent = mmss(len);
  if (!seekDrag) $('d-seek').value = len ? Math.round(now / len * 1000) : 0;
  $('d-play').textContent = deckOn() ? '❚❚' : '▶'; $('d-play').classList.toggle('on', deckOn());
  $('v-deck').classList.toggle('loop', !(b && b.clip)); $('d-seek').disabled = !(b && b.clip) || (!!yt.id && !yt.dur); $('v-deck').style.visibility = b ? 'visible' : 'hidden';
}
function closeViewer() { viewPlayer.stop(); viewSeat = -1; setMode('play'); }
function renderViewer() {
  const p = state.seats[viewSeat];
  if (!p || p.empty || p.id !== viewId) { closeViewer(); return; }
  const b = p.beat, ready = p.status === 'reported';
  ytSync(b);
  $('v-crumb').innerHTML = ''; $('v-crumb').append(p.name, Object.assign(document.createElement('i'), { textContent: '/' }), ready ? (p.sub ? 'Ready for review' : 'Beat ready for review') : p.stageName);
  $('v-live').textContent = p.brain === 'claude' ? 'AI PRODUCER' : p.sub ? 'VIEWER SUBMISSION' : 'BACKUP GENERATOR';
  $('v-tag').textContent = p.tag;
  $('v-title').textContent = b ? b.title : 'Nothing on the screen yet';
  $('v-sub').textContent = (p.sub ? 'Submission ' : 'Beat ') + p.beatNo + ' by ' + p.name;
  const st = $('v-status');
  st.textContent = ready ? 'Ready for review' : p.status === 'revising' ? 'Reworking it' : 'Still cooking';
  st.className = ready ? 'ready' : 'cooking';
  $('v-date').textContent = b ? new Date(b.madeAt).toLocaleString([], { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
  const facts = ytOf(b) ? [['Type', 'YouTube video'], ['Sent in by', b.by]] : emOf(b) ? [['Type', emOf(b) === 'sp' ? 'Spotify link' : 'SoundCloud link'], ['Sent in by', b.by], ['Play', 'Use the player on the left']] : b && b.clip ? [['Type', 'Audio file'], ['Length', Math.floor((b.seconds || 0) / 60) + ':' + String((b.seconds || 0) % 60).padStart(2, '0')], ['Sent in by', b.by]] : b ? [['Tempo', b.bpm + ' BPM'], ['Key', b.key], ['Length', b.bars + ' bars'], ['Signed', p.shipped], ['Sent back', p.rejected]] : [['Signed', p.shipped], ['Sent back', p.rejected]];
  $('v-facts').innerHTML = ''; for (const [k, v] of facts) { $('v-facts').append(Object.assign(document.createElement('dt'), { textContent: k }), Object.assign(document.createElement('dd'), { textContent: v })); }
  $('v-morale').querySelector('i').style.width = p.morale + '%';
  $('v-morale').querySelector('i').style.background = p.morale < 35 ? 'var(--hot)' : 'var(--mint)';
  $('v-note').textContent = b ? (b.note || 'No notes from ' + p.name + '.') + (ready ? '' : '  (Work in progress. You are hearing what is done so far.)') : p.name + ' is still digging for sounds. Come back in a few seconds, or slap them to hurry it up.';
  const k = (key, label, cls = '') => `<span class="${cls}"><kbd>${key}</kbd>${label}</span>`;
  $('v-keys').innerHTML = confirmFire
    ? k('Y', 'Yes, fire ' + p.name, 'no') + k('N', 'Never mind')
    : p.sub ? (emOf(b) ? '' : k('Space', deckOn() ? 'Pause' : 'Play', b ? '' : 'off') + k('← →', 'Skip 10 seconds')) + k('A', 'Sign, they keep the desk', ready ? 'go' : 'off') + k('B', 'One more chance, they send another', b ? '' : 'off') + k('R', 'Send them home', b ? '' : 'off') + k('X', 'Fire', 'no') + k('Hold V', 'Talk on the mic') + k('F', 'Type to them') + k('E', 'Back to the floor')
    : k('Space', deckOn() ? 'Pause' : 'Play', b ? '' : 'off') + (b && b.clip ? k('← →', 'Skip 10 seconds') : '') + k('A', 'Approve and sign', ready ? 'go' : 'off') + k('R', 'Send it back', b ? '' : 'off') +
      k('B', 'Scrap it, new beat') + k('Hold V', 'Talk on the mic') + k('F', 'Type notes') + k('X', 'Fire', 'no') + k('L', 'Play it for the floor', b ? '' : 'off') + k('G', 'Save MIDI', b ? '' : 'off') + k('W', 'Save WAV', b ? '' : 'off') + k('T', 'Save full song', b ? '' : 'off') + k('E', 'Back to the floor');
  // the three calls as buttons, for clicking on stream; the keys still work
  const press = (key, cls, label, off) => `<button class="${cls}" data-key="${key}"${off ? ' disabled' : ''}>${label}<kbd>${key.toUpperCase()}</kbd></button>`;
  $('v-acts').innerHTML = confirmFire ? press('y', 'red', 'Yes, fire ' + esc(p.name)) + press('n', 'ghost', 'Never mind') + '<span></span>'
    : p.sub ? press('a', 'ok', 'Sign', !ready) + press('b', 'ghost', 'One more', !b) + press('r', 'ghost', 'Send home', !b) + press('x', 'red', 'Fire')
    : press('a', 'ok', 'Sign', !ready) + press('r', 'ghost', 'Send back', !b) + press('x', 'red', 'Fire');
  $('v-acts').classList.toggle('four', !!p.sub && !confirmFire);
  const vl = voteLine();
  $('v-chat').textContent = chatState === 'live' ? `Chat votes (type !sign or !fire):  SIGN ${vl.a}   FIRE ${vl.b}` : '';
  if (b && viewPlayer.playing && viewPlayer.key !== b.id + ':' + p.layers) { viewAt = 0; deckPlay(); }
}
function saveMidi(b) { download(new Blob([beatToMidi(b, 2)], { type: 'audio/midi' }), `${fileSafe(b.title)}_${b.bpm}bpm.mid`); toast('MIDI saved'); }
async function saveSong(b) { toast('Rendering the full song'); download(await exportSong(b), `${fileSafe(b.title)}_${b.bpm}bpm_full.wav`); toast('Full song saved'); }
let showcaseUntil = 0;
async function saveWav(b) { toast('Rendering WAV'); download(await exportWav(b, 2), `${fileSafe(b.title)}_${b.bpm}bpm.wav`); toast('WAV saved'); }

// typed notes
let talkId = null, talkBack = 'play';
const CHIPS = ['Make it harder', 'Slow it down', 'Speed it up', 'More 808', 'Fewer hi hats', 'Darker melody', 'Make it bounce', 'Simplify it', 'Start over'];
$('talk-chips').innerHTML = CHIPS.map((c) => `<button>${c}</button>`).join('');
$('talk-chips').addEventListener('click', (e) => { if (e.target.tagName === 'BUTTON') sendTalk(e.target.textContent); });
function openTalk(p, back) {
  talkId = p.id; talkBack = back;
  $('talk-who').textContent = 'Say something to ' + p.name;
  $('talk-input').value = '';
  setMode('talk');
  setTimeout(() => $('talk-input').focus(), 30);
}
function sendTalk(text) {
  text = text.trim();
  const id = talkId;
  viewPlayer.stop(); viewSeat = -1;
  setMode('play');
  if (text) {
    subtitle('YOU', text, 3000); act('talk', id, { text });
    // say it out loud for the boss, so nobody has to use the mic
    if (window.speechSynthesis && !voicesMuted) {
      const u = new SpeechSynthesisUtterance(text);
      const en = voices.filter((v) => /^en/i.test(v.lang));
      u.voice = en.find((v) => /daniel|alex|fred|aaron|david|mark|male/i.test(v.name)) || en[0] || voices[0] || null;
      u.pitch = 0.8; u.rate = 1.08;
      u.onstart = () => { speaking++; setDuck(0.3); };
      u.onend = u.onerror = () => { speaking = Math.max(0, speaking - 1); if (!speaking && !recOn) setDuck(1); };
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    }
  }
}

// roster board
// ---------- viewer beats: import audio files and let their makers take the desks ----------
async function importBeats(files) {
  let n = 0;
  for (const f of files) {
    if (!/^audio\//.test(f.type) && !/\.(mp3|wav|m4a|ogg|flac|aif+)$/i.test(f.name)) continue;
    const base = f.name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
    const cut = base.split(/\s+-\s+|\s+by\s+/i);
    const name = (cut.length > 1 ? cut[0] : 'Viewer ' + (state.subs + n + 1)).trim(), title = (cut.length > 1 ? cut.slice(1).join(' - ') : base).trim();
    const id = 'clip' + Date.now().toString(36) + n;
    try { const buf = await loadClip(id, f); await act('submit', 0, { name, title, clip: id, seconds: Math.round(buf.duration) }); n++; }
    catch (e) { toast('Could not read ' + f.name, true); }
  }
  if (n) { toast(n + (n === 1 ? ' viewer submission' : ' viewer submissions') + ' in line. They take the next open desks'); sfx('hired'); }
  if (mode === 'board') renderBoard();
}
// Live room: viewers open the join page, type the room code, and their file comes straight here, browser to browser.
// on the public site the links follow whatever address the game is on, so a custom domain needs no code change
const JOIN_URL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'https://www.killbighead.com/join.html' : new URL('join.html', location.href).href.split('?')[0];
let room = null;
const isOwner = () => !acct.API || !!(acct.current() && acct.current().admin);
let opening = false;
async function openRoom() {
  if (room || opening) return;
  if (!window.Peer) { toast('Live rooms need an internet connection', true); return; }
  if (!isOwner()) { toast('Sign in as the studio owner to open a live session', true); return; }
  let code = [...Array(5)].map(() => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join(''), key = '';
  if (acct.API) { // the accounts server hands out the room, and gives back the same one after a reload
    opening = true; const d = doorCfg(), r = await acct.call('POST', '/api/rooms', { price: d.price, prio: d.prio, payLink: d.link }); opening = false;
    if (r.error) { toast(r.error, true); return; }
    code = r.room.code; key = r.room.modKey;
  }
  const peer = new window.Peer('bhstudio-' + code);
  room = { code, peer, listeners: new Set(), mediaKey: '', conns: new Map(), seated: new Set(), told: new Set(), live: false, people: 0, door: [], mods: new Set(), byPid: new Map(), modKey: key || [...Array(12)].map(() => 'abcdefghijkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 31)]).join(''), sent: '' };
  peer.on('open', () => { openRoom.retried = false; room.live = true; toast('Live room ' + code + ' is open'); sfx('hired'); renderRoom(); });
  peer.on('error', async (e) => {
    if (!room || room.peer !== peer || room.live) return;
    room = null; try { peer.destroy(); } catch (x) { /* closed */ }
    // after a refresh the old room code can stay held for a while: close that room and open a fresh one
    if (e && e.type === 'unavailable-id' && acct.API && !openRoom.retried) { openRoom.retried = true; await acct.call('POST', '/api/rooms/' + code + '/close'); toast('Opening a fresh room'); openRoom(); return; }
    toast('Could not open a live room. Try again', true); renderRoom();
  });
  peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) { /* closed */ } });
  peer.on('connection', (conn) => {
    if (conn.metadata && conn.metadata.mod !== undefined) { // a mod working the door from their own computer
      if (conn.metadata.mod !== room.modKey) { conn.on('open', () => { conn.send({ type: 'error', text: 'That mod link is not valid for this room' }); setTimeout(() => conn.close(), 300); }); return; }
      conn.on('open', () => { room.mods.add(conn); room.sent = ''; pushMods(); toast(conn.metadata.overlay ? 'Stream overlay connected' : 'A mod joined the door'); });
      conn.on('close', () => room.mods.delete(conn));
      conn.on('data', (d) => { const en = d && room.door.find((x) => x.id === d.id); if (!en) return; if (d.type === 'let') doorLet(en); else if (d.type === 'deny') doorDeny(en); });
      return;
    }
    room.people++;
    let meta = null, parts = [], got = 0;
    conn.on('open', () => { const d = doorCfg(); conn.send({ type: 'hello', price: d.price, prio: d.prio, link: d.link }); });
    conn.on('data', async (d) => {
      if (d && d.type === 'sound') { // a seated fan turned sound on or off: send them what the studio is playing
        if (conn.call) { try { conn.call.close(); } catch (e) { /* gone */ } conn.call = null; }
        room.listeners.delete(conn);
        if (d.on && pidOf(conn) != null) { try { conn.call = room.peer.call(conn.peer, liveStream()); room.listeners.add(conn); room.mediaKey = ''; } catch (e) { /* no audio yet */ } }
        return;
      }
      if (d && d.type === 'emote') { const pid = pidOf(conn), i = state.seats.findIndex((p) => p.id === pid), now = Date.now(); if (i >= 0 && EMOTES[d.k] && now - (conn.emAt || 0) > 1500 && desks[i]) { conn.emAt = now; desks[i].emote = { k: d.k, t: 0 }; roomFx('em:' + d.k, i); } return; }
      if (d && d.type === 'say') { const pid = pidOf(conn); if (pid != null) act('vsay', pid, { text: String(d.text || '') }); return; }
      if (d && d.type === 'beat') { meta = d; parts = []; got = 0; return; }
      if (d && d.type === 'end' && meta) {
        const m = meta; meta = null;
        const clipId = 'clip' + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
        try {
          const vid = /^[A-Za-z0-9_-]{11}$/.test(String(m.yt || '')) ? String(m.yt) : '';
          const rnd = Math.floor(Math.random() * 1e6).toString(36), lk = String(m.link || '');
          const sp = !vid && /^sp:(track|album|episode)\/[A-Za-z0-9]{22}$/.test(lk) ? lk : '', sc = !vid && !sp && /^sc:[A-Za-z0-9_-]{1,60}\/(sets\/)?[A-Za-z0-9_-]{1,120}$/.test(lk) ? lk.slice(3) : '';
          const id = vid ? 'yt:' + vid + ':' + rnd : sp ? sp + ':' + rnd.slice(0, 4) : sc ? 'sc:' + rnd + Date.now().toString(36) : clipId; // a link carries no file
          if (sc) scLinks.set(id, sc);
          const buf = vid || sp || sc ? { duration: 0 } : await loadClip(id, new Blob(parts, { type: m.mime || 'audio/mpeg' }));
          let known = null;
          if (acct.API && pidOf(conn) == null) { // every seat belongs to a signed in account; the server says who they are and where they stand
            const r = await acct.call('GET', '/api/rooms/' + room.code + '/entries');
            known = (r.entries || []).find((x) => x.id === Number(m.entry));
            if (!known) { conn.send({ type: 'error', text: 'Sign in to take a desk' }); parts = []; return; }
            m.name = known.name; if (!m.paidAs) m.paidAs = known.paidAs; conn.eid = known.id;
          }
          const pid = pidOf(conn);
          if (pid != null) { // already at a desk: this is their next beat, no door, no line
            await act('resubmit', pid, { title: String(m.title || 'Untitled'), clip: id, seconds: Math.round(buf.duration) });
            room.conns.set(id, conn); recapPut((r) => { r.seats++; }); toast(clean(String(m.name || 'A viewer').slice(0, 20)) + ' sent another submission'); sfx('ready'); parts = []; return;
          }
          const entry = { id, conn, name: clean(String(m.name || 'Viewer').slice(0, 20)), title: clean(String(m.title || 'Untitled').slice(0, 40)), paidAs: clean(String(m.paidAs || '').slice(0, 40)), seconds: Math.round(buf.duration), char: cleanChar(m.char), prio: known ? !!known.prio : !!m.prio && doorCfg().prio > 0 };
          if (known ? known.status === 'door' : doorCfg().price > 0 || entry.prio) { // paid seats: they wait at the door until someone checks the payment
            if (room.door.length >= 60) throw new Error('full');
            room.door.push(entry); conn.send({ type: 'door' });
            toast(entry.name + ' is at the door. Press Tab to check their payment'); sfx('ready'); renderRoom();
          } else { await letIn(entry); toast(entry.name + ' sent in a beat'); sfx('ready'); }
        } catch (e) { conn.send({ type: 'error', text: 'The studio could not read that file. Send an MP3 or WAV' }); }
        // (the id above is scoped to the try block)
        parts = [];
        return;
      }
      if (!meta || !d) return;
      const u = d instanceof ArrayBuffer ? new Uint8Array(d) : ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : null;
      if (!u) return;
      got += u.length;
      if (got > 21e6) { meta = null; parts = []; conn.send({ type: 'error', text: 'That file is too big' }); return; }
      parts.push(u);
    });
  });
  renderRoom();
}
function doorCfg() { const price = Math.max(0, Math.min(500, Number(localStorage.getItem('bhs_price')) || 0)), prio = Math.max(0, Math.min(500, Number(localStorage.getItem('bhs_prio')) || 0)), link = localStorage.getItem('bhs_paylink') || ''; return { price, prio, link: /^https:\/\//.test(link) ? link : '' }; }
async function letIn(en) {
  await act('submit', 0, { name: en.name, title: en.title, clip: en.id, seconds: en.seconds, char: en.char, prio: en.prio });
  room.conns.set(en.id, en.conn); mark(en.conn, 'queued'); recapPut((r) => { r.seats++; });
  try { en.conn.send({ type: 'queued', ahead: state.subs || 1 }); } catch (e) { /* left */ }
}
$('door-price').value = localStorage.getItem('bhs_price') || '';
$('door-link').value = localStorage.getItem('bhs_paylink') || '';
$('door-price').addEventListener('change', (e) => { localStorage.setItem('bhs_price', String(Math.max(0, Math.min(500, Number(e.target.value) || 0)))); toast(doorCfg().price ? 'Seats now cost $' + doorCfg().price : 'Seats are free'); syncDoor(); });
function syncDoor() { if (acct.API && room) { const d = doorCfg(); acct.call('POST', '/api/rooms', { price: d.price, prio: d.prio, payLink: d.link }); } }
$('door-prio').value = localStorage.getItem('bhs_prio') || '';
$('door-prio').addEventListener('change', (e) => { localStorage.setItem('bhs_prio', String(Math.max(0, Math.min(500, Number(e.target.value) || 0)))); toast(doorCfg().prio ? 'Priority seats now cost $' + doorCfg().prio : 'Priority seats are off'); syncDoor(); });
$('door-link').addEventListener('change', (e) => { const v = e.target.value.trim(); if (v && !/^https:\/\//.test(v)) return toast('The payment link must start with https://', true); localStorage.setItem('bhs_paylink', v); syncDoor(); toast(v ? 'Payment link saved' : 'Payment link cleared'); });
async function doorLet(en) { room.door.splice(room.door.indexOf(en), 1); renderRoom(); const c = doorCfg(), paid = en.prio ? c.prio : c.price; if (paid > 0) recapPut((r) => { r.paid++; r.money += paid; }); await letIn(en); renderBoard(); }
// tell the accounts server where a fan now stands, so their place and their record are kept
function mark(conn, status) { if (acct.API && room && conn && conn.eid) acct.call('POST', '/api/rooms/' + room.code + '/entries/' + conn.eid, { status }); }
function doorDeny(en) { room.door.splice(room.door.indexOf(en), 1); clips.delete(en.id); mark(en.conn, 'denied'); try { en.conn.send({ type: 'error', text: 'The studio could not find your payment. Pay first, then send again' }); } catch (e) { /* left */ } renderRoom(); }
setInterval(() => pushMods(), 700); // the overlay follows the review card as it opens and closes
// keep every mod's page in step with the door, the line and the verdicts
function pushMods() {
  if (!room || !room.mods.size) return;
  const np = mode === 'viewer' ? deckBeat() : null, nb = np && np.sub && np.beat;
  const msg = { type: 'mod', code: room.code, now: nb ? { name: np.name, title: nb.title, char: np.char || '', kind: ytOf(nb) ? 'yt' : emOf(nb) || 'file' } : null, price: doorCfg().price, door: room.door.map((e) => ({ id: e.id, name: e.name, title: e.title, paidAs: e.paidAs, seconds: e.seconds, prio: e.prio ? doorCfg().prio : 0 })), queue: state.subsList || [], seated: state.seats.filter((p) => p.sub).map((p) => ({ name: p.name, title: p.beat ? p.beat.title : '' })), board: (state.board || []).slice(0, 30).map((r) => ({ name: r.name, title: r.title, result: r.result, at: r.at })) };
  const key = JSON.stringify(msg); if (key === room.sent) return; room.sent = key;
  for (const c of room.mods) try { c.send(msg); } catch (e) { /* left */ }
}
function renderRoom() {
  const el = $('room-info');
  el.className = room ? 'show' : '';
  $('room-open').textContent = room ? 'Live room is open' : 'Open live room';
  $('room-chip').textContent = (state.fan ? 'Fan mode' : '') + (room && room.live ? (state.fan ? ' · ' : 'Live room ') + room.code : '');
  if (!room) return;
  el.innerHTML = '';
  el.append('Room code', Object.assign(document.createElement('b'), { textContent: room.live ? room.code : '.....' }), 'Viewers go here and send in a song or beat:', Object.assign(document.createElement('code'), { textContent: JOIN_URL + '?room=' + room.code }));
  const cp = Object.assign(document.createElement('button'), { className: 'mini', textContent: 'Copy link' });
  cp.addEventListener('click', () => { navigator.clipboard.writeText(JOIN_URL + '?room=' + room.code).then(() => toast('Join link copied')); });
  el.append(cp);
  const modUrl = JOIN_URL.replace('join.html', 'mod.html') + '?room=' + room.code + '&key=' + room.modKey;
  const mp = Object.assign(document.createElement('button'), { className: 'mini', textContent: 'Copy mod link' });
  mp.addEventListener('click', () => { navigator.clipboard.writeText(modUrl).then(() => toast('Mod link copied. Only give it to people you trust')); });
  el.append(' ', mp);
  const ov = Object.assign(document.createElement('button'), { className: 'mini', textContent: 'Copy overlay link' });
  ov.addEventListener('click', () => { navigator.clipboard.writeText(JOIN_URL.replace('join.html', 'overlay.html') + '?room=' + room.code + '&key=' + room.modKey).then(() => toast('Overlay link copied. Add it in OBS as a Browser source, 1920 by 1080')); });
  el.append(' ', ov);
  const end = Object.assign(document.createElement('button'), { className: 'mini', textContent: 'End session' });
  end.addEventListener('click', () => { if (end.dataset.sure) endSession(); else { end.dataset.sure = 1; end.textContent = 'Click again to end it for everyone'; setTimeout(() => { delete end.dataset.sure; end.textContent = 'End session'; }, 4000); } });
  el.append(' ', end);
  if (room.door.length) el.append(Object.assign(document.createElement('div'), { className: 'sub-h', textContent: 'At the door, waiting on payment (' + room.door.length + ')' }));
  for (const en of room.door) {
    const row = document.createElement('div'); row.className = 'row door';
    const yes = Object.assign(document.createElement('button'), { className: 'mini', textContent: 'Paid, let in' }), no = Object.assign(document.createElement('button'), { className: 'mini', textContent: 'Turn away' });
    yes.addEventListener('click', () => doorLet(en));
    no.addEventListener('click', () => doorDeny(en));
    row.append(Object.assign(document.createElement('b'), { textContent: en.name }), Object.assign(document.createElement('span'), { textContent: (en.prio ? 'PRIORITY $' + doorCfg().prio + ' · ' : '') + en.title + (en.paidAs ? ' · paid as ' + en.paidAs : '') }), yes, no);
    el.append(row);
  }
  // the line: who is next, and the boss can change it
  const line = state.subsList || []; room.lineKey = JSON.stringify(line);
  if (line.length) el.append(Object.assign(document.createElement('div'), { className: 'sub-h', textContent: 'In line for a desk (' + line.length + ')' }));
  line.forEach((s, i) => {
    const row = document.createElement('div'); row.className = 'row line';
    const btn = (label, fn, off) => { const b = Object.assign(document.createElement('button'), { className: 'mini', textContent: label, disabled: !!off }); b.addEventListener('click', fn); return b; };
    row.append(Object.assign(document.createElement('b'), { textContent: (i + 1) + '. ' + s.name }), Object.assign(document.createElement('span'), { textContent: (s.prio ? 'PRIORITY · ' : '') + s.title }),
      btn('Next up', () => act('subMove', 0, { clip: s.clip, dir: 0 }), i === 0), btn('Up', () => act('subMove', 0, { clip: s.clip, dir: -1 }), i === 0), btn('Down', () => act('subMove', 0, { clip: s.clip, dir: 1 }), i === line.length - 1), btn('Skip', () => lineSkip(s)));
    el.append(row);
  });
  pushMods();
}
async function lineSkip(s) { // out of the line without a seat
  const c = room.conns.get(s.clip); await act('subDrop', 0, { clip: s.clip }); clips.delete(s.clip); room.conns.delete(s.clip);
  if (c) { mark(c, 'denied'); try { c.send({ type: 'error', text: 'The studio skipped your submission this time. Send another when you are ready' }); } catch (e) { /* left */ } }
  toast(s.name + ' was skipped');
}
// fans with sound on: files and beats reach them as live audio; a YouTube video plays on their own phone in step with the boss
setInterval(() => {
  if (!room || !room.listeners.size) return;
  const p = mode === 'viewer' ? deckBeat() : null, b = p && p.beat;
  const msg = b && ytOf(b) ? { type: 'media', kind: 'yt', id: ytOf(b), t: Math.round(yt.time), on: yt.state === 1 } : b && emOf(b) ? { type: 'media', kind: emOf(b) } : { type: 'media', kind: '' };
  const key = JSON.stringify(msg); if (msg.kind !== 'yt' && key === room.mediaKey) return; room.mediaKey = key;
  for (const c of room.listeners) try { c.send(msg); } catch (e) { room.listeners.delete(c); }
}, 1000);
// tell each viewer when they get a desk and what the verdict was
function pidOf(conn) { for (const [pid, c] of room.byPid) if (c === conn && state.seats.some((p) => p.id === pid)) return pid; return null; }
// seated viewers watch the room from their chair: send them who is where, what is being said, and where the boss is
let feedAt = 0;
function roomFeed(nowMs) {
  if (!room || !room.byPid.size || nowMs - feedAt < 110) return;
  feedAt = nowMs;
  const s = state.seats.map((p) => (p.empty ? 0 : [p.name, p.look, p.sub ? 1 : 0, p.again && p.status === 'waiting' ? 'again' : p.status, p.line || '', p.lineAt || 0, p.char || '']));
  for (const [pid, c] of room.byPid) {
    const mine = state.seats.findIndex((p) => p.id === pid);
    if (mine < 0) { room.byPid.delete(pid); continue; }
    try { c.send({ type: 'w', you: mine, b: [+me.x.toFixed(2), +me.z.toFixed(2), +me.yaw.toFixed(2), weapon, sitting ? 1 : 0], s }); } catch (e) { /* left */ }
  }
}
setInterval(() => roomFeed(performance.now()), 60); // on a timer, so fans keep getting the room even if this tab is briefly in the background
function roomFx(k, seat) { if (room) for (const c of room.byPid.values()) try { c.send({ type: 'fx', k, seat }); } catch (e) { /* left */ } }
function roomUpdates() {
  if (!room) return;
  if (mode === 'board' && room.lineKey !== JSON.stringify(state.subsList || [])) renderRoom();
  for (const p of state.seats) if (p.sub && p.beat && room.conns.has(p.beat.clip)) room.byPid.set(p.id, room.conns.get(p.beat.clip));
  pushMods();
  for (const p of state.seats) if (p.sub && p.beat && room.conns.has(p.beat.clip) && !room.seated.has(p.beat.clip)) { room.seated.add(p.beat.clip); mark(room.conns.get(p.beat.clip), 'seated'); try { room.conns.get(p.beat.clip).send({ type: 'seated' }); } catch (e) { /* left */ } }
  for (const r of state.board) if (r.clip && room.conns.has(r.clip) && !room.told.has(r.clip + r.result + r.at)) { room.told.add(r.clip + r.result + r.at); recapPut((x) => { x.results.push({ name: r.name, title: r.title, result: r.result }); }); if (['signed', 'sent home', 'fired'].includes(r.result)) mark(room.conns.get(r.clip), r.result); try { room.conns.get(r.clip).send({ type: 'result', result: r.result }); } catch (e) { /* left */ } }
}
$('room-open').addEventListener('click', () => openRoom());
async function endSession() {
  if (!room) return;
  if (acct.API) await acct.call('POST', '/api/rooms/' + room.code + '/close');
  for (const c of [...room.conns.values(), ...room.door.map((e) => e.conn)]) try { c.send({ type: 'error', text: 'The session has ended. Thanks for pulling up' }); } catch (e) { /* left */ }
  const rc = recapGet(), code = room.code; try { localStorage.removeItem('bhs_recap_' + code); } catch (e) { /* private mode */ }
  const pr = room.peer; room = null; setTimeout(() => { try { pr.destroy(); } catch (e) { /* closed */ } }, 400);
  toast('Session ended'); renderRoom(); showSessionRecap(rc, code);
}
// ---------- sound kits: the producers play your samples in place of the built in drums ----------
// Kits come from files picked in the browser, or from folders in public/kits when the game runs from a folder on this computer.
// The floor has one kit, and any producer can be given their own.
let kitsOpen = false;
// Loaded kits are kept on this device (the browser's own storage, nothing is uploaded), so they are still here next visit.
const kitDb = (() => {
  let db = null;
  const open = () => db || (db = new Promise((res, rej) => { const r = indexedDB.open('bhs_kits', 1); r.onupgradeneeded = () => r.result.createObjectStore('kits', { keyPath: 'name' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  const run = async (mode, fn) => { const d = await open(); return new Promise((res, rej) => { const tx = d.transaction('kits', mode), q = fn(tx.objectStore('kits')); tx.oncomplete = () => res(q && q.result); tx.onerror = tx.onabort = () => rej(tx.error); }); };
  return { put: (kit) => run('readwrite', (st) => st.put(kit)).catch(() => false), del: (name) => run('readwrite', (st) => st.delete(name)).catch(() => false), all: () => run('readonly', (st) => st.getAll()).catch(() => []) };
})();
// every file in a kit: what it was sorted as, with a way to fix it by hand
const KIT_ORDER = ['kick', 'snare', 'clap', 'hat', 'openhat', 'perc', 'cowbell', '808', 'melodic', 'loop'];
const KIT_LABEL = { kick: ['Kick', 'Kicks'], snare: ['Snare', 'Snares'], clap: ['Clap', 'Claps'], hat: ['Hat', 'Hats'], openhat: ['Open hat', 'Open hats'], perc: ['Perc', 'Percs'], cowbell: ['Cowbell', 'Cowbells'], 808: ['808', '808s'], melodic: ['Melody sound', 'Melody sounds'], loop: ['Melody loop', 'Melody loops'], skip: ['Not used', 'Not used'] };
const NOTE_LABEL = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
let kitShown = '';
function saveKitFixes(name) { kitDb.all().then((all) => { const rec = all.find((k) => k.name === name); if (rec) { rec.over = kitOverrides(name); kitDb.put(rec); } }); deskPlayer.stop(); }
function kitDetail(name) {
  const el = (tag, cls, txt) => Object.assign(document.createElement(tag), { className: cls || '', textContent: txt || '' });
  const box = el('div', 'kits-sounds'), sounds = kitSounds(name);
  box.append(el('div', 'fine', 'Each producer picks their own kick, snare, 808 and melody from this list, so the more you load the more their beats differ. If a sound is sorted wrong, change it here. An 808 or melody sound that plays out of key has the wrong note set: pick the note the file really plays.'));
  for (const s of sounds.slice().sort((a, b) => KIT_ORDER.concat('skip').indexOf(a.type) - KIT_ORDER.concat('skip').indexOf(b.type) || a.path.localeCompare(b.path))) {
    const row = el('div', 'kits-snd' + (s.type === 'skip' ? ' off' : '')), play = el('button', 'mini', 'Play'), nm = el('span', '', s.file), type = el('select');
    nm.title = s.path; play.addEventListener('click', () => { audio(); previewSound(name, s.i); });
    for (const t of KIT_ORDER.concat('skip')) type.append(new Option(KIT_LABEL[t][0], t)); type.value = s.type;
    type.addEventListener('change', () => { setSound(name, s.i, { type: type.value }); saveKitFixes(name); renderKits(); });
    row.append(play, nm);
    if (s.guess) row.append(el('i', '', 'guessed'));
    if (s.type === '808' || s.type === 'melodic' || s.type === 'loop') {
      const note = el('select'); note.title = 'The note this sound plays';
      if (s.type === 'loop') note.append(new Option('Key ?', ''));
      NOTE_LABEL.forEach((n, i) => note.append(new Option(n, i))); note.value = s.root == null ? '' : s.root;
      note.addEventListener('change', () => { if (note.value !== '') { setSound(name, s.i, { root: +note.value }); saveKitFixes(name); } });
      row.append(note);
    }
    row.append(type); box.append(row);
  }
  return box;
}
function renderKits() {
  const st = kitState(), el = (tag, cls, txt) => Object.assign(document.createElement(tag), { className: cls || '', textContent: txt || '' });
  const list = $('kits-list'); list.textContent = '';
  if (!st.kits.length) list.append(el('div', 'fine', 'No kits loaded yet. The producers are on the built in sounds.'));
  for (const k of st.kits) {
    const row = el('div', 'kits-row'), x = el('button', 'mini', 'Remove'), see = el('button', 'mini', kitShown === k.name ? 'Hide sounds' : 'Sounds');
    x.addEventListener('click', () => { removeKit(k.name); kitDb.del(k.name); if (kitShown === k.name) kitShown = ''; saveKits(); renderKits(); });
    see.addEventListener('click', () => { kitShown = kitShown === k.name ? '' : k.name; renderKits(); });
    const c = k.counts, say = KIT_ORDER.filter((t) => c[t]).map((t) => c[t] + ' ' + (c[t] === 1 ? KIT_LABEL[t][0] : KIT_LABEL[t][1]).toLowerCase()).join(', ');
    row.append(el('b', '', k.name), el('span', '', say + (c.skip ? ', ' + c.skip + ' not used' : '') + (k.failed ? ', ' + k.failed + ' could not be read' : '')), see, x); list.append(row);
    if (kitShown === k.name) list.append(kitDetail(k.name));
  }
  const opts = (sel, first, value) => { sel.textContent = ''; for (const [v, t] of first) sel.append(new Option(t, v)); for (const k of st.kits) sel.append(new Option(k.name, k.name)); sel.value = value; if (sel.selectedIndex < 0) sel.selectedIndex = 0; };
  opts($('kits-floor'), [['', 'Built in sounds']], st.floor);
  const box = $('kits-prods'); box.textContent = '';
  const crew = state ? state.seats.filter((p) => !p.empty && !p.sub) : [];
  if (!crew.length) box.append(el('div', 'fine', 'No AI producers at the desks right now. Fans bring their own audio, so kits do not change their submissions.'));
  for (const p of crew) {
    const row = el('div', 'kits-row'), sel = el('select');
    opts(sel, [['', 'Same as the floor'], ['*builtin', 'Built in sounds']], st.producers[p.name] || '');
    sel.addEventListener('change', () => { setProducerKit(p.name, sel.value); saveKits(); deskPlayer.stop(); });
    row.append(el('b', '', p.name), el('span', '', p.tag || ''), sel); box.append(row);
  }
  $('kit-note').textContent = st.kits.length ? st.kits.length + (st.kits.length === 1 ? ' kit loaded' : ' kits loaded') + (st.floor ? ', floor on ' + st.floor : '') : 'Built in sounds';
}
function saveKits() { const st = kitState(); try { localStorage.setItem('bhs_kit', st.floor); localStorage.setItem('bhs_kit_by', JSON.stringify(st.producers)); } catch (e) { /* private mode */ } if (syncOn) { syncDirty = true; if (!syncTimer) syncTimer = setTimeout(pushSave, 20000); } }
function showKits(on) { kitsOpen = on; show('kits', on); if (on) { if (document.pointerLockElement) document.exitPointerLock(); renderKits(); } }
{
  const add = async (files) => {
    files = [...files]; if (!files.length) return;
    const first = !kitState().kits.length;
    toast('Reading ' + files.length + (files.length === 1 ? ' file' : ' files') + '...');
    const kit = await addKitFiles(files, '', {}, (i, n) => { $('kit-note').textContent = 'Reading ' + i + ' of ' + n; }).catch(() => null);
    if (!kit) { toast('None of those were sound files the browser could read', true); renderKits(); return; }
    if (first) setFloorKit(kit.name); // the first kit goes straight onto the floor
    const keep = [];
    for (const f of files) { const path = f.webkitRelativePath || f.name; if (kit.paths.has(path)) { kit.paths.delete(path); keep.push({ name: f.name, path, type: f.type, buf: await f.arrayBuffer() }); } }
    const kept = await kitDb.put({ name: kit.name, files: keep, over: {} });
    kitShown = kit.name; saveKits(); renderKits(); deskPlayer.stop();
    const st = kitState().kits.find((k) => k.name === kit.name), off = st ? (st.counts.skip || 0) : 0;
    toast(kit.name + ': ' + kit.count + ' sounds loaded' + (off ? ', ' + off + ' not used' : '') + (first ? '. The whole floor uses it now' : '. Pick who uses it') + '. Check the list' + (kept === false ? '. It could not be saved on this device, so it lasts until you close the page' : ''));
  };
  $('kit-open').addEventListener('click', () => showKits(true));
  $('kits-close').addEventListener('click', () => showKits(false));
  $('kits-add').addEventListener('click', () => $('kits-files').click());
  $('kits-addf').addEventListener('click', () => $('kits-folder').click());
  for (const id of ['kits-files', 'kits-folder']) $(id).addEventListener('change', (e) => { const f = [...e.target.files]; e.target.value = ''; add(f); });
  $('kits-floor').addEventListener('change', (e) => { setFloorKit(e.target.value); saveKits(); renderKits(); deskPlayer.stop(); });
  // Kits come back after a reload, along with who was using them: saved ones from this device, and folders that sit next to the game.
  Promise.all([kitDb.all(), listKits()]).then(([saved, found]) => {
    if (!saved.length && !found.length) return;
    $('kit-note').textContent = 'Your saved kits load on your first click';
    const go = async () => { // sound needs a click first
      removeEventListener('pointerdown', go);
      for (const k of saved) { const got = await addKitFiles(k.files.map((f) => ({ file: new File([f.buf], f.name, { type: f.type }), path: f.path || f.name })), k.name, k.over || {}).catch(() => null); if (got && got.name !== k.name) removeKit(got.name); }
      for (const k of found) await loadKit(k).catch(() => '');
      let by = {}; try { by = JSON.parse(localStorage.getItem('bhs_kit_by')) || {}; } catch (e) { /* none saved */ }
      setFloorKit(localStorage.getItem('bhs_kit') || ''); for (const who in by) setProducerKit(who, by[who]);
      renderKits();
    };
    addEventListener('pointerdown', go);
  });
}
// ---------- session recap: what happened, kept as the session goes so a reload does not lose it ----------
function recapGet() { try { const r = JSON.parse(localStorage.getItem('bhs_recap_' + room.code)); if (r && Array.isArray(r.results)) return r; } catch (e) { /* none yet */ } return { at: Date.now(), seats: 0, paid: 0, money: 0, results: [] }; }
function recapPut(fn) { if (!room) return; const r = recapGet(); fn(r); try { localStorage.setItem('bhs_recap_' + room.code, JSON.stringify(r)); } catch (e) { /* private mode */ } }
function showSessionRecap(rc, code) {
  const n = (k) => rc.results.filter((r) => r.result === k).length, signed = rc.results.filter((r) => r.result === 'signed');
  const stats = [['Submissions', rc.seats], ['Signed', n('signed')], ['Sent home', n('sent home')], ['Fired', n('fired')]]; if (rc.money > 0) stats.push(['Collected', '$' + rc.money]);
  const day = new Date(rc.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  const text = ['Bighead Studio session recap, ' + day, stats.map(([k, v]) => v + ' ' + k.toLowerCase()).join(', '), signed.length ? 'Signed: ' + signed.map((r) => r.name + ' (' + r.title + ')').join(', ') : 'Nobody got signed.', 'killbighead.com'].join('\n');
  const box = document.createElement('div'); box.id = 'recap';
  const card = document.createElement('div'); card.className = 'rc-card';
  const el = (tag, cls, txt) => Object.assign(document.createElement(tag), { className: cls, textContent: txt });
  card.append(el('div', 'rc-eye', 'Room ' + code + '  ·  ' + day), el('h2', '', 'Session recap'));
  const grid = el('div', 'rc-grid', ''); for (const [k, v] of stats) { const t = el('div', 'rc-stat' + (k === 'Signed' ? ' ok' : k === 'Collected' ? ' gold' : ''), ''); t.append(el('b', '', String(v)), el('span', '', k)); grid.append(t); } card.append(grid);
  card.append(el('div', 'rc-eye', signed.length ? 'Signed this session' : 'Nobody got signed this session'));
  const list = el('div', 'rc-list', ''); for (const r of signed.slice(0, 30)) { const row = el('div', 'rc-row', ''); row.append(el('b', '', r.name), el('span', '', r.title)); list.append(row); } card.append(list);
  const btns = el('div', 'rc-btns', '');
  const b = (label, fn, cls = 'mini') => { const x = el('button', cls, label); x.addEventListener('click', fn); btns.append(x); };
  b('Copy recap', () => navigator.clipboard.writeText(text).then(() => toast('Recap copied'), () => toast('Could not copy here', true)));
  b('Save image', () => {
    const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350; const g = cv.getContext('2d');
    g.fillStyle = '#060607'; g.fillRect(0, 0, 1080, 1350); g.fillStyle = '#e5182a'; g.fillRect(0, 0, 1080, 14);
    g.fillStyle = '#9a978f'; g.font = '600 34px Barlow Condensed, system-ui'; g.fillText(('BIGHEAD STUDIO  ·  ' + day).toUpperCase(), 70, 120);
    g.fillStyle = '#f5f1ea'; g.font = '700 130px Barlow Condensed, system-ui'; g.fillText('SESSION RECAP', 70, 250);
    stats.forEach(([k, v], i) => { const x = 70 + (i % 3) * 320, y = 330 + Math.floor(i / 3) * 210; g.fillStyle = '#15151a'; g.beginPath(); g.roundRect(x, y, 296, 186, 24); g.fill(); g.fillStyle = k === 'Signed' ? '#39d98a' : k === 'Collected' ? '#e9c46a' : '#f5f1ea'; g.font = '700 96px Barlow Condensed, system-ui'; g.fillText(String(v), x + 26, y + 108); g.fillStyle = '#9a978f'; g.font = '600 30px Barlow Condensed, system-ui'; g.fillText(k.toUpperCase(), x + 26, y + 156); });
    let y = 330 + Math.ceil(stats.length / 3) * 210 + 60; g.fillStyle = '#ff3b47'; g.font = '600 32px Barlow Condensed, system-ui'; g.fillText(signed.length ? 'SIGNED THIS SESSION' : 'NOBODY GOT SIGNED THIS SESSION', 70, y); y += 62;
    for (const r of signed.slice(0, 9)) { g.fillStyle = '#f5f1ea'; g.font = '700 46px Barlow Condensed, system-ui'; g.fillText(r.name.toUpperCase(), 70, y); const w = g.measureText(r.name.toUpperCase()).width; g.fillStyle = '#9a978f'; g.font = '600 38px Barlow Condensed, system-ui'; g.fillText(fitText ? String(r.title).slice(0, 34) : r.title, 70 + w + 24, y); y += 62; }
    g.fillStyle = '#9a978f'; g.font = '600 34px Barlow Condensed, system-ui'; g.fillText('KILLBIGHEAD.COM', 70, 1290);
    cv.toBlob((blob) => { download(blob, 'bighead-studio-recap.png'); toast('Recap image saved'); });
  });
  b('Close', () => box.remove(), 'mini red');
  card.append(btns); box.append(card); document.body.append(box);
}
// ---------- the owner's account, on the Tab screen ----------
function renderAcct() {
  const el = $('acct'); if (!acct.API) { el.style.display = 'none'; return; }
  const u = acct.current(); el.innerHTML = '';
  if (u) {
    el.append(Object.assign(document.createElement('b'), { textContent: u.name }), Object.assign(document.createElement('span'), { textContent: u.admin ? 'Studio owner. You can run live sessions.' : 'Signed in, but this account is not the studio owner.' }),
      Object.assign(document.createElement('button'), { className: 'mini', textContent: 'Sign out', onclick: async () => { syncDirty = syncOn; await pushSave(); syncOn = false; await acct.logout(); renderAcct(); } }));
    return;
  }
  const em = Object.assign(document.createElement('input'), { type: 'text', placeholder: 'Owner email', autocomplete: 'email', id: 'acct-email' }), pw = Object.assign(document.createElement('input'), { type: 'password', placeholder: 'Password', autocomplete: 'current-password', id: 'acct-pass' });
  const go = async () => { const r = await acct.login(em.value.trim(), pw.value); if (r.error) return toast(r.error, true); toast(r.user.admin ? 'Signed in as the studio owner' : 'Signed in'); renderAcct(); syncSave(); };
  for (const i of [em, pw]) i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); });
  el.append(Object.assign(document.createElement('span'), { textContent: 'Live sessions are run by the studio owner.' }), em, pw, Object.assign(document.createElement('button'), { className: 'mini', textContent: 'Sign in', onclick: go }));
}
// after a reload the owner's open session comes straight back, and fans reconnect on their own
(async () => { await acct.me(); renderAcct(); for (let i = 0; i < 40 && !state; i++) await new Promise((r) => setTimeout(r, 250)); syncSave(); if (state && (state.subs || state.seats.some((p) => p.sub))) await act('flush', 0); if (acct.API && state && state.fan && isOwner()) openRoom(); })();
$('subs-import').addEventListener('click', () => $('subs-file').click());
$('subs-file').addEventListener('change', (e) => { importBeats([...e.target.files]); e.target.value = ''; });
async function setFan(fan) {
  if (!!state.fan === fan) return;
  if (fan && !isOwner()) { toast('Sign in as the studio owner to run a live session', true); if (mode !== 'board') { setMode('board'); renderBoard(); } renderAcct(); return; }
  await act('mode', 0, { fan });
  if (fan) { await openRoom(); toast('Fan mode. Share the join link on the Tab screen'); } else toast('AI producers are back');
  sfx('hired'); if (mode === 'board') renderBoard();
}
$('mode-ai').addEventListener('click', () => setFan(false));
$('mode-fan').addEventListener('click', () => setFan(true));
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer && e.dataTransfer.files.length) importBeats([...e.dataTransfer.files]); });

function renderBoard() {
  $('subs-count').textContent = state.subs ? state.subs + ' waiting' : '';
  $('mode-ai').classList.toggle('on', !state.fan); $('mode-fan').classList.toggle('on', !!state.fan);
  $('subs-board').innerHTML = '';
  const line = state.subsList || [];
  if (room) line.length = 0; // an open room shows the line above, with its controls
  if (line.length) $('subs-board').append(Object.assign(document.createElement('div'), { className: 'sub-h', textContent: 'In line for a desk (' + line.length + ')' }));
  line.forEach((q, i) => { const row = document.createElement('div'); row.className = 'row'; row.append(Object.assign(document.createElement('b'), { textContent: (i + 1) + '. ' + q.name }), Object.assign(document.createElement('span'), { textContent: q.title })); $('subs-board').append(row); });
  if (state.board.length) $('subs-board').append(Object.assign(document.createElement('div'), { className: 'sub-h', textContent: 'Verdicts' }));
  for (const r of state.board) {
    const row = document.createElement('div'); row.className = 'row';
    row.append(Object.assign(document.createElement('b'), { textContent: r.name }), Object.assign(document.createElement('span'), { textContent: r.title }), Object.assign(document.createElement('i'), { textContent: r.result.toUpperCase(), className: r.result === 'signed' ? 'ok' : '' }));
    $('subs-board').append(row);
  }
  const ro = $('roster'); ro.innerHTML = '';
  for (const p of state.seats) {
    const row = document.createElement('div'); row.className = 'row';
    if (p.empty) { row.innerHTML = '<div class="n">Empty desk<small>' + (state.fan ? 'open for a fan' : 'hiring') + '</small></div>'; ro.append(row); continue; }
    const st = p.status === 'reported' ? '<span class="ready">Ready for review</span>' : p.stageName;
    row.innerHTML = `<div class="n"></div><div class="r">Signed ${p.shipped}  Sent back ${p.rejected}  Morale ${Math.round(p.morale)}</div><div class="s">Desk ${String(p.seat + 1).padStart(2, '0')}  ${st}</div><div class="r"></div><div class="bar"><i style="width:${Math.round(p.progress * 100)}%"></i></div>`;
    row.querySelector('.n').append(p.name, Object.assign(document.createElement('small'), { textContent: p.tag + (p.brain === 'claude' ? '' : '  (backup)') }));
    row.children[3].textContent = p.beat ? p.beat.title : '';
    ro.append(row);
  }
  const va = $('vault'); va.innerHTML = '';
  $('vault-count').textContent = state.vault.length ? '(' + state.vault.length + ')' : '';
  if (!state.vault.length) va.innerHTML = '<div class="empty">Nothing signed yet. Walk up to a producer whose light is gold, press E to hear the beat, then A to sign it. Signed beats show up here and as MIDI files in the vault folder.</div>';
  state.vault.forEach((b, i) => {
    const row = document.createElement('div'); row.className = 'row';
    row.innerHTML = `<div class="n"></div><div class="btns"><button class="mini" data-a="play" data-i="${i}">${viewVault === b.id ? 'Stop' : 'Play'}</button><button class="mini" data-a="midi" data-i="${i}">MIDI</button><button class="mini" data-a="wav" data-i="${i}">WAV</button></div><div class="s">${b.bpm} BPM  ${b.key}</div>`;
    row.querySelector('.n').append(b.title, Object.assign(document.createElement('small'), { textContent: 'by ' + b.by + ', ' + b.style }));
    va.append(row);
  });
}
$('vault').addEventListener('click', (e) => {
  const a = e.target.dataset.a; if (!a) return;
  const b = state.vault[Number(e.target.dataset.i)]; if (!b) return;
  if (a === 'midi') saveMidi(b);
  else if (a === 'wav') saveWav(b);
  else if (viewVault === b.id) { viewPlayer.stop(); viewVault = null; renderBoard(); }
  else { viewPlayer.play(b); viewVault = b.id; renderBoard(); }
});

// ---------- walking: new hires come in from the elevator, and anyone can be called to the office ----------
const dpos = (d) => (d.away ? d.at : d.seat);
const aisle = (d) => Math.sign(d.seat.z) * 3.7;
const hirePath = (d) => [[LOBBY.x0 + 0.7, -2.6], [-24, -0.6], [-16.8, 0], [-14.6, 0], [-13.4, aisle(d)], [d.seat.x, aisle(d)], [d.seat.x, d.seat.z]];
const officePath = (d) => [[d.seat.x, d.seat.z], [d.seat.x, aisle(d)], [-13.4, aisle(d)], [-14.6, 0], [-17.0, 0.6], [-17.6, 3.4], [-17.6, 6.0], [-19.5, 8.2], [world.callSpot.x, world.callSpot.z]];
function startWalk(d, pts, then = 'sit') {
  const a = d.actor;
  if (a.chair.parent !== d.g) { d.g.add(a.chair); a.chair.rotation.y = 0; } // the chair waits at the desk
  a.sit.visible = false; a.stand.visible = true;
  if (a.g.parent !== scene) scene.add(a.g);
  const path = pts.map(([x, z]) => new THREE.Vector3(x, 0, z));
  a.g.position.copy(path[0]); a.g.scale.setScalar(1);
  d.away = false;
  d.walk = { path, k: 1, ph: 0, then };
}
function standPose(a) { a.legs[0].rotation.x = a.legs[1].rotation.x = 0; a.shins[0].rotation.x = a.shins[1].rotation.x = 0; a.arms[0].rotation.x = a.arms[1].rotation.x = -0.9; a.fores[0].rotation.x = a.fores[1].rotation.x = -0.5; a.upper.rotation.set(0, 0, 0); a.pivot.position.y = 0.62; }
// a real stride: knees bend on the way through, elbows swing, shoulders counter the hips
function stride(a, ph, amt = 0.7) { const sw = Math.sin(ph), cw = Math.cos(ph); a.legs[0].rotation.x = sw * amt; a.legs[1].rotation.x = -sw * amt; a.shins[0].rotation.x = -Math.max(0, cw) * 1.0 - 0.05; a.shins[1].rotation.x = -Math.max(0, -cw) * 1.0 - 0.05; a.arms[0].rotation.x = -0.9 - sw * 0.45; a.arms[1].rotation.x = -0.9 + sw * 0.45; a.fores[0].rotation.x = -0.45 + Math.min(0, sw) * 0.45; a.fores[1].rotation.x = -0.45 + Math.min(0, -sw) * 0.45; a.upper.rotation.set(0.05, sw * 0.09, 0); }
function seatNow(d) {
  const a = d.actor;
  if ((!d.walk && !d.away) || !a) return;
  d.walk = null; d.away = false;
  a.sit.visible = true; a.stand.visible = false;
  d.g.add(a.g); a.g.add(a.chair);
  a.g.position.set(0, 0, 0); a.g.rotation.set(0, 0, 0);
  a.pivot.position.y = 0.62; a.fores[0].rotation.x = a.fores[1].rotation.x = 0; a.upper.rotation.set(0, 0, 0);
  d.turn = 0;
}
function walkStep(d, dt) {
  const w = d.walk, a = d.actor;
  let left = 4.4 * dt;
  while (left > 0 && w.k < w.path.length) {
    const to = w.path[w.k], dx = to.x - a.g.position.x, dz2 = to.z - a.g.position.z, dist = Math.hypot(dx, dz2);
    if (dist <= left) { a.g.position.copy(to); left -= dist; w.k++; continue; }
    a.g.position.x += (dx / dist) * left; a.g.position.z += (dz2 / dist) * left; left = 0;
    let diff = Math.atan2(-dx, -dz2) - a.g.rotation.y; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    a.g.rotation.y += diff * Math.min(1, dt * 12);
  }
  w.ph += dt * 11;
  const sw = Math.sin(w.ph);
  stride(a, w.ph);
  a.pivot.position.y = 0.62 + Math.abs(Math.cos(w.ph)) * 0.04;
  a.head.rotation.set(0, 0, 0);
  if (w.k < w.path.length) return;
  if (w.then === 'stand') { d.walk = null; d.away = true; d.at = a.g.position.clone(); standPose(a); }
  else { seatNow(d); if (Math.hypot(d.seat.x - me.x, d.seat.z - me.z) < 9) sfx('thud'); }
}
// standing in front of the boss's desk, getting yelled at
function standStep(d, p, t, dt, threatened) {
  const a = d.actor;
  let diff = Math.atan2(-(me.x - d.at.x), -(me.z - d.at.z)) - d.turn; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  d.turn += diff * Math.min(1, dt * 6);
  let spin = 0, tilt = 0;
  if (d.slapT > 0) { d.slapT += dt / 0.7; const q = Math.min(1, d.slapT); spin = (1 - Math.pow(1 - q, 3)) * Math.PI * 2; tilt = Math.sin(q * Math.PI) * 0.5; if (q >= 1) d.slapT = 0; }
  a.g.rotation.y = d.turn + spin;
  a.head.rotation.set(0.08, 0, tilt);
  a.pivot.position.x = threatened ? Math.sin(t * 46) * 0.008 : 0;
  a.arms[0].rotation.x = -0.9 + Math.sin(t * 2.2) * 0.05; a.arms[1].rotation.x = -0.9 - Math.sin(t * 2.2) * 0.05;
  a.upper.rotation.set(threatened ? -0.08 : Math.sin(t * 1.3) * 0.015, 0, Math.sin(t * 0.7 + d.i) * 0.03); // shifting their weight
  setFace(a, d.slapT > 0 ? 'ow' : threatened || p.morale < 40 ? 'scared' : 'idle');
}
const inOffice = () => desks.find((d) => d.actor && (d.away || (d.walk && d.walk.then === 'stand')));
function summon(d) { startWalk(d, officePath(d), 'stand'); setFace(d.actor, 'scared'); }
function dismiss(d) { if (d.walk) return; const back = officePath(d).reverse(); back[0] = [d.at.x, d.at.z]; startWalk(d, back, 'sit'); }

// ---------- things around the building you can use ----------
const pong = createPong($('pong'), sfx);
const pongIn = { up: false, down: false, mouseY: null };
$('pong').addEventListener('mousemove', (e) => { const r = e.target.getBoundingClientRect(); pongIn.mouseY = (e.clientY - r.top) / r.height; });
const jukePlayer = new Player();
let jukeIdx = -1;
let sitting = null, eyeY = 1.68;
function standUp() { if (!sitting) return; me.x = sitting.side * 1.2; me.z = sitting.side * 0.75; sitting = null; collide(); }
const SPOTS = [
  pent.upSpot, ...pent.spots,
  { key: 'zyn', pos: world.zyn, name: () => `Zyn<i>/</i>${zyns} in`, verb: 'Pop one' },
  { key: 'zyn', pos: world.zyn2, name: () => `Zyn<i>/</i>${zyns} in`, verb: 'Pop one' },
  { key: 'water', pos: world.water, name: () => 'Water station', verb: 'Fill a cup and drink' },
  { key: 'water', pos: world.cooler, name: () => 'Water cooler', verb: 'Fill a cup and drink' },
  { key: 'couch', side: -1, pos: new THREE.Vector3(-2.1, 0.7, 0), name: () => 'Couch', verb: 'Sit down' },
  { key: 'couch', side: 1, pos: new THREE.Vector3(2.1, 0.7, 0), name: () => 'Couch', verb: 'Sit down' },
  { key: 'arcade', pos: world.arcade, name: () => 'Arcade', verb: 'Play pong' },
  { key: 'juke', pos: world.juke, name: () => 'Vault speaker', verb: 'Play the next beat you signed' },
  { key: 'vend', pos: world.vend, name: () => 'Vending machine', verb: 'Grab cheese puffs ($5)' },
  { key: 'laptop', pos: world.laptop, name: () => 'Label laptop', verb: 'Open the store' },
  { key: 'intercom', pos: world.intercom, name: () => 'Intercom', verb: 'Call a producer in, or send them back' },
  { key: 'balls', pos: world.balls, name: () => 'Basketball' + (hoopStreak ? `<i>/</i>${hoopStreak} in a row` : ''), verb: 'Pick up a ball' },
];
// hand to mouth: zyns and snacks
let eat = null;
const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.009, 0.017), M.white);
const puff = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.034, 4, 8), new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.9 }));
puff.rotation.z = 0.9;
const bag = new THREE.Group();
{ const b = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.035), new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.4, metalness: 0.3 })); bag.add(b);
  const st = new THREE.Mesh(new THREE.BoxGeometry(0.102, 0.03, 0.036), new THREE.MeshStandardMaterial({ color: 0x1c1c22 })); st.position.y = 0.02; bag.add(st); }
const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.026, 0.085, 16), M.white);
cup.position.set(0.004, -0.05, -0.034); cup.rotation.z = -Math.PI / 2; cup.visible = false; handL.add(cup);
const can = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.029, 0.12, 14), new THREE.MeshStandardMaterial({ color: 0x19d3a2, roughness: 0.3, metalness: 0.6 }));
can.position.set(0.004, -0.05, -0.034); can.rotation.z = -Math.PI / 2; can.visible = false; handL.add(can);
const sips = (k) => k === 'water' || k === 'volt';
for (const o of [pouch, puff]) { o.position.set(0.012, -0.034, -0.1); o.visible = false; handL.add(o); }
bag.position.set(0, -0.02, -0.04); bag.rotation.set(-1.2, 0, 0); bag.visible = false; handR.add(bag);
const crumbGeo = new THREE.BoxGeometry(0.006, 0.006, 0.006);
const crumbMat = new THREE.MeshBasicMaterial({ color: 0xff8a2a });
const crumbs = [...Array(28)].map(() => { const m = new THREE.Mesh(crumbGeo, crumbMat); m.visible = false; camera.add(m); return { m, v: new THREE.Vector3(), t: 1 }; });
function spray() {
  let n = 0;
  for (const c of crumbs) {
    if (c.t < 1 || n >= 9) continue;
    n++; c.t = 0; c.m.visible = true;
    c.m.position.set((Math.random() - 0.5) * 0.07, -0.115 + Math.random() * 0.02, -0.2);
    c.v.set((Math.random() - 0.5) * 0.5, 0.15 + Math.random() * 0.35, -0.15 - Math.random() * 0.35);
    c.m.scale.setScalar(0.6 + Math.random() * 1.3);
  }
}
function startEat(kind) {
  if (eat) return false;
  eat = { kind, t: sips(kind) ? -0.3 : 0, bites: kind === 'zyn' ? 1 : sips(kind) ? 3 : 4, done: 0, dur: kind === 'zyn' ? 1.6 : 3.6 };
  (kind === 'zyn' ? pouch : kind === 'water' ? cup : kind === 'volt' ? can : puff).visible = true;
  if (kind === 'puff' && weapon === 'fists') bag.visible = true;
  return true;
}
function bite() {
  if (eat.kind === 'volt') {
    sfx('gulp');
    if (eat.done === eat.bites - 1) {
      volts++; voltAt = performance.now();
      if (volts >= 3) { hyper = hyperFor = 18 + (volts - 3) * 6; sfx('ready'); toast(volts === 3 ? 'Three Big Volts. Bunny mode. You cannot stand still' : 'Another one. Your heart is a drum roll', true); }
      else toast(volts === 1 ? 'Big Volt one. Wide awake' : 'Big Volt two. Leg is bouncing');
    }
    return;
  }
  if (eat.kind === 'water') {
    sfx('gulp');
    if (eat.done === eat.bites - 1) { if (dizzy > 3) { dizzy = 3; toast('Water. The room is slowing down'); } else if (hyper > 3) { hyper = 3; toast('Water. Coming down off the rush'); } else { toast('Hydrated'); } if (!dizzy) zyns = 0; if (!hyper) volts = 0; }
    return;
  }
  if (eat.kind === 'zyn') {
    pouch.visible = false; sfx('pouch');
    zyns++; zynAt = performance.now();
    if (zyns >= 3) { dizzy = dizzyFor = 16 + (zyns - 3) * 5; toast(zyns === 3 ? 'Three zyns. The room is spinning' : 'Why would you take another one', true); }
    else toast(zyns === 1 ? 'Zyn one. Locked in' : 'Zyn two. Feeling it');
  } else { sfx('crunch'); spray(); me.shake = Math.max(me.shake, 0.06); puff.visible = eat.done < eat.bites - 1; }
}
function useSpot(sp) {
  if (sp.key === 'pent') { pent.use(sp.id); return; }
  if (sp.key === 'couch') { if (!sitting) { sitting = { x: me.x, z: me.z, side: sp.side }; me.x = sp.side * 1.82; me.z = 0; me.yaw = sp.side * Math.PI / 2; me.pitch = -0.12; sfx('thud'); toast('Kicking back. Zyns are on the table. Move to get up'); } return; }
  if (sp.key === 'water') { if (startEat('water')) sfx('pour'); return; }
  if (sp.key === 'zyn') { if (startEat('zyn')) sfx('pickup'); }
  else if (sp.key === 'vend') { if (startEat('puff')) { sfx('thud'); toast('Cheese puffs'); act('snack', 0); } }
  else if (sp.key === 'laptop') { setMode('shop'); renderShop(); }
  else if (sp.key === 'intercom') { const d = inOffice(); if (d) { if (d.away) { dismiss(d); toast(state.seats[d.i].name + ' is heading back to work'); } } else { setMode('call'); renderCall(); } }
  else if (sp.key === 'balls') { if (!ballHeld && !shot) { ballHeld = true; sfx('pickup'); toast('Aim at the hoop and click to shoot'); } }
  else if (sp.key === 'arcade') { deskPlayer.stop(); pongIn.mouseY = null; pong.start(); setMode('arcade'); }
  else if (sp.key === 'juke') {
    if (!state.vault.length) { toast('Sign a beat first and it plays here'); return; }
    jukeIdx++;
    if (jukeIdx >= state.vault.length) { jukeIdx = -1; jukePlayer.stop(); toast('Speaker off'); return; }
    const b = state.vault[jukeIdx]; jukePlayer.play(b, { volume: 0.9 * duck }); toast('Now playing: ' + b.title);
  }
}

// ---------- the label laptop: money and the store ----------
const cash = (n) => '$' + Math.round(n).toLocaleString('en-US');
function renderShop() {
  $('shop-money').textContent = cash(state.money);
  const rows = state.shop.map((it, i) => {
    const owned2 = it.once && state.upgrades[it.key];
    return `<div class="it${owned2 || state.money < it.cost ? ' off' : ''}"><kbd>${i + 1}</kbd><b>${it.name}<small>${it.info}</small></b><i>${owned2 ? 'Owned' : cash(it.cost)}</i></div>`;
  });
  rows.push(`<div class="it${run ? ' off' : ''}"><kbd>8</kbd><b>Start an album run<small>10 minutes to sign 6 beats. Hit the goal for a $10,000 bonus</small></b><i>${run ? 'Running' : 'Free'}</i></div>`);
  rows.push('<div class="it"><kbd>9</kbd><b>Stream recap card<small>A picture of how the session went, ready to post</small></b><i>Free</i></div>');
  $('shop-list').innerHTML = rows.join('');
}
function renderCall() {
  $('call-list').innerHTML = state.seats.map((p, i) => p.empty ? '' : `<div class="it"><kbd>${i + 1}</kbd><b></b><span>${p.tag}, morale ${Math.round(p.morale)}</span></div>`).join('');
  [...$('call-list').children].forEach((el) => { const i = Number(el.querySelector('kbd').textContent) - 1; el.querySelector('b').textContent = state.seats[i].name; });
}

// ---------- album run and the cards ----------
let run = null;
try { run = JSON.parse(localStorage.getItem('beatoffice_run')); } catch (e) { /* none */ }
const saveRun = () => localStorage.setItem('beatoffice_run', JSON.stringify(run));
const runTracks = () => state.vault.filter((b) => run && b.approvedAt >= run.start).reverse();
function startRun() {
  const no = Number(localStorage.getItem('beatoffice_runno') || 0) + 1;
  localStorage.setItem('beatoffice_runno', no);
  run = { start: Date.now(), dur: 600000, goal: 6, no }; saveRun();
  toast('Album run started. Sign 6 beats in 10 minutes'); sfx('hired');
}
let cardTracks = [], cardName = 'card';
function endRun() {
  const tracks = runTracks(), hit = tracks.length >= run.goal;
  const secs = Math.round((Date.now() - run.start) / 1000);
  if (hit) act('bonus', 0);
  const grade = hit ? (secs < 300 ? 'S' : secs < 450 ? 'A' : 'B') : tracks.length >= 4 ? 'C' : tracks.length >= 2 ? 'D' : 'F';
  drawCard({ kind: 'album', title: LABEL + ' VOL. ' + run.no, tracks, grade, hit, secs, earned: tracks.reduce((a, b) => a + (b.pay || 0), 0) + (hit ? 10000 : 0) });
  cardTracks = tracks; cardName = 'album_vol_' + run.no;
  run = null; saveRun();
  viewPlayer.stop(); deskPlayer.stop();
  $('card-tape').style.display = tracks.length ? '' : 'none';
  setMode('card'); sfx(hit ? 'approve' : 'reject');
}
function showRecap() {
  const crew = state.seats.filter((p) => !p.empty);
  const mvp = crew.slice().sort((a, b) => b.shipped - a.shipped)[0];
  drawCard({ kind: 'recap', title: LABEL, tracks: state.vault.slice(0, 6), mvp });
  cardTracks = []; cardName = 'stream_recap'; $('card-tape').style.display = 'none';
  setMode('card');
}
function drawCard(c) {
  const cv = $('card-canvas'), g = cv.getContext('2d'), W = cv.width, Hh = cv.height, s2 = state.stats;
  const bg = g.createLinearGradient(0, 0, W, Hh); bg.addColorStop(0, '#16060a'); bg.addColorStop(1, '#05060a');
  g.fillStyle = bg; g.fillRect(0, 0, W, Hh);
  g.fillStyle = '#b3121c'; g.fillRect(0, 0, W, 10);
  g.textBaseline = 'middle'; g.textAlign = 'left';
  g.fillStyle = '#ff5a5a'; g.font = '800 22px Barlow Condensed, system-ui'; g.fillText(c.kind === 'album' ? 'ALBUM RUN RESULT' : 'STREAM RECAP', 60, 62);
  g.fillStyle = '#fff'; fitText(g, c.title, 760, 64, 900); g.fillText(c.title, 60, 118);
  g.font = '700 24px Barlow Condensed, system-ui'; g.fillStyle = '#c5cde3';
  if (c.kind === 'album') g.fillText(`${c.tracks.length} of 6 signed in ${Math.floor(c.secs / 60)}:${String(c.secs % 60).padStart(2, '0')}   Earned ${cash(c.earned)}`, 60, 172);
  else g.fillText(`Bank ${cash(state.money)}`, 60, 172);
  g.font = '800 20px Barlow Condensed, system-ui'; g.fillStyle = '#ff5a5a'; g.fillText(c.kind === 'album' ? 'TRACKLIST' : 'LATEST SIGNINGS', 60, 236);
  if (!c.tracks.length) { g.fillStyle = '#8e9ab8'; g.font = '600 26px Barlow Condensed, system-ui'; g.fillText('Nothing got signed. Rough day at the office.', 60, 290); }
  c.tracks.slice(0, 7).forEach((b, i) => {
    const y = 286 + i * 52;
    g.fillStyle = '#ff5a5a'; g.font = '900 28px Barlow Condensed, system-ui'; g.fillText(String(i + 1).padStart(2, '0'), 60, y);
    g.fillStyle = '#fff'; fitText(g, b.title, 470, 30, 800); g.fillText(b.title, 116, y);
    g.fillStyle = '#8e9ab8'; g.font = '600 20px Barlow Condensed, system-ui'; g.fillText(`${b.by}  ${b.bpm} BPM`, 610, y);
  });
  // right column
  const x = 880;
  if (c.kind === 'album') {
    g.textAlign = 'center'; g.fillStyle = c.hit ? '#e9c46a' : '#ff5a5a'; g.font = '900 250px Barlow Condensed, system-ui'; g.fillText(c.grade, x + 130, 200);
    g.font = '800 24px Barlow Condensed, system-ui'; g.fillText(c.hit ? 'GOAL HIT' : 'MISSED THE GOAL', x + 130, 340); g.textAlign = 'left';
  } else if (c.mvp) {
    g.fillStyle = '#ff5a5a'; g.font = '800 20px Barlow Condensed, system-ui'; g.fillText('MOST VALUABLE PRODUCER', x - 40, 236);
    g.fillStyle = '#fff'; g.font = '900 54px Barlow Condensed, system-ui'; g.fillText(c.mvp.name, x - 40, 290);
    g.fillStyle = '#8e9ab8'; g.font = '600 22px Barlow Condensed, system-ui'; g.fillText(`${c.mvp.tag}, ${c.mvp.shipped} signed`, x - 40, 334);
  }
  const rows = [['Signed', s2.shipped], ['Sent back', s2.rejected], ['Fired', s2.fired], ['Crash outs', s2.crashouts || 0], ['Rage quits', s2.quits], ['Slaps', s2.slaps]];
  rows.forEach(([k2, v], i) => { const y = 410 + i * 38; g.fillStyle = '#c5cde3'; g.font = '600 22px Barlow Condensed, system-ui'; g.textAlign = 'left'; g.fillText(k2, x - 40, y); g.textAlign = 'right'; g.fillStyle = '#fff'; g.font = '900 24px Barlow Condensed, system-ui'; g.fillText(v, W - 60, y); });
  g.textAlign = 'left';
  if (logoImg.complete && logoImg.naturalWidth) g.drawImage(logoImg, W - 250, 14, 190, 152);
}
const logoImg = new Image(); logoImg.src = 'brand/logo.png';
$('card-save').addEventListener('click', () => $('card-canvas').toBlob((b) => download(b, cardName + '.png')));
$('card-tape').addEventListener('click', async () => { toast('Rendering the tape'); download(await exportTape(cardTracks), cardName + '.wav'); toast('Tape saved'); });
$('card-close').addEventListener('click', () => setMode('play'));

// ---------- cut scene: the rival label boss pays a visit ----------
const RIVAL_LINES = [
  ['So this is the famous office. Cute.', 'Vance Mortimer. Graveyard Shift Records.', 'Your producers are talented. It would be a shame if somebody paid them more.', 'See you around, boss.'],
  ['Me again. Love the new carpet.', 'Half your floor already has my number.', 'Keep signing hits. I will keep signing your people.'],
  ['You are still open? Impressive.', 'I am done asking nicely.', 'Everybody has a price. I am about to find out yours.'],
];
let cine = null;
function startScene(level) {
  if (cine || mode === 'start') return;
  viewPlayer.stop(); deskPlayer.stop(); viewSeat = -1; confirmFire = null;
  const a = makeActor(424242);
  // black suit, red tie, hat, shades
  const black = new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.6 }), red = new THREE.MeshStandardMaterial({ color: 0xc3121c, roughness: 0.5 });
  const SKINS = [0xf3cfae, 0xe3b089, 0xc98d5e, 0xa0673f, 0x76492b, 0x4f3220];
  a.g.traverse((o) => { if (!o.isMesh || o.material.map) return; for (let q = o; q; q = q.parent) if (q === a.head || q === a.chair) return; if (!SKINS.includes(o.material.color.getHex())) o.material = black; });
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.025, 24), black), crown = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.2, 24), black), band = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.05, 24), red);
  brim.position.y = 0.2; crown.position.y = 0.31; band.position.y = 0.24;
  const shades = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.07, 0.03), black); shades.position.set(0, 0.03, -0.21);
  a.head.add(brim, crown, band, shades);
  a.sit.visible = false; a.stand.visible = true; a.chair.visible = false;
  scene.add(a.g);
  const lines = RIVAL_LINES[Math.min(level, RIVAL_LINES.length) - 1] || RIVAL_LINES[0];
  cine = { a, t: 0, lines, shown: -1, talkAt: 3.2, per: 3.4, level };
  cine.end = cine.talkAt + lines.length * cine.per + 2.6;
  $('cine-name').textContent = ''; $('cine-line').textContent = '';
  handL.visible = handR.visible = false; hoopBall.visible = false; ballHeld = false;
  setMode('scene'); sfx('sting');
}
function endScene() {
  if (!cine) return;
  cine.a.g.removeFromParent(); cine = null; camera.fov = 74; camera.updateProjectionMatrix();
  if (window.speechSynthesis) speechSynthesis.cancel();
  handL.visible = handR.visible = true;
  setMode('play'); toast(state.rival + ' is coming for your producers', true);
}
const CINE_FROM = new THREE.Vector3(LOBBY.x0 + 0.9, 0, -2.6), CINE_TO = new THREE.Vector3(-25.2, 0, -0.4);
function sceneStep(dt, t) {
  const c = cine, a = c.a; c.t += dt;
  const leaving = c.t > c.end - 2.6;
  const u = leaving ? 1 - clamp((c.t - (c.end - 2.6)) / 2.4, 0, 1) : clamp(c.t / 3, 0, 1);
  a.g.position.lerpVectors(CINE_FROM, CINE_TO, u);
  const walking = u > 0 && u < 1, sw = walking ? Math.sin(c.t * 9) : 0;
  a.g.rotation.y = Math.atan2(-(CINE_TO.x - CINE_FROM.x), -(CINE_TO.z - CINE_FROM.z)) + (leaving ? Math.PI : 0);
  if (walking) stride(a, c.t * 9, 0.6); else standPose(a);
  a.pivot.position.y = 0.62 + (walking ? Math.abs(Math.cos(c.t * 9)) * 0.03 : 0);
  if (!walking && !leaving) { a.g.rotation.y = Math.atan2(-(camera.position.x - a.g.position.x), -(camera.position.z - a.g.position.z)); a.head.rotation.set(Math.sin(c.t * 5) * 0.04, 0, 0); a.arms[1].rotation.x = -0.9 - Math.max(0, Math.sin(c.t * 2.4)) * 0.5; }
  setFace(a, 'idle');
  // camera: a slow push in from across the lobby
  const push = clamp(c.t / c.end, 0, 1);
  camera.position.set(-21.9 - push * 0.8, 1.6, 1.7 - push * 0.4);
  camera.lookAt(a.g.position.x, 1.2, a.g.position.z);
  camera.fov = 48 - push * 8; camera.updateProjectionMatrix();
  const idx = Math.floor((c.t - c.talkAt) / c.per);
  if (idx >= 0 && idx < c.lines.length && idx !== c.shown) {
    c.shown = idx;
    $('cine-name').textContent = 'Vance Mortimer, ' + state.rival; $('cine-line').textContent = c.lines[idx];
    if (window.speechSynthesis && !voicesMuted) { const sp = new SpeechSynthesisUtterance(c.lines[idx]); if (voices.length) sp.voice = voices[3 % voices.length]; sp.pitch = 0.45; sp.rate = 0.95; speechSynthesis.cancel(); speechSynthesis.speak(sp); }
  }
  if (leaving) $('cine-line').textContent = '';
  if (c.t >= c.end) { endScene(); camera.fov = 74; camera.updateProjectionMatrix(); }
}

// ---------- hand poses ----------
// A hand's fingers run along its local -z, the palm faces local -y, and the left thumb sits on local +x.
const sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _mx = new THREE.Matrix4(), _p0 = V(0, 0, 0), _p1 = V(0, 0, 0), _q0 = new THREE.Quaternion(), _q1 = new THREE.Quaternion();
function aimPalm(fingers, palm) { // fingers point this way, palm faces that way
  const z = fingers.clone().normalize().negate(), y = palm.clone().negate();
  y.addScaledVector(z, -y.dot(z)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(_mx.makeBasis(V(0, 0, 0).crossVectors(y, z), y, z));
}
function aimThumb(thumb, fingers) { // left hand: thumb points this way, fingers wrap that way
  const x = thumb.clone().normalize(), z = fingers.clone().negate();
  z.addScaledVector(x, -z.dot(x)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(_mx.makeBasis(x, V(0, 0, 0).crossVectors(z, x), z));
}
const MOUTH = V(-0.04, -0.2, -0.27), Q_MOUTH = aimPalm(V(0.25, 0.95, 0.2), V(0.15, -0.1, 1));
const CUP_HOLD = V(-0.15, -0.3, -0.48), CUP_MOUTH = V(-0.075, -0.13, -0.3);
const Q_CUP_HOLD = aimThumb(V(0, 1, 0.05), V(0.75, 0, -0.65)), Q_CUP_MOUTH = aimThumb(V(0.05, 0.78, 0.62), V(0.8, 0.1, -0.55));
const BALL_C = V(0.03, -0.36, -0.76);
const BALL_R = BALL_C.clone().add(V(0.115, -0.07, 0.12)), BALL_L = BALL_C.clone().add(V(-0.155, 0.0, 0.035));
const BALL_R_UP = BALL_R.clone().add(V(-0.03, 0.14, -0.2));
const Q_BALL_R = aimPalm(V(-0.05, 0.8, -0.6), V(-0.115, 0.07, -0.12)), Q_BALL_L = aimPalm(V(0.05, 0.8, -0.6), V(1, 0, -0.22));
const Q_BALL_R_SNAP = aimPalm(V(0, -0.35, -0.95), V(0, -0.95, 0.3));

// ---------- basketball ----------
let hoopStreak = 0, shot = null;
const hoopBall = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), new THREE.MeshStandardMaterial({ color: 0xe2681c, roughness: 0.85 }));
hoopBall.visible = false; scene.add(hoopBall);
let ballHeld = false;
const ballHand = new THREE.Vector3(0.03, -0.36, -0.76);
let formT = 0; // shooting follow through, 1 down to 0
// The ball goes where the crosshair points on the hoop wall. Put it on the rim or the red square to score.
function shoot() {
  if (shot || !ballHeld) return;
  ballHeld = false;
  const from = camera.position.clone().add(ballHand.clone().applyEuler(camera.rotation));
  const dir = new THREE.Vector3(0, 0, -1).applyEuler(camera.rotation), h = world.hoop;
  const dist = Math.hypot(h.x - me.x, h.z - me.z);
  let to, make = false;
  if (dir.z < -0.05) {
    const k = (h.z - 0.3 - camera.position.z) / dir.z;
    to = camera.position.clone().addScaledVector(dir, k);
    to.x += (Math.random() - 0.5) * dist * 0.035; to.y += (Math.random() - 0.5) * dist * 0.035; // farther is harder
    make = k > 0 && Math.abs(to.x - h.x) < 0.27 && to.y > h.y - 0.14 && to.y < h.y + 0.5;
    to.y = clamp(to.y, 0.2, H - 0.4);
  } else to = camera.position.clone().addScaledVector(dir, 5).setY(0.2);
  if (make) to = h.clone();
  shot = { t: 0, from, to, make, dur: 0.75 + dist * 0.05 };
  hoopBall.visible = true; sfx('whoosh'); formT = 1;
}

// ---------- chat: votes and viewers getting hired ----------
const votes = new Map(), hired = new Set();
let chatOff = null, chatState = '', chatChannel = (params.get('twitch') || localStorage.getItem('beatoffice_twitch') || '').replace(/[^A-Za-z0-9_]/g, '');
function onChat(user, text) {
  const cmd = text.toLowerCase().split(/\s+/)[0];
  if (cmd === '!hire' || cmd === '!job') { if (!hired.has(user) && hired.size < 200) { hired.add(user); act('queue', 0, { name: user }); toast(user + ' got in the hiring line'); } }
  else if (['!sign', '!w', '!yes', '!hit'].includes(cmd)) votes.set(user, 1);
  else if (['!fire', '!l', '!no', '!trash'].includes(cmd)) votes.set(user, -1);
}
function connectChat(name) {
  name = String(name || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 25);
  if (chatOff) { chatOff(); chatOff = null; }
  chatChannel = name; localStorage.setItem('beatoffice_twitch', name); chatState = '';
  if (name) chatOff = connectTwitch(name, onChat, (st) => { chatState = st; });
}
$('tw-input').value = chatChannel;
$('tw-btn').addEventListener('click', () => { connectChat($('tw-input').value); toast(chatChannel ? 'Connecting to ' + chatChannel + ' chat' : 'Chat off'); });
if (chatChannel) connectChat(chatChannel);
function voteLine() { let a = 0, b = 0; for (const v of votes.values()) v > 0 ? a++ : b++; return { a, b }; }

// ---------- clip recorder ----------
let clipStream = null, clipCur = null, clipPrev = null, clipTimer = null;
function clipSegment() {
  const parts = [], r = new MediaRecorder(clipStream, { videoBitsPerSecond: 5e6 });
  const seg = { r, start: performance.now(), blob: null, save: '' };
  r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  r.onstop = () => { seg.blob = new Blob(parts, { type: r.mimeType }); if (seg.save) download(seg.blob, seg.save); };
  r.start();
  return seg;
}
function clipToggle() {
  if (clipTimer) { clearInterval(clipTimer); clipTimer = null; try { clipCur.r.stop(); } catch (e) { /* stopped */ } clipCur = clipPrev = null; toast('Clip recorder off'); return; }
  if (!window.MediaRecorder || !canvas.captureStream) { toast('This browser cannot record clips', true); return; }
  clipStream = canvas.captureStream(30);
  try { for (const tr of audioStream().getAudioTracks()) clipStream.addTrack(tr); } catch (e) { /* video only */ }
  clipCur = clipSegment();
  clipTimer = setInterval(() => { clipPrev = clipCur; clipPrev.r.stop(); clipCur = clipSegment(); }, 30000);
  toast('Clip recorder on. Press C to save the last moments');
}
function clipSave() {
  if (!clipTimer) { toast('Press [ to turn the clip recorder on first'); return; }
  const stamp = new Date().toTimeString().slice(0, 8).replace(/:/g, '');
  const seg = clipCur; seg.save = `clip_${stamp}.webm`; seg.r.stop(); clipCur = clipSegment();
  if (performance.now() - seg.start < 12000 && clipPrev && clipPrev.blob) download(clipPrev.blob, `clip_${stamp}_before.webm`);
  toast('Clip saved to Downloads');
}

// ---------- hitting people ----------
function headPos(d) { const q = dpos(d); return new THREE.Vector3(q.x, d.away ? 1.75 : 1.5, q.z); }
function startLeaving(d) {
  if (!d.actor) return;
  const away = d.away;
  if (away) { d.away = false; d.g.remove(d.actor.chair); if (d.exit) d.exit.away = true; } else seatNow(d);
  const a = d.actor, ex = d.exit || { mode: 'launch' };
  d.exit = null; d.actor = null;
  const L = { a, t: 0, mode: ex.mode };
  if (ex.mode === 'ko') {
    const v = ex.dir.clone().applyAxisAngle(UP, -((ex.away ? 0 : d.seat.rot) + a.g.rotation.y));
    L.v = new THREE.Vector3(v.x * 5.2, 4.4, v.z * 5.2);
    L.spin = new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 14);
    L.chairSpin = 9;
    setFace(a, 'ow');
  }
  d.leaving.push(L);
}
function knockOut(d) {
  const p = state.seats[d.i];
  if (!p || p.empty || !d.actor) return;
  const q = dpos(d);
  const dir = new THREE.Vector3(q.x - me.x, 0, q.z - me.z).normalize();
  d.exit = { mode: 'ko', dir };
  pop(headPos(d), WEAPONS[weapon].word, weapon === 'blaster' ? '#ff8fd0' : '#ffd166');
  me.shake = 0.35;
  startLeaving(d);
  toast(p.name + ' got crashed out', true);
  act('fire', p.id, { how: 'weapon' });
}
function attack() {
  if (me.swing >= 0) return;
  if (weapon === 'blaster') {
    sfx('zap'); me.recoil = 1; me.swing = 0.6; me.swingHit = true;
    const from = camera.position.clone().add(new THREE.Vector3(0.18, -0.12, -0.5).applyEuler(camera.rotation));
    const dirF = camera.getWorldDirection(new THREE.Vector3());
    const d = aimTarget;
    const to = d ? headPos(d).setY(1.35) : from.clone().addScaledVector(dirF, 30);
    const m = new THREE.Mesh(shotGeo, shotMat); m.position.copy(from); scene.add(m);
    shots.push({ m, from, to, t: 0, dur: Math.max(0.06, from.distanceTo(to) / 42), d });
    return;
  }
  me.swing = 0; me.swingHit = false;
  sfx('whoosh');
}
function swingLands() {
  if (!target) return;
  const d = target, p = state.seats[d.i];
  if (!p || p.empty || !d.actor) return;
  roomFx(weapon, d.i);
  if (weapon === 'fists') { sfx('slap'); d.slapT = 0.0001; pop(headPos(d), 'SLAP!', '#fff3c4'); me.shake = 0.12; act('slap', p.id); }
  else if (weapon === 'chicken') { sfx('squeak'); d.slapT = 0.0001; pop(headPos(d), 'SQUEAK!', '#f7d038'); me.shake = 0.1; act('slap', p.id, { how: 'chicken' }); }
  else { sfx(weapon === 'pan' ? 'clang' : 'bonk'); knockOut(d); }
}
function fire(p) {
  sfx('fired'); toast(p.name + ' is fired', true);
  act('fire', p.id);
}

// ---------- input ----------
canvas.addEventListener('mousedown', (e) => {
  if (mode !== 'play' || TOUCH) return;
  if (!locked) { setMode('play'); return; }
  if (e.button === 0) { if (ballHeld) shoot(); else attack(); }
});
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' && e.target.id !== 'talk-input') { if (e.key === 'Enter' && e.target.id === 'tw-input') $('tw-btn').click(); if (e.key !== 'Escape' && e.key !== 'Tab') return; }
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (mode === 'pent') { if (e.target.tagName !== 'INPUT' || k === 'Enter' || k === 'Escape') { e.preventDefault(); pent.key(k); } return; }
  if (kitsOpen) { if (k === 'Escape' || k === 'u') { e.preventDefault(); showKits(false); if (mode === 'play') setMode('play'); } return; }
  if (k === 'u' && (mode === 'play' || mode === 'board') && e.target.tagName !== 'INPUT') { e.preventDefault(); showKits(true); return; }
  if (mode === 'talk') {
    if (k === 'Enter') { e.preventDefault(); sendTalk($('talk-input').value); }
    else if (k === 'Escape') { e.preventDefault(); if (talkBack === 'viewer' && state.seats[viewSeat]) setMode('viewer'); else { viewSeat = -1; viewPlayer.stop(); setMode('play'); } }
    return;
  }
  if (k === 'Tab') {
    e.preventDefault();
    if (mode === 'board') { viewPlayer.stop(); viewVault = null; setMode('play'); }
    else if (mode === 'play') { deskPlayer.stop(); setMode('board'); renderBoard(); }
    return;
  }
  if (mode === 'arcade') {
    e.preventDefault();
    if (k === 'Escape' || k === 'e') { pong.stop(); setMode('play'); }
    else if (k === 'w' || k === 'ArrowUp') { pongIn.up = true; pongIn.mouseY = null; }
    else if (k === 's' || k === 'ArrowDown') { pongIn.down = true; pongIn.mouseY = null; }
    else if ((k === ' ' || k === 'Enter') && pong.state.over) pong.start();
    return;
  }
  if (mode === 'shop') {
    e.preventDefault();
    if (k === 'Escape' || k === 'e') setMode('play');
    else if (k === '8') { if (!run) { startRun(); setMode('play'); } }
    else if (k === '9') showRecap();
    else { const it = state.shop[Number(k) - 1]; if (it) { if (it.once && state.upgrades[it.key]) toast('Already owned'); else if (state.money < it.cost) toast('Not enough money. Sign more beats', true); else { sfx('cash'); act('buy', 0, { item: it.key }).then(renderShop); } } }
    return;
  }
  if (mode === 'call') {
    e.preventDefault();
    const d = desks[Number(k) - 1];
    if (d && d.actor && !d.walk && !state.seats[d.i].empty) { summon(d); sfx('ready'); toast(state.seats[d.i].name + ', get in my office. Press R on them to send them back'); setMode('play'); }
    else if (k === 'Escape' || k === 'e') setMode('play');
    return;
  }
  if (mode === 'scene') { if (k === 'Enter' || k === 'Escape') endScene(); return; }
  if (mode === 'card') { if (k === 'Escape' || k === 'e' || k === 'Enter') setMode('play'); return; }
  if (mode === 'board') { if (k === 'Escape' || k === 'e') { viewPlayer.stop(); viewVault = null; setMode('play'); } return; }
  if (mode === 'start') { if (k === 'Enter') { audio(); setMode('play'); } return; }
  if (k === 'v') { if (!e.repeat) startVoice(); e.preventDefault(); return; }
  if (mode === 'viewer') {
    e.preventDefault();
    const p = state.seats[viewSeat]; if (!p || p.empty) return closeViewer();
    const b = p.beat;
    if (confirmFire) {
      if (k === 'y') { confirmFire = null; viewPlayer.stop(); viewSeat = -1; setMode('play'); fire(p); }
      else { confirmFire = null; renderViewer(); }
      return;
    }
    if (k === 'e' || k === 'Escape') closeViewer();
    else if (k === ' ' && b) deckToggle();
    else if (k === 'ArrowLeft' && b) deckSeek(deckNow() - 10);
    else if (k === 'ArrowRight' && b) deckSeek(deckNow() + 10);
    else if (k === 'a' && p.status === 'reported') { sfx('approve'); toast('Signed: ' + b.title); closeViewer(); act('approve', p.id); }
    else if (k === 'a') toast('Not finished yet');
    else if (k === 'r' && b) { sfx('reject'); toast(p.sub ? 'Sent home' : 'Sent back', true); closeViewer(); act('reject', p.id); }
    else if (k === 'b' && p.sub) { if (b) { sfx('ready'); toast(p.name + ' gets one more chance'); closeViewer(); act('scrap', p.id); } }
    else if (k === 'b') { sfx('reject'); toast(p.name + ' is starting a new beat'); closeViewer(); act('scrap', p.id); }
    else if (k === 'l' && (ytOf(b) || emOf(b))) toast('A link plays on this screen only');
    else if (k === 'l' && b) { viewSeat = -1; setMode('play'); viewPlayer.play(b, { layers: 4, volume: 1 }); showcaseUntil = performance.now() + 13000; toast('Playing it for the whole floor'); act('showcase', p.id); }
    else if (k === 't' && b) saveSong(b);
    else if (k === 'f') openTalk(p, 'viewer');
    else if (k === 'x') { confirmFire = { id: p.id }; renderViewer(); }
    else if ((k === 'g' || k === 'w' || k === 't') && b && b.clip) toast('That is a viewer file. There is nothing to export');
    else if (k === 'g' && b) saveMidi(b);
    else if (k === 'w' && b) saveWav(b);
    return;
  }
  // on the floor
  keys[k] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(k)) e.preventDefault();
  if (e.repeat) return;
  const p = target && state.seats[target.i];
  if (confirmFire) {
    const cp = state.seats.find((s) => !s.empty && s.id === confirmFire.id);
    if (k === 'y' && cp) fire(cp);
    confirmFire = null;
    return;
  }
  if (k === 'm') { deskMuted = !deskMuted; if (deskMuted) deskPlayer.stop(); toast(deskMuted ? 'Desk speakers muted' : 'Desk speakers on'); }
  if (k === 'n') { voicesMuted = !voicesMuted; if (voicesMuted && window.speechSynthesis) speechSynthesis.cancel(); toast(voicesMuted ? 'Producer voices off' : 'Producer voices on'); }
  if (k === 'h') { cycleSkin(); toast('Skin tone changed'); }
  if (k === 'p') { setQuality(getQuality() === 'high' ? 'fast' : 'high', true); toast(getQuality() === 'high' ? 'Graphics: high' : 'Graphics: fast'); }
  if (k === ' ') attack();
  if (k === '5') { if (state.upgrades.horn) { sfx('horn'); me.shake = 0.25; act('horn', 0); } else toast('Buy the air horn on the laptop in your office'); }
  if (k === 'k' && state.director && state.director.cost) { if (state.money < state.director.cost) toast('Not enough money', true); else { sfx('cash'); act('counter', 0); } }
  if (k === '[') clipToggle();
  if (k === 'c') clipSave();
  if (k === '0') equip('fists');
  for (const w in WEAPONS) if (w !== 'fists' && WEAPONS[w].key === k) equip(w);
  if (k === 'e' && zynTarget) { useSpot(zynTarget); return; }
  if (k === 'e' && rackTarget && !(p && !p.empty)) { owned.add(rackTarget.key); equip(rackTarget.key); sfx('pickup'); toast(WEAPONS[rackTarget.key].name + ' equipped'); return; }
  if (!p || p.empty) return;
  if (k === 'e') openViewer(target.i);
  else if (k === 'b' && p.sub) { if (p.beat) { sfx('ready'); toast(p.name + ' gets one more chance'); act('scrap', p.id); } else toast(p.name + ' is already picking another one'); }
  else if (k === 'b') { sfx('reject'); toast(p.name + ' is starting a new beat'); act('scrap', p.id); }
  else if (k === 'f') openTalk(p, 'play');
  else if (k === 'x') confirmFire = { id: p.id, until: performance.now() + 5000 };
  else if (k === 'r' && target.away) { dismiss(target); sfx('ready'); toast(p.name + ' is heading back to work'); }
});
addEventListener('keyup', (e) => {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  keys[k] = false;
  if (k === 'w' || k === 'ArrowUp') pongIn.up = false;
  if (k === 's' || k === 'ArrowDown') pongIn.down = false;
  if (k === 'v') stopVoice();
});
addEventListener('blur', () => { for (const k in keys) keys[k] = false; stopVoice(); });

// ---------- state sync ----------
function onState() {
  if (!state) return;
  const now = performance.now();
  state.seats.forEach((p, i) => {
    const d = desks[i];
    drawSign(d, p);
    const id = p.empty ? null : p.id;
    if (d.id !== id) {
      if (d.actor) { if (firstState) d.g.remove(d.actor.g); else startLeaving(d); d.actor = null; }
      if (id != null) { d.actor = makeActor(p.look, charOpts(p.char) || {}); d.g.add(d.actor.g); d.dropT = 1; d.turn = 0; if (!firstState) { startWalk(d, hirePath(d)); d.actor.g.rotation.set(0, -Math.PI / 2, 0); setFace(d.actor, 'happy'); } }
      d.id = id;
    }
    const col = p.empty ? STATUS_COLOR.empty : STATUS_COLOR[p.status] || 0x6ff0b4;
    d.lamp.material.color.setHex(col).multiplyScalar(2.6);
    d.bar.material.color.setHex(col).multiplyScalar(2.4);
    if (!p.empty && p.line && p.lineAt !== d.lineAt) {
      d.lineAt = p.lineAt;
      if (!firstState) { d.bubble.redraw((g, w, h) => drawBubble(g, w, h, p.line)); d.bubbleUntil = now + 4500 + p.line.length * 45; }
    }
  });
  for (const ev of state.events) {
    if (ev.id <= lastEvent) continue;
    lastEvent = ev.id;
    if (firstState) continue;
    const d = desks[ev.seat];
    const dist = Math.hypot(d.seat.x - me.x, d.seat.z - me.z), near = dist < 9;
    const who = state.seats[ev.seat].empty ? { look: ev.pid * 7717 } : state.seats[ev.seat];
    if (ev.type === 'hired') { sfx('hired'); toast(ev.name + ' just got hired'); }
    else if (ev.type === 'quit') { sfx('fired'); toast(ev.name + ' rage quit', true); subtitle(ev.name, ev.text); sayAloud({ look: ev.pid * 7717 }, ev.text, true); }
    else if (ev.type === 'fired') { subtitle(ev.name, ev.text); sayAloud({ look: ev.pid * 7717 }, ev.text, true); }
    else if (ev.type === 'reply') { subtitle(ev.name, ev.text, 3500 + ev.text.length * 50); sayAloud(who, ev.text, true); }
    else if (ev.type === 'ready') { if (near) sfx('ready'); if (dist < 5 && mode === 'play') { subtitle(ev.name, ev.text); sayAloud(who, ev.text, false); } }
    else if (ev.type === 'slap' && near) { subtitle(ev.name, ev.text); sayAloud(who, ev.text, true); }
    else if (ev.type === 'said' && near && mode === 'play') subtitle(ev.name, ev.text);
  }
  // the director: events with a countdown
  const dr = state.director, evEl = $('event');
  if (dr) {
    if (dr.id !== lastDirector) { lastDirector = dr.id; if (!firstState) sfx(dr.type === 'alarm' ? 'alarm' : 'ready'); }
    evEl.className = 'show' + (dr.type === 'request' ? ' good' : '');
    evEl.innerHTML = '';
    evEl.append(dr.text);
    if (dr.cost) { evEl.append(Object.assign(document.createElement('kbd'), { textContent: 'K' }), ' Pay ' + cash(dr.cost)); }
    evEl.append(Object.assign(document.createElement('em'), { textContent: Math.max(0, Math.ceil((dr.until - state.now) / 1000)) + 's' }));
  } else evEl.className = '';
  $('alarm').className = dr && dr.type === 'alarm' ? 'show' : '';
  if (state.news && state.news.id !== lastNews) { lastNews = state.news.id; if (!firstState) { toast(state.news.text, state.news.bad); if (/pay|bonus|bought/i.test(state.news.text)) sfx('cash'); } }
  // album run
  if (run) {
    const left = run.start + run.dur - Date.now(), n = runTracks().length;
    if (n >= run.goal || left <= 0) endRun();
    else $('run-chip').textContent = `Album run  ${n} of ${run.goal}  ${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`;
  }
  if (!run) $('run-chip').textContent = '';
  roomUpdates();
  $('goal-chip').textContent = `Goal ${state.goal.no}: ${state.goal.got} of ${state.goal.target} signed`;
  if (state.scene && state.scene.id !== lastScene) { lastScene = state.scene.id; if (!firstState) startScene(state.scene.level); }
  $('chat-chip').textContent = chatChannel ? (chatState === 'live' ? `Chat live: ${chatChannel}` + (state.queue.length ? `, ${state.queue.length} in the hiring line` : '') : 'Chat connecting') : '';
  firstState = false;
  const s = state.stats;
  document.body.classList.toggle('fanmode', !!state.fan);
  if (state.fan) $('stats').innerHTML = `<span><b>${s.shipped}</b>signed</span><span><b>${s.fired}</b>fired</span><span><b>${s.rejected}</b>sent home</span><span><b>${state.subs || 0}</b>in line</span><span><b>${s.slaps}</b>slaps</span>`;
  else $('stats').innerHTML = `<span class="cash"><b>${cash(state.money)}</b></span><span><b>${s.shipped}</b>signed</span><span><b>${s.rejected}</b>sent back</span><span><b>${s.fired}</b>fired</span><span><b>${s.crashouts || 0}</b>crash outs</span><span><b>${s.quits}</b>quit</span><span><b>${s.slaps}</b>slaps</span>`;
  const chip = $('brain-chip');
  chip.textContent = state.fan ? 'Live session' : state.ai ? 'AI producers live' : 'Backup generator'; chip.className = state.fan || state.ai ? 'live' : 'backup';
  const waiting = state.seats.filter((p) => p.status === 'reported').length;
  $('waiting').textContent = waiting ? waiting + (state.fan ? (waiting === 1 ? ' submission is' : ' submissions are') : (waiting === 1 ? ' beat is' : ' beats are')) + ' waiting for you' : '';
  $('start-fine').textContent = state.ai
    ? 'The producers are real AI. They write every note and they answer back when you talk to them.'
    : 'Running on the built in beat generator. Start it with Claude Code installed to get real AI producers who answer back.';
  syncVault(); drawIncident();
  if (mode === 'viewer') renderViewer();
  if (mode === 'board') renderBoard();
}
setInterval(async () => { await pull(); onState(); }, 600);

// ---------- main loop ----------
const fwd = new THREE.Vector3(), toHead = new THREE.Vector3();
let last = performance.now(), monitorTick = 0;
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000); last = nowMs;
  const t = nowMs / 1000;
  const armed = weapon !== 'fists';

  // zyn buzz: three or more and the room spins
  if (dizzy > 0) { dizzy -= dt; if (dizzy <= 0) { dizzy = 0; zyns = 0; canvas.style.filter = ''; camera.fov = 74; camera.updateProjectionMatrix(); toast('Head is clear again'); } }
  else if (zyns && nowMs - zynAt > 90000) zyns = 0;
  const dz = dizzy > 0 ? Math.min(1, (dizzyFor - dizzy) / 1.5, dizzy / 3) : 0;
  if (dz > 0) {
    if (mode === 'play') me.yaw += dt * 1.1 * dz;
    camera.fov = 74 + Math.sin(t * 1.3) * 12 * dz; camera.updateProjectionMatrix();
    canvas.style.filter = `blur(${(dz * 1.6).toFixed(2)}px) saturate(${(1 + dz * 0.8).toFixed(2)}) hue-rotate(${Math.round(Math.sin(t * 0.8) * 25 * dz)}deg)`;
  }
  // energy drink rush: faster feet, a hop in your step, the picture pumps
  if (hyper > 0) { hyper -= dt; if (hyper <= 0) { hyper = 0; volts = 0; toast('The rush wore off'); } }
  else if (volts && nowMs - voltAt > 90000) volts = 0;
  const hz = hyper > 0 ? Math.min(1, (hyperFor - hyper) / 1, hyper / 2.5) : 0;
  if (!dz && (hz || camera.fov !== 74)) { camera.fov = hz ? 74 + hz * (8 + Math.sin(t * 11) * 1.6) : 74; camera.updateProjectionMatrix(); canvas.style.filter = hz ? `saturate(${(1 + hz * 0.5).toFixed(2)}) contrast(${(1 + hz * 0.08).toFixed(2)})` : ''; }
  pent.update(dt, t, me);
  // move
  let moving = false;
  if (mode === 'play' && !pent.riding) {
    if (keys.ArrowLeft) me.yaw += dt * 2.2;
    if (keys.ArrowRight) me.yaw -= dt * 2.2;
    const f = stick.f || (keys.w || keys.ArrowUp ? 1 : 0) - (keys.s || keys.ArrowDown ? 1 : 0);
    const st = stick.st || (keys.d ? 1 : 0) - (keys.a ? 1 : 0);
    if ((f || st) && sitting) standUp();
    if ((f || st) && pent.pose) pent.stand();
    if (f || st) {
      const sp = (keys.Shift ? 6.8 : 3.8) * (1 + Math.min(zyns, 2) * 0.1) * (1 + hz * 0.7) * dt / Math.hypot(f, st);
      const stagger = me.yaw + Math.sin(t * 2.1) * 0.7 * dz; // too many zyns and your feet stop listening
      const sin = Math.sin(stagger), cos = Math.cos(stagger);
      me.x += (-sin * f + cos * st) * sp; me.z += (-cos * f - sin * st) * sp;
      collide();
      moving = true; me.bob += dt * (keys.Shift ? 13 : 9) * (1 + hz * 0.6);
      me.walked += sp; if (me.walked > 1.5) { me.walked = 0; sfx('step'); }
    }
  }
  me.shake = Math.max(0, me.shake - dt * 1.6);
  me.recoil = Math.max(0, me.recoil - dt * 6);
  const sh = me.shake * me.shake;
  eyeY = lerp(eyeY, pent.pose ? pent.pose.eye : sitting ? 1.02 : 1.68, 1 - Math.exp(-dt * 7));
  camera.position.set(me.x + (Math.random() - 0.5) * sh * 0.5, eyeY + (moving ? Math.sin(me.bob) * 0.028 : 0) + hz * Math.abs(Math.sin(t * 7.5)) * (pent.pose ? 0.012 : moving ? 0.1 : 0.03) + (Math.random() - 0.5) * sh * 0.5, me.z);
  camera.rotation.set(me.pitch + me.recoil * 0.03 + Math.sin(t * 1.9) * 0.12 * dz, me.yaw + Math.sin(t * 0.7) * 0.25 * dz, (Math.random() - 0.5) * sh * 0.3 + Math.sin(t * 1.4) * 0.38 * dz);

  // hands
  const sway = moving ? Math.sin(me.bob) * 0.014 : Math.sin(t * 1.6) * 0.004;
  const breathe = Math.sin(t * 1.5) * 0.006;
  handL.position.set(-0.27, -0.25 + sway + breathe, -0.46); handL.rotation.set(0.55 + breathe * 2, 0.42, 0.32);
  curlHand(handL, 0.34 + Math.sin(t * 1.1) * 0.05);
  if (!armed) {
    handR.position.set(0.27, -0.25 - sway + breathe, -0.46); handR.rotation.set(0.55 + breathe * 2, -0.42, -0.32);
    curlHand(handR, me.swing >= 0 ? 0 : 0.34 + Math.sin(t * 1.1 + 1.3) * 0.05);
  }
  else if (weapon === 'blaster') { handR.position.set(0.23, -0.25 - sway * 0.5, -0.5 + me.recoil * 0.07); handR.rotation.set(0.16 + me.recoil * 0.4, -0.05, 0); }
  else { handR.position.set(0.3, -0.24 - sway, -0.48); handR.rotation.set(0.25, -0.25, -0.15); }
  if (eat) {
    eat.t += dt / eat.dur;
    const u = clamp(eat.t, 0, 0.9999) * eat.bites, c = u % 1;
    let lift = sstep(0, 0.36, c) * (1 - sstep(0.66, 1, c)); // up, hold at the mouth, back down
    if (eat.t > 0 && c > 0.42 && Math.floor(u) >= eat.done) { bite(); eat.done = Math.floor(u) + 1; }
    _p0.copy(handL.position); _q0.copy(handL.quaternion);
    if (sips(eat.kind)) {
      // wrap the cup, thumb up, then tip it back toward the mouth. It stays half raised between sips
      if (eat.t > 0 && u > 0.3 && u < eat.bites - 0.35) lift = Math.max(lift, 0.3);
      const k = sstep(-0.3, -0.12, eat.t) * (1 - sstep(0.93, 1, eat.t));
      _p1.lerpVectors(CUP_HOLD, CUP_MOUTH, lift); _q1.slerpQuaternions(Q_CUP_HOLD, Q_CUP_MOUTH, lift);
      handL.position.lerpVectors(_p0, _p1, k); handL.quaternion.slerpQuaternions(_q0, _q1, k);
      curlHand(handL, lerp(0.34, 0.5, k));
    } else {
      // pinch it and bring it straight up, palm toward the face, forearm coming from below
      handL.position.lerpVectors(_p0, MOUTH, lift); handL.quaternion.slerpQuaternions(_q0, Q_MOUTH, lift);
      if (eat.kind === 'zyn') handL.position.y += Math.sin(clamp((c - 0.36) / 0.3, 0, 1) * Math.PI) * 0.012; // the tuck
      curlHand(handL, lerp(0.42, 0.3, lift));
    }
    if (bag.visible) { handR.position.set(0.22, -0.2, -0.42); handR.rotation.set(1.2, -0.3, -0.1); curlHand(handR, 0.75); }
    if (eat.t >= 1) { pouch.visible = puff.visible = bag.visible = cup.visible = can.visible = false; eat = null; }
  }
  for (const cr of crumbs) {
    if (cr.t >= 1) continue;
    cr.t += dt / 0.8; cr.v.y -= 3.2 * dt; cr.m.position.addScaledVector(cr.v, dt); cr.m.rotation.x += dt * 9; cr.m.rotation.z += dt * 7;
    if (cr.t >= 1) cr.m.visible = false;
  }
  if (cine) sceneStep(dt, t);
  if (ballHeld) { hoopBall.visible = true; hoopBall.position.copy(camera.position).add(ballHand.clone().applyEuler(camera.rotation)); }
  if (shot) {
    shot.t += dt / shot.dur;
    const u = Math.min(1, shot.t);
    hoopBall.position.lerpVectors(shot.from, shot.to, u); hoopBall.position.y += Math.sin(u * Math.PI) * (1.2 + shot.dur * 0.6); hoopBall.position.y = Math.min(hoopBall.position.y, H - 0.2); hoopBall.rotation.x -= dt * 9;
    if (u >= 1) {
      if (shot.make) { hoopStreak++; sfx('score'); toast(hoopStreak > 1 ? 'Swish. ' + hoopStreak + ' in a row' : 'Swish'); } else { hoopStreak = 0; sfx('thud'); toast('Brick', true); }
      hoopBall.visible = false; shot = null;
    }
  }
  if (mode === 'arcade') { pong.step(dt, pongIn); pong.draw(t); world.pongTex.needsUpdate = true; }
  else if (Math.hypot(world.arcade.x - me.x, world.arcade.z - me.z) < 12 && Math.floor(t * 12) !== Math.floor((t - dt) * 12)) { pong.draw(t); world.pongTex.needsUpdate = true; }
  if (jukePlayer.playing) jukePlayer.setVolume(clamp(1.15 - Math.hypot(world.juke.x - me.x, world.juke.z - me.z) / 16, 0.12, 0.9) * duck);
  if (me.swing >= 0) {
    me.swing += dt / (armed ? 0.42 : 0.34);
    const p = Math.min(1, me.swing), sw = Math.sin(p * Math.PI);
    if (!armed) {
      handR.position.set(lerp(0.36, -0.2, p), -0.27 + sw * 0.2, -0.5 - sw * 0.28);
      handR.rotation.set(0.75 - sw * 0.4, -0.3 + sw * 0.5, -0.2 + sw * 1.5 - p * 0.3);
    } else if (weapon !== 'blaster') {
      // wind up, then chop down and across
      const wind = clamp(p / 0.28, 0, 1), strike = clamp((p - 0.28) / 0.25, 0, 1), back = clamp((p - 0.6) / 0.4, 0, 1);
      const rx = 0.25 + wind * 0.85 - strike * 2.3 + back * 1.45;
      handR.position.set(0.3 - strike * 0.3 + back * 0.3, -0.24 + wind * 0.14 - strike * 0.12 - back * 0.02, -0.48 - strike * 0.22 + back * 0.22);
      handR.rotation.set(rx, -0.25 + strike * 0.5 - back * 0.5, -0.15 + strike * 0.5 - back * 0.5);
    }
    if (p > 0.42 && !me.swingHit) { me.swingHit = true; swingLands(); }
    if (me.swing >= 1) me.swing = -1;
  }
  // basketball: both hands on the ball, kept low so the rim stays in view
  if (held) held.visible = !(ballHeld || formT > 0);
  if (ballHeld || formT > 0) {
    if (formT > 0 && !window.__freeze) formT = Math.max(0, formT - dt / 0.55);
    // shooting hand behind and under the ball, guide hand on its side, thumbs toward each other.
    // On release the shooting hand pushes up and snaps over; the guide hand just falls away.
    const rel = ballHeld ? 0 : 1 - formT, push = sstep(0, 0.45, rel), away = sstep(0.55, 1, rel);
    _p0.copy(handR.position); _q0.copy(handR.quaternion);
    _p1.lerpVectors(BALL_R, BALL_R_UP, push); _q1.slerpQuaternions(Q_BALL_R, Q_BALL_R_SNAP, sstep(0.15, 0.6, rel));
    handR.position.lerpVectors(_p1, _p0, away); handR.quaternion.slerpQuaternions(_q1, _q0, away); curlHand(handR, 0.16 + push * 0.2);
    _p0.copy(handL.position); _q0.copy(handL.quaternion);
    const awayL = sstep(0.2, 0.9, rel);
    handL.position.lerpVectors(BALL_L, _p0, awayL); handL.quaternion.slerpQuaternions(Q_BALL_L, _q0, awayL); curlHand(handL, 0.16);
  }

  // what am I looking at
  camera.getWorldDirection(fwd);
  target = null; aimTarget = null; rackTarget = null; zynTarget = false;
  let best = 0.8, bestAim = 0.975;
  if (mode === 'play' && state) {
    for (const d of desks) {
      if (!d.actor || d.walk) continue;
      const q = dpos(d);
      toHead.set(q.x - me.x, (d.away ? 1.4 : 1.15) - 1.68, q.z - me.z);
      const dist = toHead.length();
      const dot = toHead.normalize().dot(fwd);
      if (dist <= 3.3 && dot > best) { best = dot; target = d; }
      if (weapon === 'blaster' && dist <= 22 && dot > bestAim) { bestAim = dot; aimTarget = d; }
    }
    let bestSpot = 0.86;
    for (const sp of SPOTS) {
      if (sitting && sp.key === 'couch') continue;
      if (sp.key === 'pent' && (pent.riding || (pent.pose && sp.id === 'couch'))) continue;
      toHead.set(sp.pos.x - me.x, sp.pos.y - eyeY, sp.pos.z - me.z);
      if (toHead.length() > 2.8) continue;
      const dot = toHead.normalize().dot(fwd);
      if (dot > bestSpot) { bestSpot = dot; zynTarget = sp; }
    }
    let bestRack = 0.93;
    for (const it of rack) {
      toHead.set(it.pos.x - me.x, it.pos.y - 1.68, it.pos.z - me.z);
      if (toHead.length() > 3) continue;
      const dot = toHead.normalize().dot(fwd);
      if (dot > bestRack) { bestRack = dot; rackTarget = it; }
    }
  }
  $('crosshair').classList.toggle('hot', !!aimTarget || (armed && !!target));
  if (confirmFire && confirmFire.until && nowMs > confirmFire.until) confirmFire = null;
  const pr = $('prompt');
  const tp = target && state.seats[target.i];
  if (mode === 'play' && confirmFire && confirmFire.until) {
    const cp = state.seats.find((s) => !s.empty && s.id === confirmFire.id);
    pr.className = 'show danger'; pr.dataset.key = '';
    pr.innerHTML = `<div class="who">Fire ${cp ? cp.name : 'them'}?</div><div class="acts"><span><kbd>Y</kbd>Yes, you are done here</span><span><kbd>N</kbd>Never mind</span></div>`;
  } else if (tp && !tp.empty) {
    const key = tp.id + tp.status + tp.stageName + weapon + (target.away ? 'a' : '');
    if (pr.dataset.key !== key || !pr.classList.contains('show')) {
      pr.dataset.key = key; pr.className = 'show' + (WEAPONS[weapon].lethal ? ' danger' : '');
      pr.innerHTML = `<div class="who"></div><div class="acts"><span><kbd>E</kbd>${tp.sub ? 'Review' : 'Inspect'}</span><span><kbd>Hold V</kbd>Talk</span><span><kbd>B</kbd>${tp.sub ? 'One more chance' : 'New beat'}</span><span><kbd>Click</kbd>${WEAPONS[weapon].verb}</span><span><kbd>X</kbd>Fire</span>${target.away ? '<span><kbd>R</kbd>Back to work</span>' : ''}</div>`;
      pr.firstChild.append(tp.name, Object.assign(document.createElement('i'), { textContent: '/' }), tp.tag, Object.assign(document.createElement('i'), { textContent: '\u00b7' }),
        Object.assign(document.createElement('em'), { textContent: tp.status === 'reported' ? (tp.sub ? 'Ready for review' : 'Beat ready for review') : tp.stageName, style: tp.status === 'reported' ? 'color:var(--gold)' : 'color:var(--mint)' }));
    }
  } else if (mode === 'play' && zynTarget) {
    const key = zynTarget.key + zyns;
    if (pr.dataset.key !== key || !pr.classList.contains('show')) {
      pr.dataset.key = key; pr.className = 'show';
      pr.innerHTML = `<div class="who">${zynTarget.name()}</div><div class="acts"><span><kbd>E</kbd>${zynTarget.verb}</span></div>`;
    }
  } else if (mode === 'play' && rackTarget) {
    const key = 'rack' + rackTarget.key;
    if (pr.dataset.key !== key || !pr.classList.contains('show')) {
      pr.dataset.key = key; pr.className = 'show';
      pr.innerHTML = `<div class="who">${WEAPONS[rackTarget.key].name}</div><div class="acts"><span><kbd>E</kbd>Take it</span></div>`;
    }
  } else { pr.className = ''; pr.dataset.key = ''; }

  // producers
  const showOn = nowMs < showcaseUntil;
  if (state && state.upgrades.disco) discoMats.forEach((m, i) => m.color.setHSL((t * 0.12 + i * 0.17) % 1, 1, 0.55).multiplyScalar(2.4));
  monitorTick += dt;
  const redraw = monitorTick > 0.14; if (redraw) monitorTick = 0;
  let nearest = null, nearD = 6.5;
  if (state) desks.forEach((d, i) => {
    const p = state.seats[i];
    if (redraw && (i + Math.floor(t * 7)) % 2 === 0) drawMonitor(d, p, t);
    d.sprite.visible = nowMs < d.bubbleUntil;
    d.mark.visible = !!p && p.status === 'reported';
    d.ring.rotation.z = t * 2;
    if (d.mark.visible) { d.mark.rotation.y = t * 2.4; d.mark.position.y = 2.95 + Math.sin(t * 3) * 0.06; }
    if (p && !p.empty && !d.actor && !d.leaving.length && d.id === p.id) { d.actor = makeActor(p.look, charOpts(p.char) || {}); d.g.add(d.actor.g); } // safety net
    if (d.walk && d.actor) walkStep(d, dt);
    else if (d.away && d.actor && p && !p.empty) standStep(d, p, t, dt, (armed && (target === d || aimTarget === d)) || (confirmFire && confirmFire.id === p.id));
    else if (d.actor && p && !p.empty) {
      const a = d.actor, bpm = p.beat ? p.beat.bpm : 96, ph = t * (bpm / 60) * Math.PI * 2;
      const ready = p.status === 'reported';
      const threatened = (armed && (target === d || aimTarget === d)) || (confirmFire && confirmFire.id === p.id);
      d.turn = lerp(d.turn, (target === d && mode === 'play') || viewSeat === d.i || showOn ? Math.PI : 0, 1 - Math.exp(-dt * 4));
      let spin = 0, tilt = 0;
      if (d.slapT > 0) { d.slapT += dt / 0.7; const q = Math.min(1, d.slapT); spin = (1 - Math.pow(1 - q, 3)) * Math.PI * 2; tilt = Math.sin(q * Math.PI) * 0.5; if (q >= 1) d.slapT = 0; }
      setFace(a, d.slapT > 0 ? 'ow' : threatened || p.morale < 25 ? 'scared' : ready ? 'happy' : 'idle');
      a.g.rotation.y = d.turn + spin;
      a.head.rotation.x = ready ? -0.1 : 0.12 + Math.sin(ph) * (p.rush ? 0.22 : 0.11);
      a.head.rotation.z = tilt + (ready ? Math.sin(t * 2) * 0.05 : 0);
      a.head.rotation.y = threatened && !ready ? Math.sin(t * 3) * 0.5 : 0; // nervous glances over the shoulder
      a.pivot.position.x = threatened ? Math.sin(t * 46) * 0.007 : 0;
      a.pivot.position.y = 0.62 + Math.abs(Math.sin(ph / 2)) * 0.012;
      const speed = p.rush ? 34 : 13;
      a.arms[0].rotation.x = ready ? 0 : Math.sin(t * speed) * 0.05; // stays in front, on the lap
      a.arms[1].rotation.x = ready ? 1.25 + Math.sin(t * 7) * 0.2 : Math.sin(t * speed + 2) * 0.05; // waves you over when ready
      // fingers and forearms do the typing, the torso leans in and breathes, and now and then they stretch
      const cyc = (t * 0.07 + d.i * 0.37) % 1, stretch = !ready && !threatened && !p.rush ? sstep(0.9, 0.93, cyc) * (1 - sstep(0.97, 1, cyc)) : 0;
      a.fores[0].rotation.x = ready ? 0 : Math.sin(t * speed * 1.7) * 0.09 * (1 - stretch) - stretch * 0.5;
      a.fores[1].rotation.x = ready ? 0.55 + Math.sin(t * 7 + 1) * 0.2 : Math.sin(t * speed * 1.7 + 2.4) * 0.09 * (1 - stretch) - stretch * 0.5;
      if (stretch) { a.arms[0].rotation.x = a.arms[1].rotation.x = -stretch * 0.5; a.head.rotation.x = -stretch * 0.3; }
      a.upper.rotation.set((ready ? -0.04 : 0.09) + Math.sin(t * 1.4 + d.i) * 0.012 - stretch * 0.22 + (threatened ? 0.05 : 0), Math.sin(ph / 2) * 0.03 * (1 - stretch), Math.sin(ph / 4) * 0.02);
      if (d.emote && !emotePose(a, d.emote.k, (d.emote.t += dt))) d.emote = null;
      if (d.dropT < 1) { d.dropT = Math.min(1, d.dropT + dt / 0.7); const q = d.dropT; a.g.position.y = (1 - q) * (1 - q) * 3.2 + Math.sin(q * Math.PI) * 0.12; a.g.scale.setScalar(0.6 + 0.4 * q); }
      else { a.g.position.y = 0; a.g.scale.setScalar(1); }
      if (p.beat && p.layers >= 1) { const dist = Math.hypot(d.seat.x - me.x, d.seat.z - me.z); if (dist < nearD) { nearD = dist; nearest = p; } }
    }
    for (let k = d.leaving.length - 1; k >= 0; k--) {
      const L = d.leaving[k]; L.t += dt;
      if (L.mode === 'ko') {
        const pv = L.a.pivot;
        L.v.y -= 13 * dt;
        pv.position.addScaledVector(L.v, dt);
        pv.rotation.x += L.spin.x * dt; pv.rotation.y += L.spin.y * dt; pv.rotation.z += L.spin.z * dt;
        if (pv.position.y < 0.22) { pv.position.y = 0.22; if (L.v.y < -1.5) sfx('thud'); L.v.y = Math.abs(L.v.y) * 0.32; L.v.x *= 0.55; L.v.z *= 0.55; L.spin.multiplyScalar(0.45); }
        L.chairSpin *= Math.exp(-dt * 1.6); L.a.chair.rotation.y += L.chairSpin * dt;
        if (L.t > 2.6) L.a.pivot.scale.setScalar(Math.max(0.001, 1 - (L.t - 2.6) / 0.3));
        if (L.t > 2.9) { L.a.g.removeFromParent(); d.leaving.splice(k, 1); }
      } else {
        L.a.g.position.y += dt * (2 + L.t * 26); L.a.g.rotation.y += dt * 16; L.a.g.rotation.z += dt * 5;
        if (L.t > 1.1) { L.a.g.removeFromParent(); d.leaving.splice(k, 1); }
      }
    }
  });

  // blaster shots and hit words
  for (let k = shots.length - 1; k >= 0; k--) {
    const s = shots[k]; s.t += dt / s.dur;
    s.m.position.lerpVectors(s.from, s.to, Math.min(1, s.t));
    if (s.t >= 1) { scene.remove(s.m); shots.splice(k, 1); if (s.d && s.d.actor && !s.d.walk) { sfx('bonk'); knockOut(s.d); } }
  }
  for (const p of pops) {
    if (p.t >= 1) { p.sp.visible = false; continue; }
    p.t += dt / 0.75;
    const q = Math.min(1, p.t), sc = 0.4 + Math.min(1, q * 5) * 1.0;
    p.sp.scale.set(sc * 1.5, sc * 0.75, 1); p.sp.position.y += dt * 0.5; p.sp.material.opacity = q < 0.7 ? 1 : 1 - (q - 0.7) / 0.3;
  }

  // you hear the nearest desk as you walk by
  if (showcaseUntil && nowMs > showcaseUntil) { showcaseUntil = 0; viewPlayer.stop(); }
  if (mode === 'play' && !deskMuted && nearest && !showOn && !nearest.beat.clip) { // a fan's file never plays by itself: you press play at the desk
    const key = nearest.beat.id + ':' + nearest.layers;
    const vol = Math.pow(1 - nearD / 6.5, 1.4) * 0.6 * duck;
    if (deskPlayer.key !== key) deskPlayer.play(nearest.beat, { layers: nearest.layers, volume: vol });
    else deskPlayer.setVolume(vol);
  } else if (deskPlayer.playing && (mode !== 'play' || deskMuted || !nearest || showOn || nearest.beat.clip)) deskPlayer.stop();

  if (mode === 'viewer' && state) {
    const p = state.seats[viewSeat];
    if (p && !p.empty && (ytOf(p.beat) || emOf(p.beat))) { /* the video itself is on screen */ }
    else if (p && !p.empty && p.beat && p.beat.clip) drawWave(rollCtx, 1100, 600, p.beat, deckLen(p.beat) ? deckNow() / deckLen(p.beat) : 0);
    else if (p && !p.empty) drawRoll(rollCtx, 1100, 600, p.beat, p.layers, viewPlayer.playing ? viewPlayer.position() : null);
    deckFrame();
  }
  realTick(dt, t, pent.here);
  render();
  requestAnimationFrame(frame);
}

window.__game = { setFan, openRoom, get room() { return room; }, sync: { push: () => { syncDirty = syncOn; return pushSave(); }, get on() { return syncOn; } }, pent, get volts() { return volts; }, get hyper() { return hyper; }, dbgEat(kind, t) { eat = null; pouch.visible = puff.visible = cup.visible = bag.visible = false; startEat(kind); eat.t = t; eat.dur = 1e9; eat.done = 99; }, dbgForm(v) { ballHeld = v === 0; formT = v === 0 ? 0 : 1 - v; hoopBall.visible = v === 0; }, dbgEnd() { eat = null; pouch.visible = puff.visible = cup.visible = bag.visible = false; ballHeld = false; formT = 0; hoopBall.visible = false; }, useSpot, SPOTS, get sitting() { return sitting; }, startScene, get cine() { return cine; }, get ballHeld() { return ballHeld; }, shoot, me, desks, rack, owned, equip, attack, get state() { return state; }, setMode, openViewer, act, get mode() { return mode; }, get target() { return target; }, get weapon() { return weapon; } };
equip('fists');
pull().then(() => { onState(); requestAnimationFrame(frame); });

// ---------- touch controls (phones and tablets) ----------
// Left thumb is a move stick, right thumb drags to look, and a few buttons stand in for the keys.
if (TOUCH) {
  document.body.classList.add('touch');
  if (!localStorage.getItem('beatoffice_gfx')) setQuality('fast');
  const press = (key) => window.dispatchEvent(new KeyboardEvent('keydown', { key }));
  const ui = document.createElement('div'); ui.id = 'touch';
  ui.innerHTML = '<div id="t-stick"><i></i></div>'
    + '<div id="t-top"><button data-k="mic">MIC</button><button data-k="wpn">WEAPON</button><button data-k="Tab">MENU</button></div>'
    + '<div id="t-pad"><button data-k="x" class="t-fire">FIRE</button><button data-k="f">TYPE</button><button data-k="e" class="t-use">USE</button><button data-k=" " class="t-hit">HIT</button></div>'
    + '<button id="t-close">CLOSE</button>';
  document.body.appendChild(ui);
  const fireBtn = ui.querySelector('.t-fire');
  if (!window.isSecureContext) ui.querySelector('[data-k=mic]').remove(); // browsers only give the mic to https pages
  setInterval(() => { // buttons only show when they do something
    const sure = !!confirmFire && mode === 'play'; fireBtn.classList.toggle('sure', sure); fireBtn.textContent = sure ? 'SURE?' : 'FIRE';
    const tp = target && state && state.seats[target.i], prod = !!(tp && !tp.empty), cl = document.body.classList;
    cl.toggle('t-prod', prod || sure); cl.toggle('t-usable', prod || !!zynTarget || !!rackTarget); cl.toggle('t-armed', owned.size > 0);
  }, 120);
  ui.addEventListener('touchstart', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    e.preventDefault(); audio();
    const k = b.dataset.k;
    if (b.id === 't-close') press(mode === 'board' ? 'Tab' : 'Escape');
    else if (k === 'mic') { startVoice(); b.classList.add('on'); }
    else if (k === 'wpn') { const list = ['fists', ...Object.keys(WEAPONS).filter((w) => w !== 'fists' && owned.has(w))]; equip(list[(list.indexOf(weapon) + 1) % list.length]); if (list.length < 2) toast('Grab a weapon off the wall first'); }
    else if (k === 'x' && confirmFire) press('y');
    else press(k);
  }, { passive: false });
  ui.addEventListener('touchend', (e) => { const b = e.target.closest('button'); if (b && b.dataset.k === 'mic') { stopVoice(); b.classList.remove('on'); } });
  // the move stick and look drag live on the 3D view itself
  const knob = $('t-stick'), dot = knob.firstChild;
  let moveId = null, lookId = null, mx = 0, my = 0, lx = 0, ly = 0;
  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault(); if (mode !== 'play') return;
    for (const t of e.changedTouches) {
      if (moveId === null && t.clientX < innerWidth * 0.45) { moveId = t.identifier; mx = t.clientX; my = t.clientY; knob.style.left = mx + 'px'; knob.style.top = my + 'px'; knob.classList.add('on'); dot.style.transform = ''; }
      else if (lookId === null) { lookId = t.identifier; lx = t.clientX; ly = t.clientY; }
    }
  }, { passive: false });
  canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === moveId) {
        let dx = t.clientX - mx, dy = t.clientY - my; const d = Math.hypot(dx, dy), R = 52;
        if (d > R) { dx *= R / d; dy *= R / d; }
        dot.style.transform = `translate(${dx}px, ${dy}px)`;
        stick.st = Math.abs(dx) > 9 ? dx / R : 0; stick.f = Math.abs(dy) > 9 ? -dy / R : 0;
        keys.Shift = d > R * 1.6; // push well past the ring to run
      } else if (t.identifier === lookId && mode === 'play') {
        me.yaw -= (t.clientX - lx) * 0.0052; me.pitch = clamp(me.pitch - (t.clientY - ly) * 0.0052, -1.25, 1.25);
        lx = t.clientX; ly = t.clientY;
      }
    }
  }, { passive: false });
  const lift = (e) => { for (const t of e.changedTouches) { if (t.identifier === moveId) { moveId = null; stick.f = stick.st = 0; keys.Shift = false; knob.classList.remove('on'); } if (t.identifier === lookId) lookId = null; } };
  canvas.addEventListener('touchend', lift); canvas.addEventListener('touchcancel', lift);
  // menus that listed number keys can be tapped instead
  for (const id of ['shop-list', 'call-list']) $(id).addEventListener('click', (e) => { const it = e.target.closest('.it'); const k = it && it.querySelector('kbd'); if (k) press(k.textContent); });
  $('pong').addEventListener('touchmove', (e) => { e.preventDefault(); const r = e.target.getBoundingClientRect(); pongIn.mouseY = (e.touches[0].clientY - r.top) / r.height; }, { passive: false });
  $('pong').addEventListener('touchstart', () => { if (pong.state.over) press(' '); });
  $('cine').addEventListener('touchstart', () => { if (mode === 'scene') press('Enter'); });
  $('event').addEventListener('touchstart', (e) => { e.preventDefault(); press('k'); }, { passive: false }); // tap a paid request to pay it
  document.addEventListener('gesturestart', (e) => e.preventDefault());
}
