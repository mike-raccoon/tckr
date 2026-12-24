/* TCKR — акаунт: вхід (email-посилання, Google), меню користувача, налаштування й GDPR,
   синхронізація стану з сервером, блокування дій для гостей, власна аналітика (лише за згодою). */
(function () {
  const TK = window.TCKR = window.TCKR || {};
  const A = TK.app; if (!A) return;
  const $ = s => document.querySelector(s), t = (k, v) => A.t(k, v);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const host = location.hostname, IS_DEV = /^dev\.|\.pages\.dev$|^localhost$|^127\./.test(host);
  const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }, del: k => { try { localStorage.removeItem(k); } catch (e) {} } };
  let USER = null, READY = false, SERVER = true;

  async function api(path, opt = {}) {
    const o = { method: opt.method || 'GET', credentials: 'same-origin', headers: { 'X-TCKR': '1' } };
    if (opt.body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(opt.body); }
    if (opt.keepalive) o.keepalive = true;
    const r = await fetch('/api' + path, o);
    let d = null; try { d = await r.json(); } catch (e) {}
    if (!r.ok) { const e = new Error((d && d.error) || ('http_' + r.status)); e.status = r.status; e.data = d; throw e; }
    return d;
  }

  /* ---------- розмітка ---------- */
  const G = '<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"/><path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.33-1.58-5.04-3.7H.96v2.33A9 9 0 0 0 9 18z"/><path fill="#FBBC05" d="M3.96 10.72A5.4 5.4 0 0 1 3.68 9c0-.6.1-1.18.28-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.05l3-2.33z"/><path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3 2.33C4.67 5.16 6.66 3.58 9 3.58z"/></svg>';
  const hdr = $('#hdR'), wrap = document.createElement('div');
  wrap.id = 'acct'; wrap.innerHTML = `<button type="button" id="acctBtn" class="login" aria-haspopup="menu" aria-expanded="false"></button><div id="acctMenu" role="menu" hidden></div>`;
  hdr.appendChild(wrap);
  if (IS_DEV) { const b = document.createElement('span'); b.className = 'envb'; b.textContent = 'DEV'; b.title = 'dev environment'; const lg = document.querySelector('header .logo'); lg && lg.after(b); }

  document.body.insertAdjacentHTML('beforeend', `
<dialog id="authDlg" class="dlg auth" aria-labelledby="authT">
  <button type="button" class="x" data-close data-i18n-aria="close" aria-label="Close">✕</button>
  <div class="auth-in">
    <img src="/logo.svg" alt="" width="36" height="36">
    <h2 id="authT" data-i18n="auth_title"></h2>
    <p class="sub" id="authSub"></p>
    <button type="button" id="gBtn" class="gbtn">${G}<span data-i18n="auth_google"></span></button>
    <div class="or"><span data-i18n="auth_or"></span></div>
    <form id="mlForm" novalidate>
      <label for="mlEmail" data-i18n="auth_email"></label>
      <input id="mlEmail" type="email" autocomplete="email" inputmode="email" required maxlength="254" placeholder="you@example.com">
      <button type="submit" id="mlBtn" class="pri" data-i18n="auth_send"></button>
    </form>
    <div id="mlSent" hidden>
      <p class="big" data-i18n="auth_check"></p>
      <p id="mlSentTo" class="sub"></p>
      <p class="row"><button type="button" id="mlResend"></button><button type="button" id="mlBack" class="lnk" data-i18n="auth_other"></button></p>
      <p id="mlDev" class="devlink" hidden></p>
    </div>
    <p id="authErr" class="err" role="alert" hidden></p>
    <p class="legal" id="authLegal"></p>
  </div>
</dialog>
<dialog id="acctDlg" class="dlg doc acct" aria-labelledby="acctT">
  <article>
    <button type="button" class="x" data-close data-i18n-aria="close" aria-label="Close">✕</button>
    <h2 id="acctT" data-i18n="acct_settings"></h2>
    <section><h3 data-i18n="acct_profile"></h3>
      <div class="prof"><span id="acAva" class="ava big"></span><div><b id="acEmail"></b><p class="note" id="acSince"></p><p class="note" id="acMethods"></p></div></div>
      <div class="namerow"><label class="fld"><span data-i18n="acct_name"></span><input id="acName" maxlength="80" autocomplete="name"></label><button type="button" id="acSave" class="pri" data-i18n="acct_save"></button><span id="acSaved" class="note" hidden data-i18n="acct_saved"></span></div>
    </section>
    <section><h3 data-i18n="acct_privacy"></h3>
      <label class="chk"><input type="checkbox" id="acAn"><span><b data-i18n="acct_an"></b><br><small data-i18n="acct_an_d"></small></span></label>
      <label class="chk"><input type="checkbox" id="acMk"><span><b data-i18n="acct_mk"></b><br><small data-i18n="acct_mk_d"></small></span></label>
      <div class="row"><button type="button" id="acExport" data-i18n="acct_export"></button><button type="button" data-cookie-settings2 data-i18n="privacy_settings"></button></div>
      <p class="links"><button type="button" class="lnk" data-open-doc="privacy" data-i18n="btn_privacy"></button><button type="button" class="lnk" data-open-doc="terms" data-i18n="terms_t"></button></p>
    </section>
    <section><h3 data-i18n="acct_devices"></h3>
      <div id="acSess" class="sess"></div>
      <div class="row"><button type="button" id="acOthers" data-i18n="acct_signout_others"></button></div>
    </section>
    <section class="danger"><h3 data-i18n="acct_danger"></h3>
      <p class="note" data-i18n="acct_del_d"></p>
      <form id="acDel" class="row"><input id="acDelIn" type="email" autocomplete="off" aria-labelledby="acDelL"><button type="submit" class="warn" id="acDelL" data-i18n="acct_del"></button></form>
    </section>
  </article>
</dialog>`);

  /* ---------- стан входу ---------- */
  function initials(u) { const s = (u.name || u.email || '?').trim(); const p = s.split(/[\s@._-]+/).filter(Boolean); return ((p[0] || '?')[0] + ((p[1] || '')[0] || '')).toUpperCase(); }
  function ava(el, u) { el.textContent = ''; if (u.avatar) { const i = new Image(); i.src = u.avatar; i.alt = ''; i.referrerPolicy = 'no-referrer'; i.onerror = () => { el.textContent = initials(u); }; el.appendChild(i); } else el.textContent = initials(u); }
  function renderBtn() {
    const b = $('#acctBtn');
    if (TK.onAcct) setTimeout(() => TK.onAcct(USER));
    if (READY) setTimeout(pwaGate);
    if (!USER) { b.className = 'login pri'; b.innerHTML = `<span>${esc(t('auth_login'))}</span>`; b.title = t('auth_login'); b.setAttribute('aria-label', t('auth_login')); b.removeAttribute('aria-haspopup'); return; }
    b.className = 'user'; b.setAttribute('aria-haspopup', 'menu'); b.innerHTML = '<span class="ava"></span><svg viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg>';
    ava(b.querySelector('.ava'), USER); b.title = USER.email; b.setAttribute('aria-label', t('acct_menu') + ': ' + USER.email);
  }
  function renderMenu() {
    const m = $('#acctMenu'); if (!USER) { m.hidden = true; return; }
    m.innerHTML = `<div class="who"><span class="ava"></span><div><b>${esc(USER.name || USER.email.split('@')[0])}</b><small>${esc(USER.email)}</small></div></div>
      <button type="button" role="menuitem" data-m="settings">${esc(t('acct_settings'))}</button>
      ${USER.super ? `<button type="button" role="menuitem" data-m="admin">${esc(t('acct_admin'))}</button><button type="button" role="menuitem" data-m="bubbles">🫧 ${esc(t('bub_title'))}</button>` : ''}<button type="button" role="menuitem" data-m="guide">${esc(t('acct_guide'))}</button><button type="button" role="menuitem" data-m="app">${esc(t('pwa_app'))}</button>
      <button type="button" role="menuitem" data-m="logout">${esc(t('acct_logout'))}</button>`;
    ava(m.querySelector('.ava'), USER);
  }
  function openMenu(on) { const m = $('#acctMenu'); renderMenu(); m.hidden = !on; $('#acctBtn').setAttribute('aria-expanded', on); if (on) { const f = m.querySelector('button'); f && f.focus(); } }
  $('#acctBtn').onclick = e => { e.stopPropagation(); if (!USER) openAuth('button'); else openMenu($('#acctMenu').hidden); };
  $('#acctMenu').onclick = e => {
    const b = e.target.closest('[data-m]'); if (!b) return; openMenu(false);
    const k = b.dataset.m;
    if (k === 'settings') openSettings();
    else if (k === 'logout') logout();
    else if (k === 'install') TK.pwa.install();
    else if (k === 'app') openAppDlg();
    else if (k === 'guide') window.open('/guide?lang=' + (document.documentElement.lang === 'uk' ? 'uk' : 'en'), '_blank', 'noopener');
    else if (k === 'bubbles' && USER && USER.super) TK.bubbles && TK.bubbles.open();
    else if (k === 'admin') location.href = IS_DEV ? '/admin/' : 'https://admin.' + host.replace(/^www\./, '') + '/';
  };
  document.addEventListener('pointerdown', e => { if (!$('#acctMenu').hidden && !e.target.closest('#acct')) openMenu(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#acctMenu').hidden) { openMenu(false); $('#acctBtn').focus(); } });

  /* ---------- вікно входу ---------- */
  let AUTH_REASON = null;
  function legal() {
    $('#authLegal').innerHTML = esc(t('auth_legal')).replace('{terms}', `<a href="#" data-open-doc="terms">${esc(t('terms_in'))}</a>`).replace('{privacy}', `<a href="#" data-open-doc="privacy">${esc(t('privacy_in'))}</a>`);
  }
  function authErr(code) { const e = $('#authErr'); if (!code) { e.hidden = true; return; } e.hidden = false; e.textContent = t('auth_err_' + code) !== 'auth_err_' + code ? t('auth_err_' + code) : t('auth_err_generic'); }
  function openAuth(reason, err) {
    AUTH_REASON = reason || 'action';
    $('#authSub').textContent = t(reason === 'button' ? 'auth_sub' : 'auth_sub_action');
    $('#mlForm').hidden = false; $('#mlSent').hidden = true; authErr(err || null); legal();
    $('#gBtn').hidden = SERVER === false;
    const d = $('#authDlg'); if (!d.open) A.dlgOpen(d);
    setTimeout(() => { if (!err) $('#mlEmail').focus(); }, 30);
    AN.ev('auth_prompt', { reason: AUTH_REASON });
  }
  /* ---------- застосунок (PWA) — лише для адміністратора ---------- */
  function openAppDlg() {
    let d = $('#appDlg');
    if (!d) { d = document.createElement('dialog'); d.id = 'appDlg'; d.className = 'dlg'; d.setAttribute('aria-labelledby', 'appDlgT'); document.body.appendChild(d); }
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const can = TK.pwa && TK.pwa.canInstall(), inst = TK.pwa && TK.pwa.standalone();
    d.innerHTML = `<button type="button" class="x" data-x aria-label="${esc(t('close'))}">✕</button>
      <div class="appb"><h2 id="appDlgT">${esc(t('pwa_app'))}</h2>${inst ? `<p>${esc(t('pwa_already'))}</p>` : `
        <p>${esc(t('pwa_intro'))}</p>
        ${can ? `<button type="button" class="pri" data-inst>${esc(t('pwa_install_btn'))}</button>` : ''}
        <h3>iPhone / iPad</h3>
        <ol class="steps">
          <li>${esc(t('pwa_s1'))}</li>
          <li>${esc(t('pwa_s2'))} <span class="shr" aria-hidden="true"><svg viewBox="0 0 20 20"><path d="M10 13V2M6 6l4-4 4 4"/><path d="M5 9H3v9h14V9h-2"/></svg></span></li>
          <li>${esc(t('pwa_s3'))}</li>
          <li>${esc(t('pwa_s4'))}</li>
        </ol>
        <h3>Android</h3>
        <ol class="steps"><li>${esc(t('pwa_a1'))}</li><li>${esc(t('pwa_a2'))}</li></ol>
        <h3>${esc(t('pwa_desk_h'))}</h3>
        <ol class="steps"><li>${esc(t('pwa_d1'))}</li></ol>
        <p class="note">${esc(t('pwa_note'))}</p>`}</div>`;
    d.querySelector('[data-x]').onclick = () => d.close();
    const ib = d.querySelector('[data-inst]'); if (ib) ib.onclick = async () => { await TK.pwa.install(); d.close(); };
    A.dlgOpen(d); A.track('pwa_help_open', { ios: ios ? 1 : 0 });
  }
  /* у встановленому застосунку пускаємо лише адміністратора */
  function pwaGate() {
    const on = false; // застосунок доступний усім
    let g = $('#pwaGate');
    if (!on) { if (g) g.remove(); return; }
    if (!g) { g = document.createElement('div'); g.id = 'pwaGate'; g.setAttribute('role', 'dialog'); g.setAttribute('aria-modal', 'true'); document.body.appendChild(g); }
    g.innerHTML = `<div class="pg"><svg class="pgl" viewBox="0 0 631 631" aria-hidden="true">${($('header .logo svg') || { innerHTML: '' }).innerHTML}</svg><b>TCKR</b>
      <p>${esc(t(USER ? 'pwa_only_admin_user' : 'pwa_only_admin'))}</p>
      ${USER ? `<button type="button" class="pri" data-out>${esc(t('acct_logout'))}</button>` : `<button type="button" class="pri" data-in>${esc(t('auth_login'))}</button>`}</div>`;
    const bi = g.querySelector('[data-in]'); if (bi) bi.onclick = () => openAuth('button');
    const bo = g.querySelector('[data-out]'); if (bo) bo.onclick = () => logout();
  }
  TK.acct = { get user() { return USER; }, openAuth, app: openAppDlg, openSettings: () => openSettings(), logout: () => logout(), ava, admin: () => { location.href = IS_DEV ? '/admin/' : 'https://admin.' + host.replace(/^www\./, '') + '/'; } };
  TK.requireLogin = reason => { if (USER) return true; openAuth(reason); return false; };
  $('#gBtn').onclick = () => {
    AN.ev('auth_google_start', {}); AN.flush(true);
    location.href = '/api/auth/google?next=' + encodeURIComponent(location.pathname) + '&lang=' + A.LANG;
  };
  let lastMail = '', resendT = 0;
  async function sendLink(email) {
    const btn = $('#mlBtn'); btn.disabled = true; authErr(null);
    try {
      const r = await api('/auth/email', { method: 'POST', body: { email, lang: A.LANG, next: location.pathname } });
      lastMail = email; $('#mlForm').hidden = true; $('#mlSent').hidden = false; $('#mlSentTo').textContent = t('auth_sent_to', { email });
      const dv = $('#mlDev'); dv.hidden = !r.dev_link; if (r.dev_link) dv.innerHTML = `DEV: <a href="${esc(r.dev_link)}">${esc(t('auth_dev_link'))}</a>`;
      AN.ev('auth_email_sent', {}); cooldown(45);
    } catch (e) { authErr(e.message === 'too_many_requests' ? 'rate' : e.message === 'bad_email' ? 'email' : e.message === 'account_blocked' ? 'blocked' : e.message === 'mail_not_configured' ? 'mail_cfg' : 'generic'); }
    finally { btn.disabled = false; }
  }
  function cooldown(s) {
    const b = $('#mlResend'); clearInterval(resendT);
    const tick = () => { b.disabled = s > 0; b.textContent = s > 0 ? t('auth_resend_in', { s }) : t('auth_resend'); if (s-- <= 0) clearInterval(resendT); };
    tick(); resendT = setInterval(tick, 1000);
  }
  $('#mlForm').onsubmit = e => { e.preventDefault(); const v = $('#mlEmail').value.trim(); if (!/^\S+@\S+\.\S+$/.test(v)) { authErr('email'); $('#mlEmail').focus(); return; } sendLink(v); };
  $('#mlResend').onclick = () => lastMail && sendLink(lastMail);
  $('#mlBack').onclick = () => { $('#mlForm').hidden = false; $('#mlSent').hidden = true; $('#mlEmail').select(); };
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-open-doc]'); if (!a) return; e.preventDefault();
    const d = $('#' + a.dataset.openDoc); if (!d) return;
    d.querySelectorAll('article[lang]').forEach(x => x.hidden = x.lang !== A.LANG);
    A.dlgOpen(d);
  });
  document.addEventListener('click', e => { const b = e.target.closest('[data-cookie-settings2]'); if (!b) return; $('#acctDlg').close(); A.showCookie(true); });
  document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target.closest('[data-close]')) d.close(); }));

  /* ---------- блокування дій для гостей ---------- */
  // Гість бачить і рухає графік; будь-яка дія (символ, ТФ, інструменти, панель, алерти, гарячі клавіші) просить увійти.
  const GATED = '#mSym, #mTf, #mTfMenu, .cell .addH, #chSlot, #tools, #sideTabs, #side .pane, #alertsPop, #dtb, #dtbPop, #tgMenu, .cell .cap, .cell .rt';
  const FREE = '#acct, #mbar [data-mk], #mAcctSheet, #mBg, #authDlg, .side-ft, #cookie, dialog.doc, #langSw, #themeBtn, #sideBtn, .scl';
  function gate(e) {
    if (USER || !READY || !SERVER) return;
    const el = e.target.closest && e.target.closest(GATED);
    if (!el || e.target.closest(FREE)) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    if (e.type === 'click') openAuth('action');
  }
  ['pointerdown', 'mousedown', 'click', 'dblclick', 'contextmenu'].forEach(ev => document.addEventListener(ev, gate, true));
  document.addEventListener('keydown', e => {
    if (USER || !READY || !SERVER) return;
    if (e.target.closest && e.target.closest('input, textarea, select, dialog')) return;
    const k = e.key;
    if (e.altKey || ((e.ctrlKey || e.metaKey) && /^[zZyY]$/.test(k)) || k === 'Delete' || k === 'Backspace' || (!e.ctrlKey && !e.metaKey && /^[0-9a-zA-Z/]$/.test(k) && false)) {
      e.preventDefault(); e.stopImmediatePropagation(); openAuth('action');
    }
  }, true);
  // чарт: двоклік у сітці, правий клік — теж дії
  document.addEventListener('dblclick', e => { if (!USER && READY && SERVER && e.target.closest('#grid')) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);

  /* ---------- синхронізація стану ---------- */
  const KEY = 'myterm1', SYNC_AT = 'tckr_sync_at', SYNC_UID = 'tckr_sync_uid';
  let dirty = false, pushT = 0, pushing = false;
  function snapshot() { const s = JSON.parse(JSON.stringify(A.S)); delete s.dtb; return s; }
  TK.onSave = () => { if (!USER) return; dirty = true; clearTimeout(pushT); pushT = setTimeout(push, 1500); };
  async function push() {
    if (!USER || !dirty || pushing) return; pushing = true; dirty = false;
    try { const base = ls.get(SYNC_UID) === USER.id ? (+ls.get(SYNC_AT) || 0) : 0; const r = await api('/state', { method: 'PUT', body: { data: snapshot(), base } }); ls.set(SYNC_AT, String(r.updated_at)); ls.set(SYNC_UID, USER.id); }
    catch (e) {
      dirty = true;
      if (e.status === 409 && e.data && e.data.data) { mergeIn(e.data.data); ls.set(SYNC_AT, String(e.data.updated_at)); ls.set(SYNC_UID, USER.id); clearTimeout(pushT); pushT = setTimeout(push, 50); }
      else if (e.status === 401) { USER = null; renderBtn(); } else { clearTimeout(pushT); pushT = setTimeout(push, 15000); }
    }
    finally { pushing = false; }
  }
  /* злиття при конфлікті: малюнки й алерти з обох пристроїв об'єднуються, решта налаштувань — з цього пристрою */
  function mergeIn(srv) {
    const S = A.S, sig = o => JSON.stringify(o && { type: o.type, pts: o.pts });
    const sd = srv.draw || {}; S.draw = S.draw || {};
    for (const k in sd) { const have = new Set((S.draw[k] || []).map(sig)); for (const o of sd[k] || []) if (!have.has(sig(o))) (S.draw[k] = S.draw[k] || []).push(o); }
    if (Array.isArray(srv.alerts)) { S.alerts = S.alerts || []; const asig = a => String(a && a.id); const have = new Set(S.alerts.map(asig)); for (const a of srv.alerts) if (!have.has(asig(a))) S.alerts.push(a); }
    try { ls.set(KEY, JSON.stringify(S)); } catch (e) {}
    A.redraw && A.redraw();
  }
  /* підтягуємо зміни з інших пристроїв, коли вкладка/застосунок знову активні, і раз на 20 с */
  let lastPull = 0;
  async function refresh() {
    if (!USER || document.hidden || pushing || Date.now() - lastPull < 4000) return; lastPull = Date.now();
    if (dirty) { await push(); return; }
    try { await pull(); } catch (e) {}
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  addEventListener('focus', refresh); addEventListener('pageshow', refresh);
  setInterval(refresh, 20000);
  addEventListener('pagehide', () => { if (dirty && USER) { try { fetch('/api/state', { method: 'PUT', keepalive: true, credentials: 'same-origin', headers: { 'X-TCKR': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ data: snapshot() }) }); } catch (e) {} } });
  async function pull(firstLogin) {
    const r = await api('/state');
    const localUid = ls.get(SYNC_UID), localAt = +ls.get(SYNC_AT) || 0;
    if (!r.data) { dirty = true; await push(); return false; } // перший вхід: зберігаємо поточний стан
    if (localUid === USER.id && localAt >= r.updated_at) return false; // локальний кеш актуальний
    const cur = JSON.stringify(snapshot()), srv = JSON.stringify(r.data);
    ls.set(SYNC_AT, String(r.updated_at)); ls.set(SYNC_UID, USER.id);
    if (cur === srv) return false;
    const keep = A.S.dtb; const d = r.data; if (keep) d.dtb = keep;
    ls.set(KEY, JSON.stringify(d));
    if (firstLogin) sessionStorage.setItem('tckr_welcome', firstLogin);
    location.reload(); return true;
  }

  /* ---------- вихід ---------- */
  async function logout() {
    try { await push(); } catch (e) {}
    try { await api('/auth/logout', { method: 'POST' }); } catch (e) {}
    AN.ev('logout', {}); AN.flush(true);
    [KEY, SYNC_AT, SYNC_UID].forEach(ls.del);
    location.href = location.pathname;
  }

  /* ---------- налаштування акаунта ---------- */
  function fmtDate(ms) { return ms ? new Date(ms).toLocaleString(A.LANG === 'uk' ? 'uk-UA' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '—'; }
  async function openSettings() {
    const d = $('#acctDlg'); if (!USER) return;
    ava($('#acAva'), USER); $('#acEmail').textContent = USER.email; $('#acSince').textContent = t('acct_since', { d: fmtDate(USER.created_at) });
    $('#acMethods').textContent = t('acct_methods') + ': ' + ['Email', USER.google ? 'Google' : null].filter(Boolean).join(', ');
    $('#acName').value = USER.name || ''; $('#acAn').checked = USER.analytics; $('#acMk').checked = USER.marketing;
    $('#acDelIn').value = ''; $('#acDelIn').placeholder = USER.email; $('#acSaved').hidden = true;
    A.dlgOpen(d); loadSessions();
  }
  async function loadSessions() {
    const box = $('#acSess'); box.textContent = '…';
    try {
      const r = await api('/account/sessions');
      box.innerHTML = r.sessions.map(s => `<div class="srow"><div><b>${esc(s.device || '—')}</b>${s.current ? ` <span class="tag">${esc(t('acct_this'))}</span>` : ''}<br><small>${esc([s.country, s.host, t('acct_seen', { d: fmtDate(s.seen_at) })].filter(Boolean).join(' · '))}</small></div>${s.current ? '' : `<button type="button" class="lnk" data-sx="${esc(s.id)}">${esc(t('acct_signout'))}</button>`}</div>`).join('');
    } catch (e) { box.textContent = t('auth_err_generic'); }
  }
  $('#acSess').onclick = async e => { const b = e.target.closest('[data-sx]'); if (!b) return; await api('/account/sessions/' + b.dataset.sx, { method: 'DELETE' }); loadSessions(); };
  $('#acOthers').onclick = async () => { await api('/account/sessions', { method: 'DELETE' }); loadSessions(); A.toast(t('acct_others_done')); };
  async function patch(body) { const r = await api('/account', { method: 'PATCH', body }); USER = r.user; renderBtn(); return r; }
  $('#acSave').onclick = async () => { await patch({ name: $('#acName').value }); $('#acSaved').hidden = false; };
  $('#acAn').onchange = e => patch({ analytics: e.target.checked }).then(() => A.toast(t('acct_saved')));
  $('#acMk').onchange = e => patch({ marketing: e.target.checked }).then(() => A.toast(t('acct_saved')));
  $('#acExport').onclick = () => { location.href = '/api/account/export'; AN.ev('data_export', {}); };
  $('#acDel').onsubmit = async e => {
    e.preventDefault(); const v = $('#acDelIn').value.trim().toLowerCase();
    if (v !== USER.email.toLowerCase()) { A.toast(t('acct_del_mismatch')); $('#acDelIn').focus(); return; }
    if (!confirm(t('acct_del_q'))) return;
    try { await api('/account', { method: 'DELETE', body: { confirm: v } }); } catch (err) { A.toast(t('auth_err_generic')); return; }
    [KEY, SYNC_AT, SYNC_UID, 'tckr_aid'].forEach(ls.del);
    sessionStorage.setItem('tckr_deleted', '1'); location.href = '/';
  };

  /* ---------- власна аналітика ---------- */
  const AN = (function () {
    const q = []; let vid = null, timer = 0;
    const can = () => USER ? USER.analytics : A.consent() === 'granted';
    const id = () => { let a = ls.get('tckr_aid'); if (!a) { a = 'a' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36); ls.set('tckr_aid', a); } return a; };
    const visit = () => { if (vid) return vid; try { vid = sessionStorage.getItem('tckr_vid'); const last = +sessionStorage.getItem('tckr_vlast') || 0; if (!vid || Date.now() - last > 30 * 60000) { vid = 'v' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36); sessionStorage.setItem('tckr_vid', vid); } } catch (e) { vid = vid || 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); } return vid; };
    const pwa = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    function clean(p) { const o = {}; let n = 0; for (const k in p || {}) { const v = p[k]; if (n >= 6) break; if (['string', 'number', 'boolean'].includes(typeof v)) { o[k.slice(0, 24)] = typeof v === 'string' ? v.slice(0, 60) : v; n++; } } return o; }
    function ev(name, p) { if (!SERVER) return; q.push({ n: String(name).toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 40), p: clean(p), t: Date.now() }); if (q.length > 40) q.shift(); if (q.length >= 15) flush(); }
    function flush(beacon) {
      if (!SERVER || !READY || !can()) { if (!can()) q.length = 0; return; }
      const body = { a: id(), v: visit(), consent: A.consent() === 'granted' ? 1 : 0, e: q.splice(0, 25), m: { lang: A.LANG, pwa: pwa() ? 1 : 0, ref: document.referrer && !document.referrer.includes(location.host) ? document.referrer : '' } };
      try { sessionStorage.setItem('tckr_vlast', String(Date.now())); } catch (e) {}
      fetch('/api/t', { method: 'POST', keepalive: !!beacon, credentials: 'same-origin', headers: { 'X-TCKR': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => {});
    }
    function start() { clearInterval(timer); timer = setInterval(() => { if (document.visibilityState === 'visible') flush(); }, 60000); }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(true); else flush(); });
    return { ev, flush, start };
  })();
  TK.an = AN;
  const prevTrack = window.trackEvent;
  window.trackEvent = function (name, params) { try { prevTrack && prevTrack(name, params); } catch (e) {} try { AN.ev(name, params); } catch (e) {} };
  addEventListener('error', e => { try { if (e.filename && !e.filename.includes(location.host)) return; AN.ev('js_error', { m: String(e.message).slice(0, 100), f: String(e.filename || '').split('/').pop(), l: e.lineno }); } catch (_) {} });

  /* ---------- старт ---------- */
  function applyTexts() { renderBtn(); legal(); if (USER && READY && USER.lang !== A.LANG) { USER.lang = A.LANG; api('/account', { method: 'PATCH', body: { lang: A.LANG } }).catch(() => {}); } if ($('#acctDlg').open) openSettings(); }
  TK.onLang = applyTexts;
  async function boot() {
    renderBtn(); A.applyLang();
    let me = null;
    try { me = await api('/me'); } catch (e) { SERVER = false; }
    USER = me && me.user; READY = true; renderBtn(); $('#acct').hidden = !SERVER; pwaGate();
    document.documentElement.classList.toggle('authed', !!USER);
    const qs = new URLSearchParams(location.search); let clean = false; const isNew = qs.get('new') === '1';
    const welcome = qs.get('login') || sessionStorage.getItem('tckr_welcome'); sessionStorage.removeItem('tckr_welcome');
    if (qs.has('login')) { clean = true; }
    if (qs.has('auth_error')) { clean = true; setTimeout(() => openAuth('button', qs.get('auth_error') === 'account_blocked' ? 'blocked' : 'google'), 300); }
    if (sessionStorage.getItem('tckr_deleted')) { sessionStorage.removeItem('tckr_deleted'); setTimeout(() => A.toast(t('acct_deleted')), 400); }
    if (clean) { ['login', 'new', 'auth_error'].forEach(k => qs.delete(k)); history.replaceState(null, '', location.pathname + (qs.toString() ? '?' + qs : '') + location.hash); }
    if (USER) {
      if (USER.lang && USER.lang !== A.LANG && !ls.get('tckr_lang')) A.setLang(USER.lang);
      try { if (await pull(welcome)) return; } catch (e) {}
      if (welcome) setTimeout(() => A.toast(t(isNew || welcome === 'new' ? 'acct_welcome_new' : 'acct_welcome', { email: USER.email })), 300);
    }
    AN.ev('page_view', { path: location.pathname, authed: USER ? 1 : 0 }); AN.flush(); AN.start();
  }
  boot();
})();
