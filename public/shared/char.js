// A fan's own character: what they picked in the builder, kept as a short code like "c1.0.2.0.1.0.0.1.2.0.0.0.1".
// The code is the only thing that travels (account, room, other fans), and it is checked on every hop.
const COL = [0x0e0e11, 0xf5f1ea, 0xe5182a, 0x2d3a55, 0x39d98a, 0xe9c46a, 0x8b5cf6, 0xff7a3d, 0x6b7280];
export const CHAR = {
  build: ['Type A', 'Type B'],
  skin: [0xf3d2b3, 0xe0ac7e, 0xc68642, 0x8d5524, 0x5a3620],
  eyes: [0x3b2a1a, 0x2f6fb3, 0x3f8f4f, 0x8a8f96, 0xb8862b],
  hair: ['Bald', 'Short', 'Curly', 'Long', 'Braids', 'Bun'],
  hairc: [0x17120f, 0x4a2f1b, 0xb98b3e, 0xd9d2c5, 0xc2202b, 0x3d6fd9, 0xe0569b],
  hat: ['None', 'Cap', 'Beanie', 'Bucket', 'Headphones'],
  top: ['Tee', 'Hoodie', 'Jacket', 'Jersey'],
  topc: COL,
  bottom: ['Pants', 'Shorts'],
  botc: COL,
  shoes: ['Sneakers', 'High tops', 'Boots', 'Slides'],
  shoec: COL,
};
export const KEYS = Object.keys(CHAR);
export const TABS = { Body: [['Body type', 'build'], ['Skin tone', 'skin']], Face: [['Eye color', 'eyes']], Hair: [['Style', 'hair'], ['Color', 'hairc']], Hat: [['Hat', 'hat']], Top: [['Style', 'top'], ['Color', 'topc']], Bottom: [['Style', 'bottom'], ['Color', 'botc']], Shoes: [['Style', 'shoes'], ['Color', 'shoec']] };
export const DEFAULT = 'c1.0.2.0.1.0.0.1.2.0.0.0.1';

// code -> { build: 0, skin: 2, ... } or null when it is not a real character
export function parseChar(code) {
  const parts = String(code || '').split('.');
  if (parts.length !== KEYS.length + 1 || parts[0] !== 'c1') return null;
  const out = {};
  for (let i = 0; i < KEYS.length; i++) { const n = Number(parts[i + 1]); if (!/^\d{1,2}$/.test(parts[i + 1]) || n >= CHAR[KEYS[i]].length) return null; out[KEYS[i]] = n; }
  return out;
}
export const makeChar = (picks) => 'c1.' + KEYS.map((k) => picks[k] | 0).join('.');
export const cleanChar = (code) => { const p = parseChar(code); return p ? makeChar(p) : ''; };
export function randomChar() { const p = {}; for (const k of KEYS) p[k] = Math.floor(Math.random() * CHAR[k].length); return makeChar(p); }
// code -> what the 3D character builder (makeActor) needs
export function charOpts(code) {
  const p = parseChar(code); if (!p) return null;
  return { build: p.build ? 'curvy' : 'average', skin: CHAR.skin[p.skin], eyes: CHAR.eyes[p.eyes], hairStyle: [6, 0, 1, 3, 7, 2][p.hair], hair: CHAR.hairc[p.hairc],
    hat: ['none', 'cap', 'beanie', 'bucket', 'phones'][p.hat], fit: ['tee', 'hoodie', 'jacket', 'jersey'][p.top], top: CHAR.topc[p.topc],
    shorts: p.bottom === 1, pants: CHAR.botc[p.botc], shoe: ['sneakers', 'high', 'boots', 'slides'][p.shoes], shoeColor: CHAR.shoec[p.shoec] };
}
