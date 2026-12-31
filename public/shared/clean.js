// Text that fans type (bubbles, producer names, beat titles) goes through here before anyone sees it.
// It is strict on purpose: anything vulgar, or dressed up to look like it is not, comes out as ****.
// It reads through number and symbol swaps (sh1t, a$$, f*ck), stretched letters (fuuuck), dots and dashes
// between letters (f.u.c.k), spaced out letters (f u c k), split words (fu ck) and lookalike alphabets.

const MASK = '****';

// Swaps people use to dodge filters.
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 6: 'g', 7: 't', 8: 'b', 9: 'g', '@': 'a', $: 's', '!': 'i', '|': 'i', '+': 't', '€': 'e', '£': 'l', '¡': 'i', '(': 'c', '<': 'c' };
// Letters from other alphabets that look like ours.
const LOOK = { а: 'a', е: 'e', о: 'o', с: 'c', р: 'p', х: 'x', у: 'y', і: 'i', ѕ: 's', к: 'k', н: 'h', в: 'b', м: 'm', т: 't', α: 'a', ο: 'o', ε: 'e', ι: 'i', κ: 'k', ν: 'v', υ: 'u', ρ: 'p', τ: 't', ß: 'ss', ø: 'o', æ: 'ae', ð: 'd', ł: 'l' };
const WILD = /[*#_~^%•·]/; // stand ins for a hidden letter, as in f*ck

// Found anywhere inside a word. Each letter may be stretched (fuuuck). Kept to stems that are not part of normal words.
const STEMS = [
  'fuck', 'fuk', 'fuc', 'fck', 'fvck', 'phuck', 'phuk', 'fuq', 'fux', 'feck', 'fcuk', 'fucc', 'fook', 'effin', 'motherf', 'mofo', 'mutha',
  'shit', 'shyt', 'shiit', 'shiz', 'sheit', 'bullsh', 'dipsh',
  'bitch', 'biatch', 'bytch', 'btch', 'beotch', 'biotch', 'beyotch',
  'nigg', 'nigr', 'nigur', 'nibba', 'niqq', 'nikk', 'negro', 'negr',
  'cunt', 'kunt', 'cvnt',
  'faggot', 'fagot', 'faggit', 'fagit', 'phag',
  'pussy', 'pusy', 'pussi', 'pusi', 'puzzy',
  'whore', 'whor', 'hoar', 'slut', 'skank', 'hooker',
  'asshole', 'ashole', 'azzhole', 'asshol', 'arsehol', 'butthol', 'asswip', 'asshat', 'assclown', 'assface',
  'dick', 'dikk', 'cock', 'kock', 'penis', 'pen15', 'dildo', 'vagin', 'vajay', 'clit', 'boob', 'titt', 'titi', 'nipple', 'testic', 'scrot', 'ballsack', 'ballsac',
  'blowjob', 'handjob', 'rimjob', 'jerkoff', 'jackoff', 'wank', 'jizz', 'semen', 'orgasm', 'horny', 'porn', 'pron', 'p0rn', 'hentai', 'bukkak', 'creampie', 'gangbang', 'milf', 'dilf', 'onlyfan',
  'retard', 'rapist', 'raping', 'molest', 'pedo', 'paedo', 'incest', 'necrophil', 'beastial', 'bestial',
  'bastard', 'piss', 'douche', 'twat', 'prick', 'tosser', 'bollock', 'bugger', 'wetback', 'beaner', 'gook', 'kike', 'kyke', 'chink', 'tranny', 'trannie', 'shemale', 'dyke', 'paki', 'raghead', 'towelhead', 'sandnig', 'jigaboo', 'porchmonk', 'zipperhead', 'honkey', 'honky', 'cracka',
  'hitler', 'nazi', 'kkk', 'holocaust',
  'puta', 'puto', 'pendej', 'mierda', 'verga', 'cabron', 'maricon', 'marica', 'joder', 'chinga', 'culero', 'pinche', 'zorra', 'merde', 'putain', 'salope', 'connard', 'scheiss', 'schlampe', 'fotze', 'cazzo', 'stronzo', 'vaffancul', 'blyat', 'suka', 'pizda', 'kurwa',
];
// Only when the whole word matches, since these hide inside normal words (bass, class, analog, grape, title).
const WORDS = [
  'ass', 'asses', 'azz', 'arse', 'arses', 'anal', 'anus', 'butt', 'butts', 'tit', 'tits', 'teat', 'cum', 'cums', 'cumming', 'cummin', 'cumshot', 'jism', 'spunk', 'sex', 'sexy', 'sexo', 'sexx', 'secks', 'seks', 'smut', 'nude', 'nudes', 'naked', 'thot', 'thots', 'hoe', 'hoes', 'ho', 'hos', 'fag', 'fags', 'homo', 'homos', 'lesbo', 'rape', 'raped', 'rapes', 'raper', 'grope', 'nonce', 'perv', 'pervs', 'pervert',
  'damn', 'damned', 'dammit', 'damnit', 'goddamn', 'goddam', 'hell', 'crap', 'crappy', 'craps', 'turd', 'turds', 'poop', 'poo', 'pee', 'fart', 'farts', 'sht', 'sh', 'fk', 'fuk', 'fu', 'fml', 'wtf', 'wth', 'stfu', 'gtfo', 'lmfao', 'lmao', 'omfg', 'af', 'mf', 'mfs', 'mfer', 'mfers', 'mfing', 'bs', 'pos', 'sob', 'smd', 'smfh', 'kys', 'kms', 'dik', 'diks', 'dic', 'cok', 'coq', 'cawk', 'schlong', 'dong', 'wang', 'weiner', 'wiener', 'peen', 'knob', 'bellend', 'minge', 'muff', 'snatch', 'coochie', 'cooch', 'coochy', 'kooch', 'punani', 'poon', 'poonani', 'vag', 'vajj', 'boner', 'stiffy', 'nut', 'nuts', 'nutted', 'nutting', 'balls', 'bich', 'biches', 'bish', 'cnt', 'nig', 'nigs', 'niga', 'nigas', 'nigah', 'nga', 'ngas', 'nicca', 'niccas', 'spic', 'spics', 'spick', 'coon', 'coons', 'chinks', 'jap', 'japs', 'gyp', 'gypsy', 'tard', 'tards', 'spaz', 'spastic', 'mong', 'cripple', 'slag', 'slags', 'tramp', 'skeet', 'queef', 'fisting', 'fisted', 'dp', 'bdsm', 'kink', 'kinky', 'fetish', 'escort', 'stripper', 'strippers', 'culo', 'coño', 'cono', 'pito', 'polla', 'teta', 'tetas', 'heil', 'isis', 'jihad', 'terrorist', 'suicide', 'die', 'dies', 'died',
];
// Normal words that end in "ass", so that jackass and dumbass are caught and bass is not.
const ASS_OK = new Set(['bass', 'class', 'pass', 'mass', 'glass', 'grass', 'brass', 'compass', 'bypass', 'harass', 'sass', 'lass', 'crass', 'surpass', 'trespass', 'embarrass', 'canvass', 'carcass', 'morass', 'amass', 'overpass', 'underpass', 'subbass', 'hourglass', 'bluegrass', 'biomass', 'landmass', 'sunglass', 'eyeglass', 'windlass', 'cuirass', 'sassafrass', 'kickass'.slice(0, 0)].filter(Boolean));
// Normal words that happen to contain a stem.
const SAFE = new Set(['cocktail', 'cocktails', 'peacock', 'cockpit', 'hancock', 'hitchcock', 'cockatoo', 'dickens', 'dickinson', 'scunthorpe', 'shiitake', 'shitake', 'pisstake'.slice(0, 0), 'cucumber', 'document', 'titan', 'titanic', 'title', 'titles', 'titled', 'entitled', 'constitution', 'institute', 'petition', 'repetition', 'competition', 'partition', 'appetite', 'quantity', 'identity', 'entity', 'stitch', 'stitches', 'prickly', 'japan', 'japanese', 'pakistan', 'pakistani', 'analog', 'analogue', 'analyze', 'analysis', 'grape', 'grapes', 'drape', 'drapes', 'scrape', 'therapist', 'therapy', 'skyscraper', 'pedometer', 'pedal', 'pedals', 'torpedo', 'expedite', 'encyclopedia', 'wikipedia', 'pianist', 'manuscript', 'arsenal', 'parse', 'sparse', 'coarse', 'hoarse', 'suka'.slice(0, 0), 'computation', 'reputation', 'deputation', 'amputate', 'dispute', 'disputa', 'computa', 'marical', 'america', 'american', 'tamarica', 'zorra'.slice(0, 0), 'pinched', 'knight', 'night', 'nights', 'tonight', 'midnight', 'nigeria', 'nigerian', 'niger', 'montenegro', 'vinegar', 'snigger'.slice(0, 0), 'pronounce', 'pronoun', 'prone', 'apron', 'prong', 'boobytrap'.slice(0, 0), 'hello', 'shell', 'shells', 'bell', 'bells', 'bassline', 'basslines', 'bassist', 'passion', 'passing', 'passed', 'classic', 'classics', 'classy', 'massive', 'assist', 'assistant', 'assume', 'asset', 'assets', 'assemble', 'assign', 'associate', 'assure', 'assault', 'assess', 'cassette', 'embassy', 'ambassador', 'sassy', 'glasses', 'classes', 'passes', 'masses', 'basses', 'grasses', 'button', 'buttons', 'butter', 'butterfly', 'rebuttal', 'scuttle', 'shuttle', 'buttress', 'essex', 'sussex', 'middlesex', 'sextet', 'sextant', 'sexton', 'unisex'.slice(0, 0), 'cumulus', 'cumulative', 'circumstance', 'document', 'documents', 'accumulate', 'cucumbers', 'succumb', 'incumbent', 'vacuum', 'therapists', 'diet', 'diesel', 'studied', 'soldier', 'audience', 'ladies', 'bodies', 'buddies', 'homogenous', 'homogeneous', 'homonym', 'homophone', 'homework', 'home', 'whoever', 'shoe', 'shoes', 'phoenix', 'hoedown'.slice(0, 0), 'nutmeg', 'peanut', 'coconut', 'donut', 'donuts', 'walnut', 'minute', 'minutes', 'nutrition', 'matters', 'mattress', 'attitude', 'latitude', 'gratitude', 'altitude', 'institution', 'substitute', 'titties'.slice(0, 0), 'hitless'.slice(0, 0), 'ashore', 'shiver', 'kashmir'].filter(Boolean));
// Whole phrases, checked on the cleaned up sentence.
const PHRASES = [/\bkill\s+(yo)?ur\s*self\b/, /\bkill\s+u\s*r?\s*self\b/, /\b(go|just)\s+die\b/, /\bhang\s+(yo)?ur\s*self\b/, /\bneck\s+(yo)?ur\s*self\b/, /\bend\s+(yo)?ur\s+life\b/, /\bsuck\s+(my|his|a|it|deez|these|on)\b(\s+\w+)?/, /\bblow\s+me\b/, /\beat\s+(my|me|a)\b(\s+\w+)?/, /\blick\s+(my|me)\b(\s+\w+)?/, /\bdeez\s+nut[sz]?\b/, /\bson\s+of\s+a\s+\w+/, /\bjerk\s+(off|it|me)\b/, /\bget\s+(laid|naked)\b/, /\bsend\s+(nudes?|pics)\b/, /\bur\s+mom\b/, /\byour\s+mom\b/, /\bur\s+mum\b/];

const esc = (c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const stretch = (w) => [...w].map((c) => esc(c) + '+').join('');
const STEM_RE = new RegExp('(' + STEMS.map(stretch).join('|') + ')');
const WORD_RE = new RegExp('^(' + WORDS.map(stretch).join('|') + ')$');
const WHOLE_RE = new RegExp('^(' + [...STEMS, ...WORDS].map(stretch).join('|') + ')(s|es|ed|er|ers|ing|in|y|z)?$');

// One word, as typed, to plain lowercase letters. Hidden letters stay as * for now.
function plain(tok) {
  let s = tok.normalize('NFKD').replace(/[\u0300-\u036f\u200b-\u200f\u2060\ufeff]/g, '').toLowerCase();
  let out = '';
  for (const ch of s) {
    if (LOOK[ch]) out += LOOK[ch];
    else if (WILD.test(ch)) out += '*';
    else if (/[a-z]/.test(ch)) out += ch;
    else if (LEET[ch] !== undefined) out += LEET[ch];
    // anything else (dots, dashes, emoji) is a separator inside the word and is dropped
  }
  return out;
}
function badPlain(p) {
  if (!p) return false;
  if (SAFE.has(p)) return false;
  if (WORD_RE.test(p)) return true;
  if (STEM_RE.test(p)) return true;
  // jackass, dumbass, fatass, bigass: ends in ass (or azz) and is not a normal word
  if (/(a+s{2,}|a+z{2,})(e+s+)?$/.test(p) && p.length > 3 && !ASS_OK.has(p.replace(/(.)\1{2,}/g, '$1$1'))) return true;
  if (/^(a+s{2,}|a+z{2,})[a-z]{3,}$/.test(p) && !SAFE.has(p) && /^(a+s{2,}|a+z{2,})(hole|hat|wipe|face|clown|head|lick|kiss|munch|bag|cheek|crack|fuck|wad|bang|monk|goblin|jack|eater|pirate|nugget)/.test(p)) return true;
  return false;
}
function badToken(tok) {
  const p = plain(tok);
  if (!p) return false;
  // a letter or two followed by a row of symbols is someone bleeping it themselves: f***, s#!t, a**
  if (/[a-z]/i.test(tok) && (tok.match(/[*#@$%!&?^~]/g) || []).length >= 2 && tok.replace(/[^a-z]/gi, '').length <= 4 && !/^[a-z]+[!?]+$/i.test(tok)) return true;
  if (!p.includes('*')) {
    if (badPlain(p)) return true;
    // number and symbol swaps are guesses: 1 can be i or l, and a trailing ! is usually just an exclamation
    const alt = plain(tok.replace(/1/g, 'l').replace(/!+$/g, ''));
    return alt !== p && badPlain(alt);
  }
  // f*ck, sh*t, b**ch: try each vowel, and nothing, in the hidden spots
  for (const v of ['', 'a', 'e', 'i', 'o', 'u', 'y']) if (badPlain(p.replace(/\*+/g, v))) return true;
  return badPlain(p.replace(/\*/g, ''));
}

export function clean(text) {
  const raw = String(text == null ? '' : text).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
  if (!raw) return '';
  const toks = raw.split(' ');
  const bad = toks.map((t) => badToken(t));
  const pl = toks.map((t) => plain(t).replace(/\*/g, ''));
  // spaced out letters: f u c k, s h i t, or f u ck
  for (let i = 0; i < toks.length; i++) {
    if (pl[i].length > 2 || !pl[i]) continue;
    let j = i, joined = '';
    while (j < toks.length && pl[j].length <= 2 && pl[j]) { joined += pl[j]; j++; }
    if (j - i >= 2 && joined.length >= 3 && (STEM_RE.test(joined) || WHOLE_RE.test(joined))) for (let k = i; k < j; k++) bad[k] = true;
  }
  // split words: fu ck, sh it, bit ch, mother fucker. Only when the two pieces together are exactly the word.
  for (let i = 0; i + 1 < toks.length; i++) {
    if (bad[i] && bad[i + 1]) continue;
    const two = pl[i] + pl[i + 1];
    if (pl[i] && pl[i + 1] && two.length >= 4 && !SAFE.has(two) && WHOLE_RE.test(two) && !(WORD_RE.test(two) && two.length < 4)) { bad[i] = bad[i + 1] = true; }
    if (i + 2 < toks.length && pl[i + 2]) { const three = two + pl[i + 2]; if (pl[i].length <= 3 && pl[i + 1].length <= 3 && pl[i + 2].length <= 3 && WHOLE_RE.test(three) && three.length >= 4) bad[i] = bad[i + 1] = bad[i + 2] = true; }
  }
  // phrases, on the plain sentence, mapped back onto the words they cover
  const sentence = pl.join(' ');
  const starts = []; let pos = 0; for (const w of pl) { starts.push(pos); pos += w.length + 1; }
  for (const re of PHRASES) {
    const g = new RegExp(re.source, 'g'); let m;
    while ((m = g.exec(sentence))) { for (let k = 0; k < toks.length; k++) if (starts[k] < m.index + m[0].length && starts[k] + pl[k].length > m.index) bad[k] = true; if (!m[0].length) g.lastIndex++; }
  }
  const out = [];
  toks.forEach((t, i) => { if (!bad[i]) out.push(t); else if (out[out.length - 1] !== MASK) out.push(MASK); });
  return out.join(' ');
}
export const isClean = (text) => !clean(text).includes(MASK);
