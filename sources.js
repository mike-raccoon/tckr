/* TCKR — джерела даних: Binance (основне), Bybit і OKX (обсяг, ціни, стакан), DexScreener і GeckoTerminal (DEX) */
(function () {
  const T = (window.TCKR = window.TCKR || {});
  const TF = T.tf;
  async function j(u) {
    const r = await fetch(u);
    if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
    return r.json();
  }
  // котирувальні валюти Binance Spot, які показуємо (порядок важливий: довші першими)
  const QUOTE_RE = /(FDUSD|USDT|USDC|BTC|ETH|BNB)$/;
  const QMAP = new Map(); // точна котирувальна валюта з exchangeInfo (EUR, TRY, BRL, …)
  const setQuotes = l => { for (const x of l) if (x && x[2]) QMAP.set(x[0], x[2]); };
  const quote = sym => { const s = String(sym); if (QMAP.has(s)) return QMAP.get(s); const m = s.match(QUOTE_RE); return m && m[1] !== s ? m[1] : 'USDT'; };
  const base = sym => { const s = String(sym), q = quote(s); return s.endsWith(q) && s.length > q.length ? s.slice(0, -q.length) : s; };
  const isUsd = sym => /(USDT|USDC|FDUSD)$/.test(String(sym));

  /* ---------- Binance ---------- */
  const BN = { spot: ['https://api.binance.com/api/v3', 'https://data-api.binance.vision/api/v3', 'https://api-gcp.binance.com/api/v3', 'https://api4.binance.com/api/v3'], futures: ['https://fapi.binance.com/fapi/v1'] };
  /* Binance недоступний або перевантажений (429/418/5xx/мережа) → ті самі дані з резервних бірж у форматі Binance:
     спершу Bybit, потім OKX. Так графіки, список монет, індекси й бульбашки працюють далі. */
  const FB = { via: null, at: 0 };
  const noteFb = via => { const was = FB.via; FB.via = via; FB.at = Date.now(); if (was !== via) try { window.dispatchEvent(new CustomEvent('tckr-fallback', { detail: { via } })); } catch (e) {} };
  async function bn(mkt, path, noFb) {
    let err;
    for (const h of BN[mkt]) {
      try { const r = await j(h + path); if (FB.via && Date.now() - FB.at > 60000) { FB.via = null; } return r; }
      catch (e) { err = e; if (e.status === 400) break; }
    }
    if (noFb || (err && err.status === 400)) throw err;
    const alt = await bnFallback(mkt, path).catch(() => null);
    if (alt) return alt;
    throw err;
  }
  const BN2BY = { '1m': '1', '3m': '3', '5m': '5', '15m': '15', '30m': '30', '1h': '60', '2h': '120', '4h': '240', '6h': '360', '12h': '720', '1d': 'D', '1w': 'W', '1M': 'M' };
  const BN2OK = { '1m': '1m', '3m': '3m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1H', '2h': '2H', '4h': '4H', '6h': '6Hutc', '12h': '12Hutc', '1d': '1Dutc', '1w': '1Wutc', '1M': '1Mutc' };
  const tickRow = (symbol, last, open, vol) => ({ symbol, lastPrice: String(last), openPrice: String(open), priceChangePercent: String(open ? (last - open) / open * 100 : 0), quoteVolume: String(vol || 0), price: String(last) });
  async function bnFallback(mkt, path) {
    const u = new URL('https://x' + path), q = u.searchParams, p = u.pathname, cat = mkt === 'futures' ? 'linear' : 'spot';
    if (p === '/klines') {
      const sym = q.get('symbol'), iv = q.get('interval'), lim = Math.min(1000, +q.get('limit') || 500), end = q.get('endTime');
      if (BN2BY[iv]) try {
        const d = await j(`https://api.bybit.com/v5/market/kline?category=${cat}&symbol=${encodeURIComponent(sym)}&interval=${BN2BY[iv]}&limit=${lim}` + (end ? `&end=${end}` : ''));
        if (d.retCode === 0 && d.result && d.result.list && d.result.list.length) { noteFb('Bybit'); return d.result.list.map(k => [+k[0], k[1], k[2], k[3], k[4], k[5]]).reverse(); }
      } catch (e) {}
      if (BN2OK[iv] && (mkt !== 'futures' || /USDT$/.test(sym))) {
        const inst = okInst(sym, mkt), ep = end ? 'history-candles' : 'candles', l2 = end ? 100 : Math.min(300, lim);
        const d = await j(`https://www.okx.com/api/v5/market/${ep}?instId=${inst}&bar=${BN2OK[iv]}&limit=${l2}` + (end ? `&after=${+end + 1}` : ''));
        if (d.code === '0' && d.data && d.data.length) { noteFb('OKX'); return d.data.map(x => [+x[0], x[1], x[2], x[3], x[4], String(+(mkt === 'futures' ? x[6] : x[5]))]).reverse(); }
      }
      return null;
    }
    if (p === '/ticker/24hr' || p === '/ticker/price') {
      const one = q.get('symbol'), many = q.get('symbols') ? JSON.parse(q.get('symbols')) : null;
      try {
        const d = await j(`https://api.bybit.com/v5/market/tickers?category=${cat}` + (one ? `&symbol=${encodeURIComponent(one)}` : ''));
        if (d.retCode === 0 && d.result && d.result.list) {
          let rows = d.result.list.map(x => tickRow(x.symbol, +x.lastPrice, +x.prevPrice24h, +x.turnover24h));
          if (many) { const set = new Set(many); rows = rows.filter(r => set.has(r.symbol)); }
          if (rows.length) { noteFb('Bybit'); return one ? rows[0] : rows; }
        }
      } catch (e) {}
      const d = await j(`https://www.okx.com/api/v5/market/tickers?instType=${mkt === 'futures' ? 'SWAP' : 'SPOT'}`);
      if (d.code !== '0' || !d.data) return null;
      let rows = d.data.map(x => { const id = x.instId.split('-'), sym = id[0] + id[1]; return id[1] && (mkt !== 'futures' || (id[1] === 'USDT' && id[2] === 'SWAP')) ? tickRow(sym, +x.last, +x.open24h, mkt === 'futures' ? +x.volCcy24h * +x.last : +x.volCcy24h) : null; }).filter(Boolean);
      if (one) rows = rows.filter(r => r.symbol === one); else if (many) { const set = new Set(many); rows = rows.filter(r => set.has(r.symbol)); }
      if (!rows.length) return null;
      noteFb('OKX'); return one ? rows[0] : rows;
    }
    return null;
  }
  // історія з кількох сторінок (для нестандартних таймфреймів потрібно більше базових свічок)
  async function binanceBars(mkt, sym, interval, need) {
    let out = [], end = null;
    for (let p = 0; p < 6 && out.length < need; p++) {
      const a = await bn(mkt, `/klines?symbol=${encodeURIComponent(sym)}&interval=${TF.bn(interval)}&limit=1000` + (end ? `&endTime=${end}` : ''));
      if (!a.length) break;
      out = a.map(k => ({ t: k[0] / 1000, o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5] })).concat(out);
      if (a.length < 1000) break;
      end = a[0][0] - 1;
    }
    return out;
  }

  /* ---------- Bybit ---------- */
  const BY = { '1m': '1', '3m': '3', '5m': '5', '15m': '15', '30m': '30', '1h': '60', '2h': '120', '4h': '240', '6h': '360', '12h': '720', '1D': 'D', '1W': 'W', '1M': 'M' };
  const BYS = { '1m': 60, '3m': 180, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '2h': 7200, '4h': 14400, '6h': 21600, '12h': 43200, '1D': 86400, '1W': 604800, '1M': 2592000 };
  const byCat = mkt => (mkt === 'futures' ? 'linear' : 'spot');
  async function bybitVol(mkt, sym, tfStr) {
    const pl = TF.plan(tfStr, BYS);
    const d = await j(`https://api.bybit.com/v5/market/kline?category=${byCat(mkt)}&symbol=${encodeURIComponent(sym)}&interval=${BY[pl.base]}&limit=1000`);
    if (d.retCode !== 0 || !d.result || !d.result.list) return null;
    const bars = d.result.list.map(k => ({ t: +k[0] / 1000, o: 0, h: 0, l: 0, c: 0, v: +k[5] })).reverse();
    return pl.k === 1 ? bars : TF.resample(bars, tfStr);
  }

  /* ---------- OKX ---------- */
  const OK = { '1m': '1m', '3m': '3m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1H', '2h': '2H', '4h': '4H', '6h': '6Hutc', '12h': '12Hutc', '1D': '1Dutc', '1W': '1Wutc', '1M': '1Mutc' };
  const okInst = (sym, mkt) => `${base(sym)}-${mkt === 'futures' ? 'USDT' : quote(sym)}${mkt === 'futures' ? '-SWAP' : ''}`;
  async function okxVol(mkt, sym, tfStr) {
    if (mkt === 'futures' && !/USDT$/.test(sym)) return null;
    const pl = TF.plan(tfStr, BYS);
    const d = await j(`https://www.okx.com/api/v5/market/candles?instId=${okInst(sym, mkt)}&bar=${OK[pl.base]}&limit=300`);
    if (d.code !== '0') return null;
    // спот: vol у базовій монеті (індекс 5); своп: базова монета в індексі 6
    const bars = d.data.map(k => ({ t: +k[0] / 1000, o: 0, h: 0, l: 0, c: 0, v: +(mkt === 'futures' ? k[6] : k[5]) })).reverse();
    return pl.k === 1 ? bars : TF.resample(bars, tfStr);
  }
  let okCt = null; // розмір контракту OKX для свопів
  async function okxCtVal() {
    if (okCt) return okCt;
    try { const c = JSON.parse(localStorage.getItem('tckr_okct') || 'null'); if (c && Date.now() - c.ts < 864e5) return (okCt = c.m); } catch (e) {}
    const d = await j('https://www.okx.com/api/v5/public/instruments?instType=SWAP');
    const m = {};
    for (const x of d.data || []) if (x.settleCcy === 'USDT') m[x.instId] = +x.ctVal;
    try { localStorage.setItem('tckr_okct', JSON.stringify({ ts: Date.now(), m })); } catch (e) {}
    return (okCt = m);
  }

  /* ---------- додаткові біржі через наш проксі /api/xt (тікер) і /api/xk (свічки) ---------- */
  const XEX = ['bitget', 'mexc', 'bingx', 'whitebit', 'weex', 'upbit', 'kraken', 'coinbase'];
  const XN = { bitget: 'Bitget', mexc: 'MEXC', bingx: 'BingX', whitebit: 'WhiteBIT', weex: 'WEEX', upbit: 'Upbit', kraken: 'Kraken', coinbase: 'Coinbase' };
  const XSPOT = { upbit: 1, kraken: 1, coinbase: 1 };
  const S9 = { '1m': 60, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '4h': 14400, '1D': 86400, '1W': 604800, '1M': 2592000 };
  const XSUP = { coinbase: { '1m': 60, '5m': 300, '15m': 900, '1h': 3600, '1D': 86400 }, kraken: { '1m': 60, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '4h': 14400, '1D': 86400, '1W': 604800 }, weex: { '1m': 60, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '4h': 14400, '1D': 86400, '1W': 604800 } };
  const xSup = ex => XSUP[ex] || S9;
  const xOk = (ex, mkt) => !(mkt === 'futures' && XSPOT[ex]);
  const xq = (ex, mkt, sym) => `ex=${ex}&mkt=${mkt}&b=${encodeURIComponent(base(sym).toUpperCase())}&q=${encodeURIComponent(mkt === 'futures' ? 'USDT' : quote(sym).toUpperCase())}`;
  /* Bitget і WEEX блокують запити з серверів Cloudflare — для них, якщо проксі не відповів, ходимо напряму з браузера */
  const BG = { s: { '1m': '1min', '5m': '5min', '15m': '15min', '30m': '30min', '1h': '1h', '4h': '4h', '1D': '1day', '1W': '1week', '1M': '1M' }, f: { '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1H', '4h': '4H', '1D': '1D', '1W': '1W', '1M': '1M' } };
  const XD = {
    bitget: {
      t: async (mkt, b, q) => { const fut = mkt === 'futures', d = await j(fut ? `https://api.bitget.com/api/v2/mix/market/ticker?symbol=${b}USDT&productType=USDT-FUTURES` : `https://api.bitget.com/api/v2/spot/market/tickers?symbol=${b}${q}`), x = d.data[0]; return { p: +x.lastPr, v: +x.quoteVolume || +x.usdtVolume || 0 }; },
      k: async (mkt, b, q, tf, n) => { const fut = mkt === 'futures', iv = BG[fut ? 'f' : 's'][tf]; if (!iv) return [];
        const d = await j(fut ? `https://api.bitget.com/api/v2/mix/market/candles?symbol=${b}USDT&productType=USDT-FUTURES&granularity=${iv}&limit=${Math.min(n, 1000)}` : `https://api.bitget.com/api/v2/spot/market/candles?symbol=${b}${q}&granularity=${iv}&limit=${Math.min(n, 1000)}`);
        return (d.data || []).map(k => ({ t: +k[0] / 1000, o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5] })).sort((a, c) => a.t - c.t); }
    }
    ,weex: {
      t: async (mkt, b, q) => { if (mkt === 'futures') { const x = await j(`https://api-contract.weex.com/capi/v2/market/ticker?symbol=cmt_${b.toLowerCase()}usdt`); const d = x.data || x; return { p: +d.last, v: +d.volume_24h || 0 }; }
        const x = await j(`https://api-spot.weex.com/api/v3/market/ticker/24hr?symbol=${b}${q}`), d = Array.isArray(x) ? x[0] : (x.data || x); return { p: +d.lastPrice, v: +d.quoteVolume || 0 }; },
      k: async (mkt, b, q, tf, n) => { const iv = { '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', '4h': '4h', '1D': '1d', '1W': '1w' }[tf]; if (!iv) return [];
        if (mkt === 'futures') { const x = await j(`https://api-contract.weex.com/capi/v2/market/candles?symbol=cmt_${b.toLowerCase()}usdt&granularity=${iv}&limit=${Math.min(n, 1000)}`); return (x.data || x || []).map(k => ({ t: +k[0] / 1000, o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5] })).sort((a, c) => a.t - c.t); }
        const x = await j(`https://api-spot.weex.com/api/v3/market/klines?symbol=${b}${q}&interval=${iv}&limit=${Math.min(n, 1000)}`); return (x.data || x || []).map(k => ({ t: +k[0] / 1000, o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5] })).sort((a, c) => a.t - c.t); }
    }
  };
  async function xBars(ex, mkt, sym, baseTf, n) {
    try {
      const r = await fetch(`/api/xk?${xq(ex, mkt, sym)}&tf=${encodeURIComponent(baseTf)}&n=${n}`); if (!r.ok) throw new Error(XN[ex]);
      const d = await r.json(); return (d.bars || []).map(k => ({ t: k[0], o: k[1], h: k[2], l: k[3], c: k[4], v: k[5] }));
    } catch (e) { if (XD[ex]) return XD[ex].k(mkt, base(sym).toUpperCase(), quote(sym).toUpperCase(), baseTf, n); throw e; }
  }
  async function xTick(ex, mkt, sym) {
    try { const r = await fetch(`/api/xt?${xq(ex, mkt, sym)}`); if (!r.ok) throw new Error(XN[ex]); const d = await r.json(); return { p: +d.p, v: +d.v || 0 }; }
    catch (e) { if (XD[ex]) return XD[ex].t(mkt, base(sym).toUpperCase(), quote(sym).toUpperCase()); throw e; }
  }

  // повні свічки окремої біржі (Bybit / OKX): базові свічки + план ресемплінгу
  const okRow = (k, mkt) => ({ t: +k[0] / 1000, o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +(mkt === 'futures' ? k[6] : k[5]) });
  async function exBars(ex, mkt, sym, tfStr, need) {
    if (XEX.includes(ex)) { const pl = TF.plan(tfStr, xSup(ex)); return { pl, bars: await xBars(ex, mkt, sym, pl.base, 1000) }; }
    const pl = TF.plan(tfStr, BYS);
    let out = [];
    if (ex === 'bybit') {
      let end = null;
      for (let p = 0; p < 6 && out.length < need; p++) {
        const d = await j(`https://api.bybit.com/v5/market/kline?category=${byCat(mkt)}&symbol=${encodeURIComponent(sym)}&interval=${BY[pl.base]}&limit=1000` + (end ? `&end=${end}` : ''));
        if (d.retCode !== 0 || !d.result) throw new Error(d.retMsg || 'Bybit');
        const a = d.result.list || [];
        if (!a.length) break;
        out = a.map(k => ({ t: +k[0] / 1000, o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5] })).reverse().filter(x => !out.length || x.t < out[0].t).concat(out);
        if (a.length < 1000) break;
        end = +a[a.length - 1][0] - 1;
      }
    } else if (ex === 'okx') {
      const inst = okInst(sym, mkt);
      let after = null;
      for (let p = 0; p < 10 && out.length < need; p++) {
        const path = p ? 'history-candles' : 'candles', lim = p ? 100 : 300;
        const d = await j(`https://www.okx.com/api/v5/market/${path}?instId=${inst}&bar=${OK[pl.base]}&limit=${lim}` + (after ? `&after=${after}` : ''));
        if (d.code !== '0') throw new Error(d.msg || 'OKX');
        const a = d.data || [];
        if (!a.length) break;
        out = a.map(k => okRow(k, mkt)).reverse().filter(x => !out.length || x.t < out[0].t).concat(out);
        after = a[a.length - 1][0];
      }
    }
    return { pl, bars: out };
  }
  // останні базові свічки для оновлення в реальному часі
  async function exLast(ex, mkt, sym, base) {
    if (XEX.includes(ex)) return xBars(ex, mkt, sym, base, 2);
    if (ex === 'bybit') {
      const d = await j(`https://api.bybit.com/v5/market/kline?category=${byCat(mkt)}&symbol=${encodeURIComponent(sym)}&interval=${BY[base]}&limit=2`);
      return (d.result.list || []).map(k => ({ t: +k[0] / 1000, o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5] })).reverse();
    }
    const d = await j(`https://www.okx.com/api/v5/market/candles?instId=${okInst(sym, mkt)}&bar=${OK[base]}&limit=2`);
    return (d.data || []).map(k => okRow(k, mkt)).reverse();
  }

  // додатковий обсяг з Bybit і OKX: Map(час свічки → обсяг у базовій монеті)
  async function extraVolume(mkt, sym, tfStr) {
    const m = new Map(), used = [];
    const xs = XEX.filter(e => xOk(e, mkt));
    const xv = ex => { const pl = TF.plan(tfStr, xSup(ex)); return xBars(ex, mkt, sym, pl.base, 300).then(b => (pl.k === 1 ? b : TF.resample(b, tfStr))); };
    const rs = await Promise.allSettled([bybitVol(mkt, sym, tfStr), okxVol(mkt, sym, tfStr), ...xs.map(xv)]), names = ['Bybit', 'OKX', ...xs.map(e => XN[e])];
    const lastC = rs.map((r, i) => (i > 1 && r.status === 'fulfilled' && r.value && r.value.length ? r.value[r.value.length - 1].c : null)), cs = lastC.filter(Boolean).sort((x, y) => x - y), med = cs.length ? cs[cs.length >> 1] : null;
    rs.forEach((r, i) => {
      if (r.status !== 'fulfilled' || !r.value || !r.value.length) return;
      if (i > 1 && med && Math.abs(lastC[i] / med - 1) > 0.05) return;
      used.push(names[i]);
      for (const b of r.value) m.set(b.t, (m.get(b.t) || 0) + b.v);
    });
    return { map: m, used };
  }

  // ціни й обсяг за 24 год на кожній біржі
  async function tickers(mkt, sym) {
    const fut = mkt === 'futures';
    const [b, y, o] = await Promise.allSettled([
      bn(mkt, `/ticker/24hr?symbol=${encodeURIComponent(sym)}`, true).then(x => ({ p: +x.lastPrice, v: +x.quoteVolume })),
      j(`https://api.bybit.com/v5/market/tickers?category=${byCat(mkt)}&symbol=${encodeURIComponent(sym)}`).then(x => { const r = x.result.list[0]; return { p: +r.lastPrice, v: +r.turnover24h }; }),
      j(`https://www.okx.com/api/v5/market/ticker?instId=${okInst(sym, mkt)}`).then(x => { const r = x.data[0]; return { p: +r.last, v: fut ? +r.volCcy24h * +r.last : +r.volCcy24h }; })
    ]);
    const ok = r => (r.status === 'fulfilled' && isFinite(r.value.p) && r.value.p > 0 ? r.value : null);
    const out = { Binance: ok(b), Bybit: ok(y), OKX: ok(o) }, xs = XEX.filter(e => xOk(e, mkt)), xr = await Promise.allSettled(xs.map(e => xTick(e, mkt, sym)));
    const ref = (out.Binance || out.Bybit || out.OKX || {}).p;
    xs.forEach((e, i) => { const v = ok(xr[i]); out[XN[e]] = v && (!ref || Math.abs(v.p / ref - 1) < 0.05) ? v : null; }); // інша монета з тим самим тікером — відкидаємо
    return out;
  }

  /* ---------- стакани ---------- */
  // глибокий стакан для «найбільших ордерів» (рідше, бо важкі запити): Binance до 5000 рівнів, OKX books-full до 5000
  async function deepBooks(mkt, sym) {
    const fut = mkt === 'futures';
    const ct = fut ? await okxCtVal().catch(() => ({})) : {};
    const inst = okInst(sym, mkt);
    const conv = (arr, k = 1) => arr.map(x => [+x[0], +x[1] * k]);
    const q = quote(sym), cbBase = !fut && /^(USDT|USDC|FDUSD)$/.test(q) ? base(sym).replace(/^1000+/, '') : null; // Coinbase — лише спот
    const cb = cbBase ? fetch('/api/deepbook/' + encodeURIComponent(cbBase)).then(r => (r.ok ? r.json() : null)).catch(() => null) : Promise.resolve(null);
    const [b, y, o] = await Promise.allSettled([
      bn(mkt, `/depth?symbol=${encodeURIComponent(sym)}&limit=${fut ? 1000 : 5000}`).then(x => ({ bids: conv(x.bids), asks: conv(x.asks) })),
      j(`https://api.bybit.com/v5/market/orderbook?category=${byCat(mkt)}&symbol=${encodeURIComponent(sym)}&limit=${fut ? 500 : 200}`).then(x => ({ bids: conv(x.result.b), asks: conv(x.result.a) })),
      j(`https://www.okx.com/api/v5/market/books-full?instId=${inst}&sz=5000`).then(x => { const k = fut ? ct[inst] || 0 : 1; if (!k) throw 0; const d = x.data[0]; return { bids: conv(d.bids, k), asks: conv(d.asks, k) }; })
    ]);
    const out = {};
    [['Binance', b], ['Bybit', y], ['OKX', o]].forEach(([n, r]) => { if (r.status === 'fulfilled' && r.value.bids.length) out[n] = r.value; });
    const c = await cb; if (c && c.bids && c.bids.length) out.Coinbase = { bids: c.bids, asks: c.asks };
    return out;
  }
  async function books(mkt, sym) {
    const fut = mkt === 'futures';
    const ct = fut ? await okxCtVal().catch(() => ({})) : {};
    const inst = okInst(sym, mkt);
    const conv = (arr, k = 1) => arr.map(x => [+x[0], +x[1] * k]);
    const [b, y, o] = await Promise.allSettled([
      bn(mkt, `/depth?symbol=${encodeURIComponent(sym)}&limit=500`).then(x => ({ bids: conv(x.bids), asks: conv(x.asks) })),
      j(`https://api.bybit.com/v5/market/orderbook?category=${byCat(mkt)}&symbol=${encodeURIComponent(sym)}&limit=${fut ? 500 : 200}`).then(x => ({ bids: conv(x.result.b), asks: conv(x.result.a) })),
      j(`https://www.okx.com/api/v5/market/books?instId=${inst}&sz=400`).then(x => { const k = fut ? ct[inst] || 0 : 1; if (!k) throw 0; const d = x.data[0]; return { bids: conv(d.bids, k), asks: conv(d.asks, k) }; })
    ]);
    const out = {};
    [['Binance', b], ['Bybit', y], ['OKX', o]].forEach(([n, r]) => { if (r.status === 'fulfilled' && r.value.bids.length) out[n] = r.value; });
    return out;
  }

  /* ---------- DEX ---------- */
  const CH = { ethereum: 'eth', solana: 'solana', base: 'base', arbitrum: 'arbitrum', bsc: 'bsc' };
  const ALIAS = { BTC: ['BTC', 'WBTC', 'CBBTC', 'BTCB'], ETH: ['ETH', 'WETH'], BNB: ['BNB', 'WBNB'], SOL: ['SOL', 'WSOL'] };
  async function dexSearch(q) {
    const d = await j('https://api.dexscreener.com/latest/dex/search?q=' + encodeURIComponent(q));
    return (d.pairs || []).filter(p => CH[p.chainId] && p.priceUsd);
  }
  const QUOTES = ['USDC', 'USDT', 'USDC.E', 'USDBC', 'DAI', 'FDUSD', 'USD1', 'WETH', 'ETH', 'SOL', 'WSOL', 'WBNB', 'BNB', 'WBTC', 'CBBTC'];
  // шукаємо і сам тікер, і його «обгортки» (WBTC, cbBTC, WETH…), бо в DEX торгують саме ними
  async function dexFind(sym) {
    const b = base(sym).toUpperCase(), qs = [...new Set([b, b + ' USDC', ...(ALIAS[b] || []).filter(x => x !== b)])].slice(0, 4);
    const rs = await Promise.allSettled(qs.map(dexSearch)), seen = new Map();
    for (const r of rs) if (r.status === 'fulfilled') for (const p of r.value) seen.set(p.chainId + p.pairAddress, p);
    return [...seen.values()];
  }
  // відсіюємо підробки з тим самим тікером: лише ліквідні пари до стейблів чи основних токенів, ціна поруч з еталоном
  function matchPairs(pairs, sym, ref) {
    const b = base(sym).toUpperCase(), names = ALIAS[b] || [b];
    let ps = pairs.filter(p => names.includes(String(p.baseToken.symbol).toUpperCase()) && QUOTES.includes(String(p.quoteToken.symbol).toUpperCase()) && String(p.quoteToken.symbol).toUpperCase() !== String(p.baseToken.symbol).toUpperCase() && p.liquidity && p.liquidity.usd > 50000);
    if (!ref && ps.length) { // без ціни CEX беремо медіану, зважену на ліквідність
      const s = ps.slice().sort((a, c) => a.priceUsd - c.priceUsd), tot = s.reduce((x, p) => x + p.liquidity.usd, 0);
      let acc = 0; for (const p of s) { acc += p.liquidity.usd; if (acc >= tot / 2) { ref = +p.priceUsd; break; } }
    }
    if (ref) ps = ps.filter(p => Math.abs(+p.priceUsd - ref) / ref <= 0.05);
    return ps.sort((a, c) => c.liquidity.usd - a.liquidity.usd);
  }
  // середньозважена за обсягом ціна DEX і сумарний обсяг за 24 год
  async function dexStats(sym, ref) {
    const ps = matchPairs(await dexFind(sym), sym, ref).slice(0, 25);
    if (!ps.length) return null;
    let pv = 0, v = 0;
    for (const p of ps) { const vol = (p.volume && p.volume.h24) || 0; pv += +p.priceUsd * vol; v += vol; }
    return { price: v ? pv / v : +ps[0].priceUsd, vol: v, top: ps[0], n: ps.length };
  }
  const GK = { '1m': ['minute', 1], '5m': ['minute', 5], '15m': ['minute', 15], '1h': ['hour', 1], '4h': ['hour', 4], '12h': ['hour', 12], '1D': ['day', 1] };
  const GKS = { '1m': 60, '5m': 300, '15m': 900, '1h': 3600, '4h': 14400, '12h': 43200, '1D': 86400 };
  async function geckoBars(pair, tfStr) {
    const pl = TF.plan(tfStr, GKS), [unit, agg] = GK[pl.base];
    const d = await j(`https://api.geckoterminal.com/api/v2/networks/${CH[pair.chainId]}/pools/${pair.pairAddress}/ohlcv/${unit}?aggregate=${agg}&limit=1000&currency=usd`);
    const bars = d.data.attributes.ohlcv_list.map(k => ({ t: +k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5] })).sort((a, b) => a.t - b.t);
    return pl.k === 1 ? bars : TF.resample(bars, tfStr);
  }
  const chainName = id => ({ ethereum: 'Ethereum', solana: 'Solana', base: 'Base', arbitrum: 'Arbitrum', bsc: 'BSC' }[id] || id);

  /* Фандінг: історія Binance + Bybit + OKX, зведена до 8-годинних вікон і зважена на відкритий інтерес (OI) кожної біржі.
     Ставки з 1h/4h-інтервалами перераховуються на 8h. Останнє вікно — поточна (ще не виплачена) ставка. Кеш 5 хв. */
  const FCACHE = new Map();
  async function funding(base) {
    const k = String(base).toUpperCase(), hit = FCACHE.get(k);
    if (hit && Date.now() - hit.at < 300000) return hit.p;
    const p = (async () => {
      const sym = k + 'USDT', inst = k + '-USDT-SWAP', W8 = 28800;
      const st = await Promise.allSettled([
        j(`https://fapi.binance.com/fapi/v1/fundingRate?symbol=${sym}&limit=1000`),
        j(`https://api.bybit.com/v5/market/funding/history?category=linear&symbol=${sym}&limit=200`),
        j(`https://www.okx.com/api/v5/public/funding-rate-history?instId=${inst}&limit=100`),
        j(`https://fapi.binance.com/fapi/v1/premiumIndex?symbol=${sym}`),
        j(`https://api.bybit.com/v5/market/tickers?category=linear&symbol=${sym}`),
        j(`https://www.okx.com/api/v5/public/funding-rate?instId=${inst}`),
        j(`https://fapi.binance.com/fapi/v1/openInterest?symbol=${sym}`),
        j(`https://www.okx.com/api/v5/public/open-interest?instType=SWAP&instId=${inst}`)]);
      const v = i => st[i].status === 'fulfilled' ? st[i].value : null;
      const lists = {
        bn: (v(0) || []).map(x => [Math.floor(+x.fundingTime / 1000), +x.fundingRate]),
        by: ((v(1) || {}).result || {}).list ? v(1).result.list.map(x => [Math.floor(+x.fundingRateTimestamp / 1000), +x.fundingRate]) : [],
        ok: ((v(2) || {}).data || []).map(x => [Math.floor(+x.fundingTime / 1000), +x.realizedRate || +x.fundingRate])
      };
      const byT = (((v(4) || {}).result || {}).list || [])[0] || null, px = byT ? +byT.lastPrice : 0;
      const oi = { bn: v(6) && px ? +v(6).openInterest * px : 0, by: byT ? +byT.openInterestValue : 0, ok: ((v(7) || {}).data || [])[0] ? +v(7).data[0].oiUsd : 0 };
      const now = Math.floor(Date.now() / 1000), cur = Math.floor(now / W8) * W8;
      const live = { bn: v(3) ? +v(3).lastFundingRate : null, by: byT ? +byT.fundingRate : null, ok: ((v(5) || {}).data || [])[0] ? +v(5).data[0].fundingRate : null };
      const agg = new Map(), used = [];
      for (const ex of ['bn', 'by', 'ok']) {
        const L = lists[ex].filter(x => isFinite(x[0]) && isFinite(x[1])).sort((a, b) => a[0] - b[0]);
        if (!L.length && live[ex] == null) continue;
        let iv = W8; if (L.length > 3) { const d = []; for (let i = 1; i < L.length; i++) d.push(L[i][0] - L[i - 1][0]); d.sort((a, b) => a - b); iv = d[d.length >> 1] || W8; }
        const sc = W8 / Math.max(3600, Math.min(W8, iv)), w = oi[ex] > 0 ? oi[ex] : 1;
        const b = new Map(); for (const [t, r] of L) { const key = Math.floor((t - 1) / W8) * W8; const o = b.get(key) || [0, 0]; o[0] += r * sc; o[1]++; b.set(key, o); }
        if (live[ex] != null && isFinite(live[ex])) b.set(cur, [live[ex] * sc, 1]);
        for (const [key, o] of b) { const a = agg.get(key) || [0, 0]; a[0] += o[0] / o[1] * w; a[1] += w; agg.set(key, a); }
        used.push(ex);
      }
      const data = [...agg.entries()].sort((a, b) => a[0] - b[0]).map(([t, a]) => [t, a[0] / a[1]]);
      return { data, used, cur };
    })();
    FCACHE.set(k, { at: Date.now(), p });
    p.catch(() => FCACHE.delete(k));
    return p;
  }

  T.src = { XEX, XN, XSPOT, funding, FB, deepBooks, binanceBars, exBars, exLast, setQuotes, bn, extraVolume, tickers, books, okxCtVal, dexSearch, dexFind, matchPairs, dexStats, geckoBars, chainName, base, quote, isUsd, CH };
})();
