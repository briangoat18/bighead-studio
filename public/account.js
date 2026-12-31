// Accounts. Talks to the Bighead Studio accounts server (see backend/server.js).
// When no server is set, API is '' and the game works as it always did, with no sign in.
const LIVE_API = 'https://bighead-studio-production.up.railway.app'; // filled in when the accounts server is deployed
export const API = (() => {
  const h = location.hostname;
  if (h === 'killbighead.com' || h === 'www.killbighead.com') return LIVE_API;
  try { return localStorage.getItem('bhs_api') || ''; } catch (e) { return ''; }
})();
const KEY = 'bhs_token';
let user = null;
export const current = () => user;
export async function call(method, path, body) {
  if (!API) return { error: 'Accounts are not set up' };
  const headers = {}; const t = localStorage.getItem(KEY);
  if (t) headers.Authorization = 'Bearer ' + t;
  if (body) headers['Content-Type'] = 'application/json';
  try {
    const r = await fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && path !== '/api/login' && path !== '/api/signup') { localStorage.removeItem(KEY); user = null; }
    return r.ok ? j : { error: j.error || 'Something went wrong. Try again.', status: r.status };
  } catch (e) { return { error: 'Could not reach the studio. Check your connection.' }; }
}
async function enter(path, body) { const r = await call('POST', path, body); if (r.token) { localStorage.setItem(KEY, r.token); user = r.user; } return r; }
export const signup = (email, password, name) => enter('/api/signup', { email, password, name });
export const login = (email, password) => enter('/api/login', { email, password });
export async function logout() { await call('POST', '/api/logout'); localStorage.removeItem(KEY); user = null; }
// Who is signed in on this device, if anyone. Remembered for 90 days.
export async function me() {
  if (!API || !localStorage.getItem(KEY)) return (user = null);
  const r = await call('GET', '/api/me');
  user = r.user ? Object.assign(r.user, { history: r.history || [] }) : null;
  return user;
}
