// Bighead Studio accounts server. Runs on Railway (or anywhere Node 24 runs). No packages to install:
// it uses Node's built in web server, crypto and SQLite. The game itself stays a plain folder of files;
// this server only keeps accounts, the admin's live rooms and who is in line.
//
// Settings (environment variables):
//   PORT             set by the host
//   DATA_DIR         folder for the database file. On Railway, attach a volume and point this at it (for example /data)
//   ADMIN_EMAILS     comma separated emails that may open and run live sessions
//   ALLOWED_ORIGINS  comma separated sites allowed to call this server
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { clean } from '../public/shared/clean.js';
import { cleanChar } from '../public/shared/char.js';

const PORT = Number(process.env.PORT) || 4748;
const DATA_DIR = process.env.DATA_DIR || path.join(import.meta.dirname, 'data');
const ADMINS = new Set((process.env.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));
const ORIGINS = new Set((process.env.ALLOWED_ORIGINS || 'https://killbighead.com,http://killbighead.com,https://www.killbighead.com,http://www.killbighead.com,http://localhost:4747,http://127.0.0.1:4747').split(',').map((s) => s.trim()).filter(Boolean));
const SESSION_DAYS = 90;

fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, 'studio.db'));
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL, name TEXT NOT NULL,
    signed INTEGER NOT NULL DEFAULT 0, sent_home INTEGER NOT NULL DEFAULT 0, fired INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS saves (user_id INTEGER PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS rooms (code TEXT PRIMARY KEY, host_id INTEGER NOT NULL, mod_key TEXT NOT NULL, price INTEGER NOT NULL DEFAULT 0, pay_link TEXT NOT NULL DEFAULT '',
    open INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS entries (id INTEGER PRIMARY KEY, room TEXT NOT NULL, user_id INTEGER NOT NULL, name TEXT NOT NULL, title TEXT NOT NULL, kind TEXT NOT NULL,
    paid_as TEXT NOT NULL DEFAULT '', status TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS entries_room ON entries (room, status);
  CREATE INDEX IF NOT EXISTS entries_user ON entries (user_id, created_at);
`);
db.exec('CREATE TABLE IF NOT EXISTS wins (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, title TEXT NOT NULL, at INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS wins_user ON wins (user_id, at);');
for (const sql of [`ALTER TABLE users ADD COLUMN char TEXT NOT NULL DEFAULT ''`, `ALTER TABLE rooms ADD COLUMN priority_price INTEGER NOT NULL DEFAULT 0`, `ALTER TABLE entries ADD COLUMN priority INTEGER NOT NULL DEFAULT 0`]) try { db.exec(sql); } catch (e) { /* already there */ }
const q = (sql) => db.prepare(sql);
const now = () => Date.now();

// ---------- passwords and sessions ----------
const hashPass = (password, salt) => crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
function newSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  q('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(sha(token), userId, now() + SESSION_DAYS * 864e5);
  return token;
}
function userFor(req) {
  const m = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || '');
  if (!m) return null;
  const s = q('SELECT user_id, expires_at FROM sessions WHERE token_hash = ?').get(sha(m[1]));
  if (!s || s.expires_at < now()) return null;
  const u = q('SELECT * FROM users WHERE id = ?').get(s.user_id);
  if (u) u.token = m[1];
  return u || null;
}
const isAdmin = (u) => !!u && ADMINS.has(u.email);
const pub = (u) => ({ id: u.id, email: u.email, name: u.name, admin: isAdmin(u), signed: u.signed, sentHome: u.sent_home, fired: u.fired, char: u.char || '' });
function goodName(raw) {
  const n = clean(String(raw || '').slice(0, 20)).replace(/[^A-Za-z0-9_ ]/g, '').replace(/\s+/g, ' ').trim();
  return n.length >= 2 && !n.includes('*') ? n : '';
}

// ---------- slow down guessing ----------
const hits = new Map();
function limited(key, max, perMs) {
  const t = now(), list = (hits.get(key) || []).filter((x) => t - x < perMs);
  list.push(t); hits.set(key, list);
  return list.length > max;
}
setInterval(() => { const t = now(); for (const [k, v] of hits) if (!v.some((x) => t - x < 36e5)) hits.delete(k); q('DELETE FROM sessions WHERE expires_at < ?').run(t); }, 6e5).unref();

// ---------- rooms ----------
const CODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const pick = (n, set) => [...crypto.randomBytes(n)].map((b) => set[b % set.length]).join('');
const roomOut = (r, full) => ({ code: r.code, open: !!r.open, price: r.price, prio: r.priority_price, payLink: r.pay_link, ...(full ? { modKey: r.mod_key } : {}) });
const entryOut = (e) => ({ id: e.id, userId: e.user_id, name: e.name, title: e.title, kind: e.kind, paidAs: e.paid_as, status: e.status, prio: !!e.priority, at: e.created_at });
const LIVE = ['door', 'queued', 'seated']; // still in the building
const ENDS = { signed: 'signed', 'sent home': 'sent_home', fired: 'fired' };
const cleanLink = (v) => { const s = String(v || '').trim().slice(0, 300); return /^https:\/\/[^\s<>"']+$/.test(s) ? s : ''; };

// ---------- the web server ----------
function send(res, code, body, origin) {
  const h = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  if (origin) { h['Access-Control-Allow-Origin'] = origin; h['Vary'] = 'Origin'; h['Access-Control-Allow-Headers'] = 'Authorization, Content-Type'; h['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS'; h['Access-Control-Max-Age'] = '600'; }
  res.writeHead(code, h); res.end(body == null ? '' : JSON.stringify(body));
}
function readBody(req, max = 20000) {
  return new Promise((resolve, reject) => {
    let size = 0; const parts = [];
    req.on('data', (c) => { size += c.length; if (size > max) { reject(new Error('big')); req.destroy(); } else parts.push(c); });
    req.on('end', () => { try { resolve(parts.length ? JSON.parse(Buffer.concat(parts).toString('utf8')) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}
const fail = (code, error) => Object.assign(new Error(error), { code });

async function route(req, url, ip) {
  const p = url.pathname, M = req.method;
  if (M === 'GET' && p === '/health') return { ok: true, service: 'bighead-studio' };

  if (M === 'POST' && (p === '/api/signup' || p === '/api/login')) {
    if (limited('auth:' + ip, 12, 6e4)) throw fail(429, 'Too many tries. Wait a minute and try again.');
    const b = await readBody(req);
    const email = String(b.email || '').trim().toLowerCase().slice(0, 120), password = String(b.password || '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw fail(400, 'Enter a real email address.');
    if (p === '/api/signup') {
      if (password.length < 8 || password.length > 200) throw fail(400, 'Use a password with at least 8 characters.');
      const name = goodName(b.name);
      if (!name) throw fail(400, 'Pick a producer name: 2 to 20 letters or numbers, nothing vulgar.');
      if (q('SELECT 1 FROM users WHERE email = ?').get(email)) throw fail(409, 'That email already has an account. Sign in instead.');
      const salt = crypto.randomBytes(16).toString('hex');
      const r = q('INSERT INTO users (email, salt, hash, name, created_at) VALUES (?, ?, ?, ?, ?)').run(email, salt, hashPass(password, salt), name, now());
      const u = q('SELECT * FROM users WHERE id = ?').get(r.lastInsertRowid);
      return { token: newSession(u.id), user: pub(u) };
    }
    if (limited('login:' + email, 8, 3e5)) throw fail(429, 'Too many tries for that account. Wait five minutes.');
    const u = q('SELECT * FROM users WHERE email = ?').get(email);
    const got = hashPass(password.slice(0, 200), u ? u.salt : 'no such account'); // same work either way
    if (!u || !crypto.timingSafeEqual(Buffer.from(got, 'hex'), Buffer.from(u.hash, 'hex'))) throw fail(401, 'Wrong email or password.');
    return { token: newSession(u.id), user: pub(u) };
  }

  // public pages: the leaderboard and a fan's own page. Names and titles only, never an email.
  const fanOut = (u) => ({ id: u.id, name: u.name, signed: u.signed, sentHome: u.sent_home, fired: u.fired, char: u.char || '' });
  if (M === 'GET' && p === '/api/leaderboard') return { fans: q('SELECT * FROM users WHERE signed > 0 ORDER BY signed DESC, fired ASC, id ASC LIMIT 25').all().map(fanOut) };
  const fm = /^\/api\/fans\/(\d{1,9})$/.exec(p);
  if (M === 'GET' && fm) {
    const u = q('SELECT * FROM users WHERE id = ?').get(Number(fm[1]));
    if (!u) throw fail(404, 'No fan with that page.');
    const rank = u.signed > 0 ? q('SELECT COUNT(*) AS n FROM users WHERE signed > ?').get(u.signed).n + 1 : 0;
    return { fan: { ...fanOut(u), rank, since: u.created_at }, signed: q('SELECT title, at FROM wins WHERE user_id = ? ORDER BY id DESC LIMIT 20').all(u.id) };
  }
  const me = userFor(req);
  if (M === 'GET' && p === '/api/me') {
    if (!me) throw fail(401, 'Not signed in.');
    const history = q('SELECT title, status, created_at FROM entries WHERE user_id = ? ORDER BY id DESC LIMIT 20').all(me.id).map((e) => ({ title: e.title, result: e.status, at: e.created_at }));
    return { user: pub(me), history };
  }
  if (M === 'POST' && p === '/api/me') {
    if (!me) throw fail(401, 'Not signed in.');
    const b = await readBody(req);
    if (b.char !== undefined && b.name === undefined) { // the character they built
      const char = cleanChar(b.char);
      if (!char) throw fail(400, 'That character did not save. Try again.');
      q('UPDATE users SET char = ? WHERE id = ?').run(char, me.id);
      return { user: pub({ ...me, char }) };
    }
    const name = goodName(b.name);
    if (!name) throw fail(400, 'Pick a producer name: 2 to 20 letters or numbers, nothing vulgar.');
    q('UPDATE users SET name = ? WHERE id = ?').run(name, me.id);
    return { user: pub({ ...me, name }) };
  }
  // ----- the studio save: roster, vault, money and which producer has which sound kit. It follows the login to any device -----
  if (M === 'GET' && p === '/api/save') {
    if (!me) throw fail(401, 'Sign in first.');
    const row = q('SELECT data, updated_at FROM saves WHERE user_id = ?').get(me.id);
    return row ? { save: row.data, at: row.updated_at } : { save: null, at: 0 };
  }
  if (M === 'POST' && p === '/api/save') {
    if (!me) throw fail(401, 'Sign in first.');
    if (limited('save:' + me.id, 40, 6e4)) throw fail(429, 'Saving too fast.');
    let b; try { b = await readBody(req, 700000); } catch (e) { throw fail(413, 'That save is too big.'); }
    const data = typeof b.save === 'string' ? b.save : '';
    if (data.length < 2 || data.length > 600000) throw fail(400, 'Nothing to save.');
    try { const j = JSON.parse(data); if (!j || typeof j !== 'object' || !j.studio || !Array.isArray(j.studio.seats)) throw 0; } catch (e) { throw fail(400, 'That save does not look right.'); }
    const at = now();
    q('INSERT INTO saves (user_id, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at').run(me.id, data, at);
    return { ok: true, at };
  }
  if (M === 'POST' && p === '/api/logout') { if (me) q('DELETE FROM sessions WHERE token_hash = ?').run(sha(me.token)); return { ok: true }; }

  // ----- the admin's room -----
  if (M === 'GET' && p === '/api/rooms/mine') {
    if (!isAdmin(me)) throw fail(403, 'Only the studio owner can run a live session.');
    const r = q('SELECT * FROM rooms WHERE host_id = ? AND open = 1 ORDER BY created_at DESC').get(me.id);
    return { room: r ? roomOut(r, true) : null };
  }
  if (M === 'POST' && p === '/api/rooms') { // open a session, or carry on with the one already open
    if (!isAdmin(me)) throw fail(403, 'Only the studio owner can run a live session.');
    const b = await readBody(req);
    const price = Math.max(0, Math.min(500, Math.round(Number(b.price) || 0))), prio = Math.max(0, Math.min(500, Math.round(Number(b.prio) || 0))), link = cleanLink(b.payLink);
    let r = q('SELECT * FROM rooms WHERE host_id = ? AND open = 1 ORDER BY created_at DESC').get(me.id);
    if (r) q('UPDATE rooms SET price = ?, priority_price = ?, pay_link = ? WHERE code = ?').run(price, prio, link, r.code);
    else {
      let code; do { code = pick(5, CODE); } while (q('SELECT 1 FROM rooms WHERE code = ?').get(code));
      q('INSERT INTO rooms (code, host_id, mod_key, price, priority_price, pay_link, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(code, me.id, pick(12, 'abcdefghijkmnpqrstuvwxyz23456789'), price, prio, link, now());
      r = { code };
    }
    return { room: roomOut(q('SELECT * FROM rooms WHERE code = ?').get(r.code), true) };
  }
  const rm = /^\/api\/rooms\/([A-Z0-9]{5})(\/close|\/entries|\/entries\/(\d+))?$/.exec(p);
  if (rm) {
    const r = q('SELECT * FROM rooms WHERE code = ?').get(rm[1]);
    if (!r) throw fail(404, 'No room with that code.');
    const owner = isAdmin(me) && r.host_id === me.id;
    if (!rm[2] && M === 'GET') return { room: roomOut(r, owner) };
    if (rm[2] === '/close' && M === 'POST') {
      if (!owner) throw fail(403, 'Only the studio owner can close this session.');
      q('UPDATE rooms SET open = 0 WHERE code = ?').run(r.code);
      q(`UPDATE entries SET status = 'closed', updated_at = ? WHERE room = ? AND status IN ('door', 'queued', 'seated')`).run(now(), r.code);
      return { ok: true };
    }
    if (rm[2] === '/entries' && M === 'GET') {
      if (!owner) throw fail(403, 'Only the studio owner can see the line.');
      return { entries: q(`SELECT * FROM entries WHERE room = ? AND status IN ('door', 'queued', 'seated') ORDER BY id`).all(r.code).map(entryOut) };
    }
    if (rm[2] === '/entries' && M === 'POST') { // a fan sends in a beat (or comes back after a dropped connection)
      if (!me) throw fail(401, 'Sign in to take a desk.');
      if (!r.open) throw fail(410, 'That session has ended.');
      if (limited('entry:' + me.id, 20, 6e5)) throw fail(429, 'Slow down. Try again in a few minutes.');
      const b = await readBody(req);
      const title = clean(String(b.title || '').slice(0, 40)) || 'Untitled', kind = b.kind === 'video' ? 'video' : 'file', paidAs = clean(String(b.paidAs || '').slice(0, 40));
      const live = q(`SELECT * FROM entries WHERE room = ? AND user_id = ? AND status IN ('door', 'queued', 'seated') ORDER BY id DESC`).get(r.code, me.id);
      if (live) { // one seat per fan per session: a new beat from the same fan updates their place
        q('UPDATE entries SET title = ?, kind = ?, updated_at = ? WHERE id = ?').run(title, kind, now(), live.id);
        return { entry: entryOut({ ...live, title, kind }) };
      }
      if (q(`SELECT COUNT(*) AS n FROM entries WHERE room = ? AND status IN ('door', 'queued', 'seated')`).get(r.code).n >= 120) throw fail(429, 'The line is full right now. Try again soon.');
      const wantPrio = !!b.prio && r.priority_price > 0, status = r.price > 0 || wantPrio ? 'door' : 'queued';
      const ins = q('INSERT INTO entries (room, user_id, name, title, kind, paid_as, status, priority, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(r.code, me.id, me.name, title, kind, paidAs, status, wantPrio ? 1 : 0, now(), now());
      return { entry: entryOut(q('SELECT * FROM entries WHERE id = ?').get(ins.lastInsertRowid)) };
    }
    if (rm[3] && M === 'POST') { // the studio moves someone along: let in, seated, turned away, or the verdict
      if (!owner) throw fail(403, 'Only the studio owner can do that.');
      const e = q('SELECT * FROM entries WHERE id = ? AND room = ?').get(Number(rm[3]), r.code);
      if (!e) throw fail(404, 'No such entry.');
      const status = String((await readBody(req)).status || '');
      if (![...LIVE, 'denied', ...Object.keys(ENDS)].includes(status)) throw fail(400, 'Unknown status.');
      if (status === 'signed') { // signed fans keep the desk, so the entry stays live and the win is counted
        q('UPDATE users SET signed = signed + 1 WHERE id = ?').run(e.user_id);
        q('INSERT INTO wins (user_id, title, at) VALUES (?, ?, ?)').run(e.user_id, e.title, now());
        q(`UPDATE entries SET status = 'seated', updated_at = ? WHERE id = ?`).run(now(), e.id);
        return { entry: entryOut({ ...e, status: 'seated' }) };
      }
      if (ENDS[status] && LIVE.includes(e.status)) q(`UPDATE users SET ${ENDS[status]} = ${ENDS[status]} + 1 WHERE id = ?`).run(e.user_id);
      q('UPDATE entries SET status = ?, updated_at = ? WHERE id = ?').run(status, now(), e.id);
      return { entry: entryOut({ ...e, status }) };
    }
  }
  throw fail(404, 'Not found.');
}

// The game's own pages. This server can also be the website, so the site gets https from the same host as the accounts.
const PUBLIC = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.wav': 'audio/wav', '.mp3': 'audio/mpeg' };
function page(req, res) {
  let rel; try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { return false; }
  if (rel === '/health' || rel.startsWith('/api/')) return false;
  if (req.headers['x-forwarded-proto'] === 'http') { res.writeHead(301, { Location: 'https://' + req.headers.host + req.url }); res.end(); return true; }
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC + path.sep) || path.basename(file).startsWith('.')) { res.writeHead(403); res.end(); return true; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': file.includes(path.sep + 'vendor' + path.sep) || file.includes(path.sep + 'brand' + path.sep) ? 'public, max-age=86400' : 'public, max-age=60', 'X-Content-Type-Options': 'nosniff' });
    res.end(req.method === 'HEAD' ? undefined : data);
  });
  return true;
}

http.createServer(async (req, res) => {
  if ((req.method === 'GET' || req.method === 'HEAD') && page(req, res)) return;
  const origin = ORIGINS.has(req.headers.origin) ? req.headers.origin : '';
  if (req.method === 'OPTIONS') return send(res, origin ? 204 : 403, null, origin);
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  try {
    if (limited('all:' + ip, 240, 6e4)) throw fail(429, 'Too many requests.');
    send(res, 200, await route(req, new URL(req.url, 'http://x'), ip), origin);
  } catch (e) {
    if (!e.code) console.error(e);
    send(res, e.code || 500, { error: e.code ? e.message : 'Something went wrong on our side.' }, origin);
  }
}).listen(PORT, () => console.log(`Bighead Studio accounts server on port ${PORT}. Admins: ${ADMINS.size}. Data in ${DATA_DIR}`));
