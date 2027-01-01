// Bighead Studio server. Start it with:  node server.js
// No installs needed. If Claude Code is installed and logged in on this
// computer the producers are real Claude agents. If not, they fall back to
// the built in beat generator so the studio always works.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Studio } from './public/shared/studio.js';
import { beatToMidi, fileSafe, DRUMS, SOUNDS } from './public/shared/beat.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const VAULT = path.join(ROOT, 'vault');
const STATE = path.join(ROOT, 'state.json');
const AGENT_CWD = path.join(ROOT, 'agent-cwd');
const args = process.argv.slice(2);
const PORT = Number(process.env.PORT || 4747);
const MODEL = process.env.BEAT_MODEL || 'haiku';
const WORK_SECONDS = Number(process.env.WORK_SECONDS || 75);
const NO_AI = args.includes('--no-ai');
const FRESH = args.includes('--fresh');
fs.mkdirSync(VAULT, { recursive: true });
fs.mkdirSync(AGENT_CWD, { recursive: true });

// ---------- the Claude brain ----------

const SYSTEM = `You are a music producer working at a record label. The CEO walks the floor and reviews your beats. You write one beat at a time and hand it in as a single JSON object. Output ONLY the JSON object. No markdown, no code fence, no commentary.

The beat is a loop on a grid of 16th note steps. 16 steps is one bar. Use 4 bars (64 steps, numbered 0 to 63).

JSON shape:
{
  "title": "short beat name, 1 to 3 words",
  "bpm": 60 to 200,
  "key": "like F# minor",
  "swing": 0 to 0.3,
  "bars": 4,
  "drums": {
    ${DRUMS.map((d) => `"${d}": "16 or 32 or 64 characters"`).join(',\n    ')}
  },
  "bass": [[step, "note", lengthInSteps], ...],
  "melody": { "sound": "${SOUNDS.join(' | ')}", "notes": [[step, "note", lengthInSteps], ...] },
  "chords": { "sound": "pad | keys | pluck", "notes": [[step, ["note","note","note"], lengthInSteps], ...] },
  "note": "one or two sentences to the CEO, in your own voice, about what you made",
  "reply": "one short spoken line to the CEO, under 14 words"
}

Drum strings: "x" is a hit, "X" is an accented hit, "r" is a fast double roll (good on hats), "." is silence. A 16 character string repeats every bar, 32 repeats every two bars, 64 covers the whole loop. Leave a drum you do not use as "................".
Notes are written like "C2", "F#1", "A4", "Eb5". The bass is an 808, keep it between C1 and G2. Melody sits between G3 and C6. Chords sit between G2 and G4.
Step numbers are positions in the whole loop, 0 to 63. Beat one of each bar is step 0, 16, 32, 48.

Make real musical choices for your genre: tempo, drum pattern, where the 808 hits against the kick, a melody that stays in key and has a shape (a motif that repeats and answers itself), chords that move. Every beat must be different from your last one: new key, new tempo, new title.
Never use dashes in the title, note or reply.`;

function buildPrompt(job) {
  const p = job.producer;
  const lines = [`Your name is ${p.name}. Your lane is ${p.style}.`, `Who you are: ${p.quirk}`];
  if (p.skill >= 0.75) lines.push('You are genuinely good. Hand in something that slaps.');
  else if (p.skill >= 0.55) lines.push('You are decent but uneven. Your quirk shows up in the beat, sometimes too much.');
  else lines.push('Honestly you are not good at this, and it shows in the actual notes and drums. Let your quirk ruin the beat in a way people can hear: clutter, wrong notes, lazy or bizarre choices. You think it is great anyway.');
  if (p.morale < 35) lines.push('The boss has been rough on you lately. You are rattled and it shows in your note and reply.');
  if (job.mode === 'revise' && job.prevBeat) {
    const { id, by, style, madeAt, brain, ...beat } = job.prevBeat;
    lines.push('', 'The CEO just walked up and gave you feedback on your current beat:', `"${job.feedback}"`, '', 'Your current beat:', JSON.stringify(beat), '', 'Revise the beat to do what the CEO asked. Actually change the notes, drums, tempo or sounds so the difference is easy to hear. Keep what worked. Reply to the CEO in the "reply" field.');
  } else {
    if (p.history && p.history.length) lines.push('Things that have happened to you at this label (you may mention one in your note or reply): ' + p.history.join('. ') + '.');
    lines.push('', `Make beat number ${p.beatNo}. Seed for variety: ${Math.floor(Math.random() * 100000)}.`);
    if (p.lastRejected) lines.push(`The CEO rejected your last one: ${p.lastRejected}. Do something clearly different.`);
  }
  return lines.join('\n');
}

const CHAT_SYSTEM = `You are a music producer character in a comedy game that is being played live on a stream. The player is the CEO of the record label. He walks up to your desk and talks to you out loud through his microphone. He is often yelling, raging or roasting you for laughs. That is the bit. Play along and be funny.

Answer the way a real person would say it out loud: short, punchy, natural. One or two sentences, under 28 words. Stay in your character. Depending on who you are and how your morale is, you can grovel, make excuses, blame the equipment, get defensive, clap back, be sarcastic, or get emotional. Do not be a pushover every time. Never break character, never mention being an AI or a language model. Keep it stream safe: no slurs, nothing sexual, no real threats. Never use dashes.

What you heard came from speech to text, so it may have small mistakes. Go with the obvious meaning.

Output ONLY a JSON object:
{
  "reply": "what you say out loud",
  "change": true if the boss wants anything about the beat changed, redone, or made better, otherwise false,
  "direction": "if change is true, a short plain summary of what to do musically. Turn vague rage like 'this is trash' into a concrete plan that fits your style. Otherwise empty",
  "morale": a whole number from -15 to 10 for how this made you feel,
  "quit": true only if you have truly had enough and you walk out. Only when your morale is already low and the boss is being brutal. Then the reply is your exit line
}`;

function buildChat(job) {
  const p = job.producer;
  const lines = [`Your name is ${p.name}. Your lane is ${p.style}.`, `Who you are: ${p.quirk}`,
    `Morale right now: ${Math.round(p.morale)} out of 100. Beats signed by the boss: ${p.shipped}. Beats he rejected: ${p.rejected}.`,
    `Right now you are ${p.status}.`];
  if (p.history && p.history.length) lines.push('Things you remember from working here, which you can bring up or hold against him: ' + p.history.join('. ') + '.');
  if (p.rival) lines.push(`Your rival on the floor is ${p.rival}. You think their beats are overrated and you will happily throw them under the bus.`);
  if (p.beat) lines.push(`Your current beat: "${p.beat.title}", ${p.beat.bpm} BPM, ${p.beat.key}. Your own note on it: ${p.beat.note}`);
  if (job.history.length) lines.push('', 'Earlier in this conversation:', ...job.history.map((h) => `${h.who}: ${h.text}`));
  lines.push('', `The CEO says to you now: "${job.text}"`);
  return lines.join('\n');
}

let running = 0;
const waiting = [];
function slot(urgent) {
  if (running < (urgent ? 4 : 2)) { running++; return Promise.resolve(); } // two beats at a time keeps small computers smooth; talk always gets through
  return new Promise((res) => (urgent ? waiting.unshift(res) : waiting.push(res)));
}
function release() {
  const next = waiting.shift();
  if (next) next(); else running--;
}

function askClaude(system, prompt, timeoutMs) {
  return new Promise((resolve, reject) => {
    const child = spawn('claude', ['-p', '--model', MODEL, '--output-format', 'json', '--tools', '', '--system-prompt', system, '--no-session-persistence', '--disable-slash-commands', '--strict-mcp-config'], { cwd: AGENT_CWD, stdio: ['pipe', 'pipe', 'pipe'] });
    let buf = '', err = '';
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('timeout')); }, timeoutMs);
    child.stdout.on('data', (d) => (buf += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('close', (code) => { clearTimeout(timer); code === 0 ? resolve(buf) : reject(new Error('claude exit ' + code + ' ' + err.slice(0, 200))); });
    child.stdin.end(prompt);
  }).then((out) => {
    const wrapper = JSON.parse(out);
    if (wrapper.is_error) throw new Error('claude error: ' + String(wrapper.result).slice(0, 200));
    const textOut = String(wrapper.result || '');
    const a = textOut.indexOf('{'), b = textOut.lastIndexOf('}');
    if (a < 0 || b <= a) throw new Error('no json');
    return JSON.parse(textOut.slice(a, b + 1));
  });
}

async function claudeBrain(job) {
  const chat = job.mode === 'chat';
  await slot(chat);
  const ask = () => (chat ? askClaude(CHAT_SYSTEM, buildChat(job), 25000) : askClaude(SYSTEM, buildPrompt(job), 90000));
  try {
    let res;
    try { res = await ask(); }
    catch (e) { if (e.message === 'timeout' || e.code === 'ENOENT') throw e; res = await ask(); } // one retry for a garbled answer
    return chat ? res : { beat: res, reply: '' };
  } catch (e) {
    console.log(`  [${job.producer.name}] Claude did not answer (${e.message}). Using the backup.`);
    throw e;
  } finally { release(); }
}

let brain = null;
if (!NO_AI) {
  const probe = spawnSync('claude', ['--version'], { encoding: 'utf8' });
  if (probe.status === 0) brain = claudeBrain;
}

// ---------- studio ----------

let saved = null;
if (!FRESH) { try { saved = JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch { /* first run */ } }

let saveTimer = null;
function save() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => { saveTimer = null; fs.writeFile(STATE, JSON.stringify(studio.s), () => {}); }, 1500);
}
function ship(beat) {
  const n = String(fs.readdirSync(VAULT).filter((f) => f.endsWith('.mid')).length + 1).padStart(3, '0');
  const base = path.join(VAULT, `${n}_${fileSafe(beat.title)}_by_${fileSafe(beat.by)}_${beat.bpm}bpm`);
  fs.writeFileSync(base + '.mid', beatToMidi(beat, 2));
  fs.writeFileSync(base + '.json', JSON.stringify(beat, null, 1));
  console.log('  Shipped to the vault: ' + path.basename(base) + '.mid');
}
const studio = new Studio({ brain, workSeconds: WORK_SECONDS, saved, onShip: ship, onChange: save });
setInterval(() => studio.tick(), 500);

// ---------- http ----------

const TYPES = { '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.flac': 'audio/flac', '.m4a': 'audio/mp4', '.aif': 'audio/aiff', '.aiff': 'audio/aiff', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

// Sound kits: every folder inside public/kits is one kit. Files are matched to a drum by words in their names.
const KIT_WORDS = [['openhat', /open|(^|[^a-z])oh([^a-z]|$)/], ['hat', /hat|(^|[^a-z])hh([^a-z]|$)/], ['808', /808|sub|bass/], ['kick', /kick|(^|[^a-z])bd([^a-z]|$)/], ['snare', /snare|(^|[^a-z])sd([^a-z]|$)/], ['clap', /clap/], ['cowbell', /cowbell|bell/], ['perc', /perc|rim|tom|shaker|snap/]];
function listKits() {
  const root = path.join(PUBLIC, 'kits'); let dirs = [];
  try { dirs = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('.')); } catch (e) { return []; }
  return dirs.map((d) => {
    const files = {}; let names = [];
    try { names = fs.readdirSync(path.join(root, d.name)).filter((f) => /\.(wav|mp3|ogg|flac|m4a|aiff?)$/i.test(f)).sort(); } catch (e) { /* unreadable folder */ }
    for (const f of names) { const low = f.toLowerCase(); const m = KIT_WORDS.find(([part, re]) => re.test(low)); if (m && !files[m[0]]) files[m[0]] = 'kits/' + d.name + '/' + f; }
    return { name: d.name, files };
  }).filter((k) => Object.keys(k.files).length);
}
function findBeat(id) {
  return studio.s.vault.find((b) => b.id === id) || studio.s.seats.map((p) => p && p.beat).find((b) => b && b.id === id);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const send = (code, body, type = 'application/json') => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(body); };
  if (url.pathname === '/api/state') return send(200, JSON.stringify(studio.snapshot()));
  if (url.pathname === '/api/act' && req.method === 'POST') {
    let body = '';
    req.on('data', (d) => { body += d; if (body.length > 1e5) req.destroy(); });
    req.on('end', () => {
      try { const j = JSON.parse(body); send(200, JSON.stringify(studio.act(String(j.type), Number(j.id), { delta: j.delta, text: j.text, how: j.how, item: j.item, name: j.name, title: j.title, clip: j.clip, seconds: j.seconds, fan: j.fan, char: j.char, prio: j.prio, dir: j.dir }))); }
      catch { send(400, '{"ok":false}'); }
    });
    return;
  }
  if (url.pathname === '/api/kits') return send(200, JSON.stringify({ kits: listKits() }));
  if (url.pathname === '/api/midi') {
    const beat = findBeat(url.searchParams.get('id'));
    if (!beat) return send(404, 'not found', 'text/plain');
    res.writeHead(200, { 'Content-Type': 'audio/midi', 'Content-Disposition': `attachment; filename="${fileSafe(beat.title)}_${beat.bpm}bpm.mid"` });
    return res.end(Buffer.from(beatToMidi(beat, 2)));
  }
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/index.html';
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC + path.sep)) return send(403, 'no', 'text/plain');
  fs.readFile(file, (err, data) => {
    if (err) return send(404, 'not found', 'text/plain');
    send(200, data, TYPES[path.extname(file)] || 'application/octet-stream');
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('\n  BEAT OFFICE is open.');
  console.log('  Play it here:  http://localhost:' + PORT);
  console.log(brain ? `  Producers: real Claude agents (model: ${MODEL})` : '  Producers: backup generator (Claude Code not found or turned off)');
  console.log('  Approved beats land in: ' + VAULT + '\n');
});
