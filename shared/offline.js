// The producers' brain when no Claude is connected (the public link).
// It reads what the boss actually said, answers that, and changes the beat for real.
import { STYLES } from './beat.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const has = (t, re) => re.test(t);

const STYLE_WORDS = {
  trap: /\btrap\b/, drill: /\bdrill\b/, phonk: /\bphonk\b/, rage: /\brage\b/, pluggnb: /\bplugg?(nb)?\b/, boombap: /\bboom ?bap\b|\bold school\b/,
  lofi: /\blo ?fi\b|\bchill\b/, rnb: /\br ?(and|&|n) ?b\b|\brnb\b/, hyperpop: /\bhyper ?pop\b/, house: /\bhouse\b|\bclub\b/, jersey: /\bjersey\b/,
  afro: /\bafro(beats?)?\b/, reggaeton: /\breggaeton\b|\bdembow\b/,
};
const PARTS = { hat: /\bhi ?hats?\b|\bhats?\b/, kick: /\bkicks?\b/, snare: /\bsnares?\b|\bclaps?\b/, cowbell: /\bcow ?bells?\b/, perc: /\bperc(s|ussion)?\b/, bass: /\b808s?\b|\bbass\b|\bsub\b/, melody: /\bmelod(y|ies)\b|\blead\b|\bkeys\b|\bbells?\b|\bpiano\b/ };
const MORE = /\b(more|add|extra|louder|heavier|harder|crank|turn up|boost|bigger)\b/;
const LESS = /\b(less|fewer|no|remove|drop|kill|cut|lose|without|too (many|much)|quieter|turn down|take (out|off)|get rid)\b/;

// Works out what the boss meant.
export function understand(textIn, p) {
  const t = ' ' + String(textIn).toLowerCase().replace(/[^a-z0-9?!' ]+/g, ' ') + ' ';
  const out = { tweak: {}, did: [], tone: 'neutral', topic: '' };
  const tw = out.tweak;
  const bpm = t.match(/\b(\d{2,3}) ?(bpm|beats per)\b/) || t.match(/\b(?:to|at|around|like) (\d{2,3})\b/);
  if (bpm && +bpm[1] >= 60 && +bpm[1] <= 200) { tw.bpm = +bpm[1]; out.did.push('set it to ' + tw.bpm + ' BPM'); }
  else if (has(t, /\b(faster|speed (it )?up|quicker|more energy|pick up the pace|too slow|up ?tempo)\b/)) { tw.bpmMul = 1.14; out.did.push('sped it up'); }
  else if (has(t, /\b(slower|slow (it )?down|too fast|calm(er)? down|relax(ed)?|lay back)\b/)) { tw.bpmMul = 0.86; out.did.push('slowed it down'); }
  for (const k in STYLE_WORDS) if (has(t, STYLE_WORDS[k]) && !(k === 'house' && has(t, /\bin (the|this|my) house\b/))) { tw.style = k; out.did.push('switched to ' + STYLES[k].label.toLowerCase()); break; }
  for (const k in PARTS) {
    if (!has(t, PARTS[k])) continue;
    // which word sits closer to the part: more or less
    const at = t.search(PARTS[k]), near = t.slice(Math.max(0, at - 28), at + 26);
    if (has(near, LESS)) { tw[k] = -1; out.did.push(k === 'bass' ? 'pulled the 808 back' : 'cut the ' + k + 's down'); }
    else if (has(near, MORE) || has(t, /\b(need|want|give me|where)\b/)) { tw[k] = 1; out.did.push(k === 'bass' ? 'pushed the 808' : 'added more ' + k + 's'); }
    else out.topic = out.topic || k;
  }
  if (has(t, /\b(dark(er)?|evil|scar(y|ier)|menacing|horror|sinister|grim(y|ier)|sad(der)?|moody)\b/)) { tw.mood = 'dark'; out.did.push('made it darker'); }
  else if (has(t, /\b(happy|happier|bright(er)?|pretty|uplifting|fun|bouncy|summer)\b/)) { tw.mood = 'bright'; out.did.push('made it brighter'); }
  if (has(t, /\b(simple[rs]?|simplify|too busy|too much going on|clean(er)?|strip|minimal|less is more)\b/)) { tw.simple = true; out.did.push('stripped it back'); }
  if (has(t, /\b(busier|fill it|more going on|too empty|boring|bland|dry|plain|flat)\b/)) { tw.busy = true; out.did.push('filled it out'); }
  out.fresh = has(t, /\b(start over|from scratch|new (beat|one)|another (beat|one)|scrap|trash it|something (else|new|different))\b/);
  out.change = out.did.length > 0 || out.fresh;

  out.question = has(t, /\?/) || has(t, /^ (what|why|how|who|where|when|are|is|do|did|can|could|would|will|have) /);
  out.greet = has(t, /^ (yo|hey|hi|hello|sup|what'?s up|wassup|good (morning|evening|afternoon)|whats good)\b/);
  out.praise = has(t, /\b(fire|hard|heat|slaps?|goes crazy|goated|love (it|this)|nice|great|good (job|work|stuff|one)|amazing|banger|hit|proud|w beat|clean|beautiful|perfect)\b/) && !has(t, /\b(not|isn'?t|ain'?t|no) (fire|hard|good|great|a hit|it)\b/);
  out.insult = has(t, /\b(trash|garbage|ass|mid|terrible|awful|horrible|sucks?|bad|worst|weak|wack|dog ?(water|shit)|shit|crap|lazy|useless|embarrass\w*|hate (it|this)|what is this|deaf|stupid|dumb|idiot|clown|bum)\b/);
  out.threat = has(t, /\b(fire you|fired|you'?re done|pack (your|ur)|get out|last (chance|warning)|replace you|one more)\b/);
  out.asksName = has(t, /\b(your name|who are you|who is this)\b/);
  out.asksBeat = has(t, /\b(what (is|are) (this|that|you (making|working|doing|cooking))|what'?s (this|that)|tell me about|explain|talk me through|what (bpm|key|tempo)|how fast)\b/);
  out.asksTime = has(t, /\b(how long|when (will|is)|hurry|eta|done yet|almost done|finished yet|taking so long)\b/);
  out.asksRival = p.rival && (has(t, new RegExp('\\b' + p.rival.toLowerCase() + '\\b')) || has(t, /\b(who('?s| is) (the )?(best|worst)|anyone else|the others|other producers|coworkers?)\b/));
  out.asksRaise = has(t, /\b(raise|money|pay|salary|bonus|paid|broke)\b/);
  out.asksLabel = has(t, /\b(graveyard|rival label|other label|leav(e|ing)|loyal|quit)\b/);
  out.howAreYou = has(t, /\b(how are you|how you (doing|feeling)|you (good|ok|okay|alright)|you straight)\b/);
  out.thanks = has(t, /\b(thanks|thank you|appreciate)\b/);
  out.sorry = has(t, /\b(sorry|my bad|apolog\w+|didn'?t mean)\b/);
  out.loud = /[A-Z]{4,}/.test(String(textIn)) || /!{2,}/.test(String(textIn));
  return out;
}

const quote = (s) => { const w = String(s).trim().replace(/\s+/g, ' ').split(' '); return w.slice(0, 7).join(' ') + (w.length > 7 ? '...' : ''); };
const list = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);

// Builds the answer. Returns { reply, change, direction, morale, quit, fresh }.
export function offlineChat(textIn, p) {
  const u = understand(textIn, p);
  const b = p.beat, low = p.morale < 35, high = p.morale > 70;
  const beatName = b ? '"' + b.title + '"' : 'this one';
  const memory = (p.history || []).length ? p.history[p.history.length - 1] : '';
  const style = STYLES[p.style] ? STYLES[p.style].label.toLowerCase() : p.tag;
  let reply = '', morale = 0;

  if (u.change && !u.fresh) {
    const did = list(u.did);
    reply = pick(low
      ? ['Fine. I ' + did + '. Happy now?', 'You want it changed, it is changed. I ' + did + '.', 'Okay. I ' + did + '. It was better before, but okay.']
      : ['Say less. I ' + did + '. Give me a minute.', 'Heard you. I ' + did + ', coming right back with it.', 'Okay I see it. I ' + did + '. That might actually be the move.', 'On it boss. I ' + did + '.']);
    if (u.tweak.cowbell === -1 && /cowbell/i.test(p.quirk)) reply = 'You want me to take the cowbell out? That hurts. Fine. It is out.';
    if (u.tweak.style && u.tweak.style !== p.style) reply = pick(['You want ' + STYLES[u.tweak.style].label.toLowerCase() + ' from me? I am a ' + style + ' producer, but watch this.', 'Switching lanes to ' + STYLES[u.tweak.style].label.toLowerCase() + '. Not my usual thing. I got you.']);
    morale = u.insult ? -4 : u.praise ? 2 : -1;
  } else if (u.fresh) {
    reply = pick(['Starting ' + (b ? 'over. ' + beatName + ' is gone.' : 'fresh.') + ' New one coming.', 'Okay. Scrapping it. I had a better idea anyway.', low ? 'Another one. Sure. Why not.' : 'Bet. Clean slate, give me a minute.']);
    morale = -2;
  } else if (u.threat) {
    reply = pick(low ? ['Then fire me. See who makes your ' + style + ' then.', 'Do it. Graveyard Shift already called me.', 'You say that every day.'] : ['Whoa, whoa. I can fix it. Tell me what you want changed.', 'Please do not. Just tell me what is wrong with ' + beatName + '.', 'Okay okay. I am locked in. What do you need?']);
    morale = -8;
  } else if (u.insult) {
    reply = pick(low
      ? ['"' + quote(textIn) + '"? You could not make this in a year.', 'Then tell me what to change instead of just talking.', 'Man. ' + (memory ? memory + ', and now this.' : 'I am trying over here.')]
      : ['Damn. Okay. What part though? The drums, the 808 or the melody?', 'It is not that bad. Tell me what to fix on ' + beatName + ' and I will fix it.', 'Ouch. Faster, slower, darker? Give me something to work with.', 'You say "' + quote(textIn) + '" but you have not told me what you want.']);
    morale = u.loud ? -9 : -6;
  } else if (u.praise) {
    reply = pick(['Told you. ' + (b ? beatName + ' at ' + b.bpm + ' is the one.' : 'Wait until it is finished.'), 'Finally, some respect. Sign it then.', 'Thank you boss. I knew that one was different.', high ? 'I do this every day. You know that.' : 'Wait, you actually like it? Say that again.']);
    morale = 8;
  } else if (u.sorry || u.thanks) {
    reply = pick(u.sorry ? ['It is cool. Just do not let it happen again, boss.', 'Apology accepted. We are good.', memory ? 'I appreciate that. ' + memory + ', so yeah. I needed to hear it.' : 'All good. Back to work.'] : ['Anytime boss.', 'That is what I am here for.', 'Appreciate you saying that.']);
    morale = 6;
  } else if (u.asksName) {
    reply = 'I am ' + p.name + '. I make ' + style + '. ' + (p.shipped ? 'You have signed ' + p.shipped + ' of my beats.' : 'You have not signed one of mine yet, by the way.');
  } else if (u.asksTime) {
    reply = p.status === 'reported' ? 'It has been done. ' + beatName + ' is sitting here waiting on you.' : pick(['Almost. I am ' + (p.stageName || 'working on it').toLowerCase() + ' right now.', 'Give me a minute. You cannot rush ' + style + '.', 'Soon. Yelling does not make the 808 tune itself.']);
  } else if (u.asksBeat || u.topic) {
    if (!b) reply = 'Still cooking it. Right now I am ' + (p.stageName || 'getting the drums right').toLowerCase() + '. It is going to be ' + style + '.';
    else if (u.topic) reply = pick(['The ' + (u.topic === 'bass' ? '808' : u.topic) + ' on ' + beatName + '? Tell me if you want more or less of it and I will change it.', 'What about the ' + (u.topic === 'bass' ? '808' : u.topic) + '? More, less, different? Say the word.']);
    else reply = beatName + '. ' + b.bpm + ' BPM in ' + b.key + ', ' + style + '. ' + (b.note || '');
  } else if (u.asksRival) {
    reply = pick([p.rival + '? Overrated. Go listen to their last one and then listen to mine.', 'I am not saying anything about ' + p.rival + '. But their drums are stock. Everybody knows.', 'Ask ' + p.rival + ' who taught them that melody trick. I will wait.']);
  } else if (u.asksRaise) {
    reply = pick(p.shipped ? ['I have ' + p.shipped + ' signed beats. I think that is worth a conversation about pay.', 'Now that you mention money. When is the raise?'] : ['Sign one of my beats first and then we can talk money.', 'I would love to get paid. Step one is you signing something.']);
  } else if (u.asksLabel) {
    reply = pick(low ? ['Honestly? If Graveyard Shift calls again I am picking up.', 'Loyalty goes both ways, boss.'] : ['I am not going anywhere. This is home.', 'They called. I did not answer. Yet.']);
  } else if (u.howAreYou || u.greet) {
    reply = pick(low ? ['I have been better. ' + (memory || 'It has been a long day') + '.', 'Tired, boss. What do you need?'] : ['What is good boss. ' + (b ? 'Come hear ' + beatName + '.' : 'Cooking some ' + style + ' right now.'), 'Yo. I am locked in on this ' + style + '.', 'Feeling good. ' + (p.shipped ? p.shipped + ' signed and counting.' : 'About to get my first one signed.')]);
    morale = 2;
  } else if (u.question) {
    reply = pick(['"' + quote(textIn) + '" Good question. All I know is ' + style + ' and that ' + (b ? beatName + ' is ready' : 'this beat is almost done') + '.', 'I make beats, boss. Ask me about the drums, the 808, the tempo, anything on ' + beatName + '.', 'Not sure about that one. Want me to change something on the beat?']);
  } else {
    reply = pick(['"' + quote(textIn) + '." Got it. Do you want me to change the beat or was that just a speech?', 'I hear you. If you want something different, tell me: faster, slower, darker, more 808, less hats.', (memory ? memory + ', and now ' : 'Okay, ') + '"' + quote(textIn) + '." Noted, boss.']);
    morale = u.loud ? -3 : 0;
  }
  if (u.loud && !u.praise) morale -= 2;
  const quit = low && (u.threat || u.insult) && p.morale + morale < 12;
  if (quit) reply = pick(['You know what? I quit. Graveyard Shift pays better anyway.', 'I am done. Make your own ' + style + '.']);
  return { reply, change: u.change, fresh: u.fresh, tweak: u.tweak, direction: list(u.did), morale, quit };
}

// Applies what the boss asked for to a generated beat, so the change can be heard.
export function applyTweak(beat, tw) {
  if (!tw) return beat;
  if (tw.bpm) beat.bpm = tw.bpm;
  if (tw.bpmMul) beat.bpm = Math.round(beat.bpm * tw.bpmMul);
  beat.bpm = Math.max(60, Math.min(200, beat.bpm));
  const d = beat.drums, n = d.kick.length;
  const thin = (row, keep) => row.split('').map((c, i) => (c !== '.' && i % keep ? '.' : c)).join('');
  const fill = (row, every, off = 0) => row.split('').map((c, i) => (c === '.' && (i + off) % every === 0 ? 'x' : c)).join('');
  if (tw.hat === -1) { d.hat = thin(d.hat, 4); d.openhat = '.'.repeat(n); } else if (tw.hat === 1) d.hat = fill(d.hat, 1).replace(/x{7}x/g, 'xxxxxxrr');
  if (tw.kick === -1) d.kick = thin(d.kick, 16); else if (tw.kick === 1) d.kick = fill(d.kick, 4, 1);
  if (tw.snare === -1) { d.snare = thin(d.snare, 16); d.clap = thin(d.clap, 16); } else if (tw.snare === 1) d.snare = fill(d.snare, 8, 4);
  if (tw.cowbell === -1) d.cowbell = '.'.repeat(n); else if (tw.cowbell === 1) d.cowbell = fill(d.cowbell, 2);
  if (tw.perc === -1) d.perc = '.'.repeat(n); else if (tw.perc === 1) d.perc = fill(d.perc, 4, 1);
  if (tw.simple) { d.perc = '.'.repeat(n); d.cowbell = '.'.repeat(n); d.openhat = '.'.repeat(n); d.hat = thin(d.hat, 4); beat.melody.notes = beat.melody.notes.filter((x, i) => i % 2 === 0); }
  if (tw.busy) { d.perc = fill(d.perc, 4, 1); d.hat = fill(d.hat, 2); }
  if (tw.bass === -1) beat.bass = beat.bass.filter((x, i) => i % 2 === 0);
  else if (tw.bass === 1) beat.bass = beat.bass.concat(beat.bass.map(([s, m, len]) => [Math.min(n - 1, s + 6), m, Math.max(1, len - 2)])).sort((a, b2) => a[0] - b2[0]);
  if (tw.melody === -1) beat.melody.notes = beat.melody.notes.filter((x, i) => i % 3 === 0);
  if (tw.mood === 'dark') { beat.melody.notes = beat.melody.notes.map(([s, m, len]) => [s, m - 12, len]); beat.chords.notes = beat.chords.notes.map(([s, ms, len]) => [s, ms.map((m) => m - 12), len]); }
  if (tw.mood === 'bright') beat.melody.notes = beat.melody.notes.map(([s, m, len]) => [s, m + 12, len]);
  return beat;
}
