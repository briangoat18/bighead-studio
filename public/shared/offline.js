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
  remove: new RegExp('\\b(no|remove|mute|kill|delete|without|lose|drop|stop|get rid|rid of|ditch|nix|scrap|eliminate|pull ' + IT + 'out|take ' + IT + '(out|off|away)|cut ' + IT + '(out|off)|turn ' + IT + 'off|dont need|don\'?t need|dont want|don\'?t want)\\b'),
  up: new RegExp('\\b(louder|boost|crank|turn ' + IT + 'up|bring ' + IT + 'up|push ' + IT + 'up|way up|all the way up|hit(s|ting)? harder|harder|heavier|bigger|punchier|stronger|beef\\w*|too quiet|too low|can\'?t (hear|feel)|cant (hear|feel)|barely hear|knock\\w*|slap\\w*|smack\\w*|bang\\w*|weak|wimpy|buried|drowned|getting lost|lost in|not hitting|doesn\'?t (hit|knock|slap|cut|bang)|up ?front|forward|in (my|your) face|stand out|pop more|cut through|more (gain|volume|level|presence)|fatter|thicker|phatter|distort\\w*|saturat\\w*|dirt(y|ier)|gritt\\w+|crunch\\w*|overdrive|blown out)\\b'),
  down: new RegExp('\\b(quieter|softer|too loud|turn ' + IT + 'down|bring ' + IT + 'down|way down|pull ' + IT + '(back|down)|push ' + IT + 'back|lower the (volume|level|gain)|back off|ease (up|off)|tone ' + IT + 'down|overpowering|drowning|too much|harsh|piercing|annoying|distracting|in the way|clipping|peaking|redlin\\w+|bury|in the back|dip|duck|tuck|sit\\w* back|less (loud|gain|volume|level)|too present|way too)\\b'),
  fast: /\b(faster|double ?time|rolls?|rolling|triplets?|quicker|speed\w* (it |them )?up|stutter\w*)\b/,
  slow: /\b(slower|half ?time|less busy|too busy|sparser?|more space|room to breathe)\b/,
  more: /\b(more|add|adding|extra|another|need|want|give me|throw in|put in|bring in|where (is|are|s)|needs|double( up)?|fill|busier|thicken)\b/,
  less: /\b(less|fewer|too many|cut|thin|reduce|simpl\w+|chill|half|halve|sparse|space (it |them )?out|strip)\b/,
  change: /\b(change|switch|different|new|swap|redo|rewrite|replace|rework|flip|another|fix|work on|tweak|adjust|touch up|improve|better|do something (with|to)|needs work|trash|ass|garbage|wack|whack|mid|boring|stale|generic|basic|weird|wrong|bad|terrible|sucks?|corny|not it|not feeling|don'?t like|dont like|hate|off)\b/,
  higher: /\b(higher|pitch(ed)? (it |that |them |the \w+ )?up|up (an|one|a) octave|octave (up|higher))\b/,
  lower: /\b(lower|deeper|pitch(ed)? (it |that |them |the \w+ )?down|down (an|one|a) octave|octave (down|lower))\b/,
  longer: /\b(long(er)?|lengthen|sustain\w*|ring out|hold\w*|drag\w*|glid\w+|slid\w+|legato|more (tail|decay|release))\b/,
  shorter: /\b(short(er)?|shorten|tight(er|en)?|chop\w*|staccato|stabs?|plucky|chok\w+|less (tail|decay|release))\b/,
};
const ORDER = ['remove', 'higher', 'lower', 'up', 'down', 'fast', 'slow', 'longer', 'shorter', 'change', 'more', 'less'];
const is = (c, k) => A[k].test(c);

// Artists the boss might name. Each one points at the lane their beats live in: [who, style, tempo, mood, lead sound, feel].
// These make a beat in that lane with the game's own sounds. They do not copy any song.
const ARTISTS = [
  [/\b(future|metro( boomin)?|southside|808 mafia|nardo wick)\b/, 'trap', 140, 'dark', 'bell', 'hard'],
  [/\b(21( savage)?|savage mode)\b/, 'trap', 134, 'dark', 'keys', 'simple'],
  [/\b(travis( scott)?|la flame|don toliver|sheck wes)\b/, 'trap', 138, 'dark', 'pad', ''],
  [/\b((young )?thug|gunna|lil baby|wheezy|turbo|lil keed)\b/, 'trap', 142, '', 'pluck', ''],
  [/\b(lil pump|smokepurpp|gucci gang|ski mask|comethazine|tay ?k)\b/, 'trap', 126, '', 'bell', 'hard'],
  [/\b(migos|quavo|offset|takeoff|gucci( mane)?|zaytoven|cardi( b)?|2 ?chainz|rick ross|jeezy)\b/, 'trap', 136, '', 'keys', 'hard'],
  [/\b(lil peep|peep|juice( ?wrld)?|trippie( redd)?|xxx(tentacion)?|iann dior|the kid laroi|lil tracy|nothing,? ?nowhere)\b/, 'trap', 146, 'dark', 'pluck', 'soft'],
  [/\b(post( malone)?|posty|rod wave|(nba )?youngboy|yb|polo g|lil durk|durk|king von|g herbo|lil tjay|toosii|morgan wallen)\b/, 'trap', 140, 'dark', 'keys', ''],
  [/\b(sexyy red|glorilla|moneybagg|key glock|young dolph|megan|nicki( minaj)?|latto|doechii|bossman dlow|bigxthaplug)\b/, 'trap', 138, '', 'bell', 'hard'],
  [/\b(lil wayne|wayne|weezy|drake|drizzy|big sean|jack harlow|tyga|wiz khalifa)\b/, 'trap', 132, '', 'pad', ''],
  [/\b(bighead|big head)\b/, 'trap', 140, 'dark', 'bell', 'hard'],
  [/\b((lil )?uzi( vert)?|yachty|lil yachty|pierre( bourne?)?|summrs|autumn!?|kankan|izaya tiji|tana|cash cobain)\b/, 'pluggnb', 154, 'bright', 'bell', ''],
  [/\b(carti|playboi carti|yeat|ken carson|destroy lonely|opium|nettspend|osamason|che|f1lthy)\b/, 'rage', 158, '', 'lead', 'hard'],
  [/\b(2 ?hollis|two hollis|100 gecs|gecs|charli( xcx)?|glaive|ericdoa|underscores|brakence|jane remover|midwxst|bladee|drain gang|ecco2k|yung lean|snow strippers|skrillex)\b/, 'hyperpop', 162, 'bright', 'lead', 'hard'],
  [/\b(pop smoke|fivio( foreign)?|central cee|digga d|headie one|kay flock|sheff g|sleepy hallow|chief keef|sosa|ice spice)\b/, 'drill', 142, 'dark', 'keys', 'hard'],
  [/\b(kordhell|dxrk|three 6( mafia)?|36 mafia|dj paul|juicy j|memphis|project pat|suicideboys?|freddie dredd)\b/, 'phonk', 160, 'dark', 'lead', 'hard'],
  [/\b(kendrick|k ?dot|j\.? ?cole|cole|kanye|ye|nas|biggie|jay ?z|hov|wu ?tang|tribe|mf doom|doom|joey bada\w*|griselda|westside gunn|eminem|em|dr\.? ?dre|dre|50( cent)?|snoop|tupac|2pac|pac|dj premier|preemo|alchemist|tyler|mac miller|freddie gibbs|madlib)\b/, 'boombap', 90, '', 'keys', 'hard'],
  [/\b(dilla|j dilla|nujabes|lofi girl|joji|knxwledge|study beats?)\b/, 'lofi', 78, '', 'keys', 'soft'],
  [/\b(sza|the weeknd|weeknd|brent( faiyaz)?|summer walker|partynextdoor|pnd|bryson tiller|frank( ocean)?|giveon|daniel caesar|jhene|kehlani|chris brown|usher|6lack|victoria monet)\b/, 'rnb', 96, '', 'pad', 'soft'],
  [/\b(pinkpantheress|pink pantheress|jersey club|bandmanrill|dj smallz|lay bankz)\b/, 'jersey', 138, 'bright', 'pluck', ''],
  [/\b(beyonce|dua lipa|calvin harris|fisher|fred again|disclosure|kaytranada|daft punk|david guetta|john summit|dom dolla|peggy gou|troye)\b/, 'house', 124, '', 'pluck', ''],
  [/\b(burna( boy)?|wizkid|rema|tems|tyla|davido|asake|ayra starr|ckay|amapiano)\b/, 'afro', 104, 'bright', 'pluck', ''],
  [/\b(bad bunny|benito|j balvin|karol g|daddy yankee|rauw( alejandro)?|feid|ozuna|anuel|peso pluma)\b/, 'reggaeton', 94, '', 'pluck', ''],
];
// names that are also plain words only count when it is clear he means the artist
const PLAIN = /^(future|ye|nas|che|offset|autumn|drake|wayne|tyler|cole|dre|em|doom|pac|hov|post|tribe|frank|megan|memphis|savage|rema|tems|turbo|peep|juice|opium|tana|fisher|usher|21|50|yb|sosa|metro)$/;
const NOTE = { c: 0, 'c#': 1, db: 1, d: 2, 'd#': 3, eb: 3, e: 4, f: 5, 'f#': 6, gb: 6, g: 7, 'g#': 8, ab: 8, a: 9, 'a#': 10, bb: 10, b: 11 };
const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const DRUM_ROWS = ['kick', 'snare', 'clap', 'hat', 'openhat', 'perc', 'cowbell'];
const cap = (w) => w.replace(/\b[a-z]/g, (m) => m.toUpperCase());

// Works out what the boss meant.
// "one forty", "ninety five", "one hundred and twenty": spoken numbers become digits
const N1 = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
const N10 = { ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
function digits(str) {
  const w = String(str).split(/\s+/), o = [];
  for (let i = 0; i < w.length; i++) {
    const a = w[i].replace(/[^a-z]/g, ''); let h = 0, j = i;
    if ((a === 'one' || a === 'two' || a === 'a') && w[j + 1] && /^hundred\b/.test(w[j + 1])) { h = a === 'two' ? 200 : 100; j += 2; if (w[j] === 'and') j++; }
    else if ((a === 'one' || a === 'two') && w[j + 1] && N10[w[j + 1].replace(/[^a-z]/g, '')]) { h = N1[a] * 100; j += 1; }
    const tn = w[j] ? N10[w[j].replace(/[^a-z]/g, '')] : 0;
    if (!h && !tn) { o.push(w[i]); continue; }
    let v = h + (tn || 0); if (tn) { j++; if (tn >= 20 && w[j] && N1[w[j].replace(/[^a-z]/g, '')]) { v += N1[w[j].replace(/[^a-z]/g, '')]; j++; } }
    if (v < 10) { o.push(w[i]); continue; }
    o.push(String(v)); i = j - 1;
  }
  return o.join(' ');
}
export function understand(textIn, p) {
  textIn = digits(String(textIn).toLowerCase().replace(/(\d)\s*-\s*(\d)/g, '$1 $2'))
    .replace(/\b(2|two) (and|&|n) (4|four)\b/g, 'backbeat').replace(/\b(four|4) (on|to) the floor\b/g, 'fouronfloor').replace(/\bside ?chain\w*/g, 'sidechain')
    .replace(/\b(1 ?\/ ?8|8th|eighth)s?( notes?)?\b/g, 'eighthnotes').replace(/\b(1 ?\/ ?16|16th|sixteenth)s?( notes?)?\b/g, 'sixteenthnotes').replace(/\b(1 ?\/ ?4|quarter)s?( notes?)\b/g, 'quarternotes').replace(/\b(1 ?\/ ?32|32nd|thirty second)s?( notes?)?\b/g, 'thirtysecondnotes');
  const t = ' ' + String(textIn).toLowerCase().replace(/[^a-z0-9?!' ]+/g, ' ') + ' ';
  const out = { tweak: { ops: [] }, did: [], tone: 'neutral', topic: '' };
  const tw = out.tweak, ops = tw.ops;
  const add = (op, said) => { ops.push(op); if (said && !out.did.includes(said)) out.did.push(said); };
  // "make something Future", "a Lil Uzi type beat", "on some 2hollis": who is it and what lane is that
  let artist = null;
  for (const [re, style, bpm, mood, sound, feel] of ARTISTS) {
    const m = t.match(re); if (!m) continue;
    const who = m[0].trim();
    // a name only counts when he is asking for something, not just talking about them
    if (t.trim().split(/\s+/).length > 4 && !/\b(make|give|do|cook|want|need|try|like|type|something|some|vibes?|beat|sound\w*|style|go|switch|more|get|channel|inspired|think|feel)\b/.test(t)) continue;
    if (PLAIN.test(who) && !new RegExp('\\b(like|something|some|sounding|type|give me|on that|kind of|sort of|a|an|that|more|very|straight|pure|real|full|classic|early|old|new) ' + who.replace(/[.$?!]/g, '\\$&') + '\\b|\\b' + who.replace(/[.$?!]/g, '\\$&') + ' (type|style|vibes?|beat|sound|kind|sounding|ish|esque|wave|shit|stuff|flow|energy|feel|lane)').test(t)) continue;
    artist = { who: cap(who), style, bpm, mood, sound, feel }; break;
  }
  if (artist) {
    tw.style = artist.style;
    ops.push(['bpm', artist.bpm]); if (artist.mood) ops.push(['mood', artist.mood]); ops.push(['sound', artist.sound]); if (artist.feel) ops.push([artist.feel]);
    out.did.push('went for a ' + artist.who + ' type beat, ' + STYLES[artist.style].label.toLowerCase() + ' around ' + artist.bpm + ' BPM');
    out.artist = artist.who;
  } else for (const k in STYLE_WORDS) if (has(t, STYLE_WORDS[k]) && !(k === 'house' && has(t, /\bin (the|this|my) house\b/))) { tw.style = k; out.did.push('switched to ' + STYLES[k].label.toLowerCase()); break; }

  // One instruction at a time: "turn the hats down and give me a darker melody" is two.
  const clauses = String(textIn).toLowerCase().replace(/\br ?(and|&|n) ?b\b/g, 'rnb').split(/[,.;!?\n]+|\b(?:and then|then|and also|and|but|also|plus|while)\b/).map((c) => ' ' + c.replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ').filter((c) => c.trim());
  let waiting = [], waitText = '', lastAct = null;
  const little = /\b(a (little|bit|tad|touch|hair|smidge)|slightly|just a|lightly|subtl\w+|barely)\b/, lot = /\b(way|much|a lot|lot|super|crazy|extremely|really|all the way|max\w*)\b/;
  const PN = (k) => PART_NAME[k];
  const act = (part, c, inherited) => {
    const n = PART_NAME[part], drum = !['bass', 'melody', 'chords'].includes(part), tune = !drum, hats = part === 'hat' || part === 'openhat';
    let a = inherited || ORDER.find((k) => is(c, k));
    if (!a) return null;
    if (a === 'less' && /\bcut\b/.test(c) && !/\b(half|down|back|some|few|little|bit)\b/.test(c)) a = 'remove'; // "cut the hats" means lose them
    const amt = little.test(c) ? 0 : lot.test(c) ? 2 : 1;
    if (a === 'remove') add(['remove', part], 'took the ' + n + ' out');
    else if (a === 'higher' && tune) add(['oct', part, 1], 'took the ' + n + ' up an octave');
    else if (a === 'lower' && tune && (part !== 'bass' || /\b(pitch|octave|deeper|tun)/.test(c))) add(['oct', part, -1], 'took the ' + n + ' down an octave');
    else if (a === 'up' || a === 'higher') add(['vol', part, [1.15, 1.35, 1.6][amt]], 'turned the ' + n + ' up' + ['', '', ' a lot'][amt]);
    else if (a === 'down' || a === 'lower') add(['vol', part, [0.82, 0.6, 0.4][amt]], 'turned the ' + n + ' down' + ['', '', ' a lot'][amt]);
    else if (a === 'fast') add(hats ? ['roll', 'hat'] : ['dens', part, 1], hats ? 'put faster rolls on the hats' : 'made the ' + n + ' busier');
    else if (a === 'slow') add(['dens', part, -1], 'thinned the ' + n + ' out');
    else if (a === 'longer' && tune) add(['len', part, 1], 'let the ' + n + ' ring out longer');
    else if (a === 'shorter' && tune) add(['len', part, -1], 'made the ' + n + ' shorter and tighter');
    else if (a === 'change') add(['new', part], part === 'melody' ? 'wrote a new melody' : 'changed the ' + n + ' pattern');
    else if (a === 'more' || a === 'longer') add(['dens', part, 1], 'added more ' + n);
    else add(['dens', part, -1], part === 'bass' ? 'pulled the 808 back' : 'cut the ' + n + ' down');
    return a;
  };
  for (const c of clauses) {
    const bpm = c.match(/\b(\d{2,3}) ?(bpm|beats per)\b/) || c.match(/\b(?:bpm|tempo|speed)\b[a-z ]{0,14}?(\d{2,3})\b/) || c.match(/\b(?:to|at|around|like) (\d{2,3})\b/) || c.match(/\b(?:make|set|put|keep|try|do|want|need|give me|go|run)\b[a-z ]{0,22}?(\d{2,3})\b/) || c.match(/^\s*(\d{2,3})\s*$/);
    const sound = SOUND_WORDS.find(([, re]) => re.test(c));
    const parts = []; let rest = c;
    for (const [k, re] of PARTS) if (re.test(rest)) { parts.push(k); rest = rest.replace(new RegExp(re.source, 'g'), ' '); }
    if (bpm && +bpm[1] >= 60 && +bpm[1] <= 200) add(['bpm', +bpm[1]], 'set it to ' + bpm[1] + ' BPM');
    const drumParts = parts.filter((k) => DRUM_ROWS.includes(k)), anyAct = ORDER.some((k) => is(c, k));
    // "the melody is fine", "do not touch the drums": hands off
    if (!bpm && (/\b(don'?t|dont|do not|never) (touch|change|mess|move|lose)\b|\bleave (it|that|the|those|them|my)\b(?! (room|space))|\bkeep (the|that|those|my)\b|\b(is|are|sounds?|sounding) (fine|good|great|perfect|fire|hard|crazy|clean|nice|cool|right|solid|dope)\b/.test(c) || (/\b(like|love|fw|fuck with|rock with|feeling|vibing with)\b (the|that|those|how|what)/.test(c) && !/\b(not|don'?t|dont|ain'?t|never)\b/.test(c)))) { if (parts.length) out.kept = parts[0]; continue; }
    // levels in dB
    const db = c.match(/(\d+) ?(db|decibels?)\b/);
    if (db && parts.length) { const dn = /\b(down|cut|lower|minus|reduce|quieter|drop|less|back|off)\b/.test(c), f = Math.pow(10, (dn ? -1 : 1) * Math.min(12, +db[1]) / 20); for (const k of parts) add(['vol', k, +f.toFixed(3)], (dn ? 'pulled the ' : 'pushed the ') + PN(k) + (dn ? ' down ' : ' up ') + db[1] + ' dB'); continue; }
    // one drum for another, or one on top of another
    if (drumParts.length >= 2) {
      const pos = (k) => c.search(PARTS.find((q) => q[0] === k)[1]), [a1, b1] = drumParts.slice(0, 2).sort((x, y) => pos(x) - pos(y));
      if (/\binstead of\b|\brather than\b/.test(c)) { add(['swap', b1, a1], 'swapped the ' + PN(b1) + ' for a ' + PN(a1)); continue; }
      if (/\b(swap|replace|switch|change|trade|turn)\b.*\b(for|with|to|into)\b/.test(c)) { add(['swap', a1, b1], 'swapped the ' + PN(a1) + ' for a ' + PN(b1)); continue; }
      if (/\b(layer|stack|double|put|add)\b.*\b(with|on|under|over|onto|behind)\b/.test(c)) { const onto = /\b(on|under|over|onto|behind)\b/.test(c), to = onto ? a1 : b1, from = onto ? b1 : a1; add(['layer', from, to], 'layered a ' + PN(to) + ' on the ' + PN(from)); continue; }
    }
    // where the hits land: four on the floor, 2 and 4, 8th notes, off beats
    const pat = /fouronfloor|\bevery (beat|quarter)\b/.test(c) ? 'four' : /\bbackbeat\b/.test(c) ? 'backbeat' : /eighthnotes/.test(c) ? '8' : /sixteenthnotes/.test(c) ? '16' : /quarternotes/.test(c) ? '4' : /thirtysecondnotes/.test(c) ? '32' : /\boff ?beats?\b|\bsyncopat\w+|\bup ?beats?\b/.test(c) ? 'offbeat' : /\bon the (1|one)\b/.test(c) ? 'one' : /\bon the (3|three)\b|\bhalf ?time (snare|clap|feel|drums)\b/.test(c) ? 'three' : '';
    if (pat) {
      const row = pat === 'four' || pat === 'one' ? (drumParts[0] || 'kick') : pat === 'backbeat' || pat === 'three' ? (drumParts[0] || 'snare') : (drumParts[0] || 'hat'), nm = PN(row);
      add(['pattern', row, pat], { four: 'put the ' + nm + ' on every beat, four on the floor', one: 'put the ' + nm + ' on the one', backbeat: 'put the ' + nm + ' on the 2 and 4', three: 'moved the ' + nm + ' to the 3 for a half time feel', 8: 'put the ' + nm + ' on 8th notes', 16: 'put the ' + nm + ' on 16th notes', 4: 'put the ' + nm + ' on quarter notes', 32: 'put 32nd note rolls on the ' + nm, offbeat: 'moved the ' + nm + ' to the off beats' }[pat]);
      continue;
    }
    if (parts.length && (/\b(bring|put|add|want|need|get)\b.*\bback\b|\bunmute\b|\bturn\b.*\bback on\b/.test(c)) && !/\bback (a |some|off|down)/.test(c)) { tw.restore = (tw.restore || []).concat(parts); for (const k of parts) add(['ensure', k], 'brought the ' + PN(k) + ' back'); continue; }
    if (parts.length && !anyAct && !sound && /\b(solo|isolate|nothing but|by (itself|themselves)|just|only)\b/.test(c) && !little.test(c)) { add(['solo', parts.slice()], 'stripped it to just the ' + parts.map(PN).join(' and ')); continue; }
    // tuning and the 808
    if (/\b(out of (tune|key)|off ?key|not in key|in key|wrong (key|notes?)|clash\w*|sour|tune (the|that|it|your))\b/.test(c)) { if (parts.includes('melody')) add(['new', 'melody'], 'rewrote the melody so it sits in key'); else add(['tunebass'], 'tuned the 808 to the key'); continue; }
    if (parts.includes('bass') && parts.includes('kick') && /\b(follow\w*|match\w*|with|on|under|lock\w*|hit\w*)\b/.test(c) && !anyAct) { add(['follow'], 'locked the 808 to the kick'); continue; }
    // space and tone
    if (/\b(reverb|verb|wet(ter)?|spac(ey|ed|ious)|ambien\w+|atmospher\w+|echo\w*|delay|wash\w*|dreamy|ethereal|wide[rn]?|bigger room)\b/.test(c)) { const lessV = /\b(less|no|remove|too much|kill|take|lose|cut|without|off|back)\b/.test(c); add(['verb', lessV ? 0.25 : 2.4], lessV ? 'dried it up, less reverb' : 'added more reverb and space'); continue; }
    if (/\b(dry|drier|dryer|up ?close)\b/.test(c) && !parts.length) { add(['verb', 0.25], 'dried it up, less reverb'); continue; }
    if (/\b(muffl\w+|low ?pass\w*|filter(ed)?|under ?water|roll (off|the highs)|warm(er)?|less (highs|high end|treble|top end)|duller)\b/.test(c) && !/\b(take|remove|no|off|un)\b/.test(c)) { add(['tone', 3000], 'rolled the highs off'); continue; }
    if (/\b(harsh|piercing|tinny|sizzl\w*|ear ?bleed|too (bright|sharp|crispy)|hurts? my ears)\b/.test(c) && !parts.length) { add(['vol', 'hat', 0.7]); add(['vol', 'openhat', 0.7]); add(['tone', 9000], 'tamed the highs'); continue; }
    if (/\b(crisp\w*|more (highs|high end|treble|top end|air)|airy|sparkl\w+|shin(e|y|ier)|open (it )?up|clear(er)?|clarity|unfilter\w*|filter off)\b/.test(c) && !parts.length) { add(['tone', 20000]); add(['vol', 'hat', 1.2], 'brightened the top end'); continue; }
    if (/\b(mudd?y|mud|boomy|rumbl\w+|too much (low end|bass|bottom|sub))\b/.test(c)) { add(['vol', 'bass', 0.78]); add(['vol', 'chords', 0.8], 'cleaned up the low end'); continue; }
    if (/\b(more|need|needs|add|bigger|want) (some |more )?(low end|bottom|thump|weight|body|sub)\b|\bno (low end|bottom)\b/.test(c) && !drumParts.length) { add(['vol', 'bass', 1.3]); add(['vol', 'kick', 1.15], 'added more low end'); continue; }
    if (/\bsidechain|\bpump\w*|\b(room|space) for the (kick|808|drums|vocals?|artist|rapper)\b|\bvocal\w*\b.*\b(room|space|sit)\b/.test(c) || (/\bduck\w*/.test(c) && !parts.length)) { add(['vol', 'chords', 0.75]); add(['vol', 'melody', 0.85], 'ducked the melody so the drums cut through'); continue; }
    // the notes
    if (/\barp\w*\b/.test(c)) { add(['arp'], 'turned the chords into an arp'); continue; }
    if (/\brevers\w+|\bbackwards\b/.test(c)) { const k = parts.find((q) => ['melody', 'chords', 'bass'].includes(q)) || 'melody'; add(['rev', k], 'reversed the ' + PN(k)); continue; }
    if (/\b(catch(y|ier)|stick(y|ier)|memorable|repetitive|earworm|sing ?along)\b/.test(c)) { add(['repeat', 'melody'], 'made the melody simpler and catchier'); continue; }
    if (/\bcounter ?melod\w+|\bsecond melody\b/.test(c)) { add(['dens', 'melody', 1], 'added a counter melody'); continue; }
    const keyM = c.match(/\bkey of ([a-g])( sharp| flat)?( minor| major)?\b/) || c.match(/\b([a-g])( sharp| flat)? (minor|major)\b/);
    if (keyM) { const nm = keyM[1] + (keyM[2] ? (/sharp/.test(keyM[2]) ? '#' : 'b') : ''), sc = (keyM[3] || '').trim(); add(['key', NOTE[nm]]); if (sc) add(['scale', sc]); out.did.push('moved it to ' + nm.toUpperCase().replace('B', (m, i) => (i ? 'b' : 'B')) + (sc ? ' ' + sc : '')); continue; }
    const st = c.match(/\b(\d|a|an|one|two|three|four|five|six)? ?(whole |half )?(semi ?tones?|steps?|keys?)\b/);
    if (st && /\b(up|down|higher|lower)\b/.test(c) && !/\bkey (change|of)\b/.test(c)) { const cnt = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 }[st[1]] || +st[1] || 1, whole = /whole/.test(st[2] || '') || (/^steps?$/.test(st[3]) && !/half/.test(st[2] || '')), v = cnt * (whole ? 2 : 1) * (/\b(down|lower)\b/.test(c) ? -1 : 1); add(['transpose', v], 'moved the key ' + (v > 0 ? 'up ' : 'down ') + Math.abs(v) + (Math.abs(v) === 1 ? ' semitone' : ' semitones')); continue; }
    if (/\bminor\b/.test(c)) { add(['scale', 'minor'], 'switched it to minor'); continue; }
    if (/\bmajor (key|scale|chords?)\b|\b(in|to|it) major\b|\bmajor$/.test(c.trim())) { add(['scale', 'major'], 'switched it to major'); continue; }
    // arrangement inside the loop
    if (/\bfills\b|\ba fill\b|\b(drum|snare|tom) (fill|roll)s?\b|\bfill (at|on|in|before)\b|\bbuild ?ups?\b|\brisers?\b|\btransitions?\b|\blead ?in\b/.test(c)) { add(['fill'], 'added a snare roll at the end of the loop'); continue; }
    if (/\bdrop ?outs?\b|\bbreak ?downs?\b|\bstop time\b|\b(pause|stop|silence|cut ?out|break|gap)\b.*\b(at the end|before the drop|last (beat|bar))/.test(c)) { add(['gap'], 'dropped everything out at the end of the loop'); continue; }
    if (!parts.length && /\bswitch ?ups?\b|\bvariation\b|\bvar(y|ied)\b|\bchange ?ups?\b|\bsecond half\b|\bb section\b|\bmix (it|them) up\b/.test(c)) { add(['vary'], 'switched the drums up in the second half'); continue; }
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
    const rel = (x, word) => { const to = p && p.beat ? Math.max(60, Math.min(200, Math.round(p.beat.bpm * x))) : 0; add(['bpmMul', x], word + (to ? ' to ' + to + ' BPM' : '')); };
    const amt = (up) => (up ? (little.test(c) ? 1.06 : lot.test(c) ? 1.25 : 1.14) : (little.test(c) ? 0.94 : lot.test(c) ? 0.78 : 0.86));
    const tempoWord = /\b(bpm|tempo|speed|pace)\b/.test(c);
    if (/\bhalf ?time\b/.test(c)) add(['bpmMul', 0.5], 'dropped it to half time');
    else if (/\bdouble ?time\b/.test(c)) add(['bpmMul', 2], 'took it to double time');
    else if (/\b(faster|quicker|pick up the pace|too slow|up ?tempo)\b|\bspeed\w*\b.*\bup\b/.test(c)) rel(amt(true), 'sped it up');
    else if (/\b(slower|too fast|chill it out)\b|\bslow\w*\b.*\bdown\b/.test(c)) rel(amt(false), 'slowed it down');
    else if (tempoWord && /\b(down|lower|drop|dropp\w+|decrease|less|reduce|slow\w*|cut)\b/.test(c)) rel(amt(false), 'slowed it down');
    else if (tempoWord && /\b(up|rais\w+|higher|increase|more|boost|bump|crank|push|fast\w*)\b/.test(c)) rel(amt(true), 'sped it up');
    else if (tempoWord && /\b(change|switch|different|new|fix|adjust|move|tweak)\b/.test(c)) rel(1.14, 'changed the tempo, sped it up');
    if (/\b(simple[rs]?|simplify|too busy|too much going on|clean(er)? (it )?up|strip|minimal|less is more|breathe)\b/.test(c)) add(['simple'], 'stripped it back');
    else if (/\b(busier|fill it|more going on|too empty|empty|boring|bland|plain|flat|spice|sauce|season\w*|flavor|swag|thin|lacking|missing something|needs (something|more)|more layers|full(er)?|thicker)\b/.test(c)) add(['busy'], 'filled it out');
    if (/\b(swing|swung|bounc\w+|groov\w+|shuffle|looser?)\b/.test(c)) add(['swing', 0.2], 'gave it more bounce');
    else if (/\b(straight(er)?|stiff(er)?|robotic|quantiz\w+|on (the )?grid|no swing)\b/.test(c)) add(['swing', 0], 'made it straight, no swing');
    if (/\b(change|switch|different|new|another) (the )?key\b|\btranspose\b|\bkey change\b/.test(c)) add(['transpose', 3], 'moved it to a new key');
    else if (is(c, 'higher')) add(['transpose', 2], 'pitched it up');
    else if (/\b(deeper|pitch(ed)? (it |that )?down|lower key)\b/.test(c)) add(['transpose', -2], 'pitched it down');
    if (/\b(harder|heavier|knock\w*|aggressive|angrier|crazier|more energy|hype[r]?|slap\w*|smack\w*|bang\w*|go(es)? (crazy|hard|stupid|dumb)|turn(ed)? up|nast(y|ier)|filthy|mean(er)?|gutter|menac\w+|weak|wimpy|punch\w*|hit\w*)\b/.test(c)) add(['hard'], 'made the drums and 808 hit harder');
    else if (/\b(softer|smoother|gentler|mellow\w*|chill(er)?|calm(er)?|laid back|relax(ed)?)\b/.test(c)) add(['soft'], 'smoothed it out');
    if (!ops.length && !out.did.length && /\b(make it better|fix (it|this|that)|change (it|this|that)( up)?|switch (it|this|that) up|improve (it|this)|try again|do better|step it up|level (it )?up|rework (it|this)|touch it up)\b/.test(c)) { add(['new', 'melody']); add(['vary'], 'switched up the melody and the drums'); }
  }
  if (waiting.length) out.topic = waiting[0];
  for (const o of ops) if (o[0] === 'remove' && o[1] === 'cowbell') tw.cowbell = -1; // the cowbell line reads this
  out.fresh = has(t, /\b(start over|from scratch|new (beat|one)|another (beat|one)|scrap|trash it|something (else|new|different)|whole new)\b/)
    || (!!(tw.style) && (!!out.artist || has(t, /\b(make|cook( up)?|give me|want|need|get|hear|do|try|whip up|build|start|run|play)\b (me |us )?(a|an|some|another|one|something)\b|\btype beat\b|\b(next|new) (beat|one)\b/)) && !has(t, /\bmake (it|this|that)\b|\bturn (it|this|that) into\b|\b(it|this|that) (to )?(sound|feel)\b/));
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
    reply = u.did.length ? pick(['Say less. New one coming. I ' + list(u.did) + '.', 'Bet. I ' + list(u.did) + '. Give me a minute.', (u.artist ? u.artist + '? ' : '') + 'I got you. I ' + list(u.did) + '.'])
      : pick(['Starting ' + (b ? 'over. ' + beatName + ' is gone.' : 'fresh.') + ' New one coming.', 'Okay. Scrapping it. I had a better idea anyway.', low ? 'Another one. Sure. Why not.' : 'Bet. Clean slate, give me a minute.']);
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
const rootOf = (beat) => { const m = String(beat.key || '').toLowerCase().match(/^([a-g])(#|b)?/); return m ? NOTE[m[1] + (m[2] || '')] : 0; };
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
        else d[k] = k === 'hat' ? fill(d[k], 1) : k === 'kick' ? (fill(d[k], 8, 5) !== d[k] ? fill(d[k], 8, 5) : fill(d[k], 8, 3) !== d[k] ? fill(d[k], 8, 3) : fill(d[k], 4, 2)) : k === 'snare' || k === 'clap' ? fill(d[k], 16, 2) : k === 'openhat' ? fill(d[k], 8, 6) : k === 'cowbell' ? fill(d[k], 2) : fill(d[k], 4, 1);
      }
    }
    else if (op === 'new') {
      if (range[x]) { // same rhythm and key, different line: the pitches trade places
        const notes = tune(x), pitches = notes.map((v) => v[1]), k = Math.max(1, Math.floor(pitches.length / 3) | 1);
        setTune(x, notes.map(([s, , len], i) => [s, pitches[(pitches.length - 1 - i + k) % pitches.length], len]));
      } else for (const r of rows(x)) { if (!/[xXr]/.test(d[r])) { if (x !== 'drums') d[r] = Array.from({ length: n }, (_, i) => (i % 8 === (r === 'kick' ? 0 : r === 'hat' ? 2 : 4) || (r === 'hat' && i % 2 === 0) ? 'x' : '.')).join(''); continue; } const by = r === 'kick' ? 6 : r === 'hat' ? 1 : 4; d[r] = d[r].replace(/.{16}/g, (b, at) => ((at / 16) % 2 ? b.slice(by) + b.slice(0, by) : b.slice(16 - by / 2) + b.slice(0, 16 - by / 2))); }
    }
    else if (op === 'oct') mapPitch(x, 12 * y);
    else if (op === 'transpose') { for (const k of ['bass', 'melody', 'chords']) mapPitch(k, x); beat.key = NOTE_NAMES[(((rootOf(beat) + x) % 12) + 12) % 12] + String(beat.key || '').replace(/^[A-Ga-g][#b]?/, ''); }
    else if (op === 'len') setTune(x, tune(x).map(([s, m, len]) => [s, m, Math.max(1, Math.min(32, Math.round(len * (y > 0 ? 2 : 0.5))))]));
    else if (op === 'sound') beat.melody.sound = x;
    else if (op === 'mood') { if (x === 'dark') { mapPitch('melody', -12); mapPitch('chords', -12); } else mapPitch('melody', 12); }
    else if (op === 'simple') { d.perc = blank; d.cowbell = blank; d.openhat = blank; d.hat = thin(d.hat, 4); beat.melody.notes = beat.melody.notes.filter((v, i) => i % 2 === 0); }
    else if (op === 'busy') { d.perc = fill(d.perc, 4, 1); d.hat = fill(d.hat, 2); }
    else if (op === 'swing') beat.swing = x;
    else if (op === 'pattern') {
      const every = (k, off = 0, ch = 'x') => Array.from({ length: n }, (_, i) => (i % k === off ? ch : '.')).join('');
      for (const r of rows(x)) {
        if (!DRUM_ROWS.includes(r)) continue;
        d[r] = y === 'four' || y === '4' ? every(4) : y === 'one' ? every(16) : y === 'backbeat' ? every(8, 4) : y === 'three' ? every(16, 8) : y === '8' ? every(2) : y === '16' ? every(1) : y === '32' ? every(1, 0, 'r')
          : r === 'hat' || r === 'openhat' ? every(4, 2) : d[r].slice(-2) + d[r].slice(0, -2);
      }
    }
    else if (op === 'swap' || op === 'layer') { if (DRUM_ROWS.includes(x) && DRUM_ROWS.includes(y)) { if (!/[xXr]/.test(d[x])) d[x] = /[xXr]/.test(d[y]) && op === 'swap' ? d[x] : Array.from({ length: n }, (_, i) => (i % 8 === 4 ? 'x' : '.')).join(''); d[y] = d[y].split('').map((c, i) => (d[x][i] !== '.' ? d[x][i] : c)).join(''); if (op === 'swap') d[x] = blank; } }
    else if (op === 'solo') {
      const keep = new Set(x.flatMap((k) => rows(k)));
      for (const r of DRUM_ROWS) if (!keep.has(r)) d[r] = blank;
      for (const k of ['bass', 'melody', 'chords']) if (!keep.has(k)) setTune(k, []);
    }
    else if (op === 'ensure') {
      const every = (k, off = 0) => Array.from({ length: n }, (_, i) => (i % k === off ? 'x' : '.')).join(''), root = rootOf(beat);
      for (const r of rows(x)) {
        if (DRUM_ROWS.includes(r)) { if (!/[xXr]/.test(d[r])) d[r] = r === 'hat' ? every(2) : r === 'kick' ? every(8) : r === 'snare' || r === 'clap' ? every(8, 4) : r === 'openhat' ? every(8, 6) : r === 'cowbell' ? every(2) : every(4, 1); continue; }
        if (tune(r).length) continue;
        if (r === 'bass') { const hits = d.kick.split('').map((c, i) => (c !== '.' ? i : -1)).filter((i) => i >= 0); beat.bass = (hits.length ? hits : [0, 16, 32, 48].filter((i) => i < n)).slice(0, 48).map((st) => [st, 36 + root - (root > 7 ? 12 : 0), 4]); }
        else if (r === 'chords') beat.chords.notes = Array.from({ length: n / 16 }, (_, b) => [b * 16, [48 + root, 51 + root, 55 + root], 16]);
        else { const src = beat.chords.notes.length ? beat.chords.notes : [[0, [60 + root, 63 + root, 67 + root], n]]; beat.melody.notes = src.flatMap(([st, ms, len]) => Array.from({ length: Math.min(4, Math.ceil(len / 4)) }, (_, k) => [Math.min(n - 1, st + k * 4), shift(ms[k % ms.length] + 12, 0, 55, 96), 3])); }
      }
    }
    else if (op === 'fill') d.snare = d.snare.slice(0, n - 8) + 'x.x.xxxx';
    else if (op === 'gap') { for (const r of DRUM_ROWS) d[r] = d[r].slice(0, n - 4) + '....'; for (const k of ['bass', 'melody', 'chords']) setTune(k, tune(k).filter((v) => v[0] < n - 4).map(([st, m, len]) => [st, m, Math.min(len, n - 4 - st)])); }
    else if (op === 'vary') { const h = n / 2, rot = (row, by) => row.slice(0, h) + row.slice(h + by) + row.slice(h, h + by); d.kick = rot(d.kick, 6); d.snare = rot(d.snare, 2); d.hat = d.hat.slice(0, h) + d.hat.slice(h).split('').map((c, i) => (i % 8 >= 6 ? 'r' : c)).join(''); d.perc = d.perc.slice(0, h) + fill(d.perc.slice(h), 4, 1); }
    else if (op === 'rev') { const notes = tune(x); setTune(x, notes.map(([st, , len], i) => [st, notes[notes.length - 1 - i][1], len])); }
    else if (op === 'arp') { beat.melody.notes = beat.chords.notes.flatMap(([st, ms, len]) => Array.from({ length: Math.max(1, Math.min(8, Math.floor(len / 2))) }, (_, k) => [Math.min(n - 1, st + k * 2), shift(ms[k % ms.length] + 12, 0, 55, 96), 2])).slice(0, 160); }
    else if (op === 'repeat') { const bar = tune(x).filter((v) => v[0] < 16).slice(0, 6), src = bar.length ? bar : tune(x).slice(0, 4).map(([st, m, len]) => [st % 16, m, len]); setTune(x, Array.from({ length: n / 16 }, (_, b) => src.map(([st, m, len]) => [b * 16 + st, m, len])).flat()); }
    else if (op === 'scale') {
      const root = rootOf(beat), fix = x === 'minor' ? { 4: -1, 9: -1, 11: -1 } : { 3: 1, 8: 1, 10: 1 }, f = (m) => m + (fix[(((m - root) % 12) + 12) % 12] || 0);
      for (const k of ['bass', 'melody', 'chords']) setTune(k, tune(k).map(([st, m, len]) => [st, Array.isArray(m) ? m.map(f) : f(m), len]));
      beat.key = NOTE_NAMES[root] + ' ' + x;
    }
    else if (op === 'key') { let by = (((x - rootOf(beat)) % 12) + 12) % 12; if (by > 6) by -= 12; if (by) { for (const k of ['bass', 'melody', 'chords']) mapPitch(k, by); beat.key = NOTE_NAMES[x] + String(beat.key || '').replace(/^[A-Ga-g][#b]?/, ''); } }
    else if (op === 'tunebass') {
      const pcs = new Set((beat.chords.notes.length ? beat.chords.notes.flatMap((v) => v[1]) : beat.melody.notes.map((v) => v[1])).map((m) => m % 12));
      if (pcs.size) beat.bass = beat.bass.map(([st, m, len]) => { for (let k = 0; k <= 6; k++) { if (pcs.has((m + k) % 12)) return [st, shift(m + k, 0, 24, 55), len]; if (pcs.has((((m - k) % 12) + 12) % 12)) return [st, shift(m - k, 0, 24, 55), len]; } return [st, m, len]; });
    }
    else if (op === 'follow') {
      const hits = d.kick.split('').map((c, i) => (c !== '.' ? i : -1)).filter((i) => i >= 0), pitches = beat.bass.length ? beat.bass.map((v) => v[1]) : [36 + rootOf(beat)];
      if (hits.length) beat.bass = hits.slice(0, 96).map((st, i) => [st, pitches[Math.floor(i * pitches.length / hits.length)], Math.max(1, Math.min(8, (hits[i + 1] || n) - st))]);
    }
    else if (op === 'verb') { beat.mix = beat.mix || {}; beat.mix.verb = x; }
    else if (op === 'tone') { beat.mix = beat.mix || {}; beat.mix.tone = x; }
    else if (op === 'hard') { vol('kick', 1.3); vol('bass', 1.3); vol('snare', 1.15); d.kick = d.kick.replace(/x/g, 'X'); }
    else if (op === 'soft') { vol('kick', 0.8); vol('snare', 0.75); vol('hat', 0.7); d.hat = thin(d.hat, 2); }
  }
  beat.bpm = Math.max(60, Math.min(200, beat.bpm));
  return beat;
}
