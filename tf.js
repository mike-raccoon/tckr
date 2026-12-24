/* TCKR — таймфрейми: каталог, нестандартні інтервали, ресемплінг свічок на клієнті */
(function () {
  const T = (window.TCKR = window.TCKR || {});
  const U = { m: 60, h: 3600, D: 86400, W: 604800, M: 2592000, Y: 31104000 };
  // Нативні інтервали Binance (ключ — наша назва, значення — секунди)
  const NATIVE = { '1m': 60, '3m': 180, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '2h': 7200, '4h': 14400, '6h': 21600, '8h': 28800, '12h': 43200, '1D': 86400, '3D': 259200, '1W': 604800, '1M': 2592000 };
  const BN = { '1D': '1d', '3D': '3d', '1W': '1w', '1M': '1M' };
  const GROUPS = [
    ['tfg_min', ['1m', '3m', '5m', '15m', '30m', '45m']],
    ['tfg_hour', ['1h', '2h', '3h', '4h', '6h', '8h', '12h']],
    ['tfg_day', ['1D', '3D', '1W', '1M', '1Y']]
  ];
  function parse(tf) {
    const m = /^(\d{1,3})(m|h|D|W|M|Y)$/.exec(String(tf));
    if (!m) return null;
    const n = +m[1], u = m[2];
    return n > 0 ? { n, u, sec: n * U[u] } : null;
  }
  // міграція старих назв 1d/1w → 1D/1W
  function norm(tf) {
    tf = String(tf || '1h');
    if (/^\d+d$/.test(tf)) return tf.slice(0, -1) + 'D';
    if (/^\d+w$/.test(tf)) return tf.slice(0, -1) + 'W';
    return parse(tf) ? tf : '1h';
  }
  const sec = tf => (parse(tf) || { sec: 3600 }).sec;
  const isNative = tf => tf in NATIVE;
  // Найбільший нативний інтервал, на який ділиться потрібний; k — скільки базових свічок в одній
  function plan(tf, natives) {
    natives = natives || NATIVE;
    if (tf in natives) return { base: tf, k: 1, native: true };
    { const p = parse(tf); if (p && p.u === 'Y' && '1M' in natives) return { base: '1M', k: 12 * p.n, native: false }; } // рік = 12 календарних місяців
    const s = sec(tf);
    const c = Object.keys(natives).filter(x => x !== '1M' && natives[x] < s && s % natives[x] === 0).sort((a, b) => natives[b] - natives[a]);
    const base = c[0] || Object.keys(natives)[0];
    return { base, k: s / natives[base], native: false };
  }
  // Початок свічки: внутрішньоденні інтервали відраховуються від 00:00 UTC кожного дня (як у TradingView)
  function bucket(t, tf) {
    const s = sec(tf), p = parse(tf);
    if (p && p.u === 'Y') { const y = new Date(t * 1000).getUTCFullYear(); return Date.UTC(y - (y % p.n), 0, 1) / 1000; } // календарні роки
    if (p && p.u === 'M') { const d = new Date(t * 1000), y = d.getUTCFullYear(), m = d.getUTCMonth(); return Date.UTC(y, m - (m % p.n), 1) / 1000; } // календарні місяці
    if (p && p.u === 'W') { const mon = t - ((Math.floor(t / 86400) + 3) % 7) * 86400; return Math.floor(mon / 86400) * 86400; } // тиждень з понеділка
    if (s < 86400) { const day = Math.floor(t / 86400) * 86400; return day + Math.floor((t - day) / s) * s; }
    return Math.floor(t / s) * s;
  }
  function resample(bars, tf) {
    const out = [];
    let cur = null;
    for (const x of bars) {
      const b = bucket(x.t, tf);
      if (!cur || cur.t !== b) { cur = { t: b, o: x.o, h: x.h, l: x.l, c: x.c, v: x.v }; out.push(cur); }
      else { if (x.h > cur.h) cur.h = x.h; if (x.l < cur.l) cur.l = x.l; cur.c = x.c; cur.v += x.v; }
    }
    return out;
  }
  function validCustom(n, u) { n = +n; return Number.isInteger(n) && n >= 1 && n <= 999 && ['m', 'h', 'D'].includes(u) && n * U[u] <= 30 * 86400; }
  T.tf = { NATIVE, GROUPS, parse, norm, sec, isNative, plan, bucket, resample, validCustom, bn: tf => BN[tf] || tf };
})();
