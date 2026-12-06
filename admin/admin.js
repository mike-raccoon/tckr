/* TCKR Admin — користувачі (CRUD), аналітика, журнал дій. */
(function () {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtD = ms => ms ? new Date(ms).toLocaleString('uk-UA', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
  const ago = ms => { if (!ms) return '—'; const s = (Date.now() - ms) / 1000; if (s < 60) return 'щойно'; if (s < 3600) return Math.floor(s / 60) + ' хв тому'; if (s < 86400) return Math.floor(s / 3600) + ' год тому'; if (s < 86400 * 30) return Math.floor(s / 86400) + ' дн тому'; return fmtD(ms).slice(0, 10); };
  const dur = ms => { if (!ms) return '0с'; const s = Math.round(ms / 1000); if (s < 60) return s + 'с'; const m = Math.floor(s / 60); if (m < 60) return m + 'хв ' + (s % 60) + 'с'; return Math.floor(m / 60) + 'год ' + (m % 60) + 'хв'; };
  const pct = x => x == null ? '—' : (x * 100).toFixed(x < .1 ? 1 : 0) + '%';
  const n = x => x == null ? '—' : Number(x).toLocaleString('uk-UA');
  const kb = b => b ? (b / 1024).toFixed(1) + ' КБ' : '—';
  function toast(m) { const d = document.createElement('div'); d.textContent = m; $('#toast').append(d); setTimeout(() => d.remove(), 4000); }
  async function api(path, opt = {}) {
    const o = { method: opt.method || 'GET', credentials: 'same-origin', headers: { 'X-TCKR': '1' } };
    if (opt.body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(opt.body); }
    const r = await fetch('/api' + path, o); let d = null; try { d = await r.json(); } catch (e) {}
    if (!r.ok) { const e = new Error((d && d.error) || 'http_' + r.status); e.status = r.status; throw e; }
    return d;
  }
  const ERR = { exists: 'Такий email уже існує', super_only: 'Лише суперкористувач може змінювати ролі', super_locked: 'Суперкористувача не можна змінити чи видалити', self: 'Не можна застосувати до себе', bad_email: 'Некоректний email', forbidden: 'Немає доступу' };
  const errMsg = e => ERR[e.message] || ('Помилка: ' + e.message);
  const avatar = u => u.avatar ? `<span class="av"><img src="${esc(u.avatar)}" alt="" referrerpolicy="no-referrer"></span>` : `<span class="av">${esc(((u.name || u.email || '?').trim()[0] || '?').toUpperCase())}</span>`;

  /* ---------- вхід ---------- */
  let ME = null;
  async function boot() {
    let r; try { r = await api('/me'); } catch (e) { r = { user: null }; }
    const env = r.env;
    $('#envTag').textContent = env === 'dev' ? 'DEV' : 'PROD'; $('#envTag').className = env === 'dev' ? '' : 'prod';
    document.title = (env === 'dev' ? '[DEV] ' : '') + 'TCKR Admin';
    if (!r.user) { showLogin(); return; }
    if (r.user.role !== 'admin') { showLogin('Обліковий запис ' + r.user.email + ' не має доступу до адмінки.', true); return; }
    ME = r.user; $('#meEmail').textContent = ME.email + (ME.super ? ' · super' : '');
    $('#login').hidden = true; $('#app').hidden = false; route();
  }
  function showLogin(msg, signedIn) {
    $('#app').hidden = true; $('#login').hidden = false;
    if (msg) $('#lgMsg').textContent = msg;
    if (signedIn) { $('#lgForm').hidden = true; $('#lgGoogle').textContent = 'Вийти й увійти іншим акаунтом'; $('#lgGoogle').onclick = async e => { e.preventDefault(); await api('/auth/logout', { method: 'POST' }); location.reload(); }; }
    $('#lgGoogle').href = '/api/auth/google?next=' + encodeURIComponent(location.pathname);
  }
  $('#lgForm').onsubmit = async e => {
    e.preventDefault();
    try { const r = await api('/auth/email', { method: 'POST', body: { email: $('#lgEmail').value, lang: 'uk', next: location.pathname } });
      $('#lgOut').innerHTML = 'Посилання надіслано. Перевір пошту.' + (r.dev_link ? ` <a href="${esc(r.dev_link)}">[dev: увійти]</a>` : '');
    } catch (err) { $('#lgOut').textContent = err.message === 'too_many_requests' ? 'Забагато запитів, спробуй пізніше.' : 'Не вдалося надіслати: ' + err.message; }
  };
  $('#logout').onclick = async () => { await api('/auth/logout', { method: 'POST' }); location.reload(); };

  /* ---------- маршрутизація ---------- */
  function route() {
    const v = (location.hash.slice(1) || 'users').split('/')[0];
    $$('section[data-view]').forEach(s => s.hidden = s.dataset.view !== v);
    $$('#nav nav a').forEach(a => a.classList.toggle('on', a.dataset.v === v));
    if (v === 'users') loadUsers(); else if (v === 'analytics') loadStats(); else if (v === 'audit') loadAudit();
    const id = location.hash.split('/')[1]; if (v === 'users' && id) openUser(id); else closeDrawer();
  }
  addEventListener('hashchange', route);

  /* ---------- список користувачів ---------- */
  const U = { sort: 'created_at', dir: 'desc', offset: 0, limit: 50, total: 0 };
  let qT = 0;
  async function loadUsers() {
    const p = new URLSearchParams({ sort: U.sort, dir: U.dir, limit: U.limit, offset: U.offset });
    if ($('#uQ').value.trim()) p.set('q', $('#uQ').value.trim());
    ['status', 'method', 'role'].forEach(k => { const v = $('#u' + k[0].toUpperCase() + k.slice(1)).value; if (v) p.set(k, v); });
    const tb = $('#uTbl tbody');
    try {
      const r = await api('/admin/users?' + p); U.total = r.total;
      $('#uTotal').textContent = n(r.total);
      tb.innerHTML = r.rows.length ? r.rows.map(u => `<tr data-id="${esc(u.id)}" class="${location.hash.endsWith('/' + u.id) ? 'on' : ''}">
        <td><div class="u">${avatar(u)}<div><b>${esc(u.email)}</b><small>${esc(u.name || '')}</small></div></div></td>
        <td title="${esc(fmtD(u.created_at))}">${esc(fmtD(u.created_at))}</td>
        <td title="${esc(fmtD(u.last_seen_at))}">${esc(ago(u.last_seen_at))}</td>
        <td class="num">${n(u.login_count)}</td>
        <td>${esc(u.signup_method || '—')}${u.google && u.signup_method !== 'google' ? ' +G' : ''}</td>
        <td>${esc(u.country || '—')}</td>
        <td><span class="pill ${u.role === 'admin' ? 'admin' : ''}">${esc(u.role)}</span></td>
        <td><span class="pill ${esc(u.status)}">${u.status === 'active' ? 'активний' : 'заблокований'}</span></td>
        <td class="num">${kb(u.state_bytes)}</td></tr>`).join('') : `<tr><td colspan="9" class="mute">Нікого не знайдено</td></tr>`;
      const page = Math.floor(U.offset / U.limit) + 1, pages = Math.max(1, Math.ceil(U.total / U.limit));
      $('#uPage').textContent = `${page} / ${pages}`; $('#uPrev').disabled = page <= 1; $('#uNext').disabled = page >= pages;
      $$('#uTbl th[data-s]').forEach(th => { th.classList.toggle('sorted', th.dataset.s === U.sort); th.classList.toggle('asc', th.dataset.s === U.sort && U.dir === 'asc'); });
    } catch (e) { if (e.status === 401 || e.status === 403) return boot(); tb.innerHTML = `<tr><td colspan="9">${esc(errMsg(e))}</td></tr>`; }
  }
  $('#uTbl thead').onclick = e => { const th = e.target.closest('th[data-s]'); if (!th) return; const s = th.dataset.s; U.dir = U.sort === s && U.dir === 'desc' ? 'asc' : 'desc'; U.sort = s; U.offset = 0; loadUsers(); };
  $('#uTbl tbody').onclick = e => { const tr = e.target.closest('tr[data-id]'); if (tr) location.hash = 'users/' + tr.dataset.id; };
  $('#uQ').oninput = () => { clearTimeout(qT); qT = setTimeout(() => { U.offset = 0; loadUsers(); }, 250); };
  ['#uStatus', '#uMethod', '#uRole'].forEach(s => $(s).onchange = () => { U.offset = 0; loadUsers(); });
  $('#uPrev').onclick = () => { U.offset = Math.max(0, U.offset - U.limit); loadUsers(); };
  $('#uNext').onclick = () => { U.offset += U.limit; loadUsers(); };
  $('#uAdd').onclick = () => { $('#addForm').reset(); $('#addDlg').showModal(); };
  $('#addDlg').addEventListener('click', e => { if (e.target.closest('[data-close]')) $('#addDlg').close(); });
  $('#addForm').onsubmit = async e => {
    e.preventDefault(); const f = new FormData(e.target);
    try { const r = await api('/admin/users', { method: 'POST', body: Object.fromEntries(f) }); $('#addDlg').close(); toast('Користувача створено'); loadUsers(); location.hash = 'users/' + r.id; }
    catch (err) { toast(errMsg(err)); }
  };

  /* ---------- картка користувача ---------- */
  let CUR = null, TAB = 'profile';
  function closeDrawer() { $('#drawer').hidden = true; CUR = null; $$('#uTbl tr.on').forEach(x => x.classList.remove('on')); }
  async function openUser(id) {
    const d = $('#drawer'); d.hidden = false; d.innerHTML = '<div class="tb mute">Завантаження…</div>';
    $$('#uTbl tbody tr').forEach(x => x.classList.toggle('on', x.dataset.id === id));
    try { CUR = await api('/admin/users/' + id); } catch (e) { d.innerHTML = `<div class="tb">${esc(errMsg(e))}</div>`; return; }
    renderUser();
  }
  function renderUser() {
    const { user: u, state: st, sessions, activity: a, events, top_events: top } = CUR, d = $('#drawer');
    const tabs = [['profile', 'Профіль'], ['activity', 'Активність'], ['terminal', 'Термінал'], ['sessions', `Сесії (${sessions.length})`]];
    d.innerHTML = `<div class="dh">${avatar(u)}<div><h2>${esc(u.email)}</h2><span class="mute small">${esc(u.id)}</span></div><button class="x" aria-label="Закрити">✕</button></div>
      <div class="tabs">${tabs.map(([k, l]) => `<button data-tab="${k}" class="${TAB === k ? 'on' : ''}">${l}</button>`).join('')}</div><div class="tb" id="tb"></div>`;
    d.querySelector('.x').onclick = () => { location.hash = 'users'; };
    d.querySelector('.tabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) { TAB = b.dataset.tab; renderUser(); } };
    const tb = d.querySelector('#tb');
    if (TAB === 'profile') {
      tb.innerHTML = `<dl class="kv"><dt>Реєстрація</dt><dd>${esc(fmtD(u.created_at))} · ${esc(u.signup_method || '—')}</dd>
        <dt>Останній вхід</dt><dd>${esc(fmtD(u.last_login_at))}</dd><dt>Остання активність</dt><dd>${esc(fmtD(u.last_seen_at))}</dd>
        <dt>Входів</dt><dd>${n(u.login_count)}</dd><dt>Google</dt><dd>${u.google_sub ? 'привʼязано' : '—'}</dd>
        <dt>Країна / мова</dt><dd>${esc(u.country || '—')} / ${esc(u.lang || '—')}</dd><dt>Згода з умовами</dt><dd>${esc(fmtD(u.terms_at))}</dd></dl>
        <form id="uf">
          <label>Email<input name="email" type="email" value="${esc(u.email)}" ${CUR.super ? 'disabled' : ''}></label>
          <label>Ім’я<input name="name" value="${esc(u.name || '')}"></label>
          <div class="row"><label style="flex:1">Роль<select name="role" ${ME.super && !CUR.super ? '' : 'disabled'}><option ${u.role === 'user' ? 'selected' : ''}>user</option><option ${u.role === 'admin' ? 'selected' : ''}>admin</option></select></label>
          <label style="flex:1">Статус<select name="status" ${u.id === ME.id ? 'disabled' : ''}><option value="active" ${u.status === 'active' ? 'selected' : ''}>активний</option><option value="blocked" ${u.status === 'blocked' ? 'selected' : ''}>заблокований</option></select></label></div>
          <label class="chk"><input type="checkbox" name="analytics" ${u.analytics_opt ? 'checked' : ''}> Аналітика продукту дозволена</label>
          <label class="chk"><input type="checkbox" name="marketing" ${u.marketing_opt ? 'checked' : ''}> Згода на листи про продукт</label>
          <label>Нотатка адміна<textarea name="note" rows="3">${esc(u.note || '')}</textarea></label>
          <div class="row"><button type="submit" class="pri">Зберегти</button><button type="button" id="uExport">Експорт JSON</button><button type="button" id="uRevoke">Завершити всі сесії</button></div>
        </form>
        <div class="danger"><p class="mute small">Видалення назавжди стирає акаунт, стан термінала, сесії, візити й події користувача (GDPR «право на забуття»).</p>
          <button type="button" class="warn" id="uDel" ${CUR.super || u.id === ME.id ? 'disabled' : ''}>Видалити користувача</button></div>`;
      tb.querySelector('#uf').onsubmit = async e => {
        e.preventDefault(); const f = e.target, body = { name: f.name.value, note: f.note.value, analytics: f.analytics.checked, marketing: f.marketing.checked };
        if (!f.email.disabled && f.email.value !== u.email) body.email = f.email.value;
        if (!f.role.disabled && f.role.value !== u.role) body.role = f.role.value;
        if (!f.status.disabled && f.status.value !== u.status) body.status = f.status.value;
        try { await api('/admin/users/' + u.id, { method: 'PATCH', body }); toast('Збережено'); CUR = await api('/admin/users/' + u.id); renderUser(); loadUsers(); } catch (err) { toast(errMsg(err)); }
      };
      tb.querySelector('#uExport').onclick = () => { location.href = '/api/admin/users/' + u.id + '/export'; };
      tb.querySelector('#uRevoke').onclick = async () => { if (!confirm('Завершити всі сесії користувача? Йому доведеться увійти знову.')) return; await api('/admin/users/' + u.id + '/revoke', { method: 'POST' }); toast('Сесії завершено'); CUR = await api('/admin/users/' + u.id); renderUser(); };
      tb.querySelector('#uDel').onclick = async () => {
        const v = prompt(`Щоб видалити назавжди, введи email користувача:\n${u.email}`); if (v == null) return;
        if (v.trim().toLowerCase() !== u.email.toLowerCase()) { toast('Email не збігається'); return; }
        try { await api('/admin/users/' + u.id, { method: 'DELETE' }); toast('Користувача видалено'); location.hash = 'users'; loadUsers(); } catch (err) { toast(errMsg(err)); }
      };
    } else if (TAB === 'activity') {
      tb.innerHTML = `<dl class="kv"><dt>Візитів</dt><dd>${n(a.visits)}</dd><dt>Активних днів</dt><dd>${n(a.days)}</dd><dt>Загальний час</dt><dd>${dur(a.ms)}</dd>
        <dt>Середня сесія</dt><dd>${a.visits ? dur(a.ms / a.visits) : '—'}</dd><dt>Останній візит</dt><dd>${esc(fmtD(a.last))}</dd></dl>
        <h3 class="small">Найчастіші дії</h3><div class="bars">${bars(top.map(x => ({ v: x.name, n: x.n })))}</div>
        <h3 class="small">Останні події</h3><table class="ev"><tbody>${events.map(e => `<tr><td>${esc(fmtD(e.ts))}</td><td>${esc(e.name)}</td><td><code>${esc(e.props || '')}</code></td></tr>`).join('') || '<tr><td class="mute">Подій ще немає</td></tr>'}</tbody></table>`;
    } else if (TAB === 'terminal') {
      tb.innerHTML = !st ? '<p class="mute">Користувач ще не зберігав налаштувань.</p>' : `<dl class="kv"><dt>Оновлено</dt><dd>${esc(fmtD(st.updated_at))} · ${kb(st.bytes)}</dd>
        <dt>Сітка</dt><dd>${esc(st.layout)} · тема ${esc(st.theme || 'light')}</dd><dt>Графіки</dt><dd>${esc((st.charts || []).join(', '))}</dd>
        <dt>Малюнки</dt><dd>${n(st.drawings)} на ${n(st.drawn_symbols)} символах</dd><dt>Алерти</dt><dd>${n(st.alerts)}</dd>
        <dt>Список монет</dt><dd>${esc((st.watchlist || []).join(', ') || '—')}</dd><dt>Індикатори</dt><dd>${esc((st.indicators || []).join(', ') || '—')}</dd></dl>
        <button type="button" id="uReset">Скинути стан термінала</button>`;
      const rb = tb.querySelector('#uReset'); if (rb) rb.onclick = async () => { if (!confirm('Видалити збережений стан термінала (розкладки, малюнки, алерти)?')) return; await api('/admin/users/' + u.id + '/state', { method: 'DELETE' }); toast('Стан скинуто'); CUR = await api('/admin/users/' + u.id); renderUser(); };
    } else {
      tb.innerHTML = sessions.length ? `<table class="ev"><thead><tr><th>Пристрій</th><th>Країна</th><th>Активність</th><th>Створено</th></tr></thead><tbody>${sessions.map(s => `<tr><td>${esc(s.device)}<br><small class="mute">${esc(s.host || '')}</small></td><td>${esc(s.country || '—')}</td><td>${esc(ago(s.seen_at))}</td><td>${esc(fmtD(s.created_at))}</td></tr>`).join('')}</tbody></table>` : '<p class="mute">Активних сесій немає.</p>';
    }
  }

  /* ---------- аналітика ---------- */
  let DAYS = 30;
  $('#aDays').onclick = e => { const b = e.target.closest('[data-d]'); if (!b) return; DAYS = +b.dataset.d; $$('#aDays button').forEach(x => x.classList.toggle('on', x === b)); loadStats(); };
  $('#aRefresh').onclick = () => loadStats();
  function bars(list) { const m = Math.max(1, ...list.map(x => x.n)); return list.length ? list.map(x => `<div class="br"><span title="${esc(x.v)}">${esc(x.v)}</span><i style="width:${Math.max(2, x.n / m * 100)}%"></i><b>${n(x.n)}</b></div>`).join('') : '<p class="mute small">Даних ще немає</p>'; }
  function chart(series, keys, opt = {}) {
    const W = 600, H = 180, P = { l: 36, r: 8, t: 8, b: 22 }, cols = ['var(--ink)', 'var(--blue)', 'var(--up)', 'var(--dn)'];
    const vals = series.flatMap(r => keys.map(k => r[k[0]] || 0)), max = Math.max(1, ...vals) * 1.1, nn = series.length;
    const X = i => P.l + (W - P.l - P.r) * (nn > 1 ? i / (nn - 1) : .5), Y = v => H - P.b - (H - P.t - P.b) * v / max;
    let g = ''; for (let k = 0; k <= 4; k++) { const v = max * k / 4, y = Y(v); g += `<line x1="${P.l}" x2="${W - P.r}" y1="${y}" y2="${y}" stroke="var(--line)"/><text x="${P.l - 4}" y="${y + 3}" text-anchor="end" font-size="10" fill="var(--mute)">${opt.fmt ? opt.fmt(v) : (max < 8 ? v.toFixed(1).replace(/\.0$/, '') : Math.round(v))}</text>`; }
    const step = Math.ceil(nn / 8); series.forEach((r, i) => { if ((i % step === 0 && nn - 1 - i >= step / 2) || i === nn - 1) g += `<text x="${X(i)}" y="${H - 6}" text-anchor="middle" font-size="10" fill="var(--mute)">${esc(r.day.slice(5))}</text>`; });
    keys.forEach(([k, , type], j) => {
      if (type === 'bar') { const bw = Math.max(2, (W - P.l - P.r) / nn * .6); series.forEach((r, i) => { const v = r[k] || 0; if (v) g += `<rect x="${X(i) - bw / 2}" y="${Y(v)}" width="${bw}" height="${H - P.b - Y(v)}" fill="${cols[j]}" opacity=".85"><title>${esc(r.day)}: ${opt.fmt ? opt.fmt(v) : v}</title></rect>`; }); }
      else g += `<polyline fill="none" stroke="${cols[j]}" stroke-width="2" points="${series.map((r, i) => X(i) + ',' + Y(r[k] || 0)).join(' ')}"/>` + series.map((r, i) => `<circle cx="${X(i)}" cy="${Y(r[k] || 0)}" r="2.5" fill="${cols[j]}"><title>${esc(r.day)}: ${opt.fmt ? opt.fmt(r[k] || 0) : r[k] || 0}</title></circle>`).join('');
    });
    return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${g}</svg><div class="lg">${keys.map(([, l], j) => `<span><i style="background:${cols[j]}"></i>${esc(l)}</span>`).join('')}</div></div>`;
  }
  async function loadStats() {
    const b = $('#aBody'); b.innerHTML = '<p class="mute">Рахуємо…</p>';
    let s; try { s = await api('/admin/stats?days=' + DAYS); } catch (e) { if (e.status === 401 || e.status === 403) return boot(); b.innerHTML = esc(errMsg(e)); return; }
    const k = s.kpi, dd = (a, p) => { if (!p) return ''; const x = (a - p) / p; return `<i class="${x >= 0 ? 'up' : 'dn'}">${x >= 0 ? '▲' : '▼'} ${Math.abs(x * 100).toFixed(0)}%</i>`; };
    const card = (l, v, sub = '') => `<div class="card"><small>${l}</small><b>${v}</b>${sub}</div>`;
    const ret = s.retention.map(r => card(`Повернулись через ${r.n} дн`, pct(r.rate), `<i class="mute">${n(r.returned)} з ${n(r.eligible)}</i>`)).join('');
    const coh = s.cohorts.length ? `<table class="coh"><thead><tr><th>Тиждень реєстрації</th><th>Нових</th>${Array.from({ length: 9 }, (_, i) => `<th>Т${i}</th>`).join('')}</tr></thead><tbody>${s.cohorts.map(c => `<tr><td>${esc(c.week)}</td><td>${n(c.size)}</td>${Array.from({ length: 9 }, (_, i) => { const v = c.weeks[i]; return v == null ? '<td></td>' : `<td style="background:rgba(41,98,255,${(.08 + v * .8).toFixed(2)});color:${v > .5 ? '#fff' : 'inherit'}">${pct(v)}</td>`; }).join('')}</tr>`).join('')}</tbody></table>` : '<p class="mute small">Ще немає когорт</p>';
    const f = s.funnel, fm = Math.max(1, f.visitors), fst = (l, v) => `<div class="st"><span>${l}</span><i style="width:${Math.max(1, v / fm * 100)}%"></i><b class="num">${n(v)} · ${pct(v / fm)}</b></div>`;
    b.innerHTML = `
      <div class="cards">
        ${card('Онлайн зараз', n(k.live))}
        ${card('Унікальних сьогодні (DAU)', n(k.dau), dd(k.dau, k.dau_prev) + ` <i class="mute">${n(k.dau_users)} з акаунтом</i>`)}
        ${card('За 7 днів (WAU)', n(k.wau), `<i class="mute">${n(k.wau_users)} з акаунтом</i>`)}
        ${card('За 30 днів (MAU)', n(k.mau), `<i class="mute">${n(k.mau_users)} з акаунтом</i>`)}
        ${card('Залученість DAU/MAU', pct(k.stickiness))}
        ${card('Середня сесія', dur(k.avg_session_ms))}
        ${card('Сесій на людину', k.sessions_per_person ? k.sessions_per_person.toFixed(1) : '—', `<i class="mute">${n(k.sessions)} сесій</i>`)}
        ${card(`Відвідувачів за ${s.days} дн`, n(k.visitors_period), dd(k.visitors_period, k.visitors_prev_period))}
        ${card(`Реєстрацій за ${s.days} дн`, n(k.signups_period))}
        ${card('Усього користувачів', n(k.users), `<i class="mute">${n(k.google)} через Google</i>`)}
        ${card('Активні 7 / 30 дн', `${n(k.active7)} / ${n(k.active30)}`)}
        ${card('Неактивні 14+ дн', n(k.dormant14))}
        ${card('Встановили PWA', pct(k.pwa_share), '<i class="mute">частка сесій</i>')}
        ${card('Заблоковані', n(k.blocked))}
        ${card('Згода на листи', n(k.marketing))}
        ${card('Вимкнули аналітику', n(k.analytics_off))}
      </div>
      <div class="grid2">
        <div class="panel"><h3>Відвідувачі й користувачі</h3>${chart(s.series, [['visitors', 'Унікальні відвідувачі'], ['users', 'З акаунтом']])}</div>
        <div class="panel"><h3>Реєстрації за день</h3>${chart(s.series, [['signups', 'Нові акаунти', 'bar']])}</div>
        <div class="panel"><h3>Середня тривалість сесії</h3>${chart(s.series, [['avg_ms', 'Середня сесія']], { fmt: dur })}</div>
        <div class="panel"><h3>Сесії та відмови</h3>${chart(s.series.map(r => ({ ...r, bounce_pct: Math.round(r.bounce * 100) })), [['sessions', 'Сесії'], ['bounce_pct', 'Відмови < 10 с, %']])}</div>
      </div>
      <h3>Утримання (retention)</h3>
      <div class="cards">${ret}</div>
      <div class="panel" style="margin-bottom:16px"><h3>Когорти за тижнем реєстрації</h3><p class="note">Частка користувачів когорти, що повернулися на тижні Т0…Т8 після реєстрації.</p>${coh}</div>
      <div class="grid2">
        <div class="panel funnel"><h3>Воронка реєстрації (${s.days} дн)</h3>${fst('Відвідувачі', f.visitors)}${fst('Побачили вікно входу', f.prompt)}${fst('Запросили email-посилання', f.email)}${fst('Почали вхід через Google', f.google)}${fst('Зареєструвалися', f.signup)}</div>
        <div class="panel"><h3>Способи реєстрації</h3><div class="bars">${bars(s.signup_methods.map(x => ({ v: x.k || '—', n: x.n })))}</div></div>
        <div class="panel"><h3>Популярні дії</h3><div class="bars">${bars(s.events.map(x => ({ v: x.name, n: x.n })))}</div></div>
        <div class="panel"><h3>Популярні монети</h3><div class="bars">${bars(s.symbols)}</div></div>
        <div class="panel"><h3>Інструменти малювання</h3><div class="bars">${bars(s.tools)}</div></div>
        <div class="panel"><h3>Країни</h3><div class="bars">${bars(s.breakdown.country)}</div></div>
        <div class="panel"><h3>Пристрої</h3><div class="bars">${bars(s.breakdown.device)}</div></div>
        <div class="panel"><h3>ОС</h3><div class="bars">${bars(s.breakdown.os)}</div></div>
        <div class="panel"><h3>Браузери</h3><div class="bars">${bars(s.breakdown.browser)}</div></div>
        <div class="panel"><h3>Мова інтерфейсу</h3><div class="bars">${bars(s.breakdown.lang)}</div></div>
        <div class="panel"><h3>Джерела переходів</h3><div class="bars">${bars(s.breakdown.ref)}</div></div>
      </div>
      <p class="mute small">Оновлено ${esc(fmtD(s.generated_at))}. Гості враховуються лише після згоди на аналітику; користувачі — якщо не вимкнули аналітику в налаштуваннях.</p>`;
  }

  /* ---------- журнал ---------- */
  async function loadAudit() {
    const tb = $('#auTbl tbody');
    try { const r = await api('/admin/audit?limit=300'); tb.innerHTML = r.rows.map(a => `<tr><td>${esc(fmtD(a.ts))}</td><td>${esc(a.actor_email || 'система')}</td><td>${esc(a.action)}</td><td>${a.target_id ? `<a href="#users/${esc(a.target_id)}">${esc(a.target_id)}</a>` : ''}</td><td><code class="small">${esc(a.meta || '')}</code></td></tr>`).join('') || '<tr><td colspan="5" class="mute">Порожньо</td></tr>'; }
    catch (e) { tb.innerHTML = `<tr><td colspan="5">${esc(errMsg(e))}</td></tr>`; }
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#drawer').hidden) location.hash = 'users'; });
  boot();
})();
