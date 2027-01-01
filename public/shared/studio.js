// The studio simulation: who sits where, what they are working on, and what
// happens when the CEO approves, sends back, slaps or fires them.
// Runs on the server (with Claude as the brain) or right in the browser
// (with the built in generator) so a hosted copy works with no AI bill.

import { generateBeat, sanitizeBeat, STYLES } from './beat.js';
import { offlineChat, applyTweak, understand } from './offline.js';
import { clean } from './clean.js';
import { cleanChar } from './char.js';

export const STAGES = ['Digging for sounds', 'Programming drums', 'Tuning the 808', 'Writing the melody', 'Mixing down'];
const STAGE_SHARE = [0.12, 0.26, 0.2, 0.27, 0.15];

export const ROSTER = [
  { name: 'Milo', style: 'trap', skill: 0.85, quirk: 'Obsessed with dark bell melodies and sliding 808s. Thinks he is the next big thing.' },
  { name: 'Juno', style: 'lofi', skill: 0.8, quirk: 'Sleepy and relaxed. Makes dusty, warm, mellow loops. Never in a hurry.' },
  { name: 'Rico', style: 'drill', skill: 0.75, quirk: 'Aggressive sliding bass and skippy hats. Talks tough, gets nervous around the boss.' },
  { name: 'Tasha', style: 'rnb', skill: 0.9, quirk: 'Smooth and classy chords. The most reliable person on the floor and she knows it.' },
  { name: 'Benny', style: 'phonk', skill: 0.45, quirk: 'Puts cowbell on absolutely everything and will defend it to the death.' },
  { name: 'Priya', style: 'house', skill: 0.8, quirk: 'Four on the floor purist. Clean, bouncy, club ready.' },
  { name: 'Oz', style: 'rage', skill: 0.5, quirk: 'Everything is too loud and too fast. Loves distorted leads. Zero patience.' },
  { name: 'Lena', style: 'pluggnb', skill: 0.85, quirk: 'Sparkly, dreamy, pretty melodies over hard drums.' },
  { name: 'Cass', style: 'boombap', skill: 0.8, quirk: 'Old head. Swung drums, jazzy keys, complains about new music.' },
  { name: 'Dante', style: 'jersey', skill: 0.7, quirk: 'Bouncy club kicks. Cannot sit still. Very excited about everything.' },
  { name: 'Yuki', style: 'hyperpop', skill: 0.6, quirk: 'Chaotic, sugary and glitchy. Either genius or unlistenable, nothing in between.' },
  { name: 'Marlo', style: 'afro', skill: 0.85, quirk: 'Warm, sunny grooves with rolling percussion. Easygoing.' },
  { name: 'Nia', style: 'reggaeton', skill: 0.8, quirk: 'Dembow drums on everything. Confident and fast.' },
  { name: 'Theo', style: 'ambient', skill: 0.4, quirk: 'Barely uses drums. Calls it art. The boss usually hates it.' },
  { name: 'Zeke', style: 'trap', skill: 0.3, quirk: 'The intern. Way too many hi hat rolls, melodies that wander off key, tries very hard.' },
  { name: 'Ivy', style: 'drill', skill: 0.85, quirk: 'Cold, minimal and precise. Barely speaks.' },
  { name: 'Bo', style: 'boombap', skill: 0.35, quirk: 'Nephew of somebody important. Lazy two note melodies. Thinks every beat is a hit.' },
  { name: 'Kai', style: 'house', skill: 0.7, quirk: 'Festival energy. Big open hats and plucky hooks.' },
  { name: 'Remy', style: 'rnb', skill: 0.65, quirk: 'Romantic. Every beat is about his ex.' },
  { name: 'Sage', style: 'lofi', skill: 0.75, quirk: 'Study beats specialist. Soft keys, lazy swing, very polite.' },
];

const LINES = {
  slap: ['OW. Okay okay, going faster.', 'Hey! I was in the zone!', 'That is a workplace violation.', 'Ow! Bouncing it right now boss.', 'Calling human resources!', 'My headphones!', 'Fine! It is basically done anyway.'],
  ready: ['Boss, come hear this one.', 'Beat is ready. This one is special.', 'Done. Tell me that is not a hit.', 'Ready for review.', 'I cooked. Come listen.'],
  approved: ['LETS GO. Told you.', 'Thank you boss. Starting the next one.', 'Put that one on the wall.', 'Knew it.'],
  scrap: ['Say less. Starting a new one.', 'Different vibe, got it.', 'Scrapping it. Watch this.', 'Okay okay, fresh start.', 'New one coming, boss.'],
  rejected: ['Seriously? Fine, new one.', 'You will regret passing on that.', 'Okay. Starting over.', 'That one hurt, not gonna lie.'],
  hired: ['First day. Happy to be here!', 'New guy here. Where is the coffee?', 'I will not let you down boss.', 'Just got the keycard. Lets work.'],
  fired: ['You cannot be serious.', 'This label is going nowhere without me!', 'I have a family!', 'My lawyer will hear about this.'],
  quit: ['I quit. I am taking my drum kit.', 'I do not need this. Another label already called.', 'That is it. I am out.'],
  scared: ['Head down. Just keep working.', 'Did you see that?', 'I am working, I am working!'],
  weapon: ['NOT THE FACE!', 'I am calling my lawyer!', 'Tell my mom I made one good beat!', 'This is NOT in my contract!', 'AAAAAH!', 'I knew I should have stayed at my old label!'],
  chicken: ['Was that a CHICKEN?', 'Squeak yourself, boss.', 'Okay that one was just disrespectful.', 'Why is it wet?'],
  announce: ['Yes boss.', 'Heard you loud and clear.', 'Changing it right now.', 'On it, on it!'],
  backtalk: ['Okay okay, I hear you boss.', 'You are right. I will fix it.', 'Please stop yelling, I am fragile.', 'Respectfully, I think it slaps. But fine.', 'Yes boss. Whatever you say boss.'],
  talk: ['Got it boss. On it.', 'Say less. Fixing it now.', 'Heard. Give me a minute.', 'Okay, I see the vision.'],
};
LINES.hype = ['Okay that one is hard.', 'Who made that? Send me the kit.', 'That is a hit, no question.', 'I hate how good that is.', 'Run it back!'];
LINES.hate = ['Mid.', 'My little cousin makes better beats.', 'Turn that off please.', 'That is what we are signing now?', 'I have heard ringtones harder than that.'];
LINES.strike = ['STRIKE! No beats until we get respect!', 'We are not working like this.', 'Pay up or the keyboards stay off.', 'Solidarity!'];
LINES.horn = ['MY EARS!', 'Okay okay, faster, got it!', 'Who gave him an air horn?'];

// What the label can buy from the laptop in the CEO office.
export const RIVAL = 'Graveyard Shift Records';
export const SHOP = [
  { key: 'gear', name: 'Studio gear upgrade', cost: 15000, info: 'Every producer cooks 30 percent faster', once: true },
  { key: 'pizza', name: 'Pizza party', cost: 3000, info: 'Morale up 30 for everyone on the floor' },
  { key: 'horn', name: 'Air horn', cost: 6000, info: 'Press 5 on the floor and everyone rushes their beat', once: true },
  { key: 'goldbat', name: 'Solid gold bat', cost: 12000, info: 'The bat on the wall, but gold', once: true },
  { key: 'disco', name: 'Disco lights', cost: 8000, info: 'The light strips cycle colors', once: true },
];
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');

const say = (k) => LINES[k][Math.floor(Math.random() * LINES[k].length)];

// every word a fan types passes through the filter in clean.js
export class Studio {
  // brain(job) resolves to { beat, reply } or throws. May be null for backup only.
  constructor({ brain = null, workSeconds = 75, seats = 8, saved = null, onShip = null, onChange = null } = {}) {
    this.brain = brain;
    this.workSeconds = workSeconds;
    this.onShip = onShip;
    this.onChange = onChange;
    this.s = saved && saved.seats && saved.seats.length === seats ? saved : {
      seats: new Array(seats).fill(null),
      vault: [], stats: { shipped: 0, rejected: 0, fired: 0, slaps: 0, quits: 0 },
      nextId: 1, nextEvent: 1, events: [],
    };
    const now = Date.now();
    if (this.s.money == null) this.s.money = 5000;
    this.s.upgrades = this.s.upgrades || {};
    this.s.queue = this.s.queue || [];
    this.s.firedAt = this.s.firedAt || [];
    this.s.director = null;
    this.s.goal = this.s.goal || { no: 1, base: 0, target: 6 };
    this.s.subs = []; this.s.board = this.s.board || []; this.s.bench = this.s.bench || []; this.s.fan = !!this.s.fan;
    this.s.nextDirectorAt = now + 150000;
    this.lastTick = now;
    this.s.seats.forEach((p, i) => {
      if (!p) this.s.seats[i] = { empty: true, hireAt: now + 600 * i };
      else if (p.sub) this.s.seats[i] = { empty: true, hireAt: now + 600 * i }; // a fan's audio lives in the open game tab, so after a restart their desk is free again
      else if (!p.empty && p.status !== 'reported') this.startBeat(p, 'new'); // resume after a restart
    });
  }

  event(type, p, text = '') {
    this.s.events.push({ id: this.s.nextEvent++, t: Date.now(), type, pid: p.id, seat: p.seat, name: p.name, text });
    if (this.s.events.length > 40) this.s.events.shift();
  }
  work() { return this.workSeconds * (this.s.upgrades.gear ? 0.7 : 1); }
  news(text, bad = false) { this.s.news = { id: (this.s.news ? this.s.news.id : 0) + 1, text, bad }; }
  memo(p, text) { p.history = (p.history || []).filter((h) => h !== text).concat(text).slice(-8); }
  crew() { return this.s.seats.filter((p) => p && !p.empty); }
  speak(p, line) { p.line = line; p.lineAt = Date.now(); }
  find(id) { return this.s.seats.find((p) => p && !p.empty && p.id === id); }

  // A viewer who sent in their own beat takes the desk, beat already finished and waiting.
  hireSub(seat, sb) {
    const p = {
      viewer: true, sub: true, rival: '', history: [], id: this.s.nextId++, seat, name: sb.name, style: 'trap', tag: 'Viewer', char: sb.char || '',
      quirk: 'A viewer of the stream who sent in their own beat and badly wants the boss to sign it. Nervous, hopeful, a little cocky.', skill: 0.5,
      look: Math.floor(Math.random() * 1e6), morale: 70, shipped: 0, rejected: 0, beatNo: 1, status: 'reported', ready: true,
      stage: 0, line: '', lineAt: 0, chat: [], brain: 'viewer', job: 1,
    };
    const row = '.'.repeat(64);
    p.beat = { id: 'sub_' + p.id, title: sb.title, bpm: 120, key: 'audio file', swing: 0, bars: 4, clip: sb.clip, seconds: sb.seconds,
      drums: { kick: row, snare: row, clap: row, hat: row, openhat: row, perc: row, cowbell: row }, bass: [], melody: { sound: 'bell', notes: [] }, chords: { sound: 'pad', notes: [] },
      note: 'Sent in by ' + sb.name + '. Their own work, made outside the building.', by: sb.name, style: 'Viewer submission', madeAt: Date.now(), brain: 'viewer' };
    this.s.seats[seat] = p;
    this.speak(p, ['Boss, I sent this in myself. Please listen.', 'This is my best one. Be honest.', 'I made this in my bedroom. It is a hit.', 'Thank you for the chance. Press play.'][Math.floor(Math.random() * 4)]);
    this.event('hired', p, p.line);
  }
  score(p, result) { this.s.board.unshift({ name: p.name, title: p.beat ? p.beat.title : p.lastTitle || '', clip: p.beat ? p.beat.clip : p.lastClip || '', result, at: Date.now() }); if (this.s.board.length > 40) this.s.board.pop(); }

  hire(seat) {
    if (this.s.subs.length) return this.hireSub(seat, this.s.subs.shift());
    const back = this.s.fan ? -1 : this.s.bench.findIndex((x) => x.seat === seat);
    if (back >= 0) { const x = this.s.bench.splice(back, 1)[0]; if (x.stageEndsAt) x.stageEndsAt += Date.now() - x.benchedAt; this.s.seats[seat] = x; return; }
    const taken = new Set(this.s.seats.filter((p) => p && !p.empty).map((p) => p.name));
    const pool = ROSTER.filter((r) => !taken.has(r.name) && r.name !== this.s.lastGone);
    const r = pool[Math.floor(Math.random() * pool.length)] || ROSTER[0];
    const viewer = this.s.queue.shift();
    const others = this.crew().map((x) => x.name);
    const p = {
      viewer: !!viewer, rival: others.length ? others[Math.floor(Math.random() * others.length)] : '', history: [],
      id: this.s.nextId++, seat, name: viewer || r.name, style: r.style, tag: STYLES[r.style].label, quirk: (viewer ? 'A viewer from the stream chat who got hired on the spot and cannot believe it. ' : '') + r.quirk, skill: r.skill,
      look: Math.floor(Math.random() * 1e6), morale: 75, shipped: 0, rejected: 0, beatNo: 0, status: 'working',
      stage: 0, beat: null, line: '', lineAt: 0, chat: [], brain: this.brain ? 'claude' : 'backup',
    };
    this.s.seats[seat] = p;
    for (const x of this.crew()) if (!x.rival && x.id !== p.id) x.rival = p.name;
    this.speak(p, say('hired'));
    this.event('hired', p, p.line);
    this.startBeat(p, 'new');
  }

  startBeat(p, mode, feedback = '') {
    if (p.sub) { if (p.beat) { p.lastClip = p.beat.clip; p.lastTitle = p.beat.title; } p.beat = null; p.status = 'waiting'; p.ready = false; p.again = false; return; } // a signed viewer keeps the desk and can send another beat
    const prev = p.beat;
    const job = ++p.job || (p.job = 1);
    p.status = mode === 'revise' ? 'revising' : 'working';
    p.stage = 0;
    p.rush = false;
    p.startedAt = Date.now();
    p.stageEndsAt = Date.now() + this.work() * 1000 * STAGE_SHARE[0] * (mode === 'revise' ? 0.5 : 1);
    p.speed = mode === 'revise' ? 0.5 : 1;
    p.ready = false;
    if (mode === 'new') { p.beat = null; p.beatNo++; }
    const backup = () => {
      const sloppy = Math.max(0, 1 - p.skill - 0.2) + (p.morale < 30 ? 0.2 : 0);
      // a revision keeps the same idea (same seed) and applies what the boss asked for
      if (mode !== 'revise' || !p.seed) { p.seed = (Date.now() ^ (p.id * 7919) ^ (p.beatNo * 104729)) >>> 0; if (mode !== 'revise') p.tweaks = p.pending ? [p.pending] : []; }
      p.pending = null;
      const b = sanitizeBeat(generateBeat(p.style, p.seed, { sloppy })) || generateBeat(p.style, p.seed, { sloppy });
      for (const tw of p.tweaks || []) applyTweak(b, tw);
      b.note = mode === 'revise' ? (p.lastAsk ? 'Changed it like you asked: ' + p.lastAsk + '.' : 'Reworked it like you asked.') : p.freshAsk ? 'Made it like you asked: ' + p.freshAsk + '. ' + STYLES[p.style].label + ' at ' + b.bpm + '.' : 'Quick one off the top. ' + STYLES[p.style].label + ' at ' + b.bpm + '.';
      if (mode !== 'revise') p.freshAsk = '';
      return { beat: b, reply: '' };
    };
    const land = (res, brainName) => {
      if (p.job !== job || !this.find(p.id)) return; // fired or restarted meanwhile
      const beat = sanitizeBeat(res && res.beat) || backup().beat;
      beat.id = p.id + '_' + p.beatNo + '_' + job;
      beat.by = p.name; beat.style = p.tag; beat.madeAt = Date.now(); beat.brain = brainName;
      p.beat = beat; p.ready = true; p.brain = brainName;
      if (res && res.reply) { this.speak(p, String(res.reply).slice(0, 160)); this.event('said', p, p.line); }
      this.changed();
    };
    if (!this.brain) { setTimeout(() => land(backup(), 'backup'), 400); return; }
    const jobInfo = {
      mode, feedback, prevBeat: mode === 'revise' ? prev : null,
      producer: { name: p.name, style: p.tag, quirk: p.quirk, skill: p.skill, morale: p.morale, beatNo: p.beatNo, lastRejected: p.lastRejected || '', history: p.history || [], rival: p.rival || '' },
    };
    Promise.resolve().then(() => this.brain(jobInfo)).then((res) => land(res, 'claude'), () => land(backup(), 'backup'));
  }

  tick() {
    const now = Date.now();
    let dirty = this.s.fan ? false : this.direct(now); // no poaching or strikes while the fans are in
    const gap = now - this.lastTick; this.lastTick = now;
    const striking = this.s.director && this.s.director.type === 'strike';
    this.s.seats.forEach((p, i) => {
      if (striking && !p.empty && (p.status === 'working' || p.status === 'revising')) { p.stageEndsAt += gap; return; }
      if (p.empty) { if (now >= p.hireAt && (!this.s.fan || this.s.subs.length)) { this.hire(i); dirty = true; } return; }
      if (p.status !== 'working' && p.status !== 'revising') return;
      if (now < p.stageEndsAt) return;
      if (p.stage === 0 && !p.ready) return; // still waiting on the brain
      if (p.stage < STAGES.length - 1) {
        p.stage++;
        p.stageEndsAt = now + this.work() * 1000 * STAGE_SHARE[p.stage] * p.speed * (p.rush ? 0.12 : 1);
      } else {
        p.status = 'reported';
        this.speak(p, say('ready'));
        this.event('ready', p, p.line);
      }
      dirty = true;
    });
    if (dirty) this.changed();
  }

  // The director throws things at the boss every few minutes.
  direct(now) {
    const d = this.s.director;
    if (d) {
      if (now < d.until) return false;
      const p = d.pid ? this.find(d.pid) : null;
      this.s.director = null;
      this.s.nextDirectorAt = now + 150000 + Math.random() * 120000;
      if (d.type === 'poach' && p) { this.s.stats.quits++; this.leave(p, 'quit', 'The other label made a real offer. I am out.'); this.news(p.name + ' left for ' + (this.s.rivalMet ? RIVAL : 'the rival label'), true); }
      else if (d.type === 'raise' && p) { p.morale = Math.max(0, p.morale - 25); this.memo(p, 'I asked for a raise and the boss ignored me'); this.speak(p, 'Wow. Okay. Noted.'); this.event('said', p, p.line); this.news(p.name + ' did not get the raise and is not happy', true); }
      else if (d.type === 'strike') this.news('The strike is over. Back to work');
      else if (d.type === 'request') this.news('The rapper got tired of waiting and left', true);
      return true;
    }
    if (now < this.s.nextDirectorAt) return false;
    const crew = this.crew();
    if (crew.length < 3) return false;
    const pick = (a) => a[Math.floor(Math.random() * a.length)];
    let roll = Math.random();
    if (this.s.goal.no < 2 && roll < 0.3) roll = 0.4; // nobody poaches a label with no hits yet
    const rivalName = this.s.rivalMet ? RIVAL : 'A rival label';
    const mk = (o) => { this.s.director = { id: (this.s.dirId = (this.s.dirId || 0) + 1), ...o }; };
    if (roll < 0.3) {
      const p = pick(crew.filter((x) => x.shipped > 0 || x.skill >= 0.6).concat(crew.slice(0, 1)));
      mk({ type: 'poach', pid: p.id, name: p.name, cost: 3000, until: now + 45000, text: rivalName + ' is trying to poach ' + p.name + '. Counter offer for ' + money(3000) + '?' });
      this.speak(p, 'Boss, another label just called me.'); this.event('said', p, p.line);
    } else if (roll < 0.55) {
      const p = pick(crew);
      mk({ type: 'raise', pid: p.id, name: p.name, cost: 2000, until: now + 45000, text: p.name + ' is asking for a raise of ' + money(2000) });
      this.speak(p, 'Boss. We need to talk about my pay.'); this.event('said', p, p.line);
    } else if (roll < 0.82) {
      const p = pick(crew);
      mk({ type: 'request', style: p.style, tag: p.tag, until: now + 180000, text: 'A rapper is in the lobby asking for a ' + p.tag + ' beat. The next one you sign pays double' });
    } else {
      mk({ type: 'alarm', until: now + 20000, text: 'Fire alarm. Everybody is rushing their beats' });
      for (const x of crew) if (x.status === 'working' || x.status === 'revising') { x.rush = true; x.stageEndsAt = Math.min(x.stageEndsAt, now + 2500); }
    }
    return true;
  }

  changed() { if (this.onChange) this.onChange(); }

  leave(p, type, line) {
    this.speak(p, line || say(type));
    this.event(type === 'weapon' ? 'fired' : type, p, p.line);
    this.s.lastGone = p.name;
    this.s.seats[p.seat] = { empty: true, hireAt: Date.now() + 7000 };
    for (const o of this.s.seats) {
      if (o.empty) continue;
      o.morale = Math.max(5, o.morale - 4);
      if (type === 'weapon') this.memo(o, 'I watched the boss knock ' + p.name + ' out of their chair with a weapon');
      else if (type === 'fired') this.memo(o, 'I watched the boss fire ' + p.name);
      if (o.status === 'working' || o.status === 'revising') { o.speed *= 0.7; if (Math.random() < 0.4) this.speak(o, say('scared')); }
    }
  }

  // The boss changed the brief: rework the current beat, or restart if there is nothing yet.
  // Every change the boss asks for is kept and applied again each time the beat is reworked, so they stack up.
  noteTweak(p, tw) {
    // "bring the hats back": forget the earlier request that took them out
    if (tw.restore && tw.restore.length) p.tweaks = (p.tweaks || []).map((o) => (o.ops ? { ...o, ops: o.ops.filter((q) => !((q[0] === 'remove' && (tw.restore.includes(q[1]) || q[1] === 'drums')) || q[0] === 'solo' || q[0] === 'gap')) } : o));
    if (tw.reset) p.tweaks = [];
    else if (tw.undo) p.tweaks = (p.tweaks || []).slice(0, -1);
    if ((tw.ops && tw.ops.length) || tw.style) p.tweaks = (p.tweaks || []).concat(tw).slice(-14);
  }
  redirect(p, textIn) {
    if (p.sub) return; // their beat is a finished file, there is nothing to rework
    if (!this.brain) { const u = understand(textIn, p); if (u.change && !u.fresh) { if (u.tweak.style && STYLES[u.tweak.style]) { p.style = u.tweak.style; p.tag = STYLES[p.style].label; } p.lastAsk = u.did.join(', '); this.noteTweak(p, u.tweak); } }
    if (p.beat) this.startBeat(p, 'revise', textIn);
    else { p.lastRejected = '(boss gave direction for this beat: ' + textIn + ')'; this.startBeat(p, 'new'); p.beatNo--; }
  }

  // The boss is talking (or yelling) at a producer. They answer fast, in character,
  // and decide whether it means the beat has to change.
  talkTo(p, textIn) {
    p.chat = (p.chat || []).concat({ who: 'CEO', text: textIn }).slice(-8);
    // No Claude connected (or it failed): the built in listener reads what was said and answers that.
    const fallback = () => {
      if (!this.find(p.id)) return;
      const res = offlineChat(textIn, p);
      if (p.sub) { res.change = res.fresh = false; if (/change|sped|slowed|cut|added|switch|pushed|pulled|made it|stripped|filled|Starting|Scrapping|slate|Another one/i.test(res.reply)) res.reply = 'It is already bounced, boss. I can only send you what I made. Is it getting signed or not?'; }
      p.chat = p.chat.concat({ who: p.name, text: res.reply }).slice(-8);
      p.morale = Math.max(0, Math.min(100, p.morale + res.morale));
      if (res.quit) { this.s.stats.quits++; this.leave(p, 'quit', res.reply); this.changed(); return; }
      this.speak(p, res.reply);
      this.event('reply', p, res.reply);
      if (res.fresh) { p.lastRejected = p.beat ? p.beat.title : ''; if (res.tweak.style && STYLES[res.tweak.style]) { p.style = res.tweak.style; p.tag = STYLES[p.style].label; } p.pending = res.tweak; p.freshAsk = res.direction || ''; this.startBeat(p, 'new'); }
      else if (res.change) {
        if (res.tweak.style && STYLES[res.tweak.style]) { p.style = res.tweak.style; p.tag = STYLES[p.style].label; }
        p.lastAsk = res.direction;
        this.noteTweak(p, res.tweak);
        if (p.beat) this.startBeat(p, 'revise', textIn); // still cooking otherwise: it lands in this beat
      }
      this.changed();
    };
    if (!this.brain) { setTimeout(fallback, 700 + Math.random() * 600); return; }
    const info = {
      mode: 'chat', text: textIn, history: p.chat.slice(0, -1),
      producer: { name: p.name, style: p.tag, quirk: p.quirk, skill: p.skill, morale: p.morale, shipped: p.shipped, rejected: p.rejected, history: p.history || [], rival: p.rival || '', money: this.s.money,
        status: p.status === 'reported' ? 'finished a beat and waiting for review' : 'in the middle of making a beat', beat: p.beat ? { title: p.beat.title, bpm: p.beat.bpm, key: p.beat.key, note: p.beat.note } : null },
    };
    Promise.resolve().then(() => this.brain(info)).then((res) => {
      if (!this.find(p.id)) return;
      const reply = String((res && res.reply) || say('backtalk')).slice(0, 220);
      p.chat = p.chat.concat({ who: p.name, text: reply }).slice(-8);
      p.morale = Math.max(0, Math.min(100, p.morale + Math.max(-15, Math.min(10, Math.round(Number(res.morale) || 0)))));
      if ((res.quit && p.morale < 40) || p.morale <= 0) { this.s.stats.quits++; this.leave(p, 'quit', reply); }
      else {
        this.speak(p, reply);
        this.event('reply', p, reply);
        if (res.change) this.redirect(p, String(res.direction || textIn).slice(0, 300) + ' (the boss said: "' + textIn.slice(0, 200) + '")');
      }
      this.changed();
    }, fallback);
  }

  act(type, id, payload = {}) {
    if (type === 'announce') {
      const textIn = String(payload.text || '').slice(0, 400).trim();
      const crew = this.s.seats.filter((x) => !x.empty);
      if (!textIn || !crew.length) return { ok: false };
      crew.forEach((x, i) => { this.redirect(x, textIn); if (i % 3 === 0) { this.speak(x, say('announce')); this.event('reply', x, x.line); } });
      this.changed();
      return { ok: true };
    }
    if (type === 'buy') {
      const it = SHOP.find((x) => x.key === payload.item);
      if (!it || this.s.money < it.cost || (it.once && this.s.upgrades[it.key])) return { ok: false };
      this.s.money -= it.cost;
      if (it.key === 'pizza') { for (const x of this.crew()) { x.morale = Math.min(100, x.morale + 30); this.memo(x, 'The boss threw a pizza party'); } }
      else this.s.upgrades[it.key] = true;
      this.news('Bought: ' + it.name);
      this.changed();
      return { ok: true };
    }
    if (type === 'horn') {
      if (!this.s.upgrades.horn) return { ok: false };
      this.crew().forEach((x, i) => {
        x.morale = Math.max(5, x.morale - 3);
        if (x.status === 'working' || x.status === 'revising') { x.rush = true; x.stageEndsAt = Math.min(x.stageEndsAt, Date.now() + 1800); }
        if (i % 3 === 0) this.speak(x, say('horn'));
      });
      this.changed();
      return { ok: true };
    }
    if (type === 'bonus') { this.s.money += 10000; this.news('Album bonus: $10,000'); this.changed(); return { ok: true }; }
    if (type === 'casino') { const d = Math.max(-100000, Math.min(100000, Math.round(Number(payload.delta) || 0))); this.s.money = Math.max(0, this.s.money + d); if (Math.abs(d) >= 5000) this.news(d > 0 ? 'The boss won ' + money(d) + ' upstairs' : 'The boss lost ' + money(-d) + ' upstairs'); this.changed(); return { ok: true }; }
    if (type === 'snack') { this.s.money = Math.max(0, this.s.money - 5); this.changed(); return { ok: true }; }
    if (type === 'queue') {
      const name = String(payload.name || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 20);
      if (!name || this.s.queue.includes(name) || this.s.queue.length >= 20 || this.crew().some((x) => x.name === name)) return { ok: false };
      this.s.queue.push(name);
      this.changed();
      return { ok: true };
    }
    if (type === 'counter') {
      const d = this.s.director;
      if (!d || !d.cost || this.s.money < d.cost) return { ok: false };
      this.s.money -= d.cost;
      const x = d.pid ? this.find(d.pid) : null;
      if (d.type === 'strike') { for (const y of this.crew()) y.morale = Math.min(100, y.morale + 15); this.news('You paid the crew ' + money(d.cost) + '. Strike over'); }
      else if (x) {
        x.morale = Math.min(100, x.morale + (d.type === 'raise' ? 20 : 15));
        this.memo(x, d.type === 'raise' ? 'The boss gave me a raise when I asked' : 'The boss paid to keep me when a rival label called');
        this.speak(x, d.type === 'raise' ? 'Thank you boss. You will not regret it.' : 'Okay. I am staying. For now.'); this.event('reply', x, x.line);
        this.news(x.name + ' is staying. Cost you ' + money(d.cost));
      }
      this.s.director = null; this.s.nextDirectorAt = Date.now() + 150000 + Math.random() * 120000;
      this.changed();
      return { ok: true };
    }
    if (type === 'flush') { // the game tab was reloaded: fan audio and connections are gone, so their desks and the line are cleared
      this.s.subs = []; this.s.seats.forEach((x, i) => { if (!x.empty && x.sub) this.s.seats[i] = { empty: true, hireAt: Date.now() + 900 }; }); this.changed();
      return { ok: true };
    }
    if (type === 'subMove' || type === 'subDrop') { // the boss runs the line: up, down, straight to the front, or out
      const i = this.s.subs.findIndex((x) => x.clip === payload.clip); if (i < 0) return { ok: false };
      const [it] = this.s.subs.splice(i, 1);
      if (type === 'subMove') this.s.subs.splice(payload.dir === 0 ? 0 : Math.max(0, Math.min(this.s.subs.length, i + (payload.dir < 0 ? -1 : 1))), 0, it);
      this.changed(); return { ok: true };
    }
    if (type === 'submit') {
      let name = clean(String(payload.name || '').slice(0, 20)).replace(/[^A-Za-z0-9_ *]/g, '').trim() || 'Viewer';
      if (name.includes('****')) name = 'Viewer ' + (this.s.nextId % 1000); // a vulgar name is not shown at all
      const title = clean(String(payload.title || '').slice(0, 40)) || 'Untitled';
      if (this.s.subs.length >= 64 || !payload.clip) return { ok: false };
      const sub = { name, title, clip: String(payload.clip).slice(0, 40), seconds: Number(payload.seconds) || 0, char: cleanChar(payload.char), prio: !!payload.prio };
      if (sub.prio) { let at = 0; while (at < this.s.subs.length && this.s.subs[at].prio) at++; this.s.subs.splice(at, 0, sub); } // priority seats go ahead of the regular line
      else this.s.subs.push(sub);
      const free = this.s.seats.find((x) => x.empty); if (free) free.hireAt = Math.min(free.hireAt, Date.now() + 800);
      this.changed();
      return { ok: true };
    }
    if (type === 'mode') {
      const fan = !!payload.fan, now = Date.now();
      if (fan === this.s.fan) return { ok: true };
      this.s.fan = fan;
      if (fan) { // the AI staff steps out, exactly as they are, and the desks open up for fans
        this.s.director = null;
        this.s.seats.forEach((x, i) => { if (!x.empty && !x.sub) { x.benchedAt = now; this.s.bench.push(x); this.s.seats[i] = { empty: true, hireAt: now + 900 + i * 500 }; } });
        this.news('Fan mode. The staff stepped out and the desks are open to the fans');
      } else { // the staff comes back to any desk a fan is not sitting at
        for (const x of this.s.bench) {
          if (!this.s.seats[x.seat].empty) continue;
          if (x.stageEndsAt) x.stageEndsAt += now - x.benchedAt;
          x.lineAt = 0; this.s.seats[x.seat] = x;
        }
        this.s.bench = this.s.bench.filter((x) => this.s.seats[x.seat] !== x); // anyone whose desk a fan still has waits for it
        this.s.seats.forEach((x, i) => { if (x.empty) x.hireAt = now + 1500 + i * 600; });
        this.news('The staff is back at their desks');
      }
      this.changed();
      return { ok: true };
    }
    if (type === 'round') {
      if (!this.s.subs.length) return { ok: false };
      // the staff clocks out and the viewers take every desk they can fill
      let n = 0;
      this.s.seats.forEach((x, i) => { if (!x.empty && !x.sub && n < this.s.subs.length) { this.s.seats[i] = { empty: true, hireAt: Date.now() + 900 + n * 1100 }; n++; } });
      this.news('Viewer round. The staff clocked out and the viewers are walking in');
      this.changed();
      return { ok: true };
    }
    const p = this.find(id);
    if (!p) return { ok: false };
    if (p.sub && type === 'scrap') { // second chance: the boss is not sold yet, so the fan keeps the desk and sends another one
      if (p.beat) { p.lastClip = p.beat.clip; p.lastTitle = p.beat.title; }
      p.beat = null; p.status = 'waiting'; p.ready = false; p.again = true;
      this.speak(p, ['Say less. I have a better one.', 'Okay okay, one more. Hold on.', 'Bet. This next one is it.'][Math.floor(Math.random() * 3)]);
      this.event('reply', p, p.line); this.changed();
      return { ok: true };
    }
    if (p.sub && type === 'reject') {
      this.s.stats.rejected++; this.score(p, 'sent home');
      this.leave(p, 'fired', ['Wait, play it one more time!', 'You did not even get to the drop.', 'Fair. I will be back with a better one.', 'My mom said it was good.'][Math.floor(Math.random() * 4)]);
      this.s.seats[p.seat].hireAt = Date.now() + 3000;
      this.changed();
      return { ok: true };
    }
    if (type === 'vsay') { // a viewer typing from their seat: it shows up over their head
      if (!p.sub || Date.now() - (p.saidAt || 0) < 1200) return { ok: false };
      const t = clean(String(payload.text || '').slice(0, 70));
      if (!t) return { ok: false };
      p.saidAt = Date.now(); this.speak(p, t); this.event('reply', p, t); this.changed();
      return { ok: true };
    }
    if (type === 'resubmit') {
      if (!p.sub || p.status !== 'waiting' || !payload.clip) return { ok: false };
      const row = '.'.repeat(64), title = clean(String(payload.title || '').slice(0, 40)) || 'Untitled';
      p.beatNo++; p.status = 'reported'; p.ready = true; p.again = false;
      p.beat = { id: 'sub_' + p.id + '_' + p.beatNo, title, bpm: 120, key: 'audio file', swing: 0, bars: 4, clip: String(payload.clip).slice(0, 40), seconds: Number(payload.seconds) || 0,
        drums: { kick: row, snare: row, clap: row, hat: row, openhat: row, perc: row, cowbell: row }, bass: [], melody: { sound: 'bell', notes: [] }, chords: { sound: 'pad', notes: [] },
        note: 'Sent in by ' + p.name + '. Submission ' + p.beatNo + ' from this seat.', by: p.name, style: 'Viewer submission', madeAt: Date.now(), brain: 'viewer' };
      this.speak(p, 'Got another one for you, boss.'); this.event('ready', p, p.line); this.changed();
      return { ok: true };
    }
    if (p.sub && type === 'fire') this.score(p, payload.how === 'weapon' ? 'knocked out' : 'fired');
    if (p.sub && type === 'approve') this.score(p, 'signed');
    if (type === 'showcase' && p.beat) {
      // play it for the whole floor and let the room judge
      let hype = 0, n = 0;
      for (const x of this.crew()) {
        if (x.id === p.id) continue;
        n++;
        const likes = x.rival === p.name ? false : Math.random() < p.skill * 0.9 + 0.1;
        if (likes) hype++;
        this.speak(x, say(likes ? 'hype' : 'hate'));
      }
      p.morale = Math.max(0, Math.min(100, p.morale + (hype * 2 >= n ? 8 : -8)));
      this.memo(p, hype * 2 >= n ? 'The boss played my beat for the whole floor and they loved it' : 'The boss played my beat for the whole floor and they clowned it');
      this.news('The floor on "' + p.beat.title + '": ' + hype + ' of ' + n + ' say it is a hit', hype * 2 < n);
      this.changed();
      return { ok: true };
    }
    if (type === 'slap') {
      this.s.stats.slaps++;
      p.slapped = (p.slapped || 0) + 1;
      this.memo(p, payload.how === 'chicken' ? 'The boss hit me with a rubber chicken' : 'The boss has slapped me ' + p.slapped + (p.slapped === 1 ? ' time' : ' times'));
      p.morale = Math.max(0, p.morale - 12);
      this.speak(p, say(payload.how === 'chicken' ? 'chicken' : 'slap'));
      this.event('slap', p, p.line);
      if (p.morale <= 0) { this.s.stats.quits++; this.leave(p, 'quit'); }
      else if (p.status === 'working' || p.status === 'revising') {
        p.rush = true;
        p.stageEndsAt = Math.min(p.stageEndsAt, Date.now() + 1500);
      }
    } else if (type === 'fire') {
      this.s.stats.fired++;
      this.s.money = Math.max(0, this.s.money - (payload.how === 'weapon' ? 1500 : 500)); // legal fees or severance
      const nowF = Date.now();
      this.s.firedAt = this.s.firedAt.filter((t) => nowF - t < 240000).concat(nowF);
      if (this.s.firedAt.length >= 3 && !(this.s.director && this.s.director.type === 'strike')) {
        this.s.firedAt = [];
        this.s.director = { id: (this.s.dirId = (this.s.dirId || 0) + 1), type: 'strike', cost: 5000, until: nowF + 60000, text: 'The producers are on strike after all the firings. Pay them ' + money(5000) + ' or wait it out' };
        this.crew().forEach((x, i) => { if (x.id !== p.id && i % 2 === 0) this.speak(x, say('strike')); });
      }
      if (payload.how === 'weapon') { this.s.stats.crashouts = (this.s.stats.crashouts || 0) + 1; this.leave(p, 'weapon', say('weapon')); }
      else this.leave(p, 'fired');
    } else if (type === 'approve' && p.status === 'reported' && p.beat) {
      this.s.stats.shipped++; p.shipped++;
      p.morale = Math.min(100, p.morale + 12);
      let pay = Math.round((800 + p.skill * 2600 + Math.random() * 800) / 100) * 100;
      const dd = this.s.director;
      if (dd && dd.type === 'request' && dd.style === p.style) { pay *= 2; this.s.director = null; this.s.nextDirectorAt = Date.now() + 150000 + Math.random() * 120000; this.news('The rapper loved it. Double pay: ' + money(pay)); }
      this.s.money += pay;
      const gl = this.s.goal, got = this.s.stats.shipped - gl.base;
      if (got >= gl.target) {
        const bonus = 3000 + gl.no * 2000;
        this.s.money += bonus;
        this.news('Goal ' + gl.no + ' done: ' + gl.target + ' beats signed. Bonus ' + money(bonus) + '. Next goal: 10 more');
        this.s.goal = { no: gl.no + 1, base: gl.base + gl.target, target: 10 };
      } else if (gl.no >= 2 && got === Math.floor(gl.target / 2) && gl.sceneFor !== gl.no) {
        gl.sceneFor = gl.no; this.s.rivalMet = true;
        this.s.scene = { id: (this.s.scene ? this.s.scene.id : 0) + 1, level: gl.no - 1 };
        this.s.nextDirectorAt = Math.min(this.s.nextDirectorAt, Date.now() + 60000);
      }
      this.memo(p, 'The boss signed my beat "' + p.beat.title + '"');
      const beat = { ...p.beat, approvedAt: Date.now(), pay };
      this.s.vault.unshift(beat);
      if (this.s.vault.length > 60) this.s.vault.pop();
      if (this.onShip) { try { this.onShip(beat); } catch (e) { /* keep the studio running */ } }
      this.speak(p, p.sub ? ['SIGNED! Let me send you another.', 'I knew it. Hold on, I have more.', 'Thank you boss. One more coming.'][Math.floor(Math.random() * 3)] : say('approved'));
      this.event('approved', p, beat.title);
      this.startBeat(p, 'new');
    } else if (type === 'reject' && p.beat) {
      this.s.stats.rejected++; p.rejected++;
      p.morale = Math.max(0, p.morale - 8);
      this.memo(p, 'The boss rejected my beat "' + p.beat.title + '"');
      p.lastRejected = p.beat.title + (payload.text ? ' (boss said: ' + String(payload.text).slice(0, 200) + ')' : '');
      this.speak(p, say('rejected'));
      this.event('rejected', p, p.beat.title);
      if (p.morale <= 0) { this.s.stats.quits++; this.leave(p, 'quit'); }
      else this.startBeat(p, 'new');
    } else if (type === 'scrap') {
      // keep the producer, throw the beat away, no hard feelings
      p.lastRejected = (p.beat ? p.beat.title : 'the one you were working on') + ' (the boss wants a completely different beat, not a tweak of that one)';
      this.speak(p, say('scrap'));
      this.event('reply', p, p.line);
      this.startBeat(p, 'new');
    } else if (type === 'talk') {
      const textIn = String(payload.text || '').slice(0, 400).trim();
      if (!textIn) return { ok: false };
      this.talkTo(p, textIn);
    } else return { ok: false };
    this.changed();
    return { ok: true };
  }

  snapshot() {
    const now = Date.now();
    return {
      now, stages: STAGES, stats: this.s.stats, events: this.s.events, vault: this.s.vault,
      fan: this.s.fan, subs: this.s.subs.length, subsList: this.s.subs.map((x) => ({ name: x.name, title: x.title, clip: x.clip, prio: !!x.prio })), board: this.s.board,
      goal: { no: this.s.goal.no, target: this.s.goal.target, got: this.s.stats.shipped - this.s.goal.base }, scene: this.s.scene || null, rival: RIVAL,
      money: this.s.money, upgrades: this.s.upgrades, director: this.s.director, news: this.s.news || null, queue: this.s.queue, shop: SHOP,
      ai: !!this.brain,
      seats: this.s.seats.map((p, i) => {
        if (p.empty) return { seat: i, empty: true };
        const working = p.status === 'working' || p.status === 'revising';
        let progress = 1;
        if (working) {
          const done = STAGE_SHARE.slice(0, p.stage).reduce((a, b) => a + b, 0);
          const span = this.work() * 1000 * STAGE_SHARE[p.stage] * p.speed * (p.rush ? 0.12 : 1);
          progress = done + STAGE_SHARE[p.stage] * Math.min(1, Math.max(0, 1 - (p.stageEndsAt - now) / span));
        }
        return {
          seat: i, id: p.id, name: p.name, viewer: !!p.viewer, sub: !!p.sub, again: !!p.again, rival: p.rival || '', tag: p.tag, style: p.style, look: p.look, char: p.char || '', status: p.status, stage: p.stage,
          stageName: working ? STAGES[p.stage] : p.status === 'waiting' ? (p.sub ? (p.again ? 'One more chance. Picking another' : 'Signed. Picking the next one') : 'Picking their next beat') : 'Ready for review', progress, morale: p.morale, shipped: p.shipped,
          rejected: p.rejected, beatNo: p.beatNo, line: p.line, lineAt: p.lineAt, brain: p.brain, rush: !!p.rush,
          // while working you only hear the layers that are "done" so far
          layers: working ? (p.ready ? p.stage : 0) : 4,
          beat: p.beat && (p.ready || !working) ? p.beat : null,
        };
      }),
    };
  }
}
