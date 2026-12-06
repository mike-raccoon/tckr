// Admin API (role = admin). Super users come from env.ADMIN_EMAILS and are the only ones who can change roles.
import { DAY, now, dayOf, fail, json, newId, cleanEmail, readJson, isSuper, audit } from './lib.js';
import { currentUser, publicUser, exportUser, eraseUser } from './api.js';

const SORTS = { created_at: 'created_at', last_seen_at: 'last_seen_at', last_login_at: 'last_login_at', email: 'email', login_count: 'login_count', name: 'name' };

export async function adminRoutes(ctx, path, m) {
  const me = await currentUser(ctx);
  if (!me) fail(401, 'auth_required');
  if (!isSuper(ctx.env, me.email)) fail(403, 'forbidden'); // admin is restricted to ADMIN_EMAILS only
  if (!ctx.kind.admin && !ctx.kind.dev) fail(403, 'admin_host_only');
  const DB = ctx.env.DB;

  if (path === '/users' && m === 'GET') {
    const q = ctx.url.searchParams, sort = SORTS[q.get('sort')] || 'created_at', dir = q.get('dir') === 'asc' ? 'ASC' : 'DESC';
    const limit = Math.min(200, Math.max(1, +q.get('limit') || 50)), offset = Math.max(0, +q.get('offset') || 0);
    const where = [], vals = [];
    const s = (q.get('q') || '').trim().slice(0, 80);
    if (s) { where.push('(email LIKE ? OR name LIKE ? OR id = ?)'); vals.push(`%${s}%`, `%${s}%`, s); }
    if (['active', 'blocked'].includes(q.get('status'))) { where.push('status = ?'); vals.push(q.get('status')); }
    if (['user', 'admin'].includes(q.get('role'))) { where.push('role = ?'); vals.push(q.get('role')); }
    if (['email', 'google', 'admin'].includes(q.get('method'))) { where.push('signup_method = ?'); vals.push(q.get('method')); }
    const W = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const nulls = sort === 'email' || sort === 'name' ? '' : ` NULLS LAST`;
    const [rows, total] = await Promise.all([
      DB.prepare(`SELECT u.id, u.email, u.name, u.avatar, u.role, u.status, u.signup_method, u.country, u.lang, u.created_at, u.last_login_at, u.last_seen_at, u.login_count,
          (u.google_sub IS NOT NULL) AS google, (SELECT bytes FROM user_state s WHERE s.user_id = u.id) AS state_bytes
        FROM users u ${W} ORDER BY ${sort} ${dir}${nulls}, id DESC LIMIT ? OFFSET ?`).bind(...vals, limit, offset).all(),
      DB.prepare(`SELECT COUNT(*) n FROM users ${W}`).bind(...vals).first(),
    ]);
    return json({ rows: rows.results, total: total.n, limit, offset });
  }
  if (path === '/users' && m === 'POST') {
    const b = await readJson(ctx.req, 4000), email = cleanEmail(b.email); if (!email) fail(400, 'bad_email');
    if (await DB.prepare('SELECT 1 FROM users WHERE email = ?').bind(email).first()) fail(409, 'exists');
    const role = b.role === 'admin' ? 'admin' : 'user';
    if (role === 'admin' && !isSuper(ctx.env, me.email)) fail(403, 'super_only');
    const id = newId();
    await DB.prepare(`INSERT INTO users (id, email, name, role, status, signup_method, created_at, login_count, note) VALUES (?,?,?,?, 'active', 'admin', ?, 0, ?)`)
      .bind(id, email, String(b.name || '').slice(0, 80) || null, role, now(), String(b.note || '').slice(0, 1000) || null).run();
    await audit(ctx.env, me, 'user_create', id, { email, role });
    return json({ ok: true, id });
  }
  const um = path.match(/^\/users\/([\w-]{6,40})(\/(revoke|export|state))?$/);
  if (um) {
    const id = um[1], sub = um[3];
    const u = await DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first(); if (!u) fail(404, 'not_found');
    if (!sub && m === 'GET') {
      const [st, ses, vis, ev, evTop] = await Promise.all([
        DB.prepare('SELECT data, updated_at, bytes FROM user_state WHERE user_id = ?').bind(id).first(),
        DB.prepare('SELECT substr(id,1,12) id, created_at, seen_at, expires_at, device, country, host FROM sessions WHERE user_id = ? ORDER BY seen_at DESC').bind(id).all(),
        DB.prepare(`SELECT COUNT(*) visits, COUNT(DISTINCT day) days, COALESCE(SUM(MIN(last_at - started_at, 4*3600000)),0) ms, MAX(last_at) last FROM visits WHERE user_id = ?`).bind(id).first(),
        DB.prepare('SELECT ts, name, props FROM events WHERE user_id = ? ORDER BY ts DESC LIMIT 50').bind(id).all(),
        DB.prepare('SELECT name, COUNT(*) n FROM events WHERE user_id = ? GROUP BY name ORDER BY n DESC LIMIT 12').bind(id).all(),
      ]);
      let summary = null;
      if (st) {
        try {
          const d = JSON.parse(st.data), draws = Object.values(d.draw || {}).reduce((a, x) => a + (Array.isArray(x) ? x.length : 0), 0);
          summary = { updated_at: st.updated_at, bytes: st.bytes, layout: d.layout, theme: d.theme, drawings: draws, drawn_symbols: Object.keys(d.draw || {}).filter(k => (d.draw[k] || []).length).length,
            alerts: (d.alerts || []).length, watchlist: (d.watch || []).map(w => w.sym + (w.mkt === 'futures' ? '.P' : '')), charts: (d.cells || []).slice(0, d.layout || 1).map(c => `${c.sym} ${c.tf}`),
            indicators: Object.entries(d.ind || {}).filter(([, v]) => v && v.on).map(([k]) => k) };
        } catch { summary = { bytes: st.bytes, updated_at: st.updated_at, error: 'parse' }; }
      }
      return json({ user: u, super: isSuper(ctx.env, u.email), state: summary, sessions: ses.results, activity: vis, events: ev.results, top_events: evTop.results });
    }
    if (!sub && m === 'PATCH') {
      const b = await readJson(ctx.req, 4000), set = [], vals = [];
      if (b.name !== undefined) { set.push('name = ?'); vals.push(String(b.name || '').slice(0, 80) || null); }
      if (b.note !== undefined) { set.push('note = ?'); vals.push(String(b.note || '').slice(0, 1000) || null); }
      if (b.email !== undefined) { const e = cleanEmail(b.email); if (!e) fail(400, 'bad_email'); set.push('email = ?'); vals.push(e); }
      if (b.status !== undefined) { if (!['active', 'blocked'].includes(b.status)) fail(400, 'bad_status'); if (id === me.id) fail(400, 'self'); set.push('status = ?'); vals.push(b.status); }
      if (b.role !== undefined) { if (!['user', 'admin'].includes(b.role)) fail(400, 'bad_role'); if (!isSuper(ctx.env, me.email)) fail(403, 'super_only'); if (isSuper(ctx.env, u.email) && b.role !== 'admin') fail(400, 'super_locked'); set.push('role = ?'); vals.push(b.role); }
      if (b.analytics !== undefined) { set.push('analytics_opt = ?'); vals.push(b.analytics ? 1 : 0); }
      if (b.marketing !== undefined) { set.push('marketing_opt = ?'); vals.push(b.marketing ? 1 : 0); }
      if (!set.length) fail(400, 'nothing_to_update');
      try { await DB.prepare(`UPDATE users SET ${set.join(', ')} WHERE id = ?`).bind(...vals, id).run(); }
      catch (e) { if (String(e.message).includes('UNIQUE')) fail(409, 'exists'); throw e; }
      if (b.status === 'blocked') await DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id).run();
      await audit(ctx.env, me, 'user_update', id, b);
      return json({ ok: true, user: await DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first() });
    }
    if (!sub && m === 'DELETE') {
      if (id === me.id) fail(400, 'self'); if (isSuper(ctx.env, u.email)) fail(400, 'super_locked');
      await eraseUser(ctx.env, id); await audit(ctx.env, me, 'user_delete', id, { method: u.signup_method });
      return json({ ok: true });
    }
    if (sub === 'revoke' && m === 'POST') { await DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id).run(); await audit(ctx.env, me, 'sessions_revoke', id); return json({ ok: true }); }
    if (sub === 'export' && m === 'GET') {
      await audit(ctx.env, me, 'user_export', id);
      return new Response(JSON.stringify(await exportUser(ctx.env, id), null, 2), { headers: { 'Content-Type': 'application/json', 'Content-Disposition': `attachment; filename="tckr-user-${id}.json"`, 'Cache-Control': 'no-store' } });
    }
    if (sub === 'state' && m === 'DELETE') { await DB.prepare('DELETE FROM user_state WHERE user_id = ?').bind(id).run(); await audit(ctx.env, me, 'state_reset', id); return json({ ok: true }); }
  }
  if (path === '/stats' && m === 'GET') return json(await stats(ctx.env, Math.min(180, Math.max(7, +ctx.url.searchParams.get('days') || 30))));
  if (path === '/audit' && m === 'GET') {
    const r = await DB.prepare('SELECT * FROM audit ORDER BY ts DESC LIMIT ?').bind(Math.min(500, +ctx.url.searchParams.get('limit') || 200)).all();
    return json({ rows: r.results });
  }
  if (path === '/me' && m === 'GET') return json({ user: publicUser(me, ctx.env) });
  fail(404, 'not_found');
}

/* ---------- analytics ---------- */
async function stats(env, days) {
  const DB = env.DB, t = now(), today = dayOf(t), from = dayOf(t - (days - 1) * DAY), d7 = dayOf(t - 6 * DAY), d30 = dayOf(t - 29 * DAY);
  const who = "COALESCE(user_id, anon_id)";
  const q = (sql, ...v) => DB.prepare(sql).bind(...v);
  const [r1, r2, r3, r4, series, signups, totals, methods, live, dur, breakdown, top, symbols, tools, funnel, lang, prev] = await Promise.all([
    q(`SELECT COUNT(DISTINCT ${who}) n, COUNT(DISTINCT user_id) u FROM visits WHERE day = ?`, today).first(),
    q(`SELECT COUNT(DISTINCT ${who}) n, COUNT(DISTINCT user_id) u FROM visits WHERE day >= ?`, d7).first(),
    q(`SELECT COUNT(DISTINCT ${who}) n, COUNT(DISTINCT user_id) u FROM visits WHERE day >= ?`, d30).first(),
    q(`SELECT COUNT(DISTINCT ${who}) n FROM visits WHERE day = ?`, dayOf(t - DAY)).first(),
    q(`SELECT day, COUNT(DISTINCT ${who}) visitors, COUNT(DISTINCT user_id) users, COUNT(*) sessions,
         AVG(MIN(last_at - started_at, 4*3600000)) avg_ms, SUM(CASE WHEN last_at - started_at < 10000 THEN 1 ELSE 0 END) bounces
       FROM visits WHERE day >= ? GROUP BY day ORDER BY day`, from).all(),
    q(`SELECT strftime('%Y-%m-%d', created_at/1000, 'unixepoch') day, COUNT(*) n FROM users WHERE created_at >= ? GROUP BY day`, t - days * DAY).all(),
    q(`SELECT COUNT(*) users, SUM(status='blocked') blocked, SUM(role='admin') admins, SUM(google_sub IS NOT NULL) google,
         SUM(last_seen_at >= ?) active7, SUM(last_seen_at >= ?) active30, SUM(last_seen_at < ? OR last_seen_at IS NULL) dormant14,
         SUM(marketing_opt) marketing, SUM(analytics_opt = 0) analytics_off FROM users`, t - 7 * DAY, t - 30 * DAY, t - 14 * DAY).first(),
    q(`SELECT signup_method k, COUNT(*) n FROM users GROUP BY signup_method`).all(),
    q(`SELECT COUNT(DISTINCT ${who}) n FROM visits WHERE last_at >= ?`, t - 5 * 60000).first(),
    q(`SELECT AVG(MIN(last_at - started_at, 4*3600000)) avg_ms, COUNT(*) n, COUNT(DISTINCT ${who}) people, SUM(pwa) pwa FROM visits WHERE day >= ?`, from).first(),
    q(`SELECT 'device' k, device v, COUNT(*) n FROM visits WHERE day >= ?1 GROUP BY device
       UNION ALL SELECT 'os', os, COUNT(*) FROM visits WHERE day >= ?1 GROUP BY os
       UNION ALL SELECT 'browser', browser, COUNT(*) FROM visits WHERE day >= ?1 GROUP BY browser
       UNION ALL SELECT 'country', country, COUNT(*) FROM visits WHERE day >= ?1 GROUP BY country
       UNION ALL SELECT 'ref', ref, COUNT(*) FROM visits WHERE day >= ?1 AND ref IS NOT NULL GROUP BY ref`, from).all(),
    q(`SELECT name, COUNT(*) n, COUNT(DISTINCT ${who}) people FROM events WHERE day >= ? GROUP BY name ORDER BY n DESC LIMIT 25`, from).all(),
    q(`SELECT json_extract(props,'$.symbol') v, COUNT(*) n FROM events WHERE day >= ? AND name = 'select_symbol' GROUP BY v ORDER BY n DESC LIMIT 12`, from).all(),
    q(`SELECT json_extract(props,'$.tool_name') v, COUNT(*) n FROM events WHERE day >= ? AND name IN ('use_drawing_tool','draw_object') GROUP BY v ORDER BY n DESC LIMIT 12`, from).all(),
    q(`SELECT name, COUNT(DISTINCT ${who}) n FROM events WHERE day >= ? AND name IN ('auth_prompt','auth_email_sent','auth_google_start','sign_up','login') GROUP BY name`, from).all(),
    q(`SELECT lang v, COUNT(*) n FROM visits WHERE day >= ? GROUP BY lang`, from).all(),
    q(`SELECT COUNT(DISTINCT ${who}) n FROM visits WHERE day >= ? AND day < ?`, dayOf(t - (2 * days - 1) * DAY), from).first(),
  ]);

  // Retention by weekly signup cohort (last 8 weeks) and N-day "returned" rates
  const cohortFrom = t - 8 * 7 * DAY;
  const [cu, act] = await Promise.all([
    q('SELECT id, created_at FROM users WHERE created_at >= ?', t - 120 * DAY).all(),
    q(`SELECT DISTINCT user_id, day FROM visits WHERE user_id IS NOT NULL AND started_at >= ?`, t - 120 * DAY).all(),
  ]);
  const actBy = new Map(); for (const r of act.results) { if (!actBy.has(r.user_id)) actBy.set(r.user_id, []); actBy.get(r.user_id).push(Date.parse(r.day + 'T00:00:00Z')); }
  const dayStart = ms => Date.parse(dayOf(ms) + 'T00:00:00Z');
  const ret = [1, 7, 30].map(N => {
    let elig = 0, back = 0;
    for (const u of cu.results) { const d0 = dayStart(u.created_at); if (t - d0 < (N + 1) * DAY) continue; elig++; if ((actBy.get(u.id) || []).some(d => d >= d0 + N * DAY)) back++; }
    return { n: N, eligible: elig, returned: back, rate: elig ? back / elig : null };
  });
  const weekStart = ms => { const d = new Date(dayStart(ms)); const wd = (d.getUTCDay() + 6) % 7; return d.getTime() - wd * DAY; };
  const cohorts = new Map();
  for (const u of cu.results) {
    if (u.created_at < cohortFrom) continue;
    const w = weekStart(u.created_at); if (!cohorts.has(w)) cohorts.set(w, { week: dayOf(w), size: 0, weeks: [] });
    const c = cohorts.get(w); c.size++;
    for (const d of actBy.get(u.id) || []) { const k = Math.floor((d - w) / (7 * DAY)); if (k >= 0 && k <= 8) (c.weeks[k] = c.weeks[k] || new Set()).add(u.id); }
  }
  const cohortRows = [...cohorts.values()].sort((a, b) => a.week < b.week ? 1 : -1).map(c => {
    const maxK = Math.floor((weekStart(t) - Date.parse(c.week)) / (7 * DAY));
    return { week: c.week, size: c.size, weeks: Array.from({ length: maxK + 1 }, (_, k) => c.size ? ((c.weeks[k] && c.weeks[k].size) || 0) / c.size : 0) };
  });

  const byDay = new Map(series.results.map(r => [r.day, r])), su = new Map(signups.results.map(r => [r.day, r.n])), rows = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = dayOf(t - i * DAY), r = byDay.get(d) || {};
    rows.push({ day: d, visitors: r.visitors || 0, users: r.users || 0, sessions: r.sessions || 0, avg_ms: Math.round(r.avg_ms || 0), bounce: r.sessions ? (r.bounces || 0) / r.sessions : 0, signups: su.get(d) || 0 });
  }
  const group = k => breakdown.results.filter(r => r.k === k).sort((a, b) => b.n - a.n).slice(0, 10).map(r => ({ v: r.v || '—', n: r.n }));
  const fun = Object.fromEntries(funnel.results.map(r => [r.name, r.n]));
  return {
    generated_at: t, days,
    kpi: {
      dau: r1.n, dau_users: r1.u, dau_prev: r4.n, wau: r2.n, wau_users: r2.u, mau: r3.n, mau_users: r3.u,
      stickiness: r3.n ? r1.n / r3.n : null, live: live.n, avg_session_ms: Math.round(dur.avg_ms || 0), sessions: dur.n,
      sessions_per_person: dur.people ? dur.n / dur.people : null, pwa_share: dur.n ? (dur.pwa || 0) / dur.n : 0,
      visitors_period: dur.people || 0, visitors_prev_period: prev.n,
      ...totals, signups_period: rows.reduce((a, r) => a + r.signups, 0),
    },
    signup_methods: methods.results, series: rows, retention: ret, cohorts: cohortRows,
    breakdown: { device: group('device'), os: group('os'), browser: group('browser'), country: group('country'), ref: group('ref'), lang: lang.results.map(r => ({ v: r.v || '—', n: r.n })).sort((a, b) => b.n - a.n) },
    events: top.results, symbols: symbols.results.map(r => ({ v: r.v || '—', n: r.n })), tools: tools.results.map(r => ({ v: r.v || '—', n: r.n })),
    funnel: { visitors: dur.people || 0, prompt: fun.auth_prompt || 0, email: fun.auth_email_sent || 0, google: fun.auth_google_start || 0, signup: fun.sign_up || 0, login: fun.login || 0 },
  };
}
