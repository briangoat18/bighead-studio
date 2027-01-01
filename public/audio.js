// Sound engine. Every drum and synth is made from scratch with Web Audio,
// so there are no sample files to ship. The same code renders live playback
// and WAV exports.

import { DRUMS, midiToFreq } from './shared/beat.js';

let ctx = null;
let master = null;
const noiseCache = new WeakMap();
const reverbCache = new WeakMap();

export function audio() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = buildMaster(ctx, ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function noise(c) {
  let b = noiseCache.get(c);
  if (!b) {
    b = c.createBuffer(1, c.sampleRate * 1.5, c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseCache.set(c, b);
  }
  return b;
}
function impulse(c) {
  let b = reverbCache.get(c);
  if (!b) {
    const len = Math.floor(c.sampleRate * 1.8);
    b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    reverbCache.set(c, b);
  }
  return b;
}

function buildMaster(c, dest) {
  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -18; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.16;
  const out = c.createGain();
  out.gain.value = 0.62;
  comp.connect(out).connect(dest);
  return comp;
}

// A bus is one beat's private mixer: dry path plus a reverb send.
function makeBus(c, dest) {
  const input = c.createGain();
  const wet = c.createGain();
  const verb = c.createConvolver();
  verb.buffer = impulse(c);
  const verbGain = c.createGain();
  verbGain.gain.value = 0.22;
  const tone = c.createBiquadFilter();
  tone.type = 'lowpass'; tone.frequency.value = 20000;
  const out = c.createGain();
  input.connect(tone);
  wet.connect(verb).connect(verbGain).connect(tone);
  tone.connect(out).connect(dest);
  return { input, wet, tone, out };
}

function env(c, t, peak, attack, decay) {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  return g;
}
function noiseHit(c, bus, t, { type, freq, q = 1, peak, decay, wet = 0 }) {
  const src = c.createBufferSource();
  src.buffer = noise(c);
  const f = c.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = env(c, t, peak, 0.001, decay);
  src.connect(f).connect(g).connect(bus.input);
  if (wet) { const w = c.createGain(); w.gain.value = wet; g.connect(w).connect(bus.wet); }
  src.start(t, Math.random() * 0.5); src.stop(t + decay + 0.05);
}
function tone(c, bus, t, { type = 'sine', freq, to, sweep = 0.05, peak, attack = 0.002, decay, wet = 0, dest }) {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + sweep);
  const g = env(c, t, peak, attack, decay);
  o.connect(g).connect(dest || bus.input);
  if (wet) { const w = c.createGain(); w.gain.value = wet; g.connect(w).connect(bus.wet); }
  o.start(t); o.stop(t + attack + decay + 0.05);
  return o;
}

const DRUM = {
  kick(c, bus, t, v) {
    tone(c, bus, t, { freq: 160, to: 46, sweep: 0.09, peak: 0.95 * v, decay: 0.32 });
    noiseHit(c, bus, t, { type: 'highpass', freq: 3000, peak: 0.12 * v, decay: 0.012 });
  },
  snare(c, bus, t, v) {
    noiseHit(c, bus, t, { type: 'bandpass', freq: 2200, q: 0.7, peak: 0.55 * v, decay: 0.17, wet: 0.5 });
    tone(c, bus, t, { type: 'triangle', freq: 230, to: 170, peak: 0.35 * v, decay: 0.1 });
  },
  clap(c, bus, t, v) {
    for (let i = 0; i < 3; i++) noiseHit(c, bus, t + i * 0.011, { type: 'bandpass', freq: 1400, q: 1.2, peak: 0.4 * v, decay: 0.03 });
    noiseHit(c, bus, t + 0.03, { type: 'bandpass', freq: 1400, q: 1.0, peak: 0.5 * v, decay: 0.16, wet: 0.7 });
  },
  hat(c, bus, t, v) { noiseHit(c, bus, t, { type: 'highpass', freq: 8200, peak: 0.2 * v, decay: 0.035 }); },
  openhat(c, bus, t, v) { noiseHit(c, bus, t, { type: 'highpass', freq: 7000, peak: 0.18 * v, decay: 0.28 }); },
  perc(c, bus, t, v) {
    tone(c, bus, t, { type: 'triangle', freq: 900, to: 620, sweep: 0.03, peak: 0.3 * v, decay: 0.07, wet: 0.4 });
    noiseHit(c, bus, t, { type: 'bandpass', freq: 3000, q: 3, peak: 0.12 * v, decay: 0.02 });
  },
  cowbell(c, bus, t, v) {
    const f = c.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 1.5;
    f.connect(bus.input);
    tone(c, bus, t, { type: 'square', freq: 587, peak: 0.2 * v, decay: 0.22, dest: f });
    tone(c, bus, t, { type: 'square', freq: 845, peak: 0.2 * v, decay: 0.22, dest: f });
  },
};

let shaperCurve = null;

// ---------- sound kits ----------
// A kit is a pile of the boss's own sounds. Every sound is kept and sorted into a type: drum one shots, 808s,
// melody sounds (pitched one shots) and melody loops. Each producer picks their own from the pile, so two
// producers on the same kit do not sound the same. Anything a kit has none of stays on the built in sound.
export const KIT_TYPES = ['kick', 'snare', 'clap', 'hat', 'openhat', 'perc', 'cowbell', '808', 'melodic', 'loop', 'skip'];
const KITS = new Map(); // name -> { sounds: [{ file, path, type, guess, buf, root, midi, bpm, dur }], by: { type: [sound] } }
let floorKit = ''; const prodKit = new Map(); // producer name -> kit name, or '*builtin' for the built in sounds
const reindex = (kit) => { kit.by = {}; for (const s of kit.sounds) if (s.type !== 'skip') (kit.by[s.type] = kit.by[s.type] || []).push(s); return kit; };
const kitOf = (beat) => { const own = beat && prodKit.get(beat.by); const name = own === undefined ? floorKit : own === '*builtin' ? '' : own; return KITS.get(name) || null; };
const hashOf = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; };
// which of the kit's kicks (or snares, 808s...) this producer reaches for on this beat. Same beat, same pick.
const pickSound = (kit, type, beat) => { const l = kit && kit.by[type]; return l && l.length ? l[hashOf((beat.by || '') + '|' + (beat.title || '') + '|' + type) % l.length] : null; };
export const currentKit = () => floorKit;
export const kitState = () => ({
  kits: [...KITS].map(([name, k]) => { const counts = {}; for (const s of k.sounds) counts[s.type] = (counts[s.type] || 0) + 1; return { name, parts: Object.keys(k.by), count: k.sounds.length, counts, failed: k.failed || 0 }; }),
  floor: floorKit, producers: Object.fromEntries(prodKit),
});
export function setFloorKit(name) { floorKit = KITS.has(name) ? name : ''; }
export function setProducerKit(who, name) { if (name === '*builtin' || KITS.has(name)) prodKit.set(who, name); else prodKit.delete(who); }
export function removeKit(name) { KITS.delete(name); if (floorKit === name) floorKit = ''; for (const [who, k] of prodKit) if (k === name) prodKit.delete(who); }
export async function listKits() { try { const r = await fetch('api/kits'); return r.ok ? (await r.json()).kits : []; } catch (e) { return []; } }
// the list the menu shows: what every file was sorted as
export const kitSounds = (name) => ((KITS.get(name) || {}).sounds || []).map((s, i) => ({ i, file: s.file, path: s.path, type: s.type, guess: !!s.guess, root: s.root, bpm: s.bpm || 0, dur: s.dur }));
export function setSound(name, i, change) {
  const kit = KITS.get(name), s = kit && kit.sounds[i]; if (!s) return;
  if (change.type && KIT_TYPES.includes(change.type)) { s.type = change.type; s.guess = false; if (needsRoot(s.type) && s.root == null) tuneSound(s); }
  if (change.root != null) { s.root = ((change.root % 12) + 12) % 12; s.midi = null; s.tuned = 'hand'; }
  reindex(kit);
}
export const kitOverrides = (name) => { const o = {}; for (const s of ((KITS.get(name) || {}).sounds || [])) o[s.path] = { type: s.type, root: s.root }; return o; };
export function previewSound(name, i) { const kit = KITS.get(name), s = kit && kit.sounds[i]; if (!s) return; const c = audio(), src = c.createBufferSource(), g = c.createGain(); src.buffer = s.buf; g.gain.value = 0.8; src.connect(g).connect(c.destination); src.start(); src.stop(c.currentTime + Math.min(6, s.dur)); }
// a kit folder that sits next to the game (only when the game runs from a folder on this computer)
export async function loadKit(kit) {
  if (KITS.has(kit.name)) return kit.name;
  const c = audio(), sounds = [];
  await Promise.all(Object.entries(kit.files).map(async ([part, url]) => {
    try { const buf = await c.decodeAudioData(await (await fetch(encodeURI(url))).arrayBuffer()), s = { file: url.split('/').pop(), path: url, type: part, buf, dur: buf.duration, root: null, midi: null }; if (needsRoot(part)) tuneSound(s); sounds.push(s); } catch (e) { /* a file the browser cannot read: keep the built in sound */ }
  }));
  if (!sounds.length) return '';
  KITS.set(kit.name, reindex({ sounds })); return kit.name;
}

const needsRoot = (type) => type === '808' || type === 'melodic' || type === 'loop';
const NOTE_PC = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
// "808 F#.wav", "Keys_Cmin_140bpm.wav": a note written in the file name
function rootFromName(path) {
  const base = path.split('/').pop().replace(/\.[A-Za-z0-9]+$/, '');
  for (const tok of base.split(/[\s_\-.()\[\]]+/)) {
    const m = tok.match(/^([A-G])(#|b|s)?(m|min|maj|minor|major)?\d?$/);
    if (m && !(tok.length === 1 && /^[A-G]$/.test(tok) && base.split(/[\s_\-.()\[\]]+/).length < 2)) return (NOTE_PC[m[1].toLowerCase()] + (m[2] === '#' || m[2] === 's' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
  }
  return null;
}
// Listens to the sound itself and works out the note it plays. Returns { midi, clear } or null.
function detectPitch(buf, fmin, fmax) {
  const sr0 = buf.sampleRate, hop = Math.max(1, Math.floor(sr0 / (fmax * 8))), sr = sr0 / hop;
  const a = buf.getChannelData(0), b = buf.numberOfChannels > 1 ? buf.getChannelData(1) : null;
  const tauMax = Math.ceil(sr / fmin), tauMin = Math.max(2, Math.floor(sr / fmax));
  let start = Math.floor(Math.min(0.06, buf.duration * 0.15) * sr0), W = Math.min(2048, Math.floor((a.length - start) / hop) - tauMax - 2);
  if (W < tauMax) { start = 0; W = Math.floor(a.length / hop) - tauMax - 2; }
  if (W < 64) return null;
  const x = new Float32Array(W + tauMax + 2);
  for (let i = 0; i < x.length; i++) { const k = start + i * hop; let v = 0; for (let j = 0; j < hop; j++) v += b ? (a[k + j] + b[k + j]) * 0.5 : a[k + j]; x[i] = v / hop; }
  const d = new Float32Array(tauMax + 1); let run = 0, best = -1, bestV = 1e9;
  for (let tau = 1; tau <= tauMax; tau++) {
    let sum = 0; for (let i = 0; i < W; i++) { const q = x[i] - x[i + tau]; sum += q * q; }
    run += sum; d[tau] = run ? sum * tau / run : 1;
  }
  for (let tau = tauMin; tau <= tauMax; tau++) {
    if (d[tau] < 0.12 && d[tau] <= d[tau - 1] && d[tau] <= (d[tau + 1] == null ? 1 : d[tau + 1])) { best = tau; bestV = d[tau]; break; }
    if (d[tau] < bestV) { bestV = d[tau]; best = tau; }
  }
  if (best < 2) return null;
  const y0 = d[best - 1], y1 = d[best], y2 = d[best + 1] == null ? y1 : d[best + 1], den = y0 - 2 * y1 + y2, tau = best + (den ? 0.5 * (y0 - y2) / den : 0);
  return { midi: 69 + 12 * Math.log2(sr / tau / 440), clear: 1 - bestV };
}
function tuneSound(s) {
  const named = rootFromName(s.path);
  if (s.type === 'loop') { s.root = named; s.tuned = named == null ? '' : 'name'; return; }
  const p = detectPitch(s.buf, s.type === '808' ? 26 : 55, s.type === '808' ? 400 : 1400);
  if (named != null) { s.root = named; s.tuned = 'name'; s.midi = p && p.clear > 0.6 && ((Math.round(p.midi) % 12) + 12) % 12 === named ? Math.round(p.midi) : null; }
  else if (p && p.clear > 0.55) { s.midi = Math.round(p.midi); s.root = ((s.midi % 12) + 12) % 12; s.tuned = 'heard'; }
  else { s.root = 0; s.midi = null; s.tuned = ''; } // could not tell: taken as C, the usual way kits ship them
}
// What kind of sound a file is. Folder and file names first ("Kicks/BH 03.wav"), then the sound itself.
function classify(path, buf) {
  const n = ' ' + path.toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[_\-./\\()\[\]]+/g, ' ') + ' ', dur = buf.duration;
  const bpmM = n.match(/\b(\d{2,3}) ?bpm\b/) || n.match(/\bbpm ?(\d{2,3})\b/), out = { type: '', guess: false, bpm: bpmM && +bpmM[1] >= 50 && +bpmM[1] <= 220 ? +bpmM[1] : 0 };
  const drumLoop = /\b(drums?|hats?|percs?|tops?|kicks?|snares?|claps?)\b.*\bloops?\b|\bloops?\b.*\b(drums?|hats?|percs?|tops?)\b/.test(n);
  if (drumLoop && dur > 1.5) out.type = 'skip';
  else if (dur > 1.5 && (/\b(loops?|melod(y|ies)|samples?|compositions?)\b/.test(n) || out.bpm)) out.type = 'loop';
  else if (/\b(fx|sfx|risers?|sweeps?|impacts?|crash(es)?|cymbals?|rides?|vox|vocals?|chants?|adlibs?|tags?|transitions?|downlifters?|uplifters?|noise|foley|textures?|atmos\w*|presets?|midi)\b/.test(n)) out.type = 'skip';
  else if (/\b(808s?|sub ?bass|subs?|bass(es)?)\b/.test(n)) out.type = '808';
  else if (/\b(kicks?|kik|kd|bd)\b/.test(n)) out.type = 'kick';
  else if (/\b(snares?|snr|sd)\b/.test(n)) out.type = 'snare';
  else if (/\b(claps?|clp)\b/.test(n)) out.type = 'clap';
  else if (/\b(open ?hats?|open ?hi ?hats?|oh|ohh|ophat|opens?)\b/.test(n)) out.type = 'openhat';
  else if (/\b(hi ?hats?|hats?|hh|chh|closed)\b/.test(n)) out.type = 'hat';
  else if (/\bcow ?bells?\b/.test(n)) out.type = 'cowbell';
  else if (/\b(percs?|percussions?|rims?|rimshots?|toms?|shakers?|snaps?|congas?|bongos?|tamb\w*|clicks?|sticks?|claves?|blocks?|triangles?)\b/.test(n)) out.type = 'perc';
  else if (/\b(pianos?|keys|bells?|plucks?|guitars?|synths?|leads?|pads?|flutes?|strings?|one ?shots?|chords?|stabs?|brass|organs?|rhodes|harps?|choirs?|mallets?|marimba|kalimba|vibes|sax|horns?|instruments?|melodic)\b/.test(n)) out.type = dur > 6 ? 'loop' : 'melodic';
  if (out.type) return out;
  // no name to go on: listen to it
  out.guess = true;
  if (dur > 6) { out.type = 'loop'; return out; }
  const p = detectPitch(buf, 26, 1400), a = buf.getChannelData(0), N = Math.min(a.length, Math.floor(buf.sampleRate * 0.25));
  let cross = 0; for (let i = 1; i < N; i++) if ((a[i] >= 0) !== (a[i - 1] >= 0)) cross++;
  const zc = cross / 2 / (N / buf.sampleRate), hz = p ? 440 * Math.pow(2, (p.midi - 69) / 12) : 0;
  if (p && p.clear > 0.8 && hz < 130) out.type = dur > 0.45 ? '808' : 'kick';
  else if (p && p.clear > 0.85 && dur > 0.2) out.type = 'melodic';
  else if (zc < 500) out.type = 'kick';
  else if (zc > 4500) out.type = dur < 0.3 ? 'hat' : 'openhat';
  else out.type = zc > 1800 && dur < 0.2 ? 'perc' : 'snare';
  return out;
}
// A kit picked straight from the player's own files. Nothing is uploaded: the sounds are read and kept in this browser.
// `items` are Files, or { file, path } when the folder path is already known. `over` holds choices fixed by hand: { path: { type, root } }.
export async function addKitFiles(items, name, over = {}, onStep) {
  const c = audio(), sounds = []; let failed = 0;
  const list = [...items].map((it) => (it.file ? it : { file: it, path: it.webkitRelativePath || it.name }))
    .filter((it) => /\.(wav|mp3|ogg|flac|m4a|aiff?)$/i.test(it.file.name) && it.file.size < 12e6).sort((a, b) => a.path.localeCompare(b.path)).slice(0, 200);
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    try {
      const buf = await c.decodeAudioData(await it.file.arrayBuffer()), k = classify(it.path, buf), o = over[it.path] || {};
      const s = { file: it.file.name, path: it.path, type: KIT_TYPES.includes(o.type) ? o.type : k.type, guess: k.guess && !o.type, buf, dur: buf.duration, bpm: k.bpm, root: null, midi: null };
      if (needsRoot(s.type)) tuneSound(s);
      if (o.root != null && needsRoot(s.type) && o.root !== s.root) { s.root = o.root; s.midi = null; s.tuned = 'hand'; }
      sounds.push(s);
    } catch (e) { failed++; /* not a sound the browser can read */ }
    if (onStep && i % 4 === 0) onStep(i + 1, list.length);
  }
  if (!sounds.length) return null;
  const folder = list[0] && list[0].path.includes('/') ? list[0].path.split('/')[0] : '';
  let base = String(name || folder || 'Kit').slice(0, 30).trim() || 'Kit', nm = base, n = 2;
  while (KITS.has(nm)) nm = base + ' ' + n++;
  KITS.set(nm, Object.assign(reindex({ sounds }), { failed }));
  return { name: nm, count: sounds.length, failed, paths: new Set(sounds.map((s) => s.path)) };
}
function sample(c, bus, buf, t, v, { rate = 1, dur = 0, wet = 0, offset = 0 } = {}) {
  const src = c.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate;
  const g = c.createGain(); g.gain.setValueAtTime(Math.min(1.2, v), t);
  if (dur) { g.gain.setValueAtTime(Math.min(1.2, v), t + dur); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.06); }
  src.connect(g).connect(bus.input);
  if (wet) { const w = c.createGain(); w.gain.value = wet; g.connect(w).connect(bus.wet); }
  src.start(t, Math.min(offset, Math.max(0, buf.duration - 0.05))); if (dur) src.stop(t + dur + 0.08);
}
const hit = (c, bus, snd, name, t, v) => (snd ? sample(c, bus, snd.buf, t, v * 0.8, { wet: name === 'snare' || name === 'clap' ? 0.25 : 0 }) : DRUM[name](c, bus, t, v));
function bass808(c, bus, t, midi, dur, vel = 1) {
  if (!shaperCurve) {
    shaperCurve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = (i / 512 - 1) * 2.2; shaperCurve[i] = Math.tanh(x); }
  }
  const f = midiToFreq(midi);
  const o = c.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(f * 2.4, t);
  o.frequency.exponentialRampToValueAtTime(f, t + 0.035);
  const sh = c.createWaveShaper();
  sh.curve = shaperCurve;
  const g = c.createGain();
  const hold = Math.max(0.12, dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.75, t + 0.006);
  g.gain.setValueAtTime(0.75, t + hold * 0.6);
  g.gain.exponentialRampToValueAtTime(0.0001, t + hold + 0.12);
  const post = c.createGain();
  post.gain.value = 0.62 * vel;
  o.connect(g).connect(sh).connect(post).connect(bus.input);
  o.start(t); o.stop(t + hold + 0.2);
}

function synth(c, bus, sound, t, midi, dur, vel = 1) {
  const f = midiToFreq(midi);
  const g = c.createGain();
  const wet = c.createGain();
  g.connect(bus.input); g.connect(wet).connect(bus.wet);
  const osc = (type, freq, detune = 0) => { const o = c.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = detune; return o; };
  const shape = (a, peak, d, sustain = 0.0001, rel = 0.08) => {
    const end = Math.max(a + 0.02, Math.min(dur, d));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak * vel, t + a);
    if (sustain > 0.001) { g.gain.exponentialRampToValueAtTime(peak * vel * sustain, t + a + 0.12); g.gain.setValueAtTime(peak * vel * sustain, t + Math.max(a + 0.13, dur)); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.13, dur) + rel); return Math.max(a + 0.13, dur) + rel; }
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + Math.max(end, d));
    return a + Math.max(end, d);
  };
  let life, nodes = [];
  if (sound === 'bell') {
    const car = osc('sine', f), mod = osc('sine', f * 3.5), mg = c.createGain();
    mg.gain.setValueAtTime(f * 2.2, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + 0.6);
    mod.connect(mg).connect(car.frequency); car.connect(g);
    wet.gain.value = 0.9; life = shape(0.003, 0.2, 0.9); nodes = [car, mod];
  } else if (sound === 'pluck') {
    const o = osc('sawtooth', f), lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 3;
    lp.frequency.setValueAtTime(Math.min(9000, f * 9), t); lp.frequency.exponentialRampToValueAtTime(Math.max(200, f * 1.2), t + 0.22);
    o.connect(lp).connect(g); wet.gain.value = 0.5; life = shape(0.003, 0.22, 0.3); nodes = [o];
  } else if (sound === 'keys') {
    const a = osc('triangle', f), b = osc('sine', f * 2), bg = c.createGain();
    bg.gain.value = 0.25; a.connect(g); b.connect(bg).connect(g);
    wet.gain.value = 0.6; life = shape(0.005, 0.26, 0.75); nodes = [a, b];
  } else if (sound === 'pad') {
    const a = osc('sawtooth', f, -9), b = osc('sawtooth', f, 9), lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = Math.min(2400, f * 4); lp.Q.value = 0.5;
    a.connect(lp); b.connect(lp); lp.connect(g);
    wet.gain.value = 1.0; life = shape(0.12, 0.075, 0, 0.85, 0.35); nodes = [a, b];
  } else if (sound === 'lead') {
    const a = osc('square', f), b = osc('sawtooth', f, 12), lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = Math.min(6000, f * 6); lp.Q.value = 2;
    a.connect(lp); b.connect(lp); lp.connect(g);
    wet.gain.value = 0.45; life = shape(0.006, 0.11, 0, 0.7, 0.06); nodes = [a, b];
  } else { // flute
    const o = osc('sine', f), lfo = osc('sine', 5.2), lg = c.createGain(), h = osc('sine', f * 2), hg = c.createGain();
    lg.gain.value = f * 0.008; lfo.connect(lg).connect(o.frequency); hg.gain.value = 0.12;
    o.connect(g); h.connect(hg).connect(g);
    wet.gain.value = 0.9; life = shape(0.04, 0.26, 0, 0.85, 0.12); nodes = [o, lfo, h];
  }
  for (const n of nodes) { n.start(t); n.stop(t + life + 0.1); }
}

// Schedules one pass of the loop starting at t0. layers: 1 drums, 2 +bass, 3 and up everything.
export function scheduleLoop(c, bus, beat, t0, layers = 4, parts = null) {
  const on = parts || { d: layers >= 1, b: layers >= 2, m: layers >= 3 };
  const step = 60 / beat.bpm / 4;
  const total = beat.bars * 16;
  const at = (i) => t0 + i * step + (i % 2 ? beat.swing * step : 0);
  const kit = kitOf(beat), mix = beat.mix || {}, lv = (k) => (mix[k] == null ? 1 : mix[k]);
  // reverb amount and tone, set when the boss asks for more space or a filter
  if (bus.wet && bus.wet.gain) bus.wet.gain.value = mix.verb == null ? 1 : mix.verb;
  if (bus.tone && mix.tone && bus.tone.frequency.value > 2500) bus.tone.frequency.value = mix.tone;
  if (on.d) for (const name of DRUMS) {
    const row = beat.drums[name], K = pickSound(kit, name, beat);
    for (let i = 0; i < total; i++) {
      const ch = row[i];
      if (ch === '.') continue;
      if (ch === 'r') { hit(c, bus, K, name, at(i), 0.8 * lv(name)); hit(c, bus, K, name, at(i) + step / 2, 0.65 * lv(name)); }
      else hit(c, bus, K, name, at(i), (ch === 'X' ? 1.15 : 0.9) * lv(name));
    }
  }
  // a melody loop from the kit: some beats are built on one. It is stretched to the beat's tempo and the 808 moves to its key
  const beatSec = step * 4, cycleBeats = total / 4;
  let loop = null, loopBeats = 0, loopRate = 1, bassShift = 0;
  const cand = kit && kit.by.loop && (!kit.by.melodic || hashOf((beat.by || '') + '|' + (beat.title || '') + '|useloop') % 2 === 0) ? pickSound(kit, 'loop', beat) : null;
  if (cand && !(beat.melody.notes.length === 0 && beat.chords.notes.length === 0)) {
    const sizes = [1, 2, 4, 8, 16, 32, 64], near = (v) => sizes.reduce((p, q) => (Math.abs(Math.log(q / v)) < Math.abs(Math.log(p / v)) ? q : p));
    const nb = cand.bpm ? near(cand.dur * cand.bpm / 60) : sizes.reduce((p, q) => (Math.abs(Math.log(cand.dur / (q * beatSec))) < Math.abs(Math.log(cand.dur / (p * beatSec))) ? q : p));
    const rate = cand.dur / (nb * beatSec);
    if (rate > 0.55 && rate < 1.9) {
      loop = cand; loopBeats = nb; loopRate = rate;
      if (loop.root != null) { const m = String(beat.key || '').toLowerCase().match(/^([a-g])(#|b)?/), br = m ? (NOTE_PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12 : 0; bassShift = (((Math.round(loop.root + 12 * Math.log2(rate)) - br) % 12) + 18) % 12 - 6; }
    }
  }
  const s808 = pickSound(kit, '808', beat);
  if (on.b) for (const [s, m0, len] of beat.bass) {
    const m = m0 + bassShift;
    if (s808) { const semi = ((((m - s808.root) % 12) + 12) % 12), fold = semi > 6 ? semi - 12 : semi; sample(c, bus, s808.buf, at(s), 0.85 * lv('bass'), { rate: Math.pow(2, fold / 12), dur: len * step }); }
    else bass808(c, bus, at(s), m, len * step, lv('bass'));
  }
  if (on.m) {
    if (loop) {
      if (loopBeats <= cycleBeats) { for (let p = 0; p < cycleBeats; p += loopBeats) sample(c, bus, loop.buf, t0 + p * beatSec, 0.7 * lv('melody'), { rate: loopRate, dur: Math.min(loopBeats, cycleBeats - p) * beatSec - 0.02, wet: 0.15 }); }
      else { const seg = Math.round(t0 / (cycleBeats * beatSec)) % Math.round(loopBeats / cycleBeats); sample(c, bus, loop.buf, t0, 0.7 * lv('melody'), { rate: loopRate, dur: cycleBeats * beatSec - 0.02, wet: 0.15, offset: seg * cycleBeats * beatSec * loopRate }); }
    } else {
      const ms = pickSound(kit, 'melodic', beat);
      for (const [s, m, len] of beat.melody.notes) {
        if (ms) { let semi = m - (ms.midi != null ? ms.midi : 60 + ms.root); while (semi > 14) semi -= 12; while (semi < -14) semi += 12; sample(c, bus, ms.buf, at(s), 0.6 * lv('melody'), { rate: Math.pow(2, semi / 12), dur: Math.max(len * step, 0.22), wet: 0.3 }); }
        else synth(c, bus, beat.melody.sound, at(s), m, len * step, lv('melody'));
      }
      for (const [s, ms2, len] of beat.chords.notes) for (const m of ms2) synth(c, bus, beat.chords.sound, at(s), m, len * step, 0.7 * lv('chords'));
    }
  }
  return total * step;
}

// Live looping player.
// Audio files the boss imported (viewer beats), decoded and kept in memory for this session.
export const clips = new Map();
export async function loadClip(id, file) { const buf = await audio().decodeAudioData(await file.arrayBuffer()); clips.set(id, buf); return buf; }
export class Player {
  constructor() { this.bus = null; this.timer = null; this.beat = null; this.layers = 4; }
  play(beat, { layers = 4, volume = 1, muffle = false, offset = 0, loop = true } = {}) {
    this.stop();
    const c = audio();
    this.bus = makeBus(c, master);
    this.bus.out.gain.value = volume;
    this.bus.tone.frequency.value = muffle ? 1800 : 20000;
    this.beat = beat; this.layers = layers; this.key = beat.id + ':' + layers;
    if (beat.clip) { // an imported audio file: just loop it
      const buf = clips.get(beat.clip);
      this.loopLen = buf ? buf.duration : 4; this.next = c.currentTime + 0.08; offset = Math.max(0, Math.min(offset, this.loopLen - 0.05)); this.startedAt = this.next - offset; this.once = !loop;
      if (buf) { this.src = c.createBufferSource(); this.src.buffer = buf; this.src.loop = loop; const me = this.src; if (!loop) me.onended = () => { if (this.src === me) { this.src = null; this.stop(); this.ended = true; } }; const gn = c.createGain(); gn.gain.value = 0.8; this.src.connect(gn).connect(this.bus.input); this.src.start(this.next, offset); }
      return;
    }
    this.once = false;
    this.loopLen = beat.bars * 16 * (60 / beat.bpm / 4);
    this.next = c.currentTime + 0.08;
    this.startedAt = this.next;
    const pump = () => {
      while (this.next < c.currentTime + 0.6) { scheduleLoop(c, this.bus, this.beat, this.next, this.layers); this.next += this.loopLen; }
    };
    pump();
    this.timer = setInterval(pump, 150);
  }
  setVolume(v) { if (this.bus) this.bus.out.gain.setTargetAtTime(v, audio().currentTime, 0.08); }
  // 0..1 position in the loop, for the playhead
  position() {
    if (!this.bus) return 0;
    const t = audio().currentTime - this.startedAt;
    return t < 0 ? 0 : this.once ? Math.min(1, t / this.loopLen) : (t % this.loopLen) / this.loopLen;
  }
  time() { return this.position() * (this.loopLen || 0); }
  get playing() { return !!this.bus; }
  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.src) { const sr = this.src; this.src = null; setTimeout(() => { try { sr.stop(); } catch (e) { /* already stopped */ } }, 200); }
    if (this.bus) {
      const b = this.bus, c = audio();
      b.out.gain.cancelScheduledValues(c.currentTime);
      b.out.gain.setTargetAtTime(0, c.currentTime, 0.02);
      setTimeout(() => b.out.disconnect(), 250);
    }
    this.bus = null; this.beat = null; this.key = null;
  }
}

// Renders the beat to a WAV file and downloads it.
const loopSeconds = (beat) => beat.bars * 16 * (60 / beat.bpm / 4);
export function exportWav(beat, loops = 2) {
  const len = loopSeconds(beat);
  return renderWav(len * loops + 2, (off, bus) => { for (let i = 0; i < loops; i++) scheduleLoop(off, bus, beat, 0.05 + i * len, 4); });
}
// A full arrangement: intro, hook, verse, hook, bridge, hook, outro.
const SONG = [['m', 1], ['dbm', 2], ['db', 2], ['dbm', 2], ['bm', 1], ['dbm', 2], ['m', 1]];
export function exportSong(beat) {
  const len = loopSeconds(beat), total = SONG.reduce((a, [, n]) => a + n, 0);
  return renderWav(len * total + 2.5, (off, bus) => {
    let i = 0;
    for (const [what, n] of SONG) for (let k = 0; k < n; k++) scheduleLoop(off, bus, beat, 0.05 + (i++) * len, 4, { d: what.includes('d'), b: what.includes('b'), m: what.includes('m') });
  });
}
// Every track of an album back to back in one file.
export function exportTape(beats) {
  const total = beats.reduce((a, b) => a + loopSeconds(b) * 2 + 0.6, 0);
  return renderWav(total + 2, (off, bus) => {
    let t = 0.05;
    for (const b of beats) { const len = loopSeconds(b); scheduleLoop(off, bus, b, t, 4); scheduleLoop(off, bus, b, t + len, 4); t += len * 2 + 0.6; }
  });
}
// The game's sound as a stream, for the clip recorder.
export function audioStream() { const c = audio(); const d = c.createMediaStreamDestination(); master.connect(d); return d.stream; }
let liveOut = null; // one shared feed of the game's sound, for fans who turn sound on
export function liveStream() { return liveOut || (liveOut = audioStream()); }
async function renderWav(seconds, schedule) {
  const sr = 44100;
  const off = new OfflineAudioContext(2, Math.ceil(seconds * sr), sr);
  const m = buildMaster(off, off.destination);
  const bus = makeBus(off, m);
  schedule(off, bus);
  const buf = await off.startRendering();
  const n = buf.length, L = buf.getChannelData(0), R = buf.getChannelData(1);
  const out = new DataView(new ArrayBuffer(44 + n * 4));
  const str = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); out.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); out.setUint32(16, 16, true);
  out.setUint16(20, 1, true); out.setUint16(22, 2, true); out.setUint32(24, sr, true); out.setUint32(28, sr * 4, true);
  out.setUint16(32, 4, true); out.setUint16(34, 16, true); str(36, 'data'); out.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) {
    out.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true);
    out.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true);
  }
  return new Blob([out.buffer], { type: 'audio/wav' });
}

export function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}

// ---------- office sound effects ----------

export function sfx(name) {
  const c = audio();
  const bus = { input: master, wet: c.createGain() };
  const t = c.currentTime + 0.01;
  if (name === 'slap') {
    noiseHit(c, bus, t, { type: 'bandpass', freq: 1800, q: 0.8, peak: 0.9, decay: 0.09 });
    tone(c, bus, t, { freq: 220, to: 90, sweep: 0.06, peak: 0.5, decay: 0.1 });
  } else if (name === 'whoosh') {
    noiseHit(c, bus, t, { type: 'bandpass', freq: 700, q: 1.5, peak: 0.25, decay: 0.16 });
  } else if (name === 'approve') {
    [72, 76, 79, 84].forEach((m, i) => tone(c, bus, t + i * 0.07, { type: 'triangle', freq: midiToFreq(m), peak: 0.22, decay: 0.35 }));
  } else if (name === 'reject') {
    tone(c, bus, t, { type: 'sawtooth', freq: 180, to: 90, sweep: 0.3, peak: 0.16, decay: 0.35 });
  } else if (name === 'fired') {
    tone(c, bus, t, { type: 'sine', freq: 300, to: 1800, sweep: 0.7, peak: 0.25, attack: 0.02, decay: 0.75 });
    noiseHit(c, bus, t, { type: 'lowpass', freq: 500, peak: 0.6, decay: 0.3 });
  } else if (name === 'hired') {
    [67, 72].forEach((m, i) => tone(c, bus, t + i * 0.12, { type: 'sine', freq: midiToFreq(m), peak: 0.18, decay: 0.4 }));
  } else if (name === 'ready') {
    [79, 86].forEach((m, i) => tone(c, bus, t + i * 0.1, { type: 'sine', freq: midiToFreq(m), peak: 0.1, decay: 0.3 }));
  } else if (name === 'zap') {
    tone(c, bus, t, { type: 'sawtooth', freq: 1800, to: 180, sweep: 0.16, peak: 0.28, decay: 0.2 });
    tone(c, bus, t, { type: 'square', freq: 900, to: 90, sweep: 0.12, peak: 0.15, decay: 0.14 });
  } else if (name === 'squeak') {
    tone(c, bus, t, { type: 'square', freq: 700, to: 1900, sweep: 0.07, peak: 0.22, attack: 0.005, decay: 0.09 });
    tone(c, bus, t + 0.11, { type: 'square', freq: 1700, to: 600, sweep: 0.12, peak: 0.2, attack: 0.005, decay: 0.16 });
  } else if (name === 'clang') {
    for (const f of [523, 1230, 1870, 2740]) tone(c, bus, t, { type: 'sine', freq: f, peak: 0.2, decay: 0.9 });
    noiseHit(c, bus, t, { type: 'bandpass', freq: 2500, q: 0.7, peak: 0.6, decay: 0.05 });
  } else if (name === 'bonk') {
    tone(c, bus, t, { type: 'triangle', freq: 420, to: 150, sweep: 0.05, peak: 0.7, decay: 0.14 });
    noiseHit(c, bus, t, { type: 'bandpass', freq: 1200, q: 1, peak: 0.7, decay: 0.05 });
  } else if (name === 'thud') {
    tone(c, bus, t, { freq: 110, to: 45, sweep: 0.08, peak: 0.6, decay: 0.16 });
  } else if (name === 'pickup') {
    noiseHit(c, bus, t, { type: 'highpass', freq: 3500, peak: 0.25, decay: 0.05 });
    tone(c, bus, t + 0.04, { type: 'triangle', freq: 660, peak: 0.16, decay: 0.2 });
  } else if (name === 'crunch') {
    for (let k = 0; k < 3; k++) noiseHit(c, bus, t + k * 0.045 + Math.random() * 0.01, { type: 'bandpass', freq: 2200 + Math.random() * 1800, q: 1.2, peak: 0.55, decay: 0.035 });
  } else if (name === 'pour') {
    noiseHit(c, bus, t, { type: 'bandpass', freq: 1800, q: 2, peak: 0.12, decay: 0.9 });
    tone(c, bus, t, { type: 'sine', freq: 300, to: 620, sweep: 0.9, peak: 0.06, decay: 0.9 });
  } else if (name === 'gulp') {
    tone(c, bus, t, { type: 'sine', freq: 190, to: 95, sweep: 0.12, peak: 0.3, decay: 0.14 });
  } else if (name === 'pouch') {
    tone(c, bus, t, { type: 'sine', freq: 520, to: 240, sweep: 0.08, peak: 0.25, decay: 0.1 });
  } else if (name === 'blip') {
    tone(c, bus, t, { type: 'square', freq: 660, peak: 0.14, decay: 0.05 });
  } else if (name === 'score') {
    tone(c, bus, t, { type: 'square', freq: 660, peak: 0.16, decay: 0.09 }); tone(c, bus, t + 0.09, { type: 'square', freq: 990, peak: 0.16, decay: 0.14 });
  } else if (name === 'sting') {
    for (const [f, d] of [[55, 0], [58.3, 0], [110, 0.9], [104, 1.5]]) tone(c, bus, t + d, { type: 'sawtooth', freq: f, peak: 0.22, attack: 0.05, decay: 2.2 });
    noiseHit(c, bus, t, { type: 'lowpass', freq: 500, peak: 0.25, decay: 0.5 });
  } else if (name === 'horn') {
    for (const f of [311, 392, 466]) tone(c, bus, t, { type: 'sawtooth', freq: f, peak: 0.3, attack: 0.02, decay: 0.9 });
  } else if (name === 'alarm') {
    for (let k = 0; k < 6; k++) tone(c, bus, t + k * 0.32, { type: 'square', freq: k % 2 ? 880 : 660, peak: 0.16, attack: 0.01, decay: 0.26 });
  } else if (name === 'cash') {
    tone(c, bus, t, { type: 'triangle', freq: 1320, peak: 0.2, decay: 0.08 }); tone(c, bus, t + 0.07, { type: 'triangle', freq: 1760, peak: 0.22, decay: 0.3 });
  } else if (name === 'step') {
    noiseHit(c, bus, t, { type: 'lowpass', freq: 300, peak: 0.05, decay: 0.05 });
  }
}
