/* TCKR — ринкові індекси (TOTAL, TOTAL2, TOTAL3, OTHERS, BTC.D, ETH.D, USDT.D, OTHERS.D).
   Безкоштовного джерела історії капіталізації ринку немає, тому індекс будується так:
   кількість монет в обігу (CoinGecko, топ-100) × свічки пар до USDT на Binance → капіталізація кожної монети в часі.
   Стейблкоїни й монети без пари на Binance рахуються за поточною капіталізацією. Різниця між сумою і
   загальною капіталізацією ринку з CoinGecko додається як «решта альтів», що рухається разом з OTHERS.
   Останнє значення збігається з CoinGecko; історія — наближення (точність зазвичай у межах 1–2%). */
(function () {
  const T = window.TCKR = window.TCKR || {};
  const CG = 'https://api.coingecko.com/api/v3';
  const STABLE = new Set(['usdt', 'usdc', 'usde', 'dai', 'fdusd', 'usds', 'pyusd', 'tusd', 'usdd', 'usd1', 'rlusd', 'usdtb', 'gho', 'frax', 'lusd', 'usdx', 'usd0', 'eurc', 'busd', 'usdp', 'usdg', 'usdf', 'susd', 'crvusd', 'usdy', 'buidl']);
  const DUP = /(^|-)(wrapped|staked|bridged|liquid-staked)|(^w?st|^w)eth$|^(steth|wsteth|wbtc|weth|weeth|cbbtc|lbtc|rseth|ezeth|jitosol|msol|bnsol|reth|meth|susde|susds|wbeth|bsc-usd|solvbtc|tbtc|clbtc|bbtc|fbtc|lseth|oseth|cmeth)$/i;
  const LIST = [
    { id: 'TOTAL', kind: 'cap', en: 'Crypto total market cap', uk: 'Загальна капіталізація крипторинку' },
    { id: 'TOTAL2', kind: 'cap', ex: ['btc'], en: 'Total market cap excluding BTC', uk: 'Капіталізація без BTC' },
    { id: 'TOTAL3', kind: 'cap', ex: ['btc', 'eth'], en: 'Total market cap excluding BTC and ETH', uk: 'Капіталізація без BTC і ETH' },
    { id: 'OTHERS', kind: 'cap', top10: true, en: 'Market cap excluding top 10 coins', uk: 'Капіталізація без топ-10 монет' },
    { id: 'BTC.D', kind: 'dom', of: ['btc'], en: 'Bitcoin dominance, %', uk: 'Домінація біткоїна, %' },
    { id: 'ETH.D', kind: 'dom', of: ['eth'], en: 'Ethereum dominance, %', uk: 'Домінація Ethereum, %' },
    { id: 'USDT.D', kind: 'dom', of: ['usdt'], en: 'Tether dominance, %', uk: 'Домінація USDT, %' },
    { id: 'OTHERS.D', kind: 'dom', top10: true, en: 'Others dominance, %', uk: 'Домінація решти ринку, %' },
    { id: 'DXY', kind: 'ext', en: 'US Dollar Index (ICE DXY)', uk: 'Індекс долара США (ICE DXY)' },
  ];
  const BY = Object.fromEntries(LIST.map(x => [x.id, x]));
  const isIndex = s => !!BY[s];

  async function j(u) { const r = await fetch(u); if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; } return r.json(); }
  const ls = { get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };

  /* склад ринку: топ-100 монет і загальна капіталізація (кеш 1 год, фолбек — старий кеш) */
  let META = null;
  async function meta() {
    if (META && Date.now() - META.ts < 3600e3) return META;
    const c = ls.get('tckr_idx_meta2');
    if (c && Date.now() - c.ts < 3600e3) return (META = c);
    try {
      const [mk, gl] = await Promise.all([
        j(`${CG}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=100&page=1&sparkline=false`),
        j(`${CG}/global`),
      ]);
      const coins = mk.filter(x => x.market_cap > 0 && !DUP.test(x.id) && !DUP.test(x.symbol))
        .map(x => ({ s: String(x.symbol).toLowerCase(), cap: x.market_cap, px: x.current_price, sup: x.market_cap / (x.current_price || 1), ch: x.market_cap_change_percentage_24h }));
      const g = gl.data || {};
      META = { ts: Date.now(), coins, total: (g.total_market_cap || {}).usd || 0, dom: g.market_cap_percentage || {}, chg: g.market_cap_change_percentage_24h_usd };
      ls.set('tckr_idx_meta2', META);
      return META;
    } catch (e) {
      /* резерв: CoinPaprika (топ монет і глобальна капіталізація) */
      try {
        const [tk, gl] = await Promise.all([j('https://api.coinpaprika.com/v1/tickers?quotes=USD&limit=150'), j('https://api.coinpaprika.com/v1/global')]);
        const rows = (Array.isArray(tk) ? tk : []).filter(x => x.quotes && x.quotes.USD && x.quotes.USD.market_cap > 0).sort((a, b) => b.quotes.USD.market_cap - a.quotes.USD.market_cap);
        const coins = rows.filter(x => !DUP.test(x.symbol) && !DUP.test(String(x.id).replace(/^[a-z0-9]+-/, ''))).slice(0, 100)
          .map(x => { const u = x.quotes.USD; return { s: String(x.symbol).toLowerCase(), cap: u.market_cap, px: u.price, sup: u.market_cap / (u.price || 1), ch: u.market_cap_change_24h != null ? u.market_cap_change_24h : u.percent_change_24h }; });
        const total = +gl.market_cap_usd || coins.reduce((a, x) => a + x.cap, 0);
        if (!coins.length || !total) throw e;
        const capOf = s => (coins.find(x => x.s === s) || {}).cap || 0;
        META = { ts: Date.now(), src: 'paprika', coins, total, dom: { btc: +gl.bitcoin_dominance_percentage || capOf('btc') / total * 100, eth: capOf('eth') / total * 100, usdt: capOf('usdt') / total * 100 }, chg: +gl.market_cap_change_24h || null };
        ls.set('tckr_idx_meta2', META);
        return META;
      } catch (e2) { if (c) return (META = c); throw e; }
    }
  }

  /* свічки кожної монети (Binance USDT), спільна часова шкала по BTC */
  const CACHE = new Map();
  async function components(interval, need) {
    const key = interval + '|' + need, hit = CACHE.get(key);
    if (hit && Date.now() - hit.ts < 45000) return hit.v;
    const m = await meta(), SRC = T.src;
    const top = m.coins.slice(0, 60);
    const res = await Promise.allSettled(top.map(c => STABLE.has(c.s) ? Promise.resolve(null) : SRC.binanceBars('spot', c.s.toUpperCase() + 'USDT', interval, need)));
    const comps = top.map((c, i) => {
      const r = res[i], bars = r.status === 'fulfilled' && r.value && r.value.length ? r.value : null;
      return { ...c, rank: i, bars, map: bars ? new Map(bars.map(b => [b.t, b])) : null, sym: c.s.toUpperCase() + 'USDT' };
    });
    const btc = comps.find(c => c.s === 'btc');
    if (!btc || !btc.bars) throw new Error('btc bars');
    const covered = comps.reduce((a, c) => a + c.cap, 0);
    const v = { m, comps, times: btc.bars.map(b => b.t), rest: Math.max(0, m.total - covered) };
    CACHE.set(key, { ts: Date.now(), v });
    return v;
  }

  /* капіталізація монети на момент t: {o,h,l,c,v} */
  function capAt(c, t, last) {
    if (!c.bars) return { o: c.cap, h: c.cap, l: c.cap, c: c.cap, v: 0 };
    let b = c.map.get(t);
    if (!b) { // монета ще не торгувалась або пропуск: беремо найближчу відому
      b = last[c.s] || c.bars[0];
      const k = c.sup * b.c; return { o: k, h: k, l: k, c: k, v: 0 };
    }
    last[c.s] = b;
    return { o: c.sup * b.o, h: c.sup * b.h, l: c.sup * b.l, c: c.sup * b.c, v: (b.v || 0) * b.c };
  }
  const inSet = (def, c) => def.ex ? !def.ex.includes(c.s) : def.top10 ? c.rank >= 10 : true;
  const ofSet = (def, c) => def.of ? def.of.includes(c.s) : def.top10 ? c.rank >= 10 : false;

  /* DXY — зовнішній ряд через наш сервер (ICE, дані Yahoo Finance) */
  async function dxyBars(interval) { const d = await j('/api/dxy?tf=' + encodeURIComponent(interval)); return { bars: (d.bars || []).map(k => ({ t: k[0], o: k[1], h: k[2], l: k[3], c: k[4], v: 0 })), p: d.p }; }
  async function bars(id, interval, need) {
    const def = BY[id]; if (!def) throw new Error('unknown index');
    if (def.kind === 'ext') return (await dxyBars(interval)).bars.slice(-Math.max(need || 0, 300));
    const { comps, times, rest } = await components(interval, need);
    const last = {}, out = [];
    // «решта альтів» рухається пропорційно OTHERS
    const othNow = comps.filter(c => c.rank >= 10).reduce((a, c) => a + c.cap, 0) || 1;
    for (const t of times) {
      const tot = { o: 0, h: 0, l: 0, c: 0, v: 0 }, sel = { o: 0, h: 0, l: 0, c: 0, v: 0 }, oth = { o: 0, c: 0 };
      for (const c of comps) {
        const k = capAt(c, t, last);
        for (const f of ['o', 'h', 'l', 'c', 'v']) tot[f] += k[f];
        if (c.rank >= 10) { oth.o += k.o; oth.c += k.c; }
        if (def.kind === 'cap' ? inSet(def, c) : ofSet(def, c)) for (const f of ['o', 'h', 'l', 'c', 'v']) sel[f] += k[f];
      }
      const ro = rest * oth.o / othNow, rc = rest * oth.c / othNow;
      tot.o += ro; tot.c += rc; tot.h += Math.max(ro, rc); tot.l += Math.min(ro, rc);
      if (def.kind === 'cap' || def.top10) { sel.o += ro; sel.c += rc; sel.h += Math.max(ro, rc); sel.l += Math.min(ro, rc); }
      if (def.kind === 'cap') out.push({ t, o: sel.o, h: Math.max(sel.h, sel.o, sel.c), l: Math.min(sel.l, sel.o, sel.c), c: sel.c, v: sel.v });
      else {
        const o = sel.o / tot.o * 100, c = sel.c / tot.c * 100, h1 = sel.h / tot.h * 100, l1 = sel.l / tot.l * 100;
        out.push({ t, o, c, h: Math.max(o, c, h1, l1), l: Math.min(o, c, h1, l1), v: 0 });
      }
    }
    return out;
  }

  /* поточне значення: ціни Binance одним запитом */
  async function live(id, interval, need) {
    if ((BY[id] || {}).kind === 'ext') { const b = (await dxyBars(interval)).bars; return b[b.length - 1]; }
    const { comps } = await components(interval, need);
    const syms = comps.filter(c => c.bars).map(c => c.sym);
    const px = await T.src.bn('spot', '/ticker/price?symbols=' + encodeURIComponent(JSON.stringify(syms)));
    const pm = new Map(px.map(x => [x.symbol, +x.price]));
    comps.forEach(c => { if (c.bars && pm.has(c.sym)) { const b = c.bars[c.bars.length - 1]; const p = pm.get(c.sym); b.c = p; b.h = Math.max(b.h, p); b.l = Math.min(b.l, p); } });
    const all = await bars(id, interval, need);
    return all[all.length - 1];
  }

  /* для списку пошуку: значення й зміна з CoinGecko */
  async function snapshot() {
    const m = await meta(), d = m.dom || {}, tot = m.total;
    const capOf = s => (m.coins.find(c => c.s === s) || {}).cap || 0;
    const top10 = m.coins.slice(0, 10).reduce((a, c) => a + c.cap, 0);
    const v = {
      'TOTAL': tot, 'TOTAL2': tot - capOf('btc'), 'TOTAL3': tot - capOf('btc') - capOf('eth'), 'OTHERS': tot - top10,
      'BTC.D': d.btc, 'ETH.D': d.eth, 'USDT.D': d.usdt, 'OTHERS.D': tot ? (tot - top10) / tot * 100 : null,
    };
    // значення 24 години тому: капіталізація кожної монети з її зміною за добу
    const prev = cp => (cp.ch != null && isFinite(cp.ch) ? cp.cap / (1 + cp.ch / 100) : cp.cap);
    // загальна капа добу тому — за рухом топ-100 (так зміни індексів узгоджені між собою; глобальна зміна CoinGecko часто з іншою базою)
    const sumN = m.coins.reduce((a, c) => a + c.cap, 0), sumP = m.coins.reduce((a, c) => a + prev(c), 0);
    const totP = sumN > 0 && m.coins.some(c => c.ch != null) ? tot * sumP / sumN : null, capP = s => { const x = m.coins.find(c => c.s === s); return x ? prev(x) : 0; };
    const top10P = m.coins.slice(0, 10).reduce((a, c) => a + prev(c), 0);
    const p0 = totP == null ? {} : {
      'TOTAL': totP, 'TOTAL2': totP - capP('btc'), 'TOTAL3': totP - capP('btc') - capP('eth'), 'OTHERS': totP - top10P,
      'BTC.D': capP('btc') / totP * 100, 'ETH.D': capP('eth') / totP * 100, 'USDT.D': capP('usdt') / totP * 100, 'OTHERS.D': (totP - top10P) / totP * 100,
    };
    try { const d = (await dxyBars('1D')).bars; if (d.length > 1) { v.DXY = d[d.length - 1].c; p0.DXY = d[d.length - 2].c; } } catch (e) {}
    return Object.fromEntries(LIST.map(x => { const p = v[x.id], o = p0[x.id]; return [x.id, { p, o: o > 0 ? o : null, c: o > 0 && p != null ? (p / o - 1) * 100 : null }]; }));
  }

  T.idx = { LIST, isIndex, bars, live, snapshot, name: (id, lang) => (BY[id] || {})[lang === 'uk' ? 'uk' : 'en'] || id };
})();
