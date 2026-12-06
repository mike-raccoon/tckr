// Shared helpers for TCKR Pages Functions (no dependencies).

export const DAY = 86400000;
export const now = () => Date.now();
export const dayOf = ms => new Date(ms).toISOString().slice(0, 10);

export class HttpError extends Error {
  constructor(status, code, msg) { super(msg || code); this.status = status; this.code = code; }
}
export const fail = (status, code, msg) => { throw new HttpError(status, code, msg); };

const SEC = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Cache-Control': 'no-store',
};
export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...SEC, ...headers } });
}

/* ---------- crypto ---------- */
const enc = new TextEncoder();
export function b64url(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function b64urlDecode(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
  const bin = atob(s), out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out;
}
export const randomToken = (n = 32) => b64url(crypto.getRandomValues(new Uint8Array(n)));
export const newId = () => {
  // time-sortable id: 10 chars of time + 12 random
  const t = Date.now().toString(36).padStart(9, '0');
  return t + randomToken(9).replace(/[-_]/g, 'x').slice(0, 12);
};
export async function sha256(s) { return b64url(await crypto.subtle.digest('SHA-256', enc.encode(s))); }
export async function pkceChallenge(verifier) { return sha256(verifier); }

/* ---------- cookies ---------- */
export function cookies(req) {
  const out = {}; const h = req.headers.get('Cookie') || '';
  h.split(/;\s*/).forEach(p => { const i = p.indexOf('='); if (i > 0) out[p.slice(0, i)] = decodeURIComponent(p.slice(i + 1)); });
  return out;
}
export function setCookie(name, value, { maxAge, httpOnly = true, sameSite = 'Lax', path = '/' } = {}) {
  let c = `${name}=${encodeURIComponent(value)}; Path=${path}; Secure; SameSite=${sameSite}`;
  if (httpOnly) c += '; HttpOnly';
  if (maxAge != null) c += `; Max-Age=${Math.floor(maxAge)}`;
  return c;
}

/* ---------- request info ---------- */
export function clientInfo(req) {
  const ua = (req.headers.get('User-Agent') || '').slice(0, 300);
  const cf = req.cf || {};
  let os = 'Other', browser = 'Other', device = 'desktop';
  if (/iPhone|iPod/.test(ua)) { os = 'iOS'; device = 'mobile'; }
  else if (/iPad/.test(ua)) { os = 'iOS'; device = 'tablet'; }
  else if (/Android/.test(ua)) { os = 'Android'; device = /Mobile/.test(ua) ? 'mobile' : 'tablet'; }
  else if (/Windows/.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/.test(ua)) os = 'macOS';
  else if (/CrOS/.test(ua)) os = 'ChromeOS';
  else if (/Linux/.test(ua)) os = 'Linux';
  if (/Edg\//.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/.test(ua)) browser = 'Opera';
  else if (/Firefox\//.test(ua)) browser = 'Firefox';
  else if (/Chrome\//.test(ua)) browser = 'Chrome';
  else if (/Safari\//.test(ua)) browser = 'Safari';
  if (/bot|crawl|spider|headless|lighthouse/i.test(ua)) device = 'bot';
  return { ua, os, browser, device, country: (cf.country || req.headers.get('CF-IPCountry') || '').slice(0, 2) || null, ip: req.headers.get('CF-Connecting-IP') || '' };
}
export function hostKind(host) {
  host = (host || '').toLowerCase().split(':')[0];
  const admin = host.startsWith('admin.') || host.startsWith('admin-');
  const dev = host.startsWith('dev.') || host.endsWith('.pages.dev') || host === 'localhost' || host === '127.0.0.1';
  return { host, admin, dev };
}

/* ---------- validation ---------- */
export function cleanEmail(e) {
  e = String(e || '').trim().toLowerCase();
  if (e.length > 254 || !/^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i.test(e)) return null;
  return e;
}
export function safeNext(next) {
  next = String(next || '/');
  return next.startsWith('/') && !next.startsWith('//') && !next.includes('\\') ? next.slice(0, 300) : '/';
}
export async function readJson(req, max = 300000) {
  const len = +req.headers.get('Content-Length') || 0; if (len > max) fail(413, 'too_large');
  const txt = await req.text(); if (txt.length > max) fail(413, 'too_large');
  try { return txt ? JSON.parse(txt) : {}; } catch { fail(400, 'bad_json'); }
}

/* ---------- config (random salt kept in DB, no manual secret needed) ---------- */
let SALT = null;
export async function salt(env) {
  if (SALT) return SALT;
  const r = await env.DB.prepare('SELECT v FROM config WHERE k = ?').bind('salt').first();
  if (r) return (SALT = r.v);
  const v = randomToken(24);
  await env.DB.prepare('INSERT OR IGNORE INTO config (k, v) VALUES (?, ?)').bind('salt', v).run();
  const r2 = await env.DB.prepare('SELECT v FROM config WHERE k = ?').bind('salt').first();
  return (SALT = r2.v);
}
export async function ipHash(env, ip) { return ip ? (await sha256((await salt(env)) + '|' + ip + '|' + dayOf(now()))).slice(0, 22) : null; }

export const adminEmails = env => String(env.ADMIN_EMAILS || '').toLowerCase().split(/[,\s]+/).filter(Boolean);
export const isSuper = (env, email) => !!email && adminEmails(env).includes(String(email).toLowerCase());

export async function audit(env, actor, action, target, meta) {
  await env.DB.prepare('INSERT INTO audit (ts, actor_id, actor_email, action, target_id, meta) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(now(), actor ? actor.id : null, actor ? actor.email : null, action, target || null, meta ? JSON.stringify(meta).slice(0, 2000) : null).run();
}
