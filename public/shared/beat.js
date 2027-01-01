// Beat format, cleanup, the built in backup generator and MIDI export.
// Shared by the server and the browser.

export const DRUMS = ['kick', 'snare', 'clap', 'hat', 'openhat', 'perc', 'cowbell'];
export const SOUNDS = ['bell', 'pluck', 'keys', 'pad', 'lead', 'flute'];

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function noteToMidi(n) {
  if (typeof n === 'number' && isFinite(n)) return Math.round(n);
  const m = /^([A-Ga-g])([#b]?)(-?\d)$/.exec(String(n).trim());
  if (!m) return null;
  const v = NOTE[m[1].toUpperCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return v + 12 * (parseInt(m[3], 10) + 1);
}
export function midiToName(m) {
  return NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
}
export function midiToFreq(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : isFinite(parseFloat(v)) ? parseFloat(v) : d);
const text = (v, max) => String(v == null ? '' : v).replace(/[\u2013\u2014]/g, ',').replace(/\s+/g, ' ').trim().slice(0, max);

function cleanNote(n, total, lo, hi) {
  let step, note, len;
  if (Array.isArray(n)) [step, note, len] = n;
  else if (n && typeof n === 'object') { step = n.step ?? n.s; note = n.note ?? n.n ?? n.notes; len = n.len ?? n.l; }
  else return null;
  step = Math.round(num(step, -1));
  len = clamp(Math.round(num(len, 2)), 1, 64);
  if (step < 0 || step >= total) return null;
  const fit = (x) => {
    let m = noteToMidi(x);
    if (m == null) return null;
    while (m < lo) m += 12;
    while (m > hi) m -= 12;
    return m;
  };
  if (Array.isArray(note)) {
    const ms = note.map(fit).filter((x) => x != null).slice(0, 5);
    return ms.length ? [step, ms, len] : null;
  }
  const m = fit(note);
  return m == null ? null : [step, m, len];
}

// Turns whatever a producer handed in into a safe, playable beat.
// per part levels, set when the boss says louder or quieter
function cleanMix(m) { const out = {}; if (m && typeof m === 'object') for (const k of [...DRUMS, 'bass', 'melody', 'chords']) if (typeof m[k] === 'number' && isFinite(m[k])) out[k] = clamp(m[k], 0, 1.7); if (m && typeof m === 'object') { if (typeof m.verb === 'number' && isFinite(m.verb)) out.verb = clamp(m.verb, 0, 3); if (typeof m.tone === 'number' && isFinite(m.tone)) out.tone = clamp(m.tone, 800, 20000); } return out; }
export function sanitizeBeat(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const bars = [1, 2, 4, 8].includes(Math.round(num(raw.bars, 4))) ? Math.round(num(raw.bars, 4)) : 4;
  const total = bars * 16;
  const drums = {};
  let hits = 0;
  for (const d of DRUMS) {
    let s = String((raw.drums && raw.drums[d]) || '').replace(/[^xXr.\-_]/g, '').replace(/[-_]/g, '.');
    if (!s || !/[xXr]/.test(s)) { drums[d] = '.'.repeat(total); continue; }
    while (s.length % 16) s += '.';
    let full = '';
    while (full.length < total) full += s;
    drums[d] = full.slice(0, total);
    hits += (drums[d].match(/[xXr]/g) || []).length;
  }
  const list = (arr, lo, hi, max) =>
    (Array.isArray(arr) ? arr : []).map((n) => cleanNote(n, total, lo, hi)).filter(Boolean).slice(0, max);
  const bass = list(raw.bass, 24, 55, 96).filter((n) => !Array.isArray(n[1]));
  const mel = raw.melody && typeof raw.melody === 'object' && !Array.isArray(raw.melody) ? raw.melody : { notes: raw.melody };
  const chr = raw.chords && typeof raw.chords === 'object' && !Array.isArray(raw.chords) ? raw.chords : { notes: raw.chords };
  const melody = {
    sound: SOUNDS.includes(mel.sound) ? mel.sound : 'bell',
    notes: list(mel.notes, 55, 96, 160).filter((n) => !Array.isArray(n[1])),
  };
  const chords = {
    sound: SOUNDS.includes(chr.sound) ? chr.sound : 'pad',
    notes: list(chr.notes, 43, 79, 48).map((n) => (Array.isArray(n[1]) ? n : [n[0], [n[1]], n[2]])),
  };
  if (hits + bass.length + melody.notes.length === 0) return null;
  return {
    title: text(raw.title, 40) || 'Untitled',
    bpm: clamp(Math.round(num(raw.bpm, 140)), 60, 200),
    key: text(raw.key, 16) || 'C minor',
    swing: clamp(num(raw.swing, 0), 0, 0.4),
    bars,
    drums,
    bass,
    melody,
    chords,
    note: text(raw.note, 260),
    mix: cleanMix(raw.mix),
  };
}

// ---------- backup generator (no AI needed) ----------

export function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const STYLES = {
  trap: { label: 'Dark trap', kind: 'half', bpm: [132, 152], scale: 'minor', sound: 'bell', swing: 0 },
  drill: { label: 'Drill', kind: 'half', bpm: [138, 146], scale: 'minor', sound: 'keys', swing: 0 },
  phonk: { label: 'Phonk', kind: 'half', bpm: [150, 168], scale: 'phrygian', sound: 'lead', swing: 0, cowbell: true },
  rage: { label: 'Rage', kind: 'half', bpm: [150, 170], scale: 'minor', sound: 'lead', swing: 0 },
  pluggnb: { label: 'Pluggnb', kind: 'half', bpm: [140, 160], scale: 'major', sound: 'bell', swing: 0 },
  boombap: { label: 'Boom bap', kind: 'back', bpm: [84, 96], scale: 'dorian', sound: 'keys', swing: 0.18 },
  lofi: { label: 'Lofi', kind: 'back', bpm: [70, 86], scale: 'dorian', sound: 'keys', swing: 0.22 },
  rnb: { label: 'R and B', kind: 'back', bpm: [88, 110], scale: 'minor', sound: 'pad', swing: 0.1 },
  hyperpop: { label: 'Hyperpop', kind: 'back', bpm: [150, 175], scale: 'major', sound: 'lead', swing: 0 },
  house: { label: 'House', kind: 'four', bpm: [120, 128], scale: 'minor', sound: 'pluck', swing: 0 },
  jersey: { label: 'Jersey club', kind: 'jersey', bpm: [134, 142], scale: 'minor', sound: 'pluck', swing: 0 },
  afro: { label: 'Afrobeats', kind: 'dembow', bpm: [98, 112], scale: 'major', sound: 'pluck', swing: 0.08 },
  reggaeton: { label: 'Reggaeton', kind: 'dembow', bpm: [88, 98], scale: 'minor', sound: 'flute', swing: 0 },
  ambient: { label: 'Ambient', kind: 'sparse', bpm: [70, 90], scale: 'major', sound: 'pad', swing: 0 },
};

const SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
};
const WORDS_A = ['Midnight', 'Chrome', 'Velvet', 'Ghost', 'Neon', 'Broke', 'Frozen', 'Lucid', 'Static', 'Gold', 'Hollow', 'Crimson', 'Feral', 'Sleepy', 'Glass', 'Cursed', 'Humid', 'Turbo'];
const WORDS_B = ['Demon', 'Mirage', 'Parking Lot', 'Season', 'Receipt', 'Angel', 'Wraith', 'Sunday', 'Elevator', 'Rain', 'Trophy', 'Mode', 'Tears', 'Garage', 'Signal', 'Lagoon', 'Uber', 'Dynasty'];

export function generateBeat(styleKey, seed, opts = {}) {
  const st = STYLES[styleKey] || STYLES.trap;
  const r = rng(seed);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const sloppy = opts.sloppy || 0; // 0 clean, 1 chaos
  const bars = 4, total = 64;
  const bpm = Math.round(st.bpm[0] + r() * (st.bpm[1] - st.bpm[0]));
  const root = Math.floor(r() * 12);
  const scale = SCALES[st.scale];
  const deg = (d, oct) => 12 * (oct + 1) + root + scale[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);
  const prog = pick(st.scale === 'major' ? [[0, 4, 5, 3], [0, 5, 3, 4], [0, 3, 0, 4]] : [[0, 5, 2, 6], [0, 3, 5, 4], [0, 0, 5, 6], [0, 6, 5, 4]]);
  const row = () => new Array(total).fill('.');
  const d = { kick: row(), snare: row(), clap: row(), hat: row(), openhat: row(), perc: row(), cowbell: row() };
  const put = (name, steps, ch = 'x') => { for (let b = 0; b < bars; b++) for (const s of steps) d[name][b * 16 + s] = ch; };

  if (st.kind === 'half') {
    put('kick', pick([[0, 6, 10], [0, 3, 10], [0, 7, 10, 13], [0, 10], [0, 3, 6, 11]]));
    put(styleKey === 'drill' ? 'snare' : 'clap', styleKey === 'drill' ? [8] : [8]);
    if (styleKey === 'drill') { d.snare[30] = 'x'; d.snare[62] = 'x'; }
    for (let i = 0; i < total; i += 2) d.hat[i] = 'x';
    for (let b = 0; b < bars; b++) if (r() < 0.8) { const p = b * 16 + pick([6, 10, 14, 12]); d.hat[p] = 'r'; d.hat[p + 1] = 'r'; }
    for (let b = 0; b < bars; b += 2) d.openhat[b * 16 + 14] = 'x';
  } else if (st.kind === 'back') {
    put('kick', pick([[0, 10], [0, 7, 10], [0, 3, 10], [0, 9, 11]]));
    put('snare', [4, 12]);
    for (let i = 0; i < total; i += 2) d.hat[i] = i % 4 ? 'x' : 'X';
    if (r() < 0.5) put('perc', [7, 15]);
  } else if (st.kind === 'four') {
    put('kick', [0, 4, 8, 12]);
    put('clap', [4, 12]);
    put('openhat', [2, 6, 10, 14]);
    for (let i = 0; i < total; i++) if (i % 4 !== 2) d.hat[i] = i % 2 ? '.' : 'x';
    put('perc', pick([[3, 11], [7], [5, 13]]));
  } else if (st.kind === 'jersey') {
    put('kick', [0, 4, 8, 11, 14]);
    put('clap', [4, 12]);
    for (let i = 0; i < total; i += 2) d.hat[i] = 'x';
    put('perc', [6, 9]);
  } else if (st.kind === 'dembow') {
    put('kick', [0, 4, 8, 12]);
    put('snare', [3, 6, 11, 14]);
    for (let i = 0; i < total; i += 2) d.hat[i] = 'x';
    put('perc', pick([[2, 10], [5, 13], [7]]));
  } else {
    put('kick', [0]);
    put('perc', [10]);
    for (let i = 4; i < total; i += 8) d.hat[i] = 'x';
  }
  if (st.cowbell || sloppy > 0.5) {
    const pat = pick([[0, 3, 6, 8, 11, 14], [0, 2, 4, 6, 8, 10, 12, 14], [2, 5, 8, 11, 14]]);
    put('cowbell', pat);
  }
  if (sloppy > 0.3) for (let i = 0; i < total; i++) if (r() < sloppy * 0.25) d[pick(['hat', 'perc', 'snare', 'kick'])][i] = 'x';

  // bass follows the kick and the chord of the bar
  const bass = [];
  for (let b = 0; b < bars; b++) {
    const rootNote = deg(prog[b], 1);
    if (st.kind === 'sparse') { bass.push([b * 16, rootNote, 16]); continue; }
    const kicks = [];
    for (let s = 0; s < 16; s++) if (d.kick[b * 16 + s] !== '.') kicks.push(s);
    kicks.forEach((s, i) => {
      const next = kicks[i + 1] ?? 16;
      const n = r() < 0.2 && i > 0 ? rootNote + pick([7, 12, -2]) : rootNote;
      bass.push([b * 16 + s, n, Math.max(1, st.kind === 'half' ? next - s : Math.min(3, next - s))]);
    });
  }

  // chords, one per bar
  const chordNotes = [];
  for (let b = 0; b < bars; b++) chordNotes.push([b * 16, [deg(prog[b], 3), deg(prog[b] + 2, 3), deg(prog[b] + 4, 3)], 16]);

  // melody: a two bar motif, answered with a small change
  const rhythm = pick([[0, 3, 6, 8, 11, 14], [0, 2, 4, 8, 10, 12], [0, 4, 6, 10, 12], [0, 6, 8, 14], [0, 3, 4, 7, 8, 11, 12]]);
  const notes = [];
  let cur = pick([0, 2, 4]);
  const motif = [];
  for (let b = 0; b < 2; b++) for (const s of rhythm) {
    cur = clamp(cur + pick([-2, -1, -1, 0, 1, 1, 2]), -2, 9);
    if (r() < 0.82) motif.push([b * 16 + s, cur]);
  }
  for (let half = 0; half < 2; half++) motif.forEach(([s, dg], i) => {
    const change = half === 1 && i >= motif.length - 2 ? pick([-1, 1, 2]) : 0;
    let m = deg(prog[Math.floor((s + half * 32) / 16)] * 0 + dg + change, 4);
    if (sloppy > 0.4 && r() < sloppy * 0.4) m += pick([1, -1, 6]);
    notes.push([s + half * 32, m, pick([1, 2, 2, 3])]);
  });

  const keyName = NAMES[root] + ' ' + (st.scale === 'major' ? 'major' : 'minor');
  return sanitizeBeat({
    title: pick(WORDS_A) + ' ' + pick(WORDS_B),
    bpm, key: keyName, swing: st.swing, bars, drums: Object.fromEntries(DRUMS.map((k) => [k, d[k].join('')])),
    bass, melody: { sound: sloppy > 0.6 ? pick(SOUNDS) : st.sound, notes },
    chords: { sound: st.kind === 'four' || st.kind === 'jersey' ? 'keys' : 'pad', notes: chordNotes },
    note: opts.note || '',
  });
}

// ---------- MIDI export (drag the file into GarageBand, FL, Logic, Ableton) ----------

const GM = { kick: 36, snare: 38, clap: 39, hat: 42, openhat: 46, perc: 37, cowbell: 56 };

function vlq(n) {
  const out = [n & 0x7f];
  while ((n >>= 7)) out.unshift((n & 0x7f) | 0x80);
  return out;
}
function track(name, events, extra = []) {
  events.sort((a, b) => a.t - b.t || a.d[0] - b.d[0]);
  const nameBytes = [...name].map((c) => c.charCodeAt(0) & 0x7f);
  const body = [0, 0xff, 0x03, nameBytes.length, ...nameBytes, ...extra];
  let last = 0;
  for (const e of events) { body.push(...vlq(e.t - last), ...e.d); last = e.t; }
  body.push(0, 0xff, 0x2f, 0);
  const len = body.length;
  return [0x4d, 0x54, 0x72, 0x6b, (len >>> 24) & 255, (len >>> 16) & 255, (len >>> 8) & 255, len & 255, ...body];
}

export function beatToMidi(beat, loops = 2) {
  const PPQ = 480, STEP = PPQ / 4, total = beat.bars * 16;
  const us = Math.round(60000000 / beat.bpm);
  const tempo = [0, 0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255];
  const tracks = [];
  const drumEv = [];
  const on = (arr, ch, t, note, len, vel) => {
    arr.push({ t, d: [0x90 | ch, note, vel] }, { t: t + len, d: [0x80 | ch, note, 0] });
  };
  for (let L = 0; L < loops; L++) {
    const base = L * total * STEP;
    for (const name of DRUMS) {
      const row = beat.drums[name];
      for (let i = 0; i < total; i++) {
        const c = row[i];
        if (c === '.') continue;
        const t = base + i * STEP;
        if (c === 'r') { on(drumEv, 9, t, GM[name], 30, 80); on(drumEv, 9, t + STEP / 2, GM[name], 30, 70); }
        else on(drumEv, 9, t, GM[name], 60, c === 'X' ? 120 : 96);
      }
    }
  }
  tracks.push(track('Drums', drumEv, tempo));
  const mk = (name, ch, notes) => {
    const ev = [];
    for (let L = 0; L < loops; L++) for (const [s, n, len] of notes) {
      const t = L * total * STEP + s * STEP;
      for (const m of Array.isArray(n) ? n : [n]) on(ev, ch, t, m, Math.max(30, len * STEP - 10), 100);
    }
    if (ev.length) tracks.push(track(name, ev));
  };
  mk('808 Bass', 0, beat.bass);
  mk('Melody ' + beat.melody.sound, 1, beat.melody.notes);
  mk('Chords ' + beat.chords.sound, 2, beat.chords.notes);
  const head = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, tracks.length, (PPQ >> 8) & 255, PPQ & 255];
  return new Uint8Array([...head, ...tracks.flat()]);
}

export function fileSafe(s) {
  return String(s).replace(/[^a-zA-Z0-9 ]/g, '').trim().replace(/\s+/g, '_').slice(0, 40) || 'beat';
}
