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
// Every part of a beat the boss can point at. Order matters: the longer names are looked for first.
const PARTS = [
  ['openhat', /\bopen ?(hi ?)?hats?\b/], ['hat', /\bhi ?hats?\b|\bhats?\b|\bhh\b/], ['kick', /\bkicks?\b|\bkick ?drums?\b/], ['snare', /\bsnares?\b/], ['clap', /\bclaps?\b/],
  ['cowbell', /\bcow ?bells?\b/], ['perc', /\bperc(s|ussion)?\b|\brim ?(shot)?s?\b|\bshakers?\b/], ['bass', /\b808s?\b|\bbass( ?line)?\b|\bsubs?\b|\blow end\b/],
  ['chords', /\bchords?\b|\bharmon(y|ies)\b|\bbacking\b/], ['melody', /\bmelod(y|ies)\b|\blead\b|\btop ?line\b|\bnotes\b|\bsample\b|\bloop\b|\briff\b|\bhook\b/], ['drums', /\bdrums?( pattern)?\b/],
];
const PART_NAME = { openhat: 'open hats', hat: 'hats', kick: 'kick', snare: 'snare', clap: 'clap', cowbell: 'cowbell', perc: 'percussion', bass: '808', chords: 'chords', melody: 'melody', drums: 'drums' };
const SOUND_WORDS = [['keys', /\bpianos?\b|\bkeys\b|\brhodes\b|\bkeyboard\b/], ['bell', /\bbells?\b|\bchimes?\b/], ['pluck', /\bplucks?\b|\bguitars?\b|\bharps?\b/], ['pad', /\bpads?\b|\bstrings?\b|\bchoirs?\b/], ['lead', /\bsynths?\b|\bsaws?\b/], ['flute', /\bflutes?\b|\bwhistles?\b/]];
const SOUND_NAME = { keys: 'piano', bell: 'bells', pluck: 'a pluck', pad: 'pads', lead: 'a synth lead', flute: 'a flute' };
const IT = '(it|them|that|those|this|the \\w+|all the \\w+)? ?';
const A = {
  remove: new RegExp('\\b(no|remove|mute|kill|delete|without|lose|drop|stop|get rid|take ' + IT + '(out|off|away)|cut ' + IT + 'out|turn ' + IT + 'off|dont need|don\'?t need|not feeling)\\b'),
  up: new RegExp('\\b(louder|boost|crank|turn ' + IT + 'up|bring ' + IT + 'up|hit(s|ting)? harder|harder|heavier|bigger|punchier|stronger|beef\\w*|too quiet|can\'?t hear|cant hear|barely hear|knock\\w*|slap harder|bang\\w*)\\b'),
  down: new RegExp('\\b(quieter|softer|too loud|turn ' + IT + 'down|bring ' + IT + 'down|lower the (volume|level)|back off|ease (up|off)|tone ' + IT + 'down|overpowering|drowning|too much)\\b'),
  fast: /\b(faster|double ?time|rolls?|rolling|triplets?|quicker|speed\w* (it |them )?up|stutter\w*)\b/,
  slow: /\b(slower|half ?time|less busy|too busy|sparser?|more space|room to breathe)\b/,
  more: /\b(more|add|adding|extra|another|need|want|give me|throw in|put in|bring in|where (is|are|s)|needs)\b/,
  less: /\b(less|fewer|too many|cut|thin|reduce|simpl\w+|basic|chill)\b/,
  change: /\b(change|switch|different|new|swap|redo|rewrite|replace|rework|flip|another)\b/,
  higher: /\b(higher|pitch(ed)? (it |that |them |the \w+ )?up|up (an|one|a) octave|octave (up|higher))\b/,
  lower: /\b(lower|deeper|pitch(ed)? (it |that |them |the \w+ )?down|down (an|one|a) octave|octave (down|lower))\b/,
  longer: /\b(longer|sustain\w*|ring out|hold\w*|drag\w*|glide|slides?)\b/,
  shorter: /\b(shorter|tighter|chopp\w+|staccato|stabs?)\b/,
};
const ORDER = ['remove', 'higher', 'lower', 'up', 'down', 'fast', 'slow', 'longer', 'shorter', 'change', 'more', 'less'];
const is = (c, k) => A[k].test(c);

// Works out what the boss meant.
export function understand(textIn, p) {
  const t = ' ' + String(textIn).toLowerCase().replace(/[^a-z0-9?!' ]+/g, ' ') + ' ';
  const out = { tweak: { ops: [] }, did: [], tone: 'neutral', topic: '' };
  const tw = out.tweak, ops = tw.ops;
  const add = (op, said) => { ops.push(op); if (said && !out.did.includes(said)) out.did.push(said); };
  for (const k in STYLE_WORDS) if (has(t, STYLE_WORDS[k]) && !(k === 'house' && has(t, /\bin (the|this|my) house\b/))) { tw.style = k; out.did.push('switched to ' + STYLES[k].label.toLowerCase()); break; }

  // One instruction at a time: "turn the hats down and give me a darker melody" is two.
  const clauses = String(textIn).toLowerCase().replace(/\br ?(and|&|n) ?b\b/g, 'rnb').split(/[,.;!?\n]+|\b(?:and then|then|and also|and|but|also|plus|while)\b/).map((c) => ' ' + c.replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ').filter((c) => c.trim());
  let waiting = [], waitText = '', lastAct = null;
  const act = (part, c, inherited) => {
    const n = PART_NAME[part], drum = !['bass', 'melody', 'chords'].includes(part), tune = !drum, hats = part === 'hat' || part === 'openhat';
    const a = inherited || ORDER.find((k) => is(c, k));
    if (!a) return null;
    if (a === 'remove') add(['remove', part], 'took the ' + n + ' out');
    else if (a === 'higher' && tune) add(['oct', part, 1], 'took the ' + n + ' up an octave');
    else if (a === 'lower' && tune && part !== 'bass') add(['oct', part, -1], 'took the ' + n + ' down an octave');
    else if (a === 'up' || a === 'higher') add(['vol', part, 1.35], 'turned the ' + n + ' up');
    else if (a === 'down' || a === 'lower') add(['vol', part, 0.6], 'turned the ' + n + ' down');
    else if (a === 'fast') add(hats ? ['roll', 'hat'] : ['dens', part, 1], hats ? 'put faster rolls on the hats' : 'made the ' + n + ' busier');
    else if (a === 'slow') add(['dens', part, -1], 'thinned the ' + n + ' out');
    else if (a === 'longer' && tune) add(['len', part, 1], 'let the ' + n + ' ring out longer');
    else if (a === 'shorter' && tune) add(['len', part, -1], 'made the ' + n + ' shorter and tighter');
    else if (a === 'change') add(['new', part], part === 'melody' ? 'wrote a new melody' : 'changed the ' + n + ' pattern');
    else if (a === 'more' || a === 'longer') add(['dens', part, 1], 'added more ' + n);
    else add(['dens', part, -1], part === 'bass' ? 'pulled the 808 back' : 'cut the ' + n + ' down');
    return a;
  };
  const little = /\b(a (little|bit|tad|touch)|slightly|just a)\b/, lot = /\b(way|much|a lot|lot|super)\b/;
  for (const c of clauses) {
    const bpm = c.match(/\b(\d{2,3}) ?(bpm|beats per)\b/) || c.match(/\b(?:to|at|around|like|tempo) (\d{2,3})\b/);
    const sound = SOUND_WORDS.find(([, re]) => re.test(c));
    const parts = []; let rest = c;
    for (const [k, re] of PARTS) if (re.test(rest)) { parts.push(k); rest = rest.replace(new RegExp(re.source, 'g'), ' '); }
    if (bpm && +bpm[1] >= 60 && +bpm[1] <= 200) add(['bpm', +bpm[1]], 'set it to ' + bpm[1] + ' BPM');
    if (/\b(just|only) (the )?drums\b|\bdrums only\b/.test(c)) { add(['remove', 'melody']); add(['remove', 'chords'], 'stripped it to just the drums and 808'); continue; }
    if (/\b(just|only) (the )?(melody|sample|loop)\b/.test(c)) { add(['remove', 'drums']); add(['remove', 'bass'], 'stripped it to just the melody'); continue; }
    const mood = /\b(dark(er)?|evil|scar(y|ier)|menacing|horror|sinister|grim(y|ier)|sad(der)?|moody|haunt\w+|creepy|spooky)\b/.test(c) ? 'dark' : /\b(happy|happier|bright(er)?|pretty|prettier|uplifting|summer|cheerful|lighter)\b/.test(c) ? 'bright' : '';
    if (mood) add(['mood', mood], mood === 'dark' ? 'made it darker' : 'made it brighter');
    if (sound && !is(c, 'remove')) { add(['sound', sound[0]], 'switched the melody to ' + SOUND_NAME[sound[0]]); continue; }
    if (sound && !parts.length) parts.push('melody');
    if (parts.length) {
      // "turn the hats and the 808 down": the verb is in one half and the direction in the other
      const joined = waitText + c, end = (joined.match(/\b(up|down|out|off)\s*$/) || [])[1];
      const tail = !ORDER.some((k) => is(c, k)) && waiting.length && end && /\b(turn|bring|take|pull|push|crank)\b/.test(joined) ? (end === 'up' ? 'up' : end === 'down' ? 'down' : 'remove') : null;
      let a = null; for (const k of parts) a = act(k, c, tail) || a;
      if (a) { for (const k of waiting) act(k, c, a); waiting = []; waitText = ''; lastAct = a; }
      else if (mood && parts.every((k) => k === 'melody' || k === 'chords')) { /* "darker melody": the mood change covers it */ }
      else if (lastAct && clauses.length > 1) for (const k of parts) act(k, c, lastAct); // "more kicks and snares"
      else { waiting.push(...parts); waitText += c; }
      continue;
    }
    if (bpm) continue;
    // nothing named: it is about the whole beat
    if (/\b(undo|go back|put (it|that) back|bring (it|that) back|revert|like (it was )?before|the old (one|version)|previous (one|version))\b/.test(c)) { tw.undo = true; out.did.push('put it back how it was'); continue; }
    if (/\b(reset|back to the original|the original)\b/.test(c)) { tw.reset = true; out.did.push('took it back to the original'); continue; }
    if (/\bhalf ?time\b/.test(c)) add(['bpmMul', 0.5], 'dropped it to half time');
    else if (/\bdouble ?time\b/.test(c)) add(['bpmMul', 2], 'took it to double time');
    else if (/\b(faster|speed (it )?up|quicker|pick up the pace|too slow|up ?tempo|tempo up)\b/.test(c)) add(['bpmMul', little.test(c) ? 1.06 : lot.test(c) ? 1.25 : 1.14], 'sped it up');
    else if (/\b(slower|slow (it )?down|too fast|tempo down)\b/.test(c)) add(['bpmMul', little.test(c) ? 0.94 : lot.test(c) ? 0.78 : 0.86], 'slowed it down');
    if (/\b(simple[rs]?|simplify|too busy|too much going on|clean(er)? (it )?up|strip|minimal|less is more|breathe)\b/.test(c)) add(['simple'], 'stripped it back');
    else if (/\b(busier|fill it|more going on|too empty|boring|bland|dry|plain|flat|spice)\b/.test(c)) add(['busy'], 'filled it out');
    if (/\b(swing|swung|bounc\w+|groov\w+|shuffle|looser?)\b/.test(c)) add(['swing', 0.2], 'gave it more bounce');
    else if (/\b(straight(er)?|stiff(er)?|robotic|quantiz\w+|on (the )?grid|no swing)\b/.test(c)) add(['swing', 0], 'made it straight, no swing');
    if (/\b(change|switch|different|new|another) (the )?key\b|\btranspose\b|\bkey change\b/.test(c)) add(['transpose', 3], 'moved it to a new key');
    else if (is(c, 'higher')) add(['transpose', 2], 'pitched it up');
    else if (/\b(deeper|pitch(ed)? (it |that )?down|lower key)\b/.test(c)) add(['transpose', -2], 'pitched it down');
    if (/\b(harder|heavier|knock\w*|aggressive|angrier|crazier|more energy|hype[r]?)\b/.test(c)) add(['hard'], 'made the drums and 808 hit harder');
    else if (/\b(softer|smoother|gentler|mellow\w*|chill(er)?|calm(er)?|laid back|relax(ed)?)\b/.test(c)) add(['soft'], 'smoothed it out');
  }
  if (waiting.length) out.topic = waiting[0];
  for (const o of ops) if (o[0] === 'remove' && o[1] === 'cowbell') tw.cowbell = -1; // the cowbell line reads this
  out.fresh = has(t, /\b(start over|from scratch|new (beat|one)|another (beat|one)|scrap|trash it|something (else|new|different)|whole new)\b/);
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
    else if (u.topic) reply = pick(['The ' + (PART_NAME[u.topic] || u.topic) + ' on ' + beatName + '? Tell me if you want more or less of it and I will change it.', 'What about the ' + (PART_NAME[u.topic] || u.topic) + '? More, less, different? Say the word.']);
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
const DRUM_ROWS = ['kick', 'snare', 'clap', 'hat', 'openhat', 'perc', 'cowbell'];
export function applyTweak(beat, tw) {
  if (!tw) return beat;
  const d = beat.drums, n = d.kick.length, blank = '.'.repeat(n);
  const thin = (row, keep) => row.split('').map((c, i) => (c !== '.' && i % keep ? '.' : c)).join('');
  const fill = (row, every, off = 0) => row.split('').map((c, i) => (c === '.' && (i + off) % every === 0 ? 'x' : c)).join('');
  const halve = (row) => { let k = 0; return row.split('').map((c) => (c !== '.' && k++ % 2 ? '.' : c)).join(''); };
  const rows = (part) => (part === 'drums' ? DRUM_ROWS : [part]);
  const tune = (part) => (part === 'bass' ? beat.bass : part === 'melody' ? beat.melody.notes : beat.chords.notes);
  const setTune = (part, notes) => { if (part === 'bass') beat.bass = notes; else if (part === 'melody') beat.melody.notes = notes; else beat.chords.notes = notes; };
  const range = { bass: [24, 55], melody: [55, 96], chords: [43, 79] };
  const shift = (m, by, lo, hi) => { let v = m + by; while (v < lo) v += 12; while (v > hi) v -= 12; return v; };
  const mapPitch = (part, by) => setTune(part, tune(part).map(([s, m, len]) => [s, Array.isArray(m) ? m.map((x) => shift(x, by, ...range[part])) : shift(m, by, ...range[part]), len]));
  const vol = (part, f) => { beat.mix = beat.mix || {}; for (const k of rows(part)) beat.mix[k] = Math.max(0.15, Math.min(1.7, (beat.mix[k] == null ? 1 : beat.mix[k]) * f)); };
  const ops = (tw.ops || []).slice();
  if (!tw.ops) { // requests saved by an older version of the game
    if (tw.bpm) ops.push(['bpm', tw.bpm]); if (tw.bpmMul) ops.push(['bpmMul', tw.bpmMul]);
    for (const k of ['hat', 'kick', 'snare', 'perc', 'cowbell', 'bass', 'melody']) if (tw[k] === 1 || tw[k] === -1) ops.push(['dens', k, tw[k]]);
    if (tw.mood) ops.push(['mood', tw.mood]); if (tw.simple) ops.push(['simple']); if (tw.busy) ops.push(['busy']);
  }
  for (const [op, x, y] of ops) {
    if (op === 'bpm') beat.bpm = x;
    else if (op === 'bpmMul') beat.bpm = Math.round(beat.bpm * x);
    else if (op === 'remove') { if (range[x]) setTune(x, []); else for (const k of rows(x)) d[k] = blank; }
    else if (op === 'vol') vol(x, y);
    else if (op === 'roll') d.hat = fill(d.hat, 1).split('').map((c, i) => (i % 8 >= 6 || i % 16 === 3 ? 'r' : c)).join('');
    else if (op === 'dens') {
      if (x === 'bass') beat.bass = y > 0 ? beat.bass.concat(beat.bass.map(([s, m, len]) => [Math.min(n - 1, s + 6), m, Math.max(1, len - 2)])).sort((p, q) => p[0] - q[0]).slice(0, 96) : beat.bass.filter((v, i) => i % 2 === 0);
      else if (x === 'melody') beat.melody.notes = y > 0 ? beat.melody.notes.concat(beat.melody.notes.map(([s, m, len]) => [Math.min(n - 1, s + 2), shift(m, s % 3 ? 3 : 7, 55, 96), Math.max(1, len - 1)])).sort((p, q) => p[0] - q[0]).slice(0, 160) : beat.melody.notes.filter((v, i) => i % 2 === 0);
      else if (x === 'chords') beat.chords.notes = y > 0 ? beat.chords.notes.concat(beat.chords.notes.map(([s, ms, len]) => [Math.min(n - 1, s + 8), ms, Math.max(1, len - 8)])).sort((p, q) => p[0] - q[0]).slice(0, 48) : beat.chords.notes.filter((v, i) => i % 2 === 0);
      else for (const k of rows(x)) {
        if (y < 0) d[k] = halve(d[k]);
        else d[k] = k === 'hat' ? fill(d[k], 1) : k === 'kick' ? fill(d[k], 8, 5) : k === 'snare' || k === 'clap' ? fill(d[k], 16, 2) : k === 'openhat' ? fill(d[k], 8, 6) : k === 'cowbell' ? fill(d[k], 2) : fill(d[k], 4, 1);
      }
    }
    else if (op === 'new') {
      if (range[x]) { // same rhythm and key, different line: the pitches trade places
        const notes = tune(x), pitches = notes.map((v) => v[1]), k = Math.max(1, Math.floor(pitches.length / 3) | 1);
        setTune(x, notes.map(([s, , len], i) => [s, pitches[(pitches.length - 1 - i + k) % pitches.length], len]));
      } else for (const r of rows(x)) { const by = r === 'kick' ? 6 : r === 'hat' ? 1 : 4; d[r] = d[r].replace(/.{16}/g, (b, at) => ((at / 16) % 2 ? b.slice(by) + b.slice(0, by) : b.slice(16 - by / 2) + b.slice(0, 16 - by / 2))); }
    }
    else if (op === 'oct') mapPitch(x, 12 * y);
    else if (op === 'transpose') { for (const k of ['bass', 'melody', 'chords']) mapPitch(k, x); }
    else if (op === 'len') setTune(x, tune(x).map(([s, m, len]) => [s, m, Math.max(1, Math.min(32, Math.round(len * (y > 0 ? 2 : 0.5))))]));
    else if (op === 'sound') beat.melody.sound = x;
    else if (op === 'mood') { if (x === 'dark') { mapPitch('melody', -12); mapPitch('chords', -12); } else mapPitch('melody', 12); }
    else if (op === 'simple') { d.perc = blank; d.cowbell = blank; d.openhat = blank; d.hat = thin(d.hat, 4); beat.melody.notes = beat.melody.notes.filter((v, i) => i % 2 === 0); }
    else if (op === 'busy') { d.perc = fill(d.perc, 4, 1); d.hat = fill(d.hat, 2); }
    else if (op === 'swing') beat.swing = x;
    else if (op === 'hard') { vol('kick', 1.3); vol('bass', 1.3); vol('snare', 1.15); d.kick = d.kick.replace(/x/g, 'X'); }
    else if (op === 'soft') { vol('kick', 0.8); vol('snare', 0.75); vol('hat', 0.7); d.hat = thin(d.hat, 2); }
  }
  beat.bpm = Math.max(60, Math.min(200, beat.bpm));
  return beat;
}
