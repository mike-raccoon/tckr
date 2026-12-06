/* TCKR — інструменти малювання: реєстр, геометрія, рендер і хіт-тест.
   Об'єкт: {type, pts:[{t,p}], st:{c,co,fc,fo,w,s}}. Точки — час (сек) і ціна, тож фігури тримаються свічок. */
(function () {
  // згладжування лінії пензля (Чайкін, 2 проходи): без «сходинок» і зламів
  function smooth(P) {
    let a = P.filter(p => p && isFinite(p.x) && isFinite(p.y));
    if (a.length < 3) return a;
    for (let k = 0; k < 2; k++) {
      const r = [a[0]];
      for (let i = 0; i < a.length - 1; i++) { const p = a[i], q = a[i + 1]; r.push({ x: .75 * p.x + .25 * q.x, y: .75 * p.y + .25 * q.y }, { x: .25 * p.x + .75 * q.x, y: .25 * p.y + .75 * q.y }); }
      r.push(a[a.length - 1]); a = r;
    }
    return a;
  }
  const T = window.TCKR = window.TCKR || {};

  /* ---------- іконки (24×24, stroke) ---------- */
  const I = {
    trend: '<path d="M5 19L19 5"/><rect x="3" y="17" width="4" height="4"/><rect x="17" y="3" width="4" height="4"/>',
    ray: '<path d="M6 18L21 3"/><rect x="3" y="16" width="4" height="4"/><rect x="11" y="9" width="3" height="3"/>',
    info: '<path d="M4 18L18 6"/><rect x="2.5" y="16.5" width="3" height="3"/><rect x="16.5" y="4.5" width="3" height="3"/><path d="M13 15h8v6h-8z"/>',
    h: '<path d="M3 12h18"/><rect x="10" y="10" width="4" height="4"/>',
    hray: '<path d="M10 12h11"/><rect x="5" y="10" width="4" height="4"/>',
    vline: '<path d="M12 3v18"/><rect x="10" y="10" width="4" height="4"/>',
    cross: '<path d="M3 12h18M12 3v18"/><rect x="10" y="10" width="4" height="4"/>',
    pchan: '<path d="M3 15L15 3M9 21L21 9"/><path d="M6 18L18 6" stroke-dasharray="2 2"/>',
    regr: '<path d="M3 17L21 9M3 21L21 13M3 13L21 5" /><circle cx="7" cy="15" r="1"/><circle cx="12" cy="14" r="1"/><circle cx="17" cy="10" r="1"/>',
    dchan: '<path d="M3 9L21 3M3 15L21 21"/><path d="M3 9v6M21 3v18" stroke-dasharray="2 2"/>',
    fib: '<path d="M3 4h18M3 9h18M3 13h18M3 20h18"/>',
    frvp: '<path d="M4 3v18M4 6h8M4 10h15M4 14h11M4 18h6"/>',
    brush: '<path d="M3 20c3 0 4-2 4-4s2-3 3-2-1 4 2 4 6-9 9-14"/>',
    hilite: '<path d="M14 4l6 6-9 9H5v-6z"/><path d="M3 21h8"/>',
    arrowm: '<path d="M4 18L14 8l-2-2h7v7l-2-2L7 21z"/>',
    arrow: '<path d="M4 20L20 4M11 4h9v9"/>',
    aup: '<path d="M12 4l6 7h-4v9h-4v-9H6z"/>',
    adn: '<path d="M12 20l6-7h-4V4h-4v9H6z"/>',
    rect: '<rect x="4" y="6" width="16" height="12"/>',
    rrect: '<path d="M3 13l8-9 10 7-8 9z"/>',
    path: '<path d="M3 19l5-9 6 5 6-11"/><path d="M16 4h4v4"/>',
    circle: '<circle cx="12" cy="12" r="8"/>',
    ellipse: '<ellipse cx="12" cy="12" rx="9" ry="5.5" transform="rotate(-25 12 12)"/>',
    poly: '<path d="M4 17l4-12 9 3 3 9-9 4z"/>',
    tri: '<path d="M12 4l9 16H3z"/>',
    arc: '<path d="M3 18a10 10 0 0 1 18 0"/><path d="M3 18h18" stroke-dasharray="2 2"/>',
    curve: '<path d="M3 19Q8 2 21 17"/>',
    dcurve: '<path d="M3 18C8 0 15 26 21 6"/>',
  };

  /* ---------- реєстр ---------- */
  const BL = '#2962FF', UP = '#089981', DN = '#F23645';
  const TOOLS = {
    trend: { g: 'lines', sec: 'lines', n: 2, key: 'Alt+T', c: '#F0B90B' },
    ray: { g: 'lines', sec: 'lines', n: 2 },
    info: { g: 'lines', sec: 'lines', n: 2 },
    h: { g: 'lines', sec: 'lines', n: 1, key: 'Alt+H', c: '#42A5F5' },
    hray: { g: 'lines', sec: 'lines', n: 1, key: 'Alt+J' },
    vline: { g: 'lines', sec: 'lines', n: 1, key: 'Alt+V' },
    cross: { g: 'lines', sec: 'lines', n: 1, key: 'Alt+C' },
    pchan: { g: 'lines', sec: 'channels', n: 3, fill: 1 },
    regr: { g: 'lines', sec: 'channels', n: 2, fill: 1 },
    dchan: { g: 'lines', sec: 'channels', n: 4, fill: 1 },
    fib: { n: 2, key: 'Alt+F', c: '#9E9E9E' },
    frvp: { n: 2, c: '#42A5F5' },
    brush: { g: 'shapes', sec: 'brushes', n: 0, free: 1 },
    hilite: { g: 'shapes', sec: 'brushes', n: 0, free: 1, c: '#FFD400', co: .4, w: 3 },
    arrowm: { g: 'shapes', sec: 'arrows', n: 2 },
    arrow: { g: 'shapes', sec: 'arrows', n: 2 },
    aup: { g: 'shapes', sec: 'arrows', n: 1, c: UP },
    adn: { g: 'shapes', sec: 'arrows', n: 1, c: DN },
    rect: { g: 'shapes', sec: 'shapes', n: 2, key: 'Alt+Shift+R', fill: 1 },
    rrect: { g: 'shapes', sec: 'shapes', n: 3, fill: 1 },
    path: { g: 'shapes', sec: 'shapes', n: -1 },
    circle: { g: 'shapes', sec: 'shapes', n: 2, fill: 1 },
    ellipse: { g: 'shapes', sec: 'shapes', n: 3, fill: 1 },
    poly: { g: 'shapes', sec: 'shapes', n: -1, fill: 1 },
    tri: { g: 'shapes', sec: 'shapes', n: 3, fill: 1 },
    arc: { g: 'shapes', sec: 'shapes', n: 3, fill: 1 },
    curve: { g: 'shapes', sec: 'shapes', n: 3 },
    dcurve: { g: 'shapes', sec: 'shapes', n: 4 },
  };
  const GROUPS = {
    lines: [['lines', ['trend', 'ray', 'info', 'h', 'hray', 'vline', 'cross']], ['channels', ['pchan', 'regr', 'dchan']]],
    shapes: [['brushes', ['brush', 'hilite']], ['arrows', ['arrowm', 'arrow', 'aup', 'adn']],
      ['shapes', ['rect', 'rrect', 'path', 'circle', 'ellipse', 'poly', 'tri', 'arc', 'curve', 'dcurve']]],
  };
  const NAMES = {
    en: { trend: 'Trendline', ray: 'Ray', info: 'Info line', h: 'Horizontal line', hray: 'Horizontal ray', vline: 'Vertical line', cross: 'Crossline',
      pchan: 'Parallel channel', regr: 'Regression trend', dchan: 'Disjoint channel', fib: 'Fib retracement', frvp: 'Fixed range volume profile',
      brush: 'Brush', hilite: 'Highlighter', arrowm: 'Arrow marker', arrow: 'Arrow', aup: 'Arrow mark up', adn: 'Arrow mark down',
      rect: 'Rectangle', rrect: 'Rotated rectangle', path: 'Path', circle: 'Circle', ellipse: 'Ellipse', poly: 'Polyline', tri: 'Triangle', arc: 'Arc', curve: 'Curve', dcurve: 'Double curve',
      s_lines: 'Lines', s_channels: 'Channels', s_brushes: 'Brushes', s_arrows: 'Arrows', s_shapes: 'Shapes' },
    uk: { trend: 'Трендова лінія', ray: 'Промінь', info: 'Інфо-лінія', h: 'Горизонтальна лінія', hray: 'Горизонтальний промінь', vline: 'Вертикальна лінія', cross: 'Перехрестя',
      pchan: 'Паралельний канал', regr: 'Тренд регресії', dchan: 'Роз’єднаний канал', fib: 'Фібо-відкат', frvp: 'Профіль обсягу діапазону',
      brush: 'Пензель', hilite: 'Маркер', arrowm: 'Стрілка-вказівник', arrow: 'Стрілка', aup: 'Мітка вгору', adn: 'Мітка вниз',
      rect: 'Прямокутник', rrect: 'Повернутий прямокутник', path: 'Шлях', circle: 'Коло', ellipse: 'Еліпс', poly: 'Ламана', tri: 'Трикутник', arc: 'Дуга', curve: 'Крива', dcurve: 'Подвійна крива',
      s_lines: 'Лінії', s_channels: 'Канали', s_brushes: 'Пензлі', s_arrows: 'Стрілки', s_shapes: 'Фігури' },
  };
  const name = (id, lang) => (NAMES[lang] || NAMES.en)[id] || (NAMES.en[id] || id);
  const icon = id => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[id] || ''}</svg>`;
  function defSt(type) {
    const d = TOOLS[type] || {};
    const c = d.c || BL;
    return { c, co: d.co != null ? d.co : 1, fc: c, fo: .15, w: d.w || 2, s: 'solid' };
  }

  /* ---------- геометрія ---------- */
  const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
  function sample(fn, n) { const o = []; for (let i = 0; i <= n; i++) o.push(fn(i / n)); return o; }
  function head(a, b, size) { // наконечник у точці b
    const ang = Math.atan2(b.y - a.y, b.x - a.x), s = size;
    return [{ x: b.x, y: b.y }, { x: b.x - s * Math.cos(ang - .45), y: b.y - s * Math.sin(ang - .45) }, { x: b.x - s * Math.cos(ang + .45), y: b.y - s * Math.sin(ang + .45) }];
  }
  function circum(a, b, c) {
    const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y)); if (Math.abs(d) < 1e-6) return null;
    const A = a.x * a.x + a.y * a.y, B = b.x * b.x + b.y * b.y, C = c.x * c.x + c.y * c.y;
    const x = (A * (b.y - c.y) + B * (c.y - a.y) + C * (a.y - b.y)) / d, y = (A * (c.x - b.x) + B * (a.x - c.x) + C * (b.x - a.x)) / d;
    return { x, y, r: Math.hypot(a.x - x, a.y - y) };
  }
  function fmtNum(v) { const a = Math.abs(v); return a >= 1000 ? v.toFixed(2) : a >= 1 ? v.toFixed(2) : v.toPrecision(4); }

  /* Повертає {s:[штрихи], l:[написи], h:[ручки [x,y,k]]}. Штрих: {p:[{x,y}], z:замкнений, f:заливка, solid:залити кольором лінії, dash:'mid', k:множник товщини} */
  function geom(d, V, P) {
    const t = d.type, W = V.W, H = V.H, o = { s: [], l: [], h: null }, [A, B, C, D] = P;
    const S = (p, x = {}) => o.s.push({ p, ...x });
    const far = (a, b) => { const L = dist(a, b) || 1, k = (W + H) * 3 / L; return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }; };
    switch (t) {
      case 'trend': S([A, B]); break;
      case 'ray': S([A, far(A, B)]); break;
      case 'info': {
        S([A, B]);
        const a = d.pts[0], b = d.pts[1], dp = b.p - a.p, pc = a.p ? dp / a.p * 100 : 0, bars = Math.round(V.idx(b.t) - V.idx(a.t));
        const ang = Math.atan2(-(B.y - A.y), B.x - A.x) * 180 / Math.PI;
        o.l.push({ x: B.x + 8, y: B.y, txt: [`${dp >= 0 ? '+' : ''}${V.f(dp)} (${pc >= 0 ? '+' : ''}${pc.toFixed(2)}%)`, `${bars} ${V.barsW}, ${V.dur(Math.abs(b.t - a.t))}`, `${ang.toFixed(1)}°`], text: 1 });
        break;
      }
      case 'h': S([{ x: 0, y: A.y }, { x: W, y: A.y }]); o.l.push({ x: W - 4, y: A.y, txt: [V.f(d.pts[0].p)], tag: 1, right: 1 }); o.h = [[W / 2, A.y, 0]]; break;
      case 'hray': S([A, { x: W, y: A.y }]); o.l.push({ x: W - 4, y: A.y, txt: [V.f(d.pts[0].p)], tag: 1, right: 1 }); break;
      case 'vline': S([{ x: A.x, y: 0 }, { x: A.x, y: H }]); o.h = [[A.x, H / 2, 0]]; break;
      case 'cross': S([{ x: 0, y: A.y }, { x: W, y: A.y }]); S([{ x: A.x, y: 0 }, { x: A.x, y: H }]); break;
      case 'pchan': {
        if (!C) { S([A, B]); break; }
        const m = (B.y - A.y) / ((B.x - A.x) || 1e-9), oy = C.y - (A.y + m * (C.x - A.x));
        const A2 = { x: A.x, y: A.y + oy }, B2 = { x: B.x, y: B.y + oy };
        S([A, B, B2, A2], { z: 1, f: 1, ns: 1 }); S([A, B]); S([A2, B2]);
        S([{ x: A.x, y: A.y + oy / 2 }, { x: B.x, y: B.y + oy / 2 }], { dash: 'mid' });
        o.h = [[A.x, A.y, 0], [B.x, B.y, 1], [C.x, C.y, 2]]; break;
      }
      case 'regr': {
        const i0 = Math.max(0, Math.round(Math.min(V.idx(d.pts[0].t), V.idx(d.pts[1].t)))), i1 = Math.min(V.b.length - 1, Math.round(Math.max(V.idx(d.pts[0].t), V.idx(d.pts[1].t))));
        if (i1 - i0 < 2) { S([A, B]); break; }
        let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
        for (let i = i0; i <= i1; i++) { const y = V.b[i].c; n++; sx += i; sy += y; sxx += i * i; sxy += i * y; }
        const k = (n * sxy - sx * sy) / ((n * sxx - sx * sx) || 1), a0 = (sy - k * sx) / n;
        let ss = 0; for (let i = i0; i <= i1; i++) { const r = V.b[i].c - (a0 + k * i); ss += r * r; }
        const sd = Math.sqrt(ss / n) * 2, L = i => a0 + k * i, x0 = V.X(i0), x1 = V.X(i1);
        const pt = (i, off) => ({ x: i === i0 ? x0 : x1, y: V.Y(L(i) + off) });
        const u0 = pt(i0, sd), u1 = pt(i1, sd), l0 = pt(i0, -sd), l1 = pt(i1, -sd), c0 = pt(i0, 0), c1 = pt(i1, 0);
        if ([u0, u1, l0, l1, c0, c1].some(q => q.y == null)) break;
        S([u0, u1, l1, l0], { z: 1, f: 1, ns: 1 }); S([u0, u1]); S([l0, l1]); S([c0, c1], { dash: 'mid' });
        o.h = [[c0.x, c0.y, d.pts[0].t <= d.pts[1].t ? 0 : 1], [c1.x, c1.y, d.pts[0].t <= d.pts[1].t ? 1 : 0]]; break;
      }
      case 'dchan': {
        if (!C) { S([A, B]); break; } if (!D) { S([A, B]); S([C]); break; }
        S([A, B, D, C], { z: 1, f: 1, ns: 1 }); S([A, B]); S([C, D]); break;
      }
      case 'fib': {
        const F = [[0, '#9E9E9E'], [.236, '#EF5350'], [.382, '#FF9800'], [.5, '#4CAF50'], [.618, '#26A69A'], [.786, '#42A5F5'], [1, '#9E9E9E']], xs = Math.min(A.x, B.x);
        const a = d.pts[0], b = d.pts[1];
        F.forEach(([lv, col], k) => {
          const p = b.p + (a.p - b.p) * lv, y = V.Y(p); if (y == null) return;
          if (k) { const yp = V.Y(b.p + (a.p - b.p) * F[k - 1][0]); if (yp != null) S([{ x: xs, y: yp }, { x: W, y: yp }, { x: W, y }, { x: xs, y }], { z: 1, f: 1, ns: 1, fcol: col }); }
          S([{ x: xs, y }, { x: W, y }], { col });
          o.l.push({ x: xs + 4, y: y - 3, txt: [`${lv} (${V.f(p)})`], col, plain: 1 });
        });
        S([A, B], { dash: 'mid' }); break;
      }
      case 'frvp': { const x0 = Math.min(A.x, B.x), x1 = Math.max(A.x, B.x); S([{ x: x0, y: 0 }, { x: x1, y: 0 }, { x: x1, y: H }, { x: x0, y: H }], { z: 1, hidden: 1, hitFill: 1 }); break; }
      case 'brush': S(smooth(P), { round: 1 }); o.h = [[P[0].x, P[0].y, 0], [P[P.length - 1].x, P[P.length - 1].y, P.length - 1]]; break;
      case 'hilite': S(smooth(P), { round: 1, k: 5 }); o.h = [[P[0].x, P[0].y, 0], [P[P.length - 1].x, P[P.length - 1].y, P.length - 1]]; break;
      case 'arrow': S([A, B]); S(head(A, B, 10 + 2 * (d.st.w || 1)), { z: 1, solid: 1 }); break;
      case 'arrowm': {
        const ang = Math.atan2(B.y - A.y, B.x - A.x), L = dist(A, B), w = 3 + d.st.w, hw = 9 + 2 * d.st.w, hl = Math.min(L * .6, 16 + 3 * d.st.w);
        const cs = Math.cos(ang), sn = Math.sin(ang), at = (u, v) => ({ x: A.x + u * cs - v * sn, y: A.y + u * sn + v * cs });
        S([at(0, -w / 4), at(L - hl, -w), at(L - hl, -hw), at(L, 0), at(L - hl, hw), at(L - hl, w), at(0, w / 4)], { z: 1, solid: 1 }); break;
      }
      case 'aup': case 'adn': {
        const up = t === 'aup', s = 4 + 2 * d.st.w, dir = up ? 1 : -1, y0 = A.y + dir * 4;
        S([{ x: A.x, y: y0 }, { x: A.x + s * 1.6, y: y0 + dir * s * 1.8 }, { x: A.x + s * .6, y: y0 + dir * s * 1.8 }, { x: A.x + s * .6, y: y0 + dir * s * 4.5 },
          { x: A.x - s * .6, y: y0 + dir * s * 4.5 }, { x: A.x - s * .6, y: y0 + dir * s * 1.8 }, { x: A.x - s * 1.6, y: y0 + dir * s * 1.8 }], { z: 1, solid: 1 });
        o.h = [[A.x, A.y, 0]]; break;
      }
      case 'rect': S([A, { x: B.x, y: A.y }, B, { x: A.x, y: B.y }], { z: 1, f: 1 }); break;
      case 'rrect': {
        if (!C) { S([A, B]); break; }
        const L = dist(A, B) || 1, nx = -(B.y - A.y) / L, ny = (B.x - A.x) / L, w = (C.x - A.x) * nx + (C.y - A.y) * ny;
        S([A, B, { x: B.x + nx * w, y: B.y + ny * w }, { x: A.x + nx * w, y: A.y + ny * w }], { z: 1, f: 1 });
        o.h = [[A.x, A.y, 0], [B.x, B.y, 1], [(A.x + B.x) / 2 + nx * w, (A.y + B.y) / 2 + ny * w, 2]]; break;
      }
      case 'path': S(P); if (P.length > 1) S(head(P[P.length - 2], P[P.length - 1], 10 + 2 * d.st.w), { z: 1, solid: 1 }); break;
      case 'poly': S(P, { z: P.length > 2, f: P.length > 2 }); break;
      case 'tri': S(P, { z: P.length > 2, f: P.length > 2 }); break;
      case 'circle': { const r = dist(A, B); S(sample(u => ({ x: A.x + r * Math.cos(u * 2 * Math.PI), y: A.y + r * Math.sin(u * 2 * Math.PI) }), 72), { z: 1, f: 1 }); break; }
      case 'ellipse': {
        const M = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 }, a = dist(A, B) / 2 || 1, th = Math.atan2(B.y - A.y, B.x - A.x);
        const bb = C ? Math.abs((C.x - M.x) * -Math.sin(th) + (C.y - M.y) * Math.cos(th)) : a / 2;
        S(sample(u => { const q = u * 2 * Math.PI, x = a * Math.cos(q), y = bb * Math.sin(q); return { x: M.x + x * Math.cos(th) - y * Math.sin(th), y: M.y + x * Math.sin(th) + y * Math.cos(th) }; }, 72), { z: 1, f: 1 });
        if (C) o.h = [[A.x, A.y, 0], [B.x, B.y, 1], [M.x - bb * Math.sin(th) * Math.sign((C.x - M.x) * -Math.sin(th) + (C.y - M.y) * Math.cos(th) || 1), M.y + bb * Math.cos(th) * Math.sign((C.x - M.x) * -Math.sin(th) + (C.y - M.y) * Math.cos(th) || 1), 2]];
        break;
      }
      case 'arc': {
        if (!C) { S([A, B]); break; }
        const cc = circum(A, C, B); if (!cc) { S([A, B]); break; }
        let a0 = Math.atan2(A.y - cc.y, A.x - cc.x), a1 = Math.atan2(B.y - cc.y, B.x - cc.x), am = Math.atan2(C.y - cc.y, C.x - cc.x);
        const norm = x => (x % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
        let span = norm(a1 - a0); if (norm(am - a0) > span) span = span - 2 * Math.PI;
        const pts = sample(u => ({ x: cc.x + cc.r * Math.cos(a0 + span * u), y: cc.y + cc.r * Math.sin(a0 + span * u) }), 64);
        S(pts, { z: 1, f: 1, ns: 1 }); S(pts); break;
      }
      case 'curve': {
        if (!C) { S([A, B]); break; }
        S(sample(u => ({ x: (1 - u) * (1 - u) * A.x + 2 * (1 - u) * u * C.x + u * u * B.x, y: (1 - u) * (1 - u) * A.y + 2 * (1 - u) * u * C.y + u * u * B.y }), 48));
        S([A, C, B], { guide: 1 }); break;
      }
      case 'dcurve': {
        if (!C) { S([A, B]); break; } const E = D || C;
        S(sample(u => { const v = 1 - u; return { x: v * v * v * A.x + 3 * v * v * u * C.x + 3 * v * u * u * E.x + u * u * u * B.x, y: v * v * v * A.y + 3 * v * v * u * C.y + 3 * v * u * u * E.y + u * u * u * B.y }; }, 64));
        S([A, C], { guide: 1 }); S([B, E], { guide: 1 }); break;
      }
    }
    if (!o.h) o.h = P.map((q, k) => [q.x, q.y, k]);
    return o;
  }

  /* ---------- рендер ---------- */
  const rgba = (hex, a) => { const h = (hex || '#000').replace('#', ''), n = parseInt(h.length === 3 ? h.replace(/./g, x => x + x) : h, 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
  function dashOf(s, w) { return s === 'dashed' ? [6 + w * 2, 4 + w] : s === 'dotted' ? [1, 3 + w] : []; }
  function screenPts(d, V) { return d.pts.map(q => ({ x: q.t == null ? V.W / 2 : V.X(V.idx(q.t)), y: q.p == null ? V.H / 2 : V.Y(q.p) })); }
  function render(g, d, V, extra) {
    const P = screenPts(d, V); if (P.some(q => q.y == null || !isFinite(q.x))) return null;
    const st = d.st || defSt(d.type), o = geom(d, V, P), w = st.w || 1;
    g.save(); g.lineJoin = 'round';
    for (const s of o.s) {
      if (s.hidden || s.p.length < 1) continue;
      g.beginPath(); g.moveTo(s.p[0].x, s.p[0].y); for (let i = 1; i < s.p.length; i++) g.lineTo(s.p[i].x, s.p[i].y); if (s.z) g.closePath();
      if (s.f) { g.fillStyle = s.fcol ? rgba(s.fcol, .07) : rgba(st.fc, st.fo); g.fill(); }
      if (s.solid) { g.fillStyle = rgba(st.c, st.co); g.fill(); continue; }
      if (s.ns) continue;
      if (s.guide) { if (!extra || !extra.sel) continue; g.setLineDash([2, 3]); g.lineWidth = 1; g.strokeStyle = rgba(st.c, .5); g.stroke(); g.setLineDash([]); continue; }
      g.lineWidth = w * (s.k || 1) + (s.k ? 2 : 0); g.lineCap = s.round || st.s === 'dotted' ? 'round' : 'butt';
      g.setLineDash(s.dash === 'mid' ? [4, 4] : dashOf(st.s, w)); g.strokeStyle = s.col ? rgba(s.col, st.co) : rgba(st.c, s.dash === 'mid' ? st.co * .7 : st.co); g.stroke(); g.setLineDash([]);
    }
    g.font = V.font;
    for (const l of o.l) {
      if (l.plain) { g.fillStyle = l.col || st.c; g.fillText(l.txt[0], l.x, l.y); continue; }
      const lw = Math.max(...l.txt.map(x => g.measureText(x).width)) + 10, lh = 15 * l.txt.length + 4;
      if (l.tag) { g.fillStyle = rgba(st.c, 1); g.fillRect(l.x - lw, l.y - 9, lw, 18); g.fillStyle = '#fff'; g.fillText(l.txt[0], l.x - lw + 5, l.y + 4); continue; }
      let x = Math.min(V.W - lw - 4, l.x), y = Math.max(4, Math.min(V.H - lh - 4, l.y - lh / 2));
      g.fillStyle = V.bg; g.globalAlpha = .92; g.fillRect(x, y, lw, lh); g.globalAlpha = 1; g.strokeStyle = rgba(st.c, .8); g.lineWidth = 1; g.strokeRect(x + .5, y + .5, lw - 1, lh - 1);
      g.fillStyle = st.fc && st.fc !== st.c ? st.fc : V.ink; l.txt.forEach((s, i) => g.fillText(s, x + 5, y + 15 + i * 15));
    }
    g.restore();
    return o;
  }
  function handles(d, V) { const P = screenPts(d, V); if (P.some(q => q.y == null)) return []; return geom(d, V, P).h; }

  /* ---------- хіт-тест: відстань у пікселях ---------- */
  function segD(p, a, b) { const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)); return Math.hypot(p.x - a.x - u * dx, p.y - a.y - u * dy); }
  function inPoly(p, P) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { if (((P[i].y > p.y) !== (P[j].y > p.y)) && p.x < (P[j].x - P[i].x) * (p.y - P[i].y) / (P[j].y - P[i].y) + P[i].x) c = !c; } return c; }
  function hit(d, V, p) {
    const P = screenPts(d, V); if (P.some(q => q.y == null)) return 99;
    const o = geom(d, V, P), st = d.st || defSt(d.type); let best = 99;
    for (const s of o.s) {
      if (s.guide) continue;
      if ((s.z && (s.solid || s.hitFill || (s.f && st.fo > .02))) && s.p.length > 2 && inPoly(p, s.p)) return 0;
      if (s.hidden) continue;
      for (let i = 1; i < s.p.length; i++) best = Math.min(best, segD(p, s.p[i - 1], s.p[i]) - (s.k ? w2(st) : 0));
      if (s.z && s.p.length > 2) best = Math.min(best, segD(p, s.p[s.p.length - 1], s.p[0]));
      if (s.p.length === 1) best = Math.min(best, dist(p, s.p[0]));
    }
    return Math.max(0, best);
  }
  const w2 = st => (st.w || 1) * 2.5;

  T.draw = { TOOLS, GROUPS, name, icon, defSt, render, hit, handles, rgba };
})();
