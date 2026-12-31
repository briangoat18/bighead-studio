// A flat drawing of a fan's character, for places that cannot run the 3D room (stream overlay, profiles, leaderboard).
import { CHAR, parseChar, DEFAULT } from './char.js';
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
export function charSvg(code, crop = 'bust') {
  const p = parseChar(code) || parseChar(DEFAULT);
  const skin = hex(CHAR.skin[p.skin]), eye = hex(CHAR.eyes[p.eyes]), hr = hex(CHAR.hairc[p.hairc]), top = hex(CHAR.topc[p.topc]), bot = hex(CHAR.botc[p.botc]), shoe = hex(CHAR.shoec[p.shoec]);
  const hair = CHAR.hair[p.hair], hat = CHAR.hat[p.hat], fit = CHAR.top[p.top], shoes = CHAR.shoes[p.shoes], short = p.bottom === 1, w = p.build, sh = 46 + w * 4;
  const sleeve = fit === 'Tee' ? 30 : fit === 'Jersey' ? 0 : 78;
  let h = '';
  for (const x of [78, 104]) {
    h += `<rect x="${x}" y="196" width="18" height="78" rx="8" fill="${skin}"/><rect x="${x - 1}" y="196" width="20" height="${short ? 34 : 72}" rx="8" fill="${bot}"/>`;
    h += shoes === 'Slides' ? `<rect x="${x - 4}" y="276" width="27" height="8" rx="4" fill="${shoe}"/>` : `<rect x="${x - 4}" y="${268 - (shoes === 'Sneakers' ? 0 : 10)}" width="27" height="${shoes === 'Sneakers' ? 16 : 26}" rx="7" fill="${shoe}"/><rect x="${x - 4}" y="279" width="27" height="5" rx="2" fill="#ddd" opacity=".8"/>`;
  }
  for (const s of [-1, 1]) { const ax = 100 + s * (sh + 2) - 8; h += `<rect x="${ax}" y="112" width="16" height="84" rx="8" fill="${skin}"/>`; if (sleeve) h += `<rect x="${ax - 1}" y="112" width="18" height="${sleeve}" rx="8" fill="${top}"/>`; }
  h += `<rect x="${100 - sh}" y="106" width="${sh * 2}" height="98" rx="${20 - w * 6}" fill="${top}"/>`;
  if (fit === 'Hoodie') h += `<path d="M72 108 Q100 132 128 108" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="7"/><rect x="80" y="170" width="40" height="18" rx="6" fill="rgba(0,0,0,.22)"/>`;
  if (fit === 'Jacket') h += `<rect x="98" y="108" width="4" height="96" fill="rgba(0,0,0,.4)"/>`;
  if (fit === 'Jersey') h += `<rect x="78" y="150" width="44" height="5" fill="rgba(255,255,255,.8)"/><rect x="78" y="160" width="44" height="5" fill="rgba(255,255,255,.8)"/>`;
  h += `<rect x="86" y="92" width="28" height="20" fill="${skin}"/><rect x="62" y="26" width="76" height="76" rx="26" fill="${skin}"/>`;
  const cap = `<path d="M62 58 Q62 22 100 22 Q138 22 138 58 L130 46 Q100 34 70 46 Z" fill="${hr}"/>`;
  if (hair === 'Short') h += cap;
  if (hair === 'Curly') h += [66, 82, 100, 118, 134].map((x, i) => `<circle cx="${x}" cy="${i % 2 ? 26 : 34}" r="15" fill="${hr}"/>`).join('');
  if (hair === 'Long') h += `<path d="M56 110 L58 50 Q62 18 100 18 Q138 18 142 50 L144 110 L128 110 L130 50 Q100 34 70 50 L72 110 Z" fill="${hr}"/>`;
  if (hair === 'Braids') h += cap + [60, 140].map((x) => [0, 1, 2, 3].map((k) => `<circle cx="${x}" cy="${66 + k * 15}" r="7" fill="${hr}"/>`).join('')).join('');
  if (hair === 'Bun') h += cap + `<circle cx="100" cy="14" r="14" fill="${hr}"/>`;
  for (const x of [84, 116]) h += `<circle cx="${x}" cy="64" r="8" fill="#fff"/><circle cx="${x}" cy="65" r="4.5" fill="${eye}"/><circle cx="${x}" cy="65" r="2" fill="#000"/>`;
  h += `<path d="M88 84 Q100 92 112 84" fill="none" stroke="#3a1f14" stroke-width="3" stroke-linecap="round"/>`;
  if (hat === 'Cap') h += `<path d="M60 44 Q62 14 100 14 Q138 14 140 44 Z" fill="${top}"/><rect x="96" y="38" width="62" height="9" rx="4" fill="${top}"/>`;
  if (hat === 'Beanie') h += `<path d="M60 48 Q60 8 100 8 Q140 8 140 48 Z" fill="${top}"/><rect x="58" y="40" width="84" height="13" rx="6" fill="rgba(255,255,255,.25)"/>`;
  if (hat === 'Bucket') h += `<path d="M66 40 Q70 10 100 10 Q130 10 134 40 Z" fill="${top}"/><path d="M48 50 Q100 26 152 50 L146 42 Q100 28 54 42 Z" fill="${top}"/>`;
  if (hat === 'Headphones') h += `<path d="M58 62 Q58 12 100 12 Q142 12 142 62" fill="none" stroke="#111" stroke-width="7"/><rect x="50" y="52" width="16" height="30" rx="7" fill="#111"/><rect x="134" y="52" width="16" height="30" rx="7" fill="#111"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${crop === 'full' ? '0 0 200 290' : '30 0 140 150'}">${h}</svg>`;
}
