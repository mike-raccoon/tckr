/* TCKR — пасхалка «Бульбашки» (як cryptobubbles.net, але на білому тлі).
   Топ-100 монет Binance (USDT) за обсягом; розмір бульбашки — сила руху ціни за період, колір — напрям.
   Бульбашки плавають, штовхаються, їх можна хапати й кидати; клік відкриває графік монети. */
(function () {
  const T = window.TCKR = window.TCKR || {};
  const STABLE = /^(USDC|FDUSD|TUSD|USDP|DAI|BUSD|USDE|USD1|EUR|AEUR|EURI|XUSD|PAXG|WBTC|WBETH|BFUSD|RLUSD|PYUSD)$/;
  const LEV = /(UP|DOWN|BULL|BEAR)USDT$/;
  const UP = [22, 163, 74], DN = [220, 38, 38];
  const IMG = new Map();
  let root = null, cv = null, ctx = null, raf = 0, B = [], W = 0, H = 0, DPR = 1, per = '24h', drag = null, hover = null, timer = 0, lastT = 0, ro = null;

  const t = (k, v) => (T.app && T.app.t ? T.app.t(k, v) : k);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function logo(sym) {
    if (IMG.has(sym)) return IMG.get(sym);
    const im = new Image(); im.decoding = 'async'; im.src = '/api/logo/' + encodeURIComponent(sym);
    im.onerror = () => { im.bad = true; }; IMG.set(sym, im); return im;
  }

  async function data() {
    const all = await T.src.bn('spot', '/ticker/24hr');
    const top = all.filter(x => /USDT$/.test(x.symbol) && !LEV.test(x.symbol) && !STABLE.test(x.symbol.slice(0, -4)) && +x.quoteVolume > 0 && +x.lastPrice > 0)
      .sort((a, b) => b.quoteVolume - a.quoteVolume).slice(0, 100);
    let ch = new Map(top.map(x => [x.symbol, +x.priceChangePercent]));
    if (per !== '24h') {
      const syms = top.map(x => x.symbol), out = new Map();
      for (let i = 0; i < syms.length; i += 50) {
        const part = syms.slice(i, i + 50);
        const r = await T.src.bn('spot', `/ticker?windowSize=${per}&type=MINI&symbols=${encodeURIComponent(JSON.stringify(part))}`);
        r.forEach(x => { const o = +x.openPrice, c = +x.lastPrice; if (o > 0) out.set(x.symbol, (c - o) / o * 100); });
      }
      ch = out;
    }
    return top.map(x => ({ sym: x.symbol, base: x.symbol.slice(0, -4), px: +x.lastPrice, ch: ch.get(x.symbol) ?? 0, vol: +x.quoteVolume }));
  }

  function radii(list) {
    // площа ∝ |зміна|^0.8 (з мінімумом), сумарно ~52% полотна
    const w = list.map(d => Math.pow(Math.abs(d.ch) + 0.6, 0.8));
    const sum = w.reduce((a, b) => a + b, 0), area = W * H * 0.52;
    return w.map(x => Math.max(14, Math.sqrt(area * x / sum / Math.PI)));
  }

  function build(list) {
    const rs = radii(list), old = new Map(B.map(b => [b.sym, b]));
    B = list.map((d, i) => {
      const o = old.get(d.sym), r = rs[i];
      return Object.assign(o || { x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * 40, vy: (Math.random() - .5) * 40, r: 0 }, d, { tr: r, img: logo(d.base) });
    });
  }

  function step(dt) {
    const n = B.length;
    for (const b of B) {
      b.r += (b.tr * (b === hover ? 1.08 : 1) - b.r) * Math.min(1, dt * 6);
      if (b === drag) continue;
      b.vx += (Math.random() - .5) * 18 * dt; b.vy += (Math.random() - .5) * 18 * dt;
      b.vx *= 1 - .9 * dt; b.vy *= 1 - .9 * dt;
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * .7; } if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx) * .7; }
      if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy) * .7; } if (b.y > H - b.r) { b.y = H - b.r; b.vy = -Math.abs(b.vy) * .7; }
    }
    for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = B[i], c = B[j], dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy) || .01, m = a.r + c.r + 1.5;
      if (d >= m) continue;
      const p = (m - d) / 2, ux = dx / d, uy = dy / d;
      const wa = a === drag ? 0 : c === drag ? 2 : 1, wc = c === drag ? 0 : a === drag ? 2 : 1;
      a.x -= ux * p * wa; a.y -= uy * p * wa; c.x += ux * p * wc; c.y += uy * p * wc;
      const rv = (c.vx - a.vx) * ux + (c.vy - a.vy) * uy;
      if (rv < 0) { const im = rv * .5; if (a !== drag) { a.vx += ux * im; a.vy += uy * im; } if (c !== drag) { c.vx -= ux * im; c.vy -= uy * im; } }
    }
  }

  function draw() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const order = B.slice().sort((a, b) => (a === hover) - (b === hover));
    for (const b of order) {
      const col = b.ch >= 0 ? UP : DN, s = Math.min(1, Math.abs(b.ch) / 12) * .55 + .35, r = b.r;
      const g = ctx.createRadialGradient(b.x, b.y - r * .25, r * .15, b.x, b.y, r);
      g.addColorStop(0, `rgba(${col},0.04)`); g.addColorStop(.72, `rgba(${col},${(s * .35).toFixed(3)})`); g.addColorStop(1, `rgba(${col},${(s * .95).toFixed(3)})`);
      ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
      ctx.lineWidth = b === hover ? 2.5 : 1.5; ctx.strokeStyle = `rgba(${col},${b === hover ? .95 : .7})`; ctx.stroke();
      // блік
      ctx.beginPath(); ctx.ellipse(b.x - r * .32, b.y - r * .42, r * .28, r * .14, -.5, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fill();
      if (r < 16) continue;
      const im = b.img, ls = r * .5, showImg = im && im.complete && !im.bad && im.naturalWidth > 0 && r > 22;
      const fs = Math.max(9, r * .32), fs2 = Math.max(8, r * .24);
      let y = b.y - (showImg ? r * .12 : -fs * .1);
      if (showImg) { ctx.save(); ctx.beginPath(); ctx.arc(b.x, y - ls * .55, ls / 2, 0, Math.PI * 2); ctx.clip(); ctx.drawImage(im, b.x - ls / 2, y - ls * 1.05, ls, ls); ctx.restore(); y += r * .12; }
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#111';
      ctx.font = `700 ${fs}px Inter, system-ui, sans-serif`; ctx.fillText(b.base, b.x, y + fs * .35);
      ctx.font = `600 ${fs2}px Inter, system-ui, sans-serif`; ctx.fillStyle = `rgb(${b.ch >= 0 ? '15,128,61' : '185,28,28'})`;
      ctx.fillText((b.ch >= 0 ? '+' : '') + b.ch.toFixed(1) + '%', b.x, y + fs * .35 + fs2 * 1.15);
    }
  }

  function loop(ts) {
    const dt = Math.min(.05, (ts - (lastT || ts)) / 1000); lastT = ts;
    step(dt); draw(); raf = requestAnimationFrame(loop);
  }

  function size() {
    const r = root.querySelector('.bwrap').getBoundingClientRect();
    W = Math.max(200, r.width); H = Math.max(200, r.height); DPR = Math.min(2, devicePixelRatio || 1);
    cv.width = W * DPR; cv.height = H * DPR; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    if (B.length) { const rs = radii(B); B.forEach((b, i) => { b.tr = rs[i]; b.x = Math.min(Math.max(b.x, b.tr), W - b.tr); b.y = Math.min(Math.max(b.y, b.tr), H - b.tr); }); }
  }

  async function refresh() {
    const st = root && root.querySelector('.bst');
    try { const l = await data(); if (!root) return; build(l); if (st) st.textContent = ''; renderSum(l); }
    catch (e) { if (st) st.textContent = t('bub_err'); }
  }

  function renderSum(l) {
    const up = l.filter(d => d.ch >= 0).length, s = root.querySelector('.bsum');
    // настрій ринку: більшість зелених — легкий зелений фон, більшість червоних — легкий червоний
    const mood = l.length ? (up - (l.length - up)) / l.length : 0, k = Math.min(1, Math.abs(mood) * 1.4), col = mood >= 0 ? '34,197,94' : '239,68,68', tint = root.querySelector('.btint');
    if (tint) { tint.style.background = `radial-gradient(ellipse at 50% 45%, rgba(${col},${(0.02 + 0.045 * k).toFixed(3)}) 0, rgba(${col},${(0.04 + 0.08 * k).toFixed(3)}) 65%, rgba(${col},${(0.07 + 0.11 * k).toFixed(3)}) 100%)`; tint.style.opacity = Math.abs(mood) < 0.08 ? '0' : '1'; }
    if (s) s.innerHTML = `<span class="u">▲ ${up}</span><span class="d">▼ ${l.length - up}</span>`;
  }

  function hit(x, y) { for (let i = B.length - 1; i >= 0; i--) { const b = B[i]; if (Math.hypot(b.x - x, b.y - y) <= b.r) return b; } return null; }

  function open() {
    if (root) return;
    root = document.createElement('section'); root.id = 'bub'; root.setAttribute('aria-label', t('bub_title'));
    root.innerHTML = `<div class="bhd"><b>🫧 ${esc(t('bub_title'))}</b><span class="bsum"></span>
      <div class="seg" role="group">${['1h', '24h', '7d'].map(p => `<button type="button" data-p="${p}" class="${p === per ? 'on' : ''}">${p}</button>`).join('')}</div>
      <span class="bst">${esc(t('bub_load'))}</span><button type="button" class="bx" aria-label="${esc(t('close'))}">✕</button></div>
      <div class="bwrap"><div class="btint"></div><canvas></canvas><div class="btip" hidden></div></div>`;
    document.getElementById('app').appendChild(root);
    cv = root.querySelector('canvas'); ctx = cv.getContext('2d');
    size(); ro = new ResizeObserver(size); ro.observe(root.querySelector('.bwrap'));
    root.querySelector('.bx').onclick = close;
    root.querySelector('.seg').onclick = e => { const b = e.target.closest('[data-p]'); if (!b || b.dataset.p === per) return; per = b.dataset.p; root.querySelectorAll('.seg button').forEach(x => x.classList.toggle('on', x === b)); root.querySelector('.bst').textContent = t('bub_load'); refresh(); };
    const tip = root.querySelector('.btip');
    const pos = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    cv.addEventListener('pointerdown', e => { const p = pos(e), b = hit(p.x, p.y); if (!b) return; drag = b; b.dx = p.x - b.x; b.dy = p.y - b.y; b.px = p.x; b.py = p.y; b.t0 = performance.now(); b.mv = 0; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => {
      const p = pos(e);
      if (drag) { const nx = p.x - drag.dx, ny = p.y - drag.dy; drag.vx = (nx - drag.x) * 30; drag.vy = (ny - drag.y) * 30; drag.mv += Math.hypot(nx - drag.x, ny - drag.y); drag.x = nx; drag.y = ny; }
      const h = drag || hit(p.x, p.y); hover = h; cv.style.cursor = h ? (drag ? 'grabbing' : 'pointer') : 'default';
      if (h && !drag) { tip.hidden = false; tip.innerHTML = `<b>${esc(h.base)}</b> $${h.px < 1 ? h.px.toPrecision(4) : h.px.toLocaleString('en-US', { maximumFractionDigits: 2 })}<br><span class="${h.ch >= 0 ? 'u' : 'd'}">${h.ch >= 0 ? '+' : ''}${h.ch.toFixed(2)}% · ${per}</span><br><small>Vol 24h $${(h.vol / 1e6).toFixed(1)}M · ${esc(t('bub_click'))}</small>`; tip.style.left = Math.min(p.x + 14, W - 190) + 'px'; tip.style.top = Math.min(p.y + 14, H - 70) + 'px'; }
      else tip.hidden = true;
    });
    const up = () => { if (!drag) return; const b = drag; drag = null; if (b.mv < 6 && performance.now() - b.t0 < 400) { close(); T.app && T.app.openSym && T.app.openSym(b.sym, 'spot'); } };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', () => { drag = null; });
    cv.addEventListener('pointerleave', () => { if (!drag) { hover = null; tip.hidden = true; } });
    document.addEventListener('keydown', onKey);
    lastT = 0; raf = requestAnimationFrame(loop);
    refresh(); timer = setInterval(refresh, 60000);
    T.app && T.app.track && T.app.track('bubbles_open', {});
  }
  function onKey(e) { if (e.key === 'Escape' && root && !document.querySelector('dialog[open]')) close(); }
  function close() {
    if (!root) return; cancelAnimationFrame(raf); clearInterval(timer); ro && ro.disconnect(); document.removeEventListener('keydown', onKey);
    root.remove(); root = null; drag = hover = null;
  }
  T.bubbles = { open, close, get on() { return !!root; } };
})();
