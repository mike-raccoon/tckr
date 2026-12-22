// TCKR API: auth (magic link + Google), sessions, state sync, GDPR, first-party analytics, admin.
import {
  DAY, now, dayOf, HttpError, fail, json, randomToken, newId, sha256, pkceChallenge, b64urlDecode,
  cookies, setCookie, clientInfo, hostKind, cleanEmail, safeNext, readJson, ipHash, isSuper, audit,
} from './lib.js';
import { loginEmail, sendMail } from './mail.js';
import { adminRoutes } from './admin.js';

const SID = '__Host-tckr_sid';
const SESSION_DAYS = 30;
const STATE_MAX = 256 * 1024;

/* ---------- sessions ---------- */
export async function currentUser(ctx) {
  if (ctx._user !== undefined) return ctx._user;
  const tok = cookies(ctx.req)[SID];
  ctx._user = null;
  if (!tok || tok.length > 100) return null;
  const sid = await sha256(tok);
  const row = await ctx.env.DB.prepare(
    `SELECT s.id AS sid, s.expires_at, s.seen_at, u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?`).bind(sid).first();
  if (!row || row.expires_at < now() || row.status !== 'active') return null;
  ctx._sid = sid;
  // sliding expiry + last seen (throttled to 5 min to save writes)
  if (!row.seen_at || now() - row.seen_at > 5 * 60000) {
    ctx.wait(ctx.env.DB.batch([
      ctx.env.DB.prepare('UPDATE sessions SET seen_at = ?, expires_at = ? WHERE id = ?').bind(now(), now() + SESSION_DAYS * DAY, sid),
      ctx.env.DB.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?').bind(now(), row.id),
    ]));
  }
  ctx._user = row;
  return row;
}
export async function requireUser(ctx) { const u = await currentUser(ctx); if (!u) fail(401, 'auth_required'); return u; }

async function createSession(ctx, user) {
  const tok = randomToken(32), sid = await sha256(tok), ci = clientInfo(ctx.req);
  await ctx.env.DB.prepare('INSERT INTO sessions (id, user_id, created_at, expires_at, seen_at, ua, device, country, host) VALUES (?,?,?,?,?,?,?,?,?)')
    .bind(sid, user.id, now(), now() + SESSION_DAYS * DAY, now(), ci.ua, `${ci.device} · ${ci.os} · ${ci.browser}`, ci.country, ctx.kind.host).run();
  return setCookie(SID, tok, { maxAge: SESSION_DAYS * 86400 });
}

export function publicUser(u, env) {
  if (!u) return null;
  return {
    id: u.id, email: u.email, name: u.name, avatar: u.avatar, role: u.role, google: !!u.google_sub,
    lang: u.lang, analytics: !!u.analytics_opt, marketing: !!u.marketing_opt, created_at: u.created_at,
    super: isSuper(env, u.email),
  };
}

/* Find or create the account for a verified email. */
async function upsertUser(ctx, { email, name, avatar, google_sub, method, lang }) {
  const DB = ctx.env.DB, ci = clientInfo(ctx.req);
  let u = google_sub ? await DB.prepare('SELECT * FROM users WHERE google_sub = ?').bind(google_sub).first() : null;
  if (!u) u = await DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
  const role = isSuper(ctx.env, email) ? 'admin' : null;
  let isNew = false;
  if (!u) {
    isNew = true;
    const id = newId();
    await DB.prepare(`INSERT INTO users (id, email, name, avatar, google_sub, role, status, lang, country, signup_method, terms_at, created_at, last_login_at, last_seen_at, login_count)
      VALUES (?,?,?,?,?,?, 'active', ?,?,?,?,?,?,?,1)`)
      .bind(id, email, name || null, avatar || null, google_sub || null, role || 'user', lang || null, ci.country, method, now(), now(), now(), now()).run();
    u = await DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
    ctx.wait(trackServer(ctx, u.id, 'sign_up', { method }));
  } else {
    if (u.status !== 'active') fail(403, 'account_blocked');
    await DB.prepare(`UPDATE users SET last_login_at = ?, last_seen_at = ?, login_count = login_count + 1,
      google_sub = COALESCE(google_sub, ?), name = COALESCE(name, ?), avatar = COALESCE(?, avatar), role = COALESCE(?, role) WHERE id = ?`)
      .bind(now(), now(), google_sub || null, name || null, avatar || null, role, u.id).run();
    u = await DB.prepare('SELECT * FROM users WHERE id = ?').bind(u.id).first();
  }
  ctx.wait(trackServer(ctx, u.id, 'login', { method, new: isNew ? 1 : 0 }));
  return { user: u, isNew };
}

async function trackServer(ctx, userId, name, props) {
  const t = now();
  await ctx.env.DB.prepare('INSERT INTO events (ts, day, user_id, name, props) VALUES (?,?,?,?,?)')
    .bind(t, dayOf(t), userId, name, props ? JSON.stringify(props) : null).run();
}

/* ---------- auth: magic link ---------- */
async function authEmail(ctx) {
  const b = await readJson(ctx.req, 4000), email = cleanEmail(b.email);
  if (!email) fail(400, 'bad_email');
  const DB = ctx.env.DB, ip = await ipHash(ctx.env, clientInfo(ctx.req).ip), hour = now() - 3600000;
  const [byMail, byIp] = await Promise.all([
    DB.prepare('SELECT COUNT(*) n FROM login_tokens WHERE email = ? AND created_at > ?').bind(email, hour).first(),
    ip ? DB.prepare('SELECT COUNT(*) n FROM login_tokens WHERE ip_hash = ? AND created_at > ?').bind(ip, hour).first() : { n: 0 },
  ]);
  if (byMail.n >= 5 || byIp.n >= 20) fail(429, 'too_many_requests');
  const u = await DB.prepare('SELECT status FROM users WHERE email = ?').bind(email).first();
  if (u && u.status !== 'active') fail(403, 'account_blocked');
  const tok = randomToken(32), lang = b.lang === 'uk' ? 'uk' : 'en';
  await DB.prepare('INSERT INTO login_tokens (id, email, created_at, expires_at, ip_hash, next, lang, consent) VALUES (?,?,?,?,?,?,?,?)')
    .bind(await sha256(tok), email, now(), now() + 15 * 60000, ip, safeNext(b.next), lang, 1).run();
  const link = `${ctx.url.origin}/auth.html?t=${tok}`;
  const res = await sendMail(ctx.env, email, loginEmail(link, lang));
  const out = { ok: true };
  if (ctx.env.DEV_ECHO_LINK === '1' && ctx.kind.dev) out.dev_link = link; // local testing only
  if (res.logged && ctx.kind.dev) out.dev_link = link;
  return json(out);
}

async function authVerify(ctx) {
  const b = await readJson(ctx.req, 2000), tok = String(b.token || '');
  if (!tok || tok.length > 100) fail(400, 'bad_token');
  const id = await sha256(tok), DB = ctx.env.DB;
  // single use: mark used atomically
  const upd = await DB.prepare('UPDATE login_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL AND expires_at > ?').bind(now(), id, now()).run();
  if (!upd.meta || !upd.meta.changes) {
    const r = await DB.prepare('SELECT used_at, expires_at FROM login_tokens WHERE id = ?').bind(id).first();
    fail(400, !r ? 'bad_token' : r.used_at ? 'token_used' : 'token_expired');
  }
  const t = await DB.prepare('SELECT * FROM login_tokens WHERE id = ?').bind(id).first();
  const { user, isNew } = await upsertUser(ctx, { email: t.email, method: 'email', lang: t.lang });
  const cookie = await createSession(ctx, user);
  return json({ ok: true, new: isNew, next: t.next || '/', user: publicUser(user, ctx.env) }, 200, { 'Set-Cookie': cookie });
}

/* ---------- auth: Google (OAuth 2.0 + PKCE) ---------- */
const OA = '__Host-tckr_oa';
async function googleStart(ctx) {
  if (!ctx.env.GOOGLE_CLIENT_ID) fail(503, 'google_not_configured');
  const state = randomToken(18), verifier = randomToken(32);
  const next = safeNext(ctx.url.searchParams.get('next')), lang = ctx.url.searchParams.get('lang') === 'uk' ? 'uk' : 'en';
  const p = new URLSearchParams({
    client_id: ctx.env.GOOGLE_CLIENT_ID, redirect_uri: `${ctx.url.origin}/api/auth/google/callback`, response_type: 'code',
    scope: 'openid email profile', state, code_challenge: await pkceChallenge(verifier), code_challenge_method: 'S256', prompt: 'select_account',
  });
  const c = setCookie(OA, JSON.stringify({ s: state, v: verifier, n: next, l: lang }), { maxAge: 600 });
  return new Response(null, { status: 302, headers: { Location: 'https://accounts.google.com/o/oauth2/v2/auth?' + p, 'Set-Cookie': c, 'Cache-Control': 'no-store' } });
}
async function googleCallback(ctx) {
  const back = (q, cookie) => { const h = new Headers({ Location: q, 'Cache-Control': 'no-store' }); h.append('Set-Cookie', setCookie(OA, '', { maxAge: 0 })); if (cookie) h.append('Set-Cookie', cookie); return new Response(null, { status: 302, headers: h }); };
  let st; try { st = JSON.parse(cookies(ctx.req)[OA] || ''); } catch { st = null; }
  const qs = ctx.url.searchParams;
  if (!st || !qs.get('state') || qs.get('state') !== st.s) return back('/?auth_error=state');
  if (qs.get('error')) return back('/?auth_error=' + encodeURIComponent(qs.get('error')).slice(0, 40));
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code: qs.get('code') || '', client_id: ctx.env.GOOGLE_CLIENT_ID, client_secret: ctx.env.GOOGLE_CLIENT_SECRET || '',
      redirect_uri: `${ctx.url.origin}/api/auth/google/callback`, grant_type: 'authorization_code', code_verifier: st.v }),
  });
  if (!r.ok) { console.log('google token error', r.status, (await r.text()).slice(0, 200)); return back('/?auth_error=google'); }
  const tk = await r.json();
  let c; try { c = JSON.parse(new TextDecoder().decode(b64urlDecode(String(tk.id_token).split('.')[1]))); } catch { return back('/?auth_error=google'); }
  // id_token came straight from Google's token endpoint over TLS; validate claims
  if (!['accounts.google.com', 'https://accounts.google.com'].includes(c.iss) || c.aud !== ctx.env.GOOGLE_CLIENT_ID || c.exp * 1000 < now() || !c.email || !c.email_verified)
    return back('/?auth_error=google');
  const email = cleanEmail(c.email); if (!email) return back('/?auth_error=google');
  let res; try { res = await upsertUser(ctx, { email, name: c.name, avatar: c.picture, google_sub: c.sub, method: 'google', lang: st.l }); }
  catch (e) { return back('/?auth_error=' + (e.code || 'google')); }
  const cookie = await createSession(ctx, res.user);
  const next = safeNext(st.n), sep = next.includes('?') ? '&' : '?';
  return back(next + sep + 'login=google' + (res.isNew ? '&new=1' : ''), cookie);
}

async function logout(ctx) {
  await currentUser(ctx);
  if (ctx._sid) await ctx.env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(ctx._sid).run();
  return json({ ok: true }, 200, { 'Set-Cookie': setCookie(SID, '', { maxAge: 0 }) });
}

/* ---------- state sync ---------- */
async function getState(ctx) {
  const u = await requireUser(ctx);
  const r = await ctx.env.DB.prepare('SELECT data, updated_at FROM user_state WHERE user_id = ?').bind(u.id).first();
  return json(r ? { data: JSON.parse(r.data), updated_at: r.updated_at } : { data: null, updated_at: 0 });
}
async function putState(ctx) {
  const u = await requireUser(ctx);
  const txt = await ctx.req.text();
  if (txt.length > STATE_MAX) fail(413, 'state_too_large');
  let b; try { b = JSON.parse(txt); } catch { fail(400, 'bad_json'); }
  if (!b || typeof b.data !== 'object' || Array.isArray(b.data)) fail(400, 'bad_state');
  // захист від перезапису: якщо інший пристрій зберіг новішу версію — віддаємо її клієнту для злиття
  if (typeof b.base === 'number') {
    const cur = await ctx.env.DB.prepare('SELECT data, updated_at FROM user_state WHERE user_id = ?').bind(u.id).first();
    if (cur && cur.updated_at > b.base) return json({ error: 'conflict', data: JSON.parse(cur.data), updated_at: cur.updated_at }, 409);
  }
  const data = JSON.stringify(b.data), t = now();
  await ctx.env.DB.prepare(`INSERT INTO user_state (user_id, data, updated_at, bytes) VALUES (?,?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at, bytes = excluded.bytes`).bind(u.id, data, t, data.length).run();
  return json({ ok: true, updated_at: t });
}

/* ---------- account / GDPR ---------- */
async function patchAccount(ctx) {
  const u = await requireUser(ctx), b = await readJson(ctx.req, 4000), set = [], vals = [];
  if (b.name !== undefined) { set.push('name = ?'); vals.push(String(b.name || '').trim().slice(0, 80) || null); }
  if (b.lang !== undefined) { set.push('lang = ?'); vals.push(b.lang === 'uk' ? 'uk' : 'en'); }
  if (b.analytics !== undefined) { set.push('analytics_opt = ?'); vals.push(b.analytics ? 1 : 0); }
  if (b.marketing !== undefined) { set.push('marketing_opt = ?'); vals.push(b.marketing ? 1 : 0); }
  if (!set.length) fail(400, 'nothing_to_update');
  await ctx.env.DB.prepare(`UPDATE users SET ${set.join(', ')} WHERE id = ?`).bind(...vals, u.id).run();
  if (b.marketing !== undefined || b.analytics !== undefined) ctx.wait(audit(ctx.env, u, 'consent_change', u.id, { analytics: b.analytics, marketing: b.marketing }));
  const nu = await ctx.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(u.id).first();
  return json({ ok: true, user: publicUser(nu, ctx.env) });
}
async function listSessions(ctx) {
  const u = await requireUser(ctx);
  const r = await ctx.env.DB.prepare('SELECT id, created_at, seen_at, device, country, host FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY seen_at DESC').bind(u.id, now()).all();
  return json({ sessions: r.results.map(s => ({ id: s.id.slice(0, 12), created_at: s.created_at, seen_at: s.seen_at, device: s.device, country: s.country, host: s.host, current: s.id === ctx._sid })) });
}
async function deleteSessions(ctx, which) {
  const u = await requireUser(ctx);
  if (which === 'others') await ctx.env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').bind(u.id, ctx._sid).run();
  else await ctx.env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND substr(id, 1, 12) = ? AND id != ?").bind(u.id, which, ctx._sid).run();
  return json({ ok: true });
}
export async function exportUser(env, id) {
  const DB = env.DB;
  const [user, state, sessions, visits, events] = await Promise.all([
    DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first(),
    DB.prepare('SELECT data, updated_at FROM user_state WHERE user_id = ?').bind(id).first(),
    DB.prepare('SELECT created_at, seen_at, expires_at, device, country, host FROM sessions WHERE user_id = ?').bind(id).all(),
    DB.prepare('SELECT started_at, last_at, hits, device, os, browser, country, lang, ref, pwa FROM visits WHERE user_id = ? ORDER BY started_at DESC LIMIT 5000').bind(id).all(),
    DB.prepare('SELECT ts, name, props FROM events WHERE user_id = ? ORDER BY ts DESC LIMIT 20000').bind(id).all(),
  ]);
  if (!user) return null;
  return {
    exported_at: new Date().toISOString(), service: 'tckr.trade',
    account: user, terminal_state: state ? { updated_at: state.updated_at, data: JSON.parse(state.data) } : null,
    sessions: sessions.results, visits: visits.results, events: events.results.map(e => ({ ...e, props: e.props ? JSON.parse(e.props) : null })),
  };
}
async function exportAccount(ctx) {
  const u = await requireUser(ctx), data = await exportUser(ctx.env, u.id);
  ctx.wait(audit(ctx.env, u, 'data_export', u.id));
  return new Response(JSON.stringify(data, null, 2), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="tckr-data-${dayOf(now())}.json"`, 'Cache-Control': 'no-store' } });
}
export async function eraseUser(env, id) {
  const DB = env.DB;
  await DB.batch([
    DB.prepare('DELETE FROM events WHERE user_id = ?').bind(id),
    DB.prepare('DELETE FROM visits WHERE user_id = ?').bind(id),
    DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id),
    DB.prepare('DELETE FROM user_state WHERE user_id = ?').bind(id),
    DB.prepare('DELETE FROM users WHERE id = ?').bind(id),
  ]);
}
async function deleteAccount(ctx) {
  const u = await requireUser(ctx), b = await readJson(ctx.req, 2000);
  if (cleanEmail(b.confirm) !== u.email.toLowerCase()) fail(400, 'confirm_mismatch');
  await eraseUser(ctx.env, u.id);
  await audit(ctx.env, null, 'account_deleted_by_user', u.id, { method: u.signup_method });
  return json({ ok: true }, 200, { 'Set-Cookie': setCookie(SID, '', { maxAge: 0 }) });
}

/* ---------- first-party analytics ---------- */
const EV_OK = /^[a-z][a-z0-9_]{1,39}$/;
async function track(ctx) {
  const b = await readJson(ctx.req, 20000), u = await currentUser(ctx);
  if (u && !u.analytics_opt) return json({ ok: true, skipped: 1 });
  // anonymous visitors are only tracked when the client says analytics consent was given
  if (!u && b.consent !== 1) return json({ ok: true, skipped: 1 });
  const anon = String(b.a || '').slice(0, 40), vid = String(b.v || '').slice(0, 40);
  if (!/^[\w-]{8,40}$/.test(anon) || !/^[\w-]{8,40}$/.test(vid)) fail(400, 'bad_ids');
  const ci = clientInfo(ctx.req); if (ci.device === 'bot') return json({ ok: true, skipped: 1 });
  const t = now(), m = b.m || {}, DB = ctx.env.DB, uid = u ? u.id : null;
  const stmts = [DB.prepare(`INSERT INTO visits (id, anon_id, user_id, started_at, last_at, day, hits, device, os, browser, country, lang, ref, pwa, host)
      VALUES (?,?,?,?,?,?,1,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET last_at = MAX(last_at, excluded.last_at), hits = hits + 1, user_id = COALESCE(visits.user_id, excluded.user_id)`)
    .bind(vid, anon, uid, t, t, dayOf(t), ci.device, ci.os, ci.browser, ci.country, String(m.lang || '').slice(0, 5) || null,
      String(m.ref || '').replace(/^https?:\/\//, '').split('/')[0].slice(0, 80) || null, m.pwa ? 1 : 0, ctx.kind.host)];
  for (const e of (Array.isArray(b.e) ? b.e : []).slice(0, 25)) {
    if (!EV_OK.test(e.n || '')) continue;
    const ts = Math.min(t, Math.max(t - 3600000, +e.t || t)), props = e.p && typeof e.p === 'object' ? JSON.stringify(e.p).slice(0, 500) : null;
    stmts.push(DB.prepare('INSERT INTO events (ts, day, visit_id, anon_id, user_id, name, props) VALUES (?,?,?,?,?,?,?)').bind(ts, dayOf(ts), vid, anon, uid, e.n, props));
  }
  await DB.batch(stmts);
  if (Math.random() < 0.02) ctx.wait(cleanup(ctx.env));
  return json({ ok: true });
}

/* Retention: raw events 13 months, visits 25 months, used login tokens 2 days, expired sessions. */
async function cleanup(env) {
  const DB = env.DB, t = now();
  await DB.batch([
    DB.prepare('DELETE FROM login_tokens WHERE created_at < ?').bind(t - 2 * DAY),
    DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(t),
    DB.prepare('DELETE FROM events WHERE ts < ?').bind(t - 395 * DAY),
    DB.prepare('DELETE FROM visits WHERE started_at < ?').bind(t - 760 * DAY),
  ]);
}

/* ---------- router ---------- */
/* ---------- логотипи монет: тягнемо один раз із публічних наборів іконок і кешуємо на краю Cloudflare на 30 днів ---------- */
async function coinLogo(ctx, sym) {
  const cache = caches.default, key = new Request('https://cache.tckr.internal/logo/v1/' + sym);
  const hit = await cache.match(key); if (hit) return hit;
  const s = sym.replace(/^1000+/, '').replace(/^1M/, '').toLowerCase();
  const srcs = [
    `https://assets.coincap.io/assets/icons/${s}@2x.png`,
    `https://cdn.jsdelivr.net/gh/spothq/cryptocurrency-icons@master/128/color/${s}.png`,
    `https://cdn.jsdelivr.net/gh/ErikThiart/cryptocurrency-icons@master/64/${s}.png`,
  ];
  for (const u of srcs) {
    try {
      const r = await fetch(u, { cf: { cacheTtl: 2592000, cacheEverything: true } });
      const ct = r.headers.get('content-type') || '';
      if (!r.ok || !/^image\//.test(ct)) continue;
      const buf = await r.arrayBuffer(); if (buf.byteLength < 100 || buf.byteLength > 200000) continue;
      const res = new Response(buf, { headers: { 'Content-Type': ct, 'Cache-Control': 'public, max-age=2592000, immutable', 'X-Content-Type-Options': 'nosniff' } });
      ctx.wait(cache.put(key, res.clone())); return res;
    } catch (e) {}
  }
  const miss = new Response('', { status: 404, headers: { 'Cache-Control': 'public, max-age=86400' } });
  ctx.wait(cache.put(key, miss.clone())); return miss;
}

/* ---------- повний стакан Coinbase (рівень 2 — уся книга), згрупований у ±20% від ціни, кеш 30 с ---------- */
async function deepBook(ctx, base) {
  const cache = caches.default, key = new Request('https://cache.tckr.internal/deepbook/v1/' + base);
  const hit = await cache.match(key); if (hit) return hit;
  let d;
  try {
    const r = await fetch(`https://api.exchange.coinbase.com/products/${base}-USD/book?level=2`, { headers: { 'user-agent': 'tckr.trade/1.0', accept: 'application/json' } });
    if (!r.ok) throw new Error('cb ' + r.status);
    d = await r.json();
  } catch (e) {
    const miss = json({ error: 'unavailable' }, 404, { 'Cache-Control': 'public, max-age=300' }); ctx.wait(cache.put(key, miss.clone())); return miss;
  }
  const bb = +(d.bids && d.bids[0] && d.bids[0][0]), ba = +(d.asks && d.asks[0] && d.asks[0][0]);
  if (!(bb > 0 && ba > 0)) return json({ error: 'empty' }, 404, { 'Cache-Control': 'public, max-age=60' });
  const mid = (bb + ba) / 2, raw = mid * 0.0005, p10 = Math.pow(10, Math.floor(Math.log10(raw))), mm = raw / p10;
  const step = (mm < 1.5 ? 1 : mm < 3.5 ? 2 : mm < 7.5 ? 5 : 10) * p10;
  const agg = (arr, side) => {
    const m = new Map();
    for (const x of arr || []) {
      const p = +x[0], q = +x[1]; if (!(p > 0 && q > 0) || Math.abs(p - mid) / mid > 0.2) continue;
      const k = side === 'b' ? Math.floor(p / step + 1e-9) * step : Math.ceil(p / step - 1e-9) * step;
      m.set(k, (m.get(k) || 0) + q);
    }
    return [...m].map(([p, q]) => [+p.toPrecision(12), +q.toPrecision(8)]);
  };
  const res = json({ src: 'coinbase', mid, step, bids: agg(d.bids, 'b'), asks: agg(d.asks, 'a') }, 200, { 'Cache-Control': 'public, max-age=30' });
  ctx.wait(cache.put(key, res.clone()));
  return res;
}

/* ---------- сумарні ліквідації (Coinalyze, агреговано по біржах), кеш 5 хв ---------- */
const LQ_COINS = ['BTC', 'ETH', 'SOL', 'XRP', 'DOGE', 'BNB', 'ADA', 'SUI', 'LINK', 'AVAX', 'LTC', 'TRX', 'DOT', 'BCH', 'NEAR', 'WIF', 'APT', 'ARB', 'OP', 'HYPE'];
/* Сумарні ліквідації. Якщо є COINGLASS_API_KEY — беремо CoinGlass (усі монети, усі біржі, ті самі цифри, що на coinglass.com);
   інакше — Coinalyze (топ-20 монет, менше бірж). Вікна 1h/4h/12h/24h — ковзні (останні 60 хв тощо), а не календарні години. */
async function liqStats(ctx) {
  const cache = caches.default, ck = new Request('https://cache.tckr.internal/liqstats/v4');
  const hit = await cache.match(ck); if (hit) return hit;
  let res = null;
  if (ctx.env.COINGLASS_API_KEY) { try { res = await liqCoinglass(ctx.env.COINGLASS_API_KEY); } catch (e) { res = null; } }
  if (!res) {
    if (!ctx.env.COINALYZE_API_KEY) return json({ error: 'not_configured' }, 503, { 'Cache-Control': 'no-store' });
    res = await liqCoinalyze(ctx.env.COINALYZE_API_KEY);
    if (res.error) return json(res, 502, { 'Cache-Control': 'no-store' });
  }
  const out = json(res, 200, { 'Cache-Control': 'public, max-age=60' });
  ctx.wait(cache.put(ck, new Response(out.clone().body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=' + (res.src === 'coinglass' ? 120 : 300) } })));
  return out;
}
async function liqCoinglass(key) {
  const H = { 'CG-API-KEY': key, accept: 'application/json' };
  const get = async q => { const r = await fetch('https://open-api-v4.coinglass.com/api/futures/liquidation/exchange-list?' + q, { headers: H }); const d = await r.json(); if (String(d.code) !== '0' || !Array.isArray(d.data)) throw new Error('cg ' + (d.msg || r.status)); return d.data; };
  const win = {}, ranges = ['1h', '4h', '12h', '24h'];
  const all = await Promise.all(ranges.map(r => get('range=' + r)));
  let ex24 = null;
  ranges.forEach((r, i) => { const rows = all[i], tot = rows.find(x => String(x.exchange).toLowerCase() === 'all') || rows[0];
    win[r] = { l: Math.round(+tot.longLiquidation_usd || 0), s: Math.round(+tot.shortLiquidation_usd || 0) };
    if (r === '24h') { const ex = rows.filter(x => String(x.exchange).toLowerCase() !== 'all').sort((a, b) => (+b.liquidation_usd || 0) - (+a.liquidation_usd || 0))[0]; if (ex && +tot.liquidation_usd > 0) ex24 = { n: ex.exchange, p: Math.round(+ex.liquidation_usd / +tot.liquidation_usd * 1000) / 10 }; } });
  const top = ['BTC', 'ETH', 'SOL', 'XRP', 'DOGE', 'HYPE'];
  const coins = (await Promise.all(top.map(c => get('range=24h&symbol=' + c).then(rows => { const t = rows.find(x => String(x.exchange).toLowerCase() === 'all') || rows[0]; return { c, l: Math.round(+t.longLiquidation_usd || 0), s: Math.round(+t.shortLiquidation_usd || 0) }; }).catch(() => null)))).filter(Boolean);
  coins.sort((a, b) => (b.l + b.s) - (a.l + a.s));
  return { ts: Math.floor(Date.now() / 1000), src: 'coinglass', n: 0, win, coins, ex: ex24 };
}
/* Coinalyze: USDT-маржинальні (CEX) + USDC-перпи (сюди входить DEX Hyperliquid, а також USDC-ринки CEX) + coin-margined USD.
   ~30 символів за оновлення (ліміт API 40/хв), кеш 5 хв. Ковзні вікна за 5-хвилинними даними. */
const LQ_USDC = ['BTC', 'ETH', 'SOL', 'HYPE', 'XRP', 'DOGE'], LQ_USD = ['BTC', 'ETH', 'SOL', 'XRP'];
async function liqCoinalyze(key) {
  const to = Math.floor(Date.now() / 1000), from = to - 24 * 3600 - 600;
  const get = async syms => {
    const u = `https://api.coinalyze.net/v1/liquidation-history?symbols=${syms.join(',')}&interval=5min&from=${from}&to=${to}&convert_to_usd=true`;
    const r = await fetch(u, { headers: { api_key: key, accept: 'application/json' } });
    if (!r.ok) { const e = new Error('cz ' + r.status); e.status = r.status; throw e; }
    const d = await r.json(); return Array.isArray(d) ? d : [];
  };
  let rows;
  try { rows = await get(LQ_COINS.map(c => c + 'USDT_PERP.A')); }
  catch (e) { if (e.status === 401 || e.status === 403) return { error: 'bad_key' }; try { rows = await get(LQ_COINS.slice(0, 5).map(c => c + 'USDT_PERP.A')); } catch (e2) { return { error: 'unavailable' }; } }
  const extra = await Promise.all([get(LQ_USDC.map(c => c + 'USDC_PERP.A')).catch(() => []), get(LQ_USD.map(c => c + 'USD_PERP.A')).catch(() => [])]);
  const dex = extra[0].length > 0;
  rows = rows.concat(extra[0], extra[1]);
  const wins = { '1h': 1, '4h': 4, '12h': 12, '24h': 24 }, out = {};
  for (const k in wins) out[k] = { l: 0, s: 0 };
  const per = new Map();
  for (const row of rows) {
    const c = String(row.symbol || '').replace(/(USDT|USDC|USD)_PERP\.A$/, ''); const acc = per.get(c) || { c, l: 0, s: 0 };
    for (const h of row.history || []) {
      const l = +h.l || 0, s = +h.s || 0;
      for (const k in wins) if (h.t > to - wins[k] * 3600 - 300) { out[k].l += l; out[k].s += s; }
      if (h.t > to - 24 * 3600 - 300) { acc.l += l; acc.s += s; }
    }
    per.set(c, acc);
  }
  for (const k in out) { out[k].l = Math.round(out[k].l); out[k].s = Math.round(out[k].s); }
  const coins = [...per.values()].map(x => ({ c: x.c, l: Math.round(x.l), s: Math.round(x.s) })).sort((a, b) => (b.l + b.s) - (a.l + a.s));
  return { ts: to, src: 'coinalyze', n: per.size, dex, win: out, coins: coins.slice(0, 6) };
}

/* ---------- Fear & Greed (CoinMarketCap), кеш 15 хв на краю ---------- */
async function fearGreed(ctx) {
  const cache = caches.default, key = new Request('https://cache.tckr.internal/fng/v2');
  const hit = await cache.match(key); if (hit) return hit;
  const norm = ts => { ts = +ts; return ts > 1e12 ? Math.floor(ts / 1000) : ts; };
  let list = null, src = 'cmc';
  try {
    if (ctx.env.CMC_API_KEY) {
      const r = await fetch('https://pro-api.coinmarketcap.com/v3/fear-and-greed/historical?limit=40', { headers: { 'X-CMC_PRO_API_KEY': ctx.env.CMC_API_KEY, accept: 'application/json' } });
      const d = await r.json(); if (Array.isArray(d.data)) list = d.data.map(x => ({ t: norm(x.timestamp), v: Math.round(+x.value), n: x.value_classification || '' }));
    }
    if (!list) {
      const end = Math.floor(Date.now() / 1000), start = end - 45 * 86400;
      const r = await fetch(`https://api.coinmarketcap.com/data-api/v3/fear-greed/chart?start=${start}&end=${end}`, { headers: { accept: 'application/json', 'user-agent': 'Mozilla/5.0 (compatible; tckr.trade)' } });
      const d = await r.json(), dl = d && d.data && (d.data.dataList || d.data.data || d.data);
      if (Array.isArray(dl)) list = dl.map(x => ({ t: norm(x.timestamp), v: Math.round(+(x.score ?? x.value)), n: x.name || x.value_classification || '' }));
    }
  } catch (e) { list = null; }
  if (!list || !list.length) return json({ error: 'fng_unavailable' }, 502, { 'Cache-Control': 'no-store' });
  list = list.filter(x => isFinite(x.v) && x.t).sort((a, b) => b.t - a.t).slice(0, 40);
  const res = json({ src, data: list }, 200, { 'Cache-Control': 'public, max-age=900' });
  ctx.wait(cache.put(key, res.clone()));
  return res;
}

/* ---------- Хешрейт BTC (для Hash Ribbons), денні значення в EH/s, кеш 6 год ---------- */
async function hashRate(ctx) {
  const cache = caches.default, key = new Request('https://cache.tckr.internal/hashrate/v1');
  const hit = await cache.match(key); if (hit) return hit;
  let pts = null, src = 'mempool';
  try {
    const r = await fetch('https://mempool.space/api/v1/mining/hashrate/all', { headers: { accept: 'application/json' } });
    const d = await r.json();
    if (d && Array.isArray(d.hashrates)) pts = d.hashrates.map(x => [+x.timestamp, +x.avgHashrate / 1e18]);
  } catch (e) { pts = null; }
  if (!pts || pts.length < 100) {
    try {
      src = 'blockchain';
      const r = await fetch('https://api.blockchain.info/charts/hash-rate?timespan=all&format=json&sampled=false&cors=true', { headers: { accept: 'application/json' } });
      const d = await r.json();
      if (d && Array.isArray(d.values)) pts = d.values.map(x => [+x.x, +x.y / 1e6]);
    } catch (e) { pts = null; }
  }
  if (!pts || pts.length < 100) return json({ error: 'hashrate_unavailable' }, 502, { 'Cache-Control': 'no-store' });
  /* одне значення на добу (UTC) */
  const day = new Map(); for (const [t, v] of pts) if (t > 0 && isFinite(v) && v > 0) day.set(Math.floor(t / 86400) * 86400, Math.round(v * 1000) / 1000);
  const data = [...day.entries()].sort((a, b) => a[0] - b[0]);
  const res = json({ src, unit: 'EH/s', data }, 200, { 'Cache-Control': 'public, max-age=3600' });
  ctx.wait(cache.put(key, new Response(res.clone().body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=21600' } })));
  return res;
}

/* ---------- DEX-стакан: Hyperliquid (L2, 2 масштаби) + dYdX v4, кеш 20 с ---------- */
async function dexBook(ctx, base) {
  base = String(base || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15);
  if (!base) return json({ error: 'bad_symbol' }, 400);
  const cache = caches.default, key = new Request('https://cache.tckr.internal/dexbook/v1/' + base);
  const hit = await cache.match(key); if (hit) return hit;
  const hl = nsf => fetch('https://api.hyperliquid.xyz/info', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'l2Book', coin: base, nSigFigs: nsf }) }).then(r => r.ok ? r.json() : null).catch(() => null);
  const [h3, h2, dy] = await Promise.all([hl(3), hl(2), fetch(`https://indexer.dydx.trade/v4/orderbooks/perpetualMarket/${base}-USD`, { headers: { accept: 'application/json' } }).then(r => r.ok ? r.json() : null).catch(() => null)]);
  const lv = d => d && Array.isArray(d.levels) ? { bids: (d.levels[0] || []).map(x => [+x.px, +x.sz]), asks: (d.levels[1] || []).map(x => [+x.px, +x.sz]) } : { bids: [], asks: [] };
  const out = { hl3: lv(h3), hl2: lv(h2), dy: dy && dy.bids ? { bids: dy.bids.map(x => [+x.price, +x.size]), asks: (dy.asks || []).map(x => [+x.price, +x.size]) } : { bids: [], asks: [] } };
  const res = json(out, 200, { 'Cache-Control': 'public, max-age=15' });
  ctx.wait(cache.put(key, new Response(res.clone().body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=20' } })));
  return res;
}

/* ---------- Додаткові біржі (BingX, Bitget, Upbit, WEEX, MEXC, Kraken, Coinbase) через проксі: тікер і свічки у спільному форматі ---------- */
const XEX = ['bingx', 'bitget', 'upbit', 'weex', 'mexc', 'kraken', 'coinbase', 'whitebit'];
const XSPOT_ONLY = { upbit: 1, kraken: 1, coinbase: 1 };
const xj = async (u, h) => { const r = await fetch(u, { headers: { accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (compatible; tckr.trade/1.0)', ...(h || {}) } }); if (!r.ok) { const tx = await r.text().catch(() => ''); throw new Error(u.split('/')[2] + ' ' + r.status + ' ' + tx.slice(0, 80)); } return r.json(); };
const krk = b => (b === 'BTC' ? 'XBT' : b);
let UPKRW = { at: 0, v: 0 };
async function upbitUsd() { if (Date.now() - UPKRW.at < 60000 && UPKRW.v) return UPKRW.v; const d = await xj('https://api.upbit.com/v1/ticker?markets=KRW-USDT'); UPKRW = { at: Date.now(), v: +d[0].trade_price }; return UPKRW.v; }
async function xTicker(ex, mkt, b, q) {
  const fut = mkt === 'futures';
  if (fut && XSPOT_ONLY[ex]) return null;
  if (ex === 'bitget') {
    if (fut) { const d = await xj(`https://api.bitget.com/api/v2/mix/market/ticker?symbol=${b}USDT&productType=USDT-FUTURES`); const x = d.data[0]; return { p: +x.lastPr, o: +x.open24h, v: +x.quoteVolume || +x.usdtVolume }; }
    const d = await xj(`https://api.bitget.com/api/v2/spot/market/tickers?symbol=${b}${q}`); const x = d.data[0]; return { p: +x.lastPr, o: +x.open, v: +x.quoteVolume || +x.usdtVolume };
  }
  if (ex === 'mexc') {
    if (fut) { const d = await xj(`https://contract.mexc.com/api/v1/contract/ticker?symbol=${b}_USDT`); const x = d.data; return { p: +x.lastPrice, o: +x.lastPrice / (1 + (+x.riseFallRate || 0)), v: +x.amount24 }; }
    const x = await xj(`https://api.mexc.com/api/v3/ticker/24hr?symbol=${b}${q}`); return { p: +x.lastPrice, o: +x.openPrice, v: +x.quoteVolume };
  }
  if (ex === 'bingx') {
    if (fut) { const d = await xj(`https://open-api.bingx.com/openApi/swap/v2/quote/ticker?symbol=${b}-USDT`); const x = d.data; return { p: +x.lastPrice, o: +x.openPrice, v: +x.quoteVolume }; }
    const d = await xj(`https://open-api.bingx.com/openApi/spot/v1/ticker/24hr?symbol=${b}-${q}&timestamp=${Date.now()}`); const x = d.data[0]; return { p: +x.lastPrice, o: +x.openPrice, v: +x.quoteVolume };
  }
  if (ex === 'weex') {
    if (fut) { const x = await xj(`https://api-contract.weex.com/capi/v2/market/ticker?symbol=cmt_${b.toLowerCase()}usdt`); const d = x.data || x; return { p: +d.last, o: +d.last / (1 + (+d.priceChangePercent || 0)), v: +d.volume_24h || +d.quote_volume || 0 }; }
    const x = await xj(`https://api-spot.weex.com/api/v3/market/ticker/24hr?symbol=${b}${q}`), d = Array.isArray(x) ? x[0] : (x.data || x); return { p: +d.lastPrice, o: +d.openPrice, v: +d.quoteVolume || 0 };
  }
  if (ex === 'upbit') {
    if (b === 'USDT') return null; const k = await upbitUsd(); const d = await xj(`https://api.upbit.com/v1/ticker?markets=KRW-${b}`); const x = d[0];
    return { p: x.trade_price / k, o: x.opening_price / k, v: x.acc_trade_price_24h / k };
  }
  if (ex === 'kraken') {
    const d = await xj(`https://api.kraken.com/0/public/Ticker?pair=${krk(b)}USD`); if (d.error && d.error.length) throw new Error(d.error[0]); const x = Object.values(d.result)[0];
    return { p: +x.c[0], o: +x.o, v: +x.v[1] * +x.c[0] };
  }
  if (ex === 'whitebit') {
    const all = await xj('https://whitebit.com/api/v4/public/ticker'), x = all[fut ? `${b}_PERP` : `${b}_${q}`]; if (!x) return null;
    const p = +x.last_price, ch = +x.change || 0; return { p, o: p / (1 + ch / 100), v: +x.quote_volume };
  }
  if (ex === 'coinbase') { const x = await xj(`https://api.exchange.coinbase.com/products/${b}-USD/stats`); return { p: +x.last, o: +x.open, v: +x.volume * +x.last }; }
  return null;
}
const XTF = {
  bitget: { s: { '1m': '1min', '5m': '5min', '15m': '15min', '30m': '30min', '1h': '1h', '4h': '4h', '1D': '1day', '1W': '1week', '1M': '1M' }, f: { '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1H', '4h': '4H', '1D': '1D', '1W': '1W', '1M': '1M' } },
  mexc: { s: { '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '60m', '4h': '4h', '1D': '1d', '1W': '1W', '1M': '1M' }, f: { '1m': 'Min1', '5m': 'Min5', '15m': 'Min15', '30m': 'Min30', '1h': 'Min60', '4h': 'Hour4', '1D': 'Day1', '1W': 'Week1', '1M': 'Month1' } },
  bingx: { s: { '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', '4h': '4h', '1D': '1d', '1W': '1w', '1M': '1M' }, f: { '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', '4h': '4h', '1D': '1d', '1W': '1w', '1M': '1M' } },
  weex: { s: { '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', '4h': '4h', '1D': '1d', '1W': '1w' }, f: { '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', '4h': '4h', '1D': '1d', '1W': '1w' } },
  upbit: { s: { '1m': 'minutes/1', '5m': 'minutes/5', '15m': 'minutes/15', '30m': 'minutes/30', '1h': 'minutes/60', '4h': 'minutes/240', '1D': 'days', '1W': 'weeks', '1M': 'months' } },
  kraken: { s: { '1m': 1, '5m': 5, '15m': 15, '30m': 30, '1h': 60, '4h': 240, '1D': 1440, '1W': 10080 } },
  coinbase: { s: { '1m': 60, '5m': 300, '15m': 900, '1h': 3600, '1D': 86400 } },
  whitebit: { s: { '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', '4h': '4h', '1D': '1d', '1W': '1w', '1M': '1M' }, f: { '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', '4h': '4h', '1D': '1d', '1W': '1w', '1M': '1M' } }
};
async function xKlines(ex, mkt, b, q, tf, n) {
  const fut = mkt === 'futures', M = XTF[ex] && XTF[ex][fut ? 'f' : 's'], iv = M && M[tf];
  if (!iv || (fut && XSPOT_ONLY[ex])) return null;
  let rows = [];
  if (ex === 'bitget') {
    const d = fut ? await xj(`https://api.bitget.com/api/v2/mix/market/candles?symbol=${b}USDT&productType=USDT-FUTURES&granularity=${iv}&limit=${Math.min(n, 1000)}`) : await xj(`https://api.bitget.com/api/v2/spot/market/candles?symbol=${b}${q}&granularity=${iv}&limit=${Math.min(n, 1000)}`);
    rows = (d.data || []).map(k => [+k[0] / 1000, +k[1], +k[2], +k[3], +k[4], +k[5]]);
  } else if (ex === 'mexc') {
    if (fut) { const d = (await xj(`https://contract.mexc.com/api/v1/contract/kline/${b}_USDT?interval=${iv}`)).data; rows = (d.time || []).map((t, i) => [+t, +d.open[i], +d.high[i], +d.low[i], +d.close[i], +d.amount[i] / (+d.close[i] || 1)]); }
    else rows = (await xj(`https://api.mexc.com/api/v3/klines?symbol=${b}${q}&interval=${iv}&limit=${Math.min(n, 1000)}`)).map(k => [+k[0] / 1000, +k[1], +k[2], +k[3], +k[4], +k[5]]);
  } else if (ex === 'bingx') {
    if (fut) rows = ((await xj(`https://open-api.bingx.com/openApi/swap/v3/quote/klines?symbol=${b}-USDT&interval=${iv}&limit=${Math.min(n, 1000)}`)).data || []).map(k => [+k.time / 1000, +k.open, +k.high, +k.low, +k.close, +k.volume]);
    else rows = ((await xj(`https://open-api.bingx.com/openApi/spot/v2/market/kline?symbol=${b}-${q}&interval=${iv}&limit=${Math.min(n, 1000)}&timestamp=${Date.now()}`)).data || []).map(k => [+k[0] / 1000, +k[1], +k[2], +k[3], +k[4], +k[5]]);
  } else if (ex === 'weex') {
    if (fut) { const x = await xj(`https://api-contract.weex.com/capi/v2/market/candles?symbol=cmt_${b.toLowerCase()}usdt&granularity=${iv}&limit=${Math.min(n, 1000)}`); rows = (x.data || x || []).map(k => [+k[0] / 1000, +k[1], +k[2], +k[3], +k[4], +k[5]]); }
    else { const x = await xj(`https://api-spot.weex.com/api/v3/market/klines?symbol=${b}${q}&interval=${iv}&limit=${Math.min(n, 1000)}`); rows = (x.data || x || []).map(k => [+k[0] / 1000, +k[1], +k[2], +k[3], +k[4], +k[5]]); }
  } else if (ex === 'upbit') {
    if (b === 'USDT') return null; const k = await upbitUsd();
    rows = (await xj(`https://api.upbit.com/v1/candles/${iv}?market=KRW-${b}&count=${Math.min(n, 200)}`)).map(c => [Date.parse(c.candle_date_time_utc + 'Z') / 1000, c.opening_price / k, c.high_price / k, c.low_price / k, c.trade_price / k, +c.candle_acc_trade_volume]);
  } else if (ex === 'kraken') {
    const d = await xj(`https://api.kraken.com/0/public/OHLC?pair=${krk(b)}USD&interval=${iv}`); if (d.error && d.error.length) throw new Error(d.error[0]);
    const key = Object.keys(d.result).find(x => x !== 'last'); rows = (d.result[key] || []).map(k => [+k[0], +k[1], +k[2], +k[3], +k[4], +k[6]]);
  } else if (ex === 'whitebit') {
    const d = await xj(`https://whitebit.com/api/v1/public/kline?market=${fut ? b + '_PERP' : b + '_' + q}&interval=${iv}&limit=${Math.min(n, 1440)}`);
    rows = (d.result || []).map(k => [+k[0], +k[1], +k[3], +k[4], +k[2], +k[5]]);
  } else if (ex === 'coinbase') {
    rows = (await xj(`https://api.exchange.coinbase.com/products/${b}-USD/candles?granularity=${iv}`)).map(k => [+k[0], +k[3], +k[2], +k[1], +k[4], +k[5]]);
  }
  rows = rows.filter(r => r.every(v => isFinite(v))).sort((a, c) => a[0] - c[0]);
  const out = []; for (const r of rows) { if (out.length && out[out.length - 1][0] === r[0]) out[out.length - 1] = r; else out.push(r); }
  return out.slice(-n);
}
async function xRoute(ctx, kind) {
  const u = ctx.url, ex = String(u.searchParams.get('ex') || '').toLowerCase(), mkt = u.searchParams.get('mkt') === 'futures' ? 'futures' : 'spot';
  const b = String(u.searchParams.get('b') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15), q = String(u.searchParams.get('q') || 'USDT').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  if (!XEX.includes(ex) || !b) return json({ error: 'bad_request' }, 400);
  const tf = String(u.searchParams.get('tf') || '1h'), n = Math.max(1, Math.min(1000, +u.searchParams.get('n') || 500));
  const cache = caches.default, key = new Request(`https://cache.tckr.internal/x/${kind}/${ex}/${mkt}/${b}/${q}/${tf}/${n > 3 ? 'h' : 'l'}${n}`);
  const hit = await cache.match(key); if (hit) return hit;
  let data = null, err = null;
  try { data = kind === 't' ? await xTicker(ex, mkt, b, q) : await xKlines(ex, mkt, b, q, tf, n); } catch (e) { err = String(e.message || e).slice(0, 120); }
  if (!data) return json({ error: err || 'unsupported' }, err ? 424 : 404, { 'Cache-Control': 'public, max-age=60' });
  const ttl = kind === 't' ? 10 : n <= 3 ? 4 : 30;
  const res = json(kind === 't' ? data : { bars: data }, 200, { 'Cache-Control': 'public, max-age=' + ttl });
  ctx.wait(cache.put(key, new Response(res.clone().body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=' + ttl } })));
  return res;
}

/* ---------- Індекс долара DXY (ICE, DX-Y.NYB) через Yahoo Finance; агрегація до потрібного таймфрейму, кеш ---------- */
const DXT = { '1m': ['1m', '7d', 60], '3m': ['1m', '7d', 180], '5m': ['5m', '60d', 300], '15m': ['15m', '60d', 900], '30m': ['30m', '60d', 1800], '1h': ['60m', '730d', 3600], '2h': ['60m', '730d', 7200], '4h': ['60m', '730d', 14400], '6h': ['60m', '730d', 21600], '8h': ['60m', '730d', 28800], '12h': ['60m', '730d', 43200], '1D': ['1d', '20y', 86400], '3D': ['1d', '20y', 259200], '1W': ['1wk', '15y', 0], '1M': ['1mo', '30y', 0] };
async function dxy(ctx) {
  const tf = ctx.url.searchParams.get('tf') || '1h', d = DXT[tf]; if (!d) return json({ error: 'bad_tf' }, 400);
  const cache = caches.default, key = new Request('https://cache.tckr.internal/dxy/v3/' + tf);
  const hit = await cache.match(key); if (hit) return hit;
  let r = null;
  for (const host of ['query1.finance.yahoo.com', 'query2.finance.yahoo.com']) {
    const yrs = /^(\d+)y$/.exec(d[1]), span = yrs && ['1wk', '1mo'].includes(d[0]) ? `period1=${Math.floor(Date.now() / 1000) - +yrs[1] * 31557600}&period2=${Math.floor(Date.now() / 1000)}` : `range=${d[1]}`;
    try { const x = await fetch(`https://${host}/v8/finance/chart/DX-Y.NYB?interval=${d[0]}&${span}&includePrePost=false`, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36', accept: 'application/json' } }); if (x.ok) { r = await x.json(); break; } } catch (e) {}
  }
  const res0 = r && r.chart && r.chart.result && r.chart.result[0];
  if (!res0 || !res0.timestamp) return json({ error: 'unavailable' }, 424, { 'Cache-Control': 'no-store' });
  const q = res0.indicators.quote[0], ts = res0.timestamp, rows = [];
  for (let i = 0; i < ts.length; i++) { const o = q.open[i], h = q.high[i], l = q.low[i], c = q.close[i]; if ([o, h, l, c].every(v => v != null && isFinite(v))) rows.push([ts[i], +o.toFixed(3), +h.toFixed(3), +l.toFixed(3), +c.toFixed(3)]); }
  let bars = rows;
  if (d[2] && ['3m', '2h', '4h', '6h', '8h', '12h', '3D'].includes(tf)) {
    const m = new Map(); for (const [t, o, h, l, c] of rows) { const k = Math.floor(t / d[2]) * d[2]; const b = m.get(k); if (!b) m.set(k, [k, o, h, l, c]); else { b[2] = Math.max(b[2], h); b[3] = Math.min(b[3], l); b[4] = c; } }
    bars = [...m.values()].sort((a, b) => a[0] - b[0]);
  } else if (['1D', '1W', '1M'].includes(tf)) {
    bars = [];
    for (const r of rows) { const b = [Math.floor(r[0] / 86400) * 86400, r[1], r[2], r[3], r[4]], pv = bars[bars.length - 1];
      const same = pv && (tf === '1D' ? pv[0] === b[0] : tf === '1W' ? b[0] - pv[0] < 7 * 86400 : new Date(pv[0] * 1000).getUTCMonth() === new Date(b[0] * 1000).getUTCMonth() && b[0] - pv[0] < 32 * 86400);
      if (same) { pv[2] = Math.max(pv[2], b[2]); pv[3] = Math.min(pv[3], b[3]); pv[4] = b[4]; } else bars.push(b); }
  }
  const mt = res0.meta || {};
  const out = { bars: bars.slice(-5000), p: +mt.regularMarketPrice || (bars.length ? bars[bars.length - 1][4] : null), prev: +mt.chartPreviousClose || +mt.previousClose || null };
  const ttl = ['1m', '3m', '5m'].includes(tf) ? 30 : 120;
  const res = json(out, 200, { 'Cache-Control': 'public, max-age=' + ttl });
  ctx.wait(cache.put(key, new Response(res.clone().body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=' + ttl } })));
  return res;
}

export async function handle(context) {
  const { request: req, env } = context, url = new URL(req.url);
  const ctx = { req, env, url, kind: hostKind(url.host), wait: p => context.waitUntil(Promise.resolve(p).catch(e => console.log('bg error', e && e.message))) };
  const path = url.pathname.replace(/^\/api/, '').replace(/\/+$/, '') || '/', m = req.method;
  try {
    if (path === '/fng' && m === 'GET') return await fearGreed(ctx);
    if (path === '/hashrate' && m === 'GET') return await hashRate(ctx);
    if (path === '/dxy' && m === 'GET') return await dxy(ctx);
    if (path === '/xt' && m === 'GET') return await xRoute(ctx, 't');
    if (path === '/xk' && m === 'GET') return await xRoute(ctx, 'k');
    { const mm = path.match(/^\/dexbook\/([A-Za-z0-9]{1,15})$/); if (mm && m === 'GET') return await dexBook(ctx, mm[1]); }
    if (path === '/liqstats' && m === 'GET') return await liqStats(ctx);
    { const cm = path.match(/^\/deepbook\/([A-Z0-9]{2,12})$/); if (cm && m === 'GET') return await deepBook(ctx, cm[1]); }
    { const lm = path.match(/^\/logo\/([A-Za-z0-9]{1,15})$/); if (lm && m === 'GET') return await coinLogo(ctx, lm[1].toUpperCase()); }
    if (!env.DB) fail(503, 'db_not_configured');
    // CSRF: state-changing requests must come from our own pages
    if (m !== 'GET' && m !== 'HEAD') {
      const origin = req.headers.get('Origin');
      if (origin && origin !== url.origin) fail(403, 'bad_origin');
      if (req.headers.get('X-TCKR') !== '1') fail(403, 'missing_header');
    }
    if (path === '/me' && m === 'GET') { const u = await currentUser(ctx); return json({ user: publicUser(u, env), env: ctx.kind.dev ? 'dev' : 'prod', google: !!env.GOOGLE_CLIENT_ID }); }
    if (path === '/auth/email' && m === 'POST') return await authEmail(ctx);
    if (path === '/auth/verify' && m === 'POST') return await authVerify(ctx);
    if (path === '/auth/google' && m === 'GET') return await googleStart(ctx);
    if (path === '/auth/google/callback' && m === 'GET') return await googleCallback(ctx);
    if (path === '/auth/logout' && m === 'POST') return await logout(ctx);
    if (path === '/state' && m === 'GET') return await getState(ctx);
    if (path === '/state' && m === 'PUT') return await putState(ctx);
    if (path === '/account' && m === 'PATCH') return await patchAccount(ctx);
    if (path === '/account' && m === 'DELETE') return await deleteAccount(ctx);
    if (path === '/account/export' && m === 'GET') return await exportAccount(ctx);
    if (path === '/account/sessions' && m === 'GET') return await listSessions(ctx);
    if (path === '/account/sessions' && m === 'DELETE') return await deleteSessions(ctx, 'others');
    const sm = path.match(/^\/account\/sessions\/([\w-]{12})$/); if (sm && m === 'DELETE') return await deleteSessions(ctx, sm[1]);
    if (path === '/t' && m === 'POST') return await track(ctx);
    if (path.startsWith('/admin/')) return await adminRoutes(ctx, path.slice(6), m);
    fail(404, 'not_found');
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.code }, e.status);
    console.log('api error', path, e && e.stack);
    return json({ error: 'server_error' }, 500);
  }
}
