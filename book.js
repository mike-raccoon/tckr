/* TCKR — зведений стакан (Binance + Bybit + OKX) і стрічка ліквідацій у реальному часі */
(function () {
  const T = (window.TCKR = window.TCKR || {});
  const EXC = { Binance: '#F0B90B', Bybit: '#7B61FF', OKX: '#71717A' };
  let t = k => k, onWalls = () => {}, onLiq = () => {}, onStep = () => {}, track = () => {};
  const $ = q => document.querySelector(q);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const usd = v => (v >= 1e9 ? '$' + (v / 1e9).toFixed(2) + 'B' : v >= 1e6 ? '$' + (v / 1e6).toFixed(2) + 'M' : v >= 1e3 ? '$' + (v / 1e3).toFixed(1) + 'K' : '$' + v.toFixed(0));
  const qty = v => (v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(2) + 'K' : v >= 1 ? v.toFixed(2) : v.toPrecision(3));
  const dec = s => Math.max(0, -Math.floor(Math.log10(s) + 1e-9));

  /* ---------- стакан ---------- */
  let target = null, timer = null, stepIdx = 2, steps = null, raw = null, walls = [], visible = false, busy = false, paused = false;
  function stepsFor(mid) { const p = Math.pow(10, Math.floor(Math.log10(mid))); return [p / 1e4, p / 2e3, p / 1e3, p / 200, p / 100]; }
  /* ринок стакану: можна перемкнути Spot/Futures незалежно від графіка */
  let mktOverride = null, lastTg = null;
  function setMkt(m) { mktOverride = m === 'spot' || m === 'futures' ? m : null; if (lastTg) setTarget(lastTg); }
  function setTarget(tg) {
    lastTg = tg;
    if (tg && mktOverride && !tg.idx && tg.mkt !== 'index' && tg.src !== 'dex' && mktOverride !== tg.mkt) {
      const EX = { binance: 1, bybit: 1, okx: 1 };
      tg = { ...tg, mkt: mktOverride, src: EX[tg.src] ? tg.src : 'all' };
    }
    if (CMP.on && tg && CMP.sym !== tg.sym) { CMP.d = null; CMP.sym = tg.sym; cmpPoll(); }
    if (DXB.on && tg && DXB.sym !== tg.sym) { DXB.d = null; DXB.sym = tg.sym; dexPoll(); }
    const key = tg ? tg.sym + '|' + tg.mkt + '|' + tg.src : '';
    if (target && target.key === key) return;
    target = tg ? { ...tg, key } : null;
    raw = null; steps = null; walls = []; onWalls();
    restart();
  }
  function setVisible(v) { visible = v; restart(); }
  function setPaused(p) { p = !!p; if (p === paused) return; paused = p; const n = document.querySelector('#bookBody'); if (n) n.classList.toggle('paused', p); restart(); }
  function restart() {
    clearInterval(timer); timer = null;
    deepRestart();
    if (!target) return render();
    if (target.src === 'dex') { walls = []; onWalls(); return render(); }
    if (paused) return render();
    poll(); timer = setInterval(poll, 2000);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) restart(); else { clearInterval(timer); timer = null; } });
  async function poll() {
    if (busy || document.hidden || paused) return;
    const tg = target; busy = true;
    try { const r = await T.src.books(tg.mkt, tg.sym); if (tg !== target) return; raw = r; compute(); }
    catch (e) { if (tg === target) { raw = {}; compute(); } }
    finally { busy = false; }
  }
  let view = null;
  function compute() {
    const EXN = { binance: 'Binance', bybit: 'Bybit', okx: 'OKX' };
    let ex = Object.keys(raw || {});
    if (target && EXN[target.src]) ex = ex.filter(n => n === EXN[target.src]);
    if (!ex.length) { view = null; walls = []; onWalls(); return render(); }
    let bb = 0, ba = Infinity;
    for (const n of ex) { const r = raw[n]; if (r.bids[0]) bb = Math.max(bb, r.bids[0][0]); if (r.asks[0]) ba = Math.min(ba, r.asks[0][0]); }
    const mid = (bb + ba) / 2;
    if (!steps) { steps = stepsFor(mid); onStep(); }
    const step = steps[stepIdx];
    const agg = side => {
      const m = new Map();
      for (const n of ex) for (const [p, q] of raw[n][side]) {
        if (Math.abs(p - mid) / mid > 0.1) continue;
        const k = side === 'bids' ? Math.floor(p / step + 1e-9) * step : Math.ceil(p / step - 1e-9) * step;
        let o = m.get(k); if (!o) m.set(k, (o = { p: k, q: 0, ex: {} }));
        o.q += q; o.ex[n] = (o.ex[n] || 0) + q;
      }
      return [...m.values()].sort((a, b) => (side === 'bids' ? b.p - a.p : a.p - b.p));
    };
    const bids = agg('bids'), asks = agg('asks');
    let bu = 0, au = 0;
    for (const l of bids) if ((mid - l.p) / mid <= 0.02) bu += l.p * l.q;
    for (const l of asks) if ((l.p - mid) / mid <= 0.02) au += l.p * l.q;
    // «стіни»: рівні в межах ±5%, що в 4+ рази більші за медіану і від $100K
    const near = [...bids, ...asks].filter(l => Math.abs(l.p - mid) / mid <= 0.05).map(l => l.p * l.q).sort((a, b) => a - b);
    const med = near.length ? near[Math.floor(near.length / 2)] : 0, thr = Math.max(med * 4, 1e5);
    const pick = (arr, side) => arr.filter(l => Math.abs(l.p - mid) / mid <= 0.05 && l.p * l.q >= thr).sort((a, b) => b.p * b.q - a.p * a.q).slice(0, 3).map(l => ({ p: l.p, side, usd: l.p * l.q }));
    walls = [...pick(bids, 'bid'), ...pick(asks, 'ask')];
    view = { bids, asks, mid, step, ratio: bu + au ? bu / (bu + au) : 0.5, bu, au, ex };
    onWalls(); render();
  }
  function render() {
    const box = $('#bookBody'); if (!box) return;
    if (!target) { box.innerHTML = ''; return; }
    $('#bookSym').textContent = target.sym; $('#bookSym').title = `${target.sym} · ${target.mkt === 'futures' ? 'PERP' : 'SPOT'}`;
    if (target.src === 'dex') { box.innerHTML = `<p class="note">${esc(t(target.idx ? 'book_idx' : 'book_dex'))}</p>`; $('#bookStep').innerHTML = ''; renderTop(); return; }
    if (!view) { box.innerHTML = `<p class="note">${esc(t(raw ? 'book_none' : 'book_loading'))}</p>`; renderTop(); return; }
    const v = view, d = dec(v.step), N = 14;
    const sel = $('#bookStep');
    const opts = steps.map((s, i) => `<option value="${i}" ${i === stepIdx ? 'selected' : ''}>${s.toFixed(d > 8 ? 8 : dec(s))}</option>`).join('');
    if (sel.dataset.k !== opts) { sel.innerHTML = opts; sel.dataset.k = opts; }
    const asks = v.asks.slice(0, N).reverse(), bids = v.bids.slice(0, N);
    const mx = Math.max(...asks.map(l => l.p * l.q), ...bids.map(l => l.p * l.q), 1);
    const wset = new Set(walls.map(w => w.p));
    const row = (l, side) => {
      let x = 0;
      const segs = Object.keys(EXC).filter(n => l.ex[n]).map(n => { const w = (l.ex[n] * l.p / mx) * 100; const s = `<i style="left:${x}%;width:${w}%;background:${EXC[n]}"></i>`; x += w; return s; }).join('');
      return `<div class="br ${side}${wset.has(l.p) ? ' wall' : ''}"><span class="bars">${segs}</span><span>${l.p.toFixed(d)}</span><span>${qty(l.q)}</span><span>${usd(l.p * l.q)}</span></div>`;
    };
    const pct = Math.round(v.ratio * 100);
    box.innerHTML =
      `<div class="ratio" title="${esc(t('book_ratio_t'))}"><span class="b" style="width:${pct}%">${esc(t('book_bids'))} ${pct}%</span><span class="a">${100 - pct}% ${esc(t('book_asks'))}</span></div>` +
      `<div class="bh"><span>${esc(t('book_price'))}</span><span>${esc(t('book_size'))}</span><span>${esc(t('book_total'))}</span></div>` +
      asks.map(l => row(l, 'ask')).join('') +
      `<div class="mid">${v.mid.toFixed(d + 1)}</div>` +
      bids.map(l => row(l, 'bid')).join('') +
      `<div class="lg">${v.ex.map(n => `<span><i style="background:${EXC[n]}"></i>${n}</span>`).join('')}</div>` +
      (walls.length ? `<p class="note">${esc(t('book_walls'))}: ${walls.map(w => `${w.side === 'bid' ? '▲' : '▼'} ${w.p.toFixed(d)} (${usd(w.usd)})`).join(', ')}</p>` : '');
    renderTop();
  }
  /* найбільші ордери: глибокий стакан (окремий запит раз на 30 с), групування по 0.1% ціни, топ-5 вище й нижче в межах ±20% */
  const TOP_RANGE = 0.2;
  let deep = null, deepT = null, deepKey = '', deepBusy = false;
  async function pollDeep() {
    if (!target || target.src === 'dex' || paused || !visible || document.hidden || deepBusy) return;
    const tg = target; deepBusy = true;
    try { const r = await T.src.deepBooks(tg.mkt, tg.sym); if (tg === target) { deep = r; renderTop(); } }
    catch (e) {} finally { deepBusy = false; }
  }
  function deepRestart() {
    clearInterval(deepT); deepT = null; const k = target ? target.mkt + ':' + target.sym + ':' + target.src : '';
    if (k !== deepKey) { deep = null; deepKey = k; }
    if (!target || target.src === 'dex' || paused || !visible) return renderTop();
    pollDeep(); deepT = setInterval(pollDeep, 30000);
  }
  const niceStep = x => { const p = Math.pow(10, Math.floor(Math.log10(x))), m = x / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; };
  function renderTop() {
    const el = $('#bookTop'); if (!el) return;
    if (!target || target.src === 'dex' || paused || !view) { el.hidden = true; return; }
    const EXN = { binance: 'Binance', bybit: 'Bybit', okx: 'OKX' }, src = deep || raw || {};
    let ex = Object.keys(src); if (EXN[target.src]) ex = ex.filter(n => n === EXN[target.src]);
    if (!ex.length) { el.hidden = true; return; }
    const mid = view.mid, step = niceStep(mid * 0.001), d = dec(step);
    let lo = mid, hi = mid;
    const agg = side => {
      const m = new Map();
      for (const n of ex) for (const [p, q] of src[n][side] || []) {
        if (Math.abs(p - mid) / mid > TOP_RANGE) continue;
        if (p < lo) lo = p; if (p > hi) hi = p;
        const k = side === 'bids' ? Math.floor(p / step + 1e-9) * step : Math.ceil(p / step - 1e-9) * step;
        m.set(k, (m.get(k) || 0) + q);
      }
      return [...m].map(([p, q]) => ({ p, q }));
    };
    const big = arr => arr.sort((a, b) => b.p * b.q - a.p * a.q).slice(0, 5);
    const A = big(agg('asks')).sort((a, b) => b.p - a.p), B = big(agg('bids')).sort((a, b) => b.p - a.p);
    const mx = Math.max(...A.map(l => l.p * l.q), ...B.map(l => l.p * l.q), 1);
    const row = (l, s) => { const dist = (l.p - mid) / mid * 100; return `<div class="tr ${s}"><span>${l.p.toFixed(d)}</span><span class="d">${dist >= 0 ? '+' : ''}${dist.toFixed(2)}%</span><span>${usd(l.p * l.q)}</span><i style="width:${(l.p * l.q / mx * 100).toFixed(1)}%"></i></div>`; };
    const cov = `−${((mid - lo) / mid * 100).toFixed(1)}% / +${((hi - mid) / mid * 100).toFixed(1)}%`;
    el.hidden = false;
    const min = (() => { try { return localStorage.getItem('tckr_booktop_min') === '1'; } catch (e) { return false; } })();
    el.classList.toggle('min', min);
    const tg = `<button type="button" class="tmin" aria-expanded="${!min}" title="${esc(t(min ? 'book_top_expand' : 'book_top_collapse'))}" aria-label="${esc(t(min ? 'book_top_expand' : 'book_top_collapse'))}">${min ? '▴' : '–'}</button>`;
    if (min) {
      const ba = A.slice().sort((a, b) => b.p * b.q - a.p * a.q)[0], bb = B.slice().sort((a, b) => b.p * b.q - a.p * a.q)[0];
      el.innerHTML = `<div class="tmr" title="${esc(t('book_top_h'))}"><b>${esc(t('book_top_short'))}</b>${ba ? `<span class="rs" title="${ba.p.toFixed(d)}">▼ ${ba.p.toFixed(d)} <em>${usd(ba.p * ba.q)}</em></span>` : ''}${bb ? `<span class="gl" title="${bb.p.toFixed(d)}">▲ ${bb.p.toFixed(d)} <em>${usd(bb.p * bb.q)}</em></span>` : ''}${tg}</div>`;
    } else el.innerHTML = `<h3>${esc(t('book_top_h'))}<small>${esc(t('book_top_s', { cov }))}</small>${tg}</h3>` + A.map(l => row(l, 'a')).join('') + `<div class="tm">${mid.toFixed(dec(view.step) + 1)}</div>` + B.map(l => row(l, 'b')).join('');
    el.querySelector('.tmin').onclick = e => { e.stopPropagation(); try { localStorage.setItem('tckr_booktop_min', min ? '0' : '1'); } catch (_) {} renderTop(); if (min) el.scrollIntoView({ block: 'nearest' }); };
    if (min) el.querySelector('.tmr').onclick = () => el.querySelector('.tmin').click();
  }
  function setStep(i) { i = Math.max(0, Math.min(4, +i || 0)); if (i === stepIdx) return; stepIdx = i; if (raw) compute(); }
  const stepLabels = () => (steps || [null, null, null, null, null]).map((s, i) => (s ? s.toFixed(dec(s)) : ['×1', '×5', '×10', '×50', '×100'][i]));
  function bindUI() {
    const sel = $('#bookStep');
    if (sel) sel.onchange = () => { setStep(+sel.value); onStep(); };
  }

  /* ---------- ліквідації ---------- */
  const LQ = [];
  let minUsd = 10000, scope = 'all', bySyms = new Set(['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'XRPUSDT', 'DOGEUSDT', 'BNBUSDT']), bySock = null, lqDirty = false;
  function push(e) {
    if (!(e.usd > 0) || !e.sym) return;
    LQ.push(e); if (LQ.length > 5000) LQ.splice(0, LQ.length - 5000);
    lqDirty = true; onLiq(e.sym);
  }
  function sock(name, urls, onOpen, onMsg, ping) {
    let i = 0, ws = null, pt = null, tries = 0;
    const go = () => {
      ws = new WebSocket(urls[i % urls.length]);
      let got = false;
      const dead = setTimeout(() => { if (!got) { i++; try { ws.close(); } catch (e) {} } }, 15000);
      ws.onopen = () => { tries = 0; onOpen && onOpen(ws); if (ping) pt = setInterval(() => { try { ws.send(ping); } catch (e) {} }, 20000); };
      ws.onmessage = ev => { got = true; clearTimeout(dead); try { onMsg(ev.data, ws); } catch (e) {} };
      ws.onclose = () => { clearTimeout(dead); clearInterval(pt); tries++; setTimeout(go, Math.min(30000, 1000 * 2 ** tries)); };
    };
    go();
    return { get ws() { return ws; } };
  }
  function startLiq() {
    sock('binance', ['wss://fstream.binance.com/market/ws/!forceOrder@arr', 'wss://fstream.binance.com/ws/!forceOrder@arr'], null, d => {
      const m = JSON.parse(d), o = m.o; if (!o) return;
      const p = +o.ap || +o.p, q = +o.z || +o.q;
      push({ ex: 'Binance', sym: o.s, side: o.S === 'SELL' ? 'long' : 'short', usd: p * q, p, ts: +o.T || Date.now() });
    });
    bySock = sock('bybit', ['wss://stream.bybit.com/v5/public/linear'], ws => {
      ws.send(JSON.stringify({ op: 'subscribe', args: [...bySyms].map(s => 'allLiquidation.' + s) }));
    }, d => {
      const m = JSON.parse(d); if (!m.topic || !m.topic.startsWith('allLiquidation')) return;
      for (const x of m.data || []) push({ ex: 'Bybit', sym: x.s, side: x.S === 'Buy' ? 'long' : 'short', usd: +x.v * +x.p, p: +x.p, ts: +x.T || Date.now() });
    }, JSON.stringify({ op: 'ping' }));
    T.src.okxCtVal().catch(() => ({})).then(ct => {
      sock('okx', ['wss://ws.okx.com/ws/v5/public', 'wss://wsaws.okx.com/ws/v5/public'], ws => {
        ws.send(JSON.stringify({ op: 'subscribe', args: [{ channel: 'liquidation-orders', instType: 'SWAP' }] }));
      }, d => {
        if (d === 'pong') return;
        const m = JSON.parse(d);
        for (const x of m.data || []) {
          if (!/-USDT-SWAP$/.test(x.instId)) continue;
          const k = (ct || {})[x.instId]; if (!k) continue;
          for (const z of x.details || []) {
            const p = +z.bkPx, side = z.posSide === 'long' || (z.posSide === 'net' && z.side === 'sell') ? 'long' : 'short';
            push({ ex: 'OKX', sym: x.instId.replace('-USDT-SWAP', '') + 'USDT', side, usd: +z.sz * k * p, p, ts: +z.ts || Date.now() });
          }
        }
      }, 'ping');
    });
    setInterval(() => { if (lqDirty) { lqDirty = false; renderLiq(); } }, 400);
  }
  // Bybit віддає ліквідації лише за підпискою на конкретні монети
  function setSymbols(list) {
    let add = [];
    for (const s of list) if (/USDT$/.test(s) && !bySyms.has(s)) { bySyms.add(s); add.push(s); }
    const ws = bySock && bySock.ws;
    if (add.length && ws && ws.readyState === 1) ws.send(JSON.stringify({ op: 'subscribe', args: add.map(s => 'allLiquidation.' + s) }));
  }
  function renderLiq() {
    const box = $('#liqBody'); if (!box) return;
    const cur = target && target.sym;
    const list = LQ.filter(e => e.usd >= minUsd && (scope === 'all' || e.sym === cur));
    let L = 0, S = 0;
    for (const e of list) e.side === 'long' ? (L += e.usd) : (S += e.usd);
    $('#liqSum').innerHTML = `<span class="lg-l">${esc(t('liq_longs'))} ${usd(L)}</span> · <span class="lg-s">${esc(t('liq_shorts'))} ${usd(S)}</span>`;
    const rows = list.slice(-80).reverse();
    box.innerHTML = rows.length ? rows.map(e => {
      const tm = new Date(e.ts).toTimeString().slice(0, 8);
      return `<div class="lr ${e.side}"><span>${tm}</span><span>${esc(e.ex)}</span><span>${esc(e.sym.replace(/USDT$/, ''))}</span><span class="sd">${esc(t(e.side === 'long' ? 'liq_long_s' : 'liq_short_s'))}</span><span>${usd(e.usd)}</span><span>${e.p < 1 ? e.p.toPrecision(4) : e.p.toFixed(e.p >= 100 ? 1 : 3)}</span></div>`;
    }).join('') : `<p class="note">${esc(t('liq_wait'))}</p>`;
  }
  function bindLiq() {
    const m = $('#liqMin'), s = $('#liqScope');
    if (m) m.onchange = () => { minUsd = +m.value; renderLiq(); track('liq_filter', { min_usd: minUsd }); };
    if (s) s.onchange = () => { scope = s.value; renderLiq(); };
  }
  const liqFor = sym => LQ.filter(e => e.sym === sym);

  /* порівняння Spot vs Futures на графіку: топ-10 рівнів на продаж і на купівлю (глибокі стакани обох ринків), раз на 30 с */
  const CMP = { on: false, d: null, timer: null, sym: null, busy: false };
  async function cmpPoll() {
    if (!CMP.on || !lastTg || lastTg.idx || lastTg.src === 'dex' || document.hidden || CMP.busy) return;
    const sym = lastTg.sym; CMP.busy = true;
    try {
      const [s, f] = await Promise.all([T.src.deepBooks('spot', sym).catch(() => ({})), T.src.deepBooks('futures', sym).catch(() => ({}))]);
      if (!CMP.on || !lastTg || lastTg.sym !== sym) return;
      CMP.d = cmpBuild(s, f); CMP.sym = sym; onWalls();
    } finally { CMP.busy = false; }
  }
  const niceS = x => { const p = Math.pow(10, Math.floor(Math.log10(x))), m = x / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; };
  function midOf(src) { let bb = 0, ba = Infinity; for (const n in src) { const r = src[n]; if (r.bids[0]) bb = Math.max(bb, r.bids[0][0]); if (r.asks[0]) ba = Math.min(ba, r.asks[0][0]); } return bb && ba < Infinity ? (bb + ba) / 2 : null; }
  function cmpBuild(s, f) {
    const ms = midOf(s), mf = midOf(f), mid = ms || mf; if (!mid) return null;
    const step = niceS(mid * 0.001), lv = { bids: new Map(), asks: new Map() }, tot = { spot: { bids: 0, asks: 0 }, fut: { bids: 0, asks: 0 } };
    const add = (src, mk) => { for (const n in src) for (const side of ['bids', 'asks']) for (const [p, q] of src[n][side]) {
      if (Math.abs(p - mid) / mid > 0.2) continue;
      const k = side === 'bids' ? Math.floor(p / step + 1e-9) * step : Math.ceil(p / step - 1e-9) * step;
      let o = lv[side].get(k); if (!o) lv[side].set(k, (o = { p: k, spot: 0, fut: 0 }));
      o[mk] += p * q; tot[mk][side] += p * q;
    } };
    add(s, 'spot'); add(f, 'fut');
    // поблизу ціни (±5%) — лише топ-3 на кожен бік, щоб не захаращувати; далі (5–20%) — найбільші стіни, разом до 10 на бік
    const top = side => {
      const all = [...lv[side].values()].sort((a, b) => (b.spot + b.fut) - (a.spot + a.fut)), near = o => Math.abs(o.p - mid) / mid <= 0.05;
      const n3 = all.filter(near).slice(0, 3), far = all.filter(o => !near(o)).slice(0, 10 - n3.length);
      return [...n3, ...far].map(o => ({ ...o, side: side === 'bids' ? 'bid' : 'ask' }));
    };
    return { mid, ms, mf, basis: ms && mf ? (mf / ms - 1) * 100 : null, levels: [...top('asks'), ...top('bids')], tot, hasFut: !!mf, hasSpot: !!ms };
  }
  function setCompare(on) {
    CMP.on = !!on; clearInterval(CMP.timer); CMP.timer = null;
    if (CMP.on) { CMP.sym = lastTg && lastTg.sym; cmpPoll(); CMP.timer = setInterval(cmpPoll, 30000); }
    else CMP.d = null;
    onWalls();
  }

  /* DEX-стакан на графіку: Hyperliquid (агрегований L2, два масштаби) + dYdX v4 (повний стакан індексатора), раз на 30 с.
     Поблизу ціни (±5%) — топ-3 на бік, далі до ±20% — найбільші, разом до 10 на бік. */
  const DXB = { on: false, d: null, timer: null, sym: null, busy: false };
  async function dexPoll() {
    if (!DXB.on || !lastTg || lastTg.idx || lastTg.src === 'dex' || document.hidden || DXB.busy) return;
    const sym = lastTg.sym, base = T.src.base(sym).toUpperCase(); DXB.busy = true;
    try {
      const src = await fetch('/api/dexbook/' + encodeURIComponent(base)).then(r => r.ok ? r.json() : null).catch(() => null);
      if (!DXB.on || !lastTg || lastTg.sym !== sym || !src) return;
      DXB.d = dexBuild(src); DXB.sym = sym; onWalls();
    } finally { DXB.busy = false; }
  }
  function dexBuild(src) {
    const mid = midOf({ a: src.hl3 }) || midOf({ a: src.dy }) || midOf({ a: src.hl2 }); if (!mid) return null;
    const step = niceS(mid * 0.002), lv = { bids: new Map(), asks: new Map() }, tot = { bids: 0, asks: 0 }, ex = new Set();
    const add = (o, name, nearOnly, farOnly) => { for (const side of ['bids', 'asks']) for (const [p, q] of o[side]) {
      const d = Math.abs(p - mid) / mid; if (d > 0.2 || (nearOnly && d > 0.05) || (farOnly && d <= 0.05) || !(q > 0)) continue;
      const k = side === 'bids' ? Math.floor(p / step + 1e-9) * step : Math.ceil(p / step - 1e-9) * step;
      let e = lv[side].get(k); if (!e) lv[side].set(k, (e = { p: k, v: 0, hl: 0, dy: 0 }));
      e.v += p * q; e[name] += p * q; tot[side] += p * q; ex.add(name);
    } };
    // Hyperliquid: дрібний масштаб для ±5%, грубий — для 5–20% (щоб не рахувати двічі)
    add(src.hl3, 'hl', true, false); add(src.hl2, 'hl', false, true); add(src.dy, 'dy', false, false);
    const top = side => {
      const all = [...lv[side].values()].sort((a, b) => b.v - a.v), near = o => Math.abs(o.p - mid) / mid <= 0.05;
      const n3 = all.filter(near).slice(0, 3), far = all.filter(o => !near(o)).slice(0, 10 - n3.length);
      return [...n3, ...far].map(o => ({ ...o, side: side === 'bids' ? 'bid' : 'ask' }));
    };
    return { mid, levels: [...top('asks'), ...top('bids')], tot, ex: [...ex] };
  }
  function setDex(on) {
    DXB.on = !!on; clearInterval(DXB.timer); DXB.timer = null;
    if (DXB.on) { DXB.sym = lastTg && lastTg.sym; dexPoll(); DXB.timer = setInterval(dexPoll, 30000); }
    else DXB.d = null;
    onWalls();
  }

  T.book = {
    init(o) { t = o.t || t; onWalls = o.onWalls || onWalls; onLiq = o.onLiq || onLiq; onStep = o.onStep || onStep; track = o.track || track; if (o.step != null) stepIdx = Math.max(0, Math.min(4, +o.step)); bindUI(); bindLiq(); startLiq(); renderLiq(); },
    setStep, stepLabels, get step() { return stepIdx; },
    setTarget, setVisible, setPaused, setMkt, setCompare, get cmp() { return CMP; }, setDex, get dex() { return DXB; }, get mktOverride() { return mktOverride; }, get paused() { return paused; }, setSymbols, liqFor, rerender() { render(); renderLiq(); },
    get walls() { return walls; }, get target() { return target; }, EXC
  };
})();
