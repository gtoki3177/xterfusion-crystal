// 音晶的形狀：碎片原型、每一種「樣貌」的排法、生長姿態。只算數字，不碰 WebGL。
const Crystal = (() => {
  const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const V = {
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    len: a => Math.hypot(a[0], a[1], a[2]),
    norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    mix: (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
  };
  const Q = {
    axis: (ax, an) => { const n = V.norm(ax), s = Math.sin(an / 2); return [n[0] * s, n[1] * s, n[2] * s, Math.cos(an / 2)]; },
    mul: (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
    rot: (q, v) => { const u = [q[0], q[1], q[2]], a = V.cross(u, v), b = V.cross(u, [a[0] + q[3] * v[0], a[1] + q[3] * v[1], a[2] + q[3] * v[2]]); return [v[0] + 2 * b[0], v[1] + 2 * b[1], v[2] + 2 * b[2]]; },
    basis: (x, y, z) => { const t = x[0] + y[1] + z[2]; let q; if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; } else if (x[0] > y[1] && x[0] > z[2]) { const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; q = [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; } else if (y[1] > z[2]) { const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; q = [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; } else { const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2; q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s]; } return q; },
    lerp: (a, b, k) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1, q = a.map((v, i) => v * (1 - k) + b[i] * s * k), l = Math.hypot(...q); return q.map(v => v / l); },
    fromY: (d, tw) => { d = V.norm(d); const c = d[1]; let q; if (c < -.9999) q = [1, 0, 0, 0]; else { const x = V.cross([0, 1, 0], d); q = [x[0], x[1], x[2], 1 + c]; const l = Math.hypot(...q); q = q.map(v => v / l); } return Q.mul(q, Q.axis([0, 1, 0], tw || 0)); }
  };
  const sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

  // ---- 12 種碎片原型：平面切出大形，再用球挖出貝殼狀斷口 ----
  const LAYERS = 12;
  // 聚合鏡頭裡那幾塊大的：照原片的輪廓（逆時針，中心在原點，半高 1），往前後兩面斜切
  const CUTS = [
    [[-.38, 1], [-.62, .66], [-1, -.5], [-.68, -.78], [.27, -.99], [1.02, -.44], [.7, .3], [.2, .8]],
    [[.57, 1.01], [-.33, .36], [-.61, -.37], [-.44, -.79], [-.03, -1], [.22, -.86], [.61, .18]],
    [[.63, 1.03], [-.45, .40], [-.59, -.96], [.05, -.60], [.66, .2]],
    [[-.13, 1], [-.25, .3], [-.05, -1.02], [.28, 0], [.35, .41]],
    [[-.64, .69], [-.39, -1], [.57, -.39], [.7, .47], [.43, 1]],
    [[.12, 1], [-.22, .75], [-.36, .25], [-.12, -1], [.28, .0], [.34, .55]],
    [[0, 1], [-.62, .6], [-.9, -.33], [-.15, -1], [.7, -.8], [.94, 0]],
    [[-.88, .72], [-.72, 0], [0, -.8], [.8, -.76], [.88, .76]]
  ];
  function outline(k) {
    const O = CUTS[k], r = rng(k * 331 + 7), P = [], S = [], n = O.length;
    for (let i = 0; i < n; i++) { const a = O[i], b = O[(i + 1) % n], e = [a[1] - b[1], b[0] - a[0]], l = -Math.hypot(e[0], e[1]), x = e[0] / l, y = e[1] / l, d = x * a[0] + y * a[1]; for (const z of [.42 + r() * .5, -.42 - r() * .5]) { const m = Math.hypot(1, z); P.push([x / m, y / m, z / m, d / m]); } }
    for (const z of [1, -1]) for (let q = 0; q < 2; q++) P.push([...V.norm([(q - .5) * .7 + (r() - .5) * .3, (r() - .5) * .5, z]), .27 + r() * .07]);
    for (let q = 0; q < 5; q++) { const a = r() * 6.283, u = V.norm([Math.cos(a), Math.sin(a), (q & 1 ? 1 : -1) * (2.2 + r() * 2)]); let m = 9; for (const p of P) { const c = V.dot(p, u); if (c > .02) m = Math.min(m, p[3] / c); } const R = .5 + r() * .7, c = m + R - .03 - r() * .05; S.push([u[0] * c, u[1] * c, u[2] * c, R]); }
    return { P, S };
  }
  function proto(l) {
    const r = rng(l * 977 + 13), P = [], S = [];
    const add = (n, d) => P.push([...V.norm(n), d]);
    if (l < 4) { // 柱狀
      const n = 5 + (l % 2);
      for (let k = 0; k < n; k++) { const a = (k + (r() - .5) * .5) / n * 6.283; add([Math.cos(a), (r() - .5) * .22, Math.sin(a)], .56 + r() * .26); }
      // 兩端收成尖：幾個陡面交在同一個尖點附近
      for (const [sg, m] of [[1, 5], [-1, 4]]) { const ax = (r() - .5) * .3, az = (r() - .5) * .3, h = sg > 0 ? 1.08 : 1.02, a0 = r() * 6; for (let k = 0; k < m; k++) { const a = a0 + (k + r() * .5) / m * 6.283, t = .34 + r() * .34, n = V.norm([Math.cos(a), sg * t, Math.sin(a)]); add(n, n[0] * ax + n[1] * sg * h + n[2] * az); } }
    } else if (l < 8) { // 塊狀
      for (let k = 0; k < 17; k++) { const y = 1 - 2 * (k + .5) / 17, a = k * 2.39996 + r() * .7, s = Math.sqrt(1 - y * y); add([Math.cos(a) * s + (r() - .5) * .4, y + (r() - .5) * .4, Math.sin(a) * s + (r() - .5) * .4], .62 + r() * .32); }
    } else { // 薄片、尖片
      add([(r() - .5) * .3, (r() - .5) * .2, 1], .36 + r() * .12); add([(r() - .5) * .3, (r() - .5) * .2, -1], .34 + r() * .12);
      for (let k = 0; k < 11; k++) { const a = k / 11 * 6.283 + r() * .4; add([Math.cos(a), Math.sin(a), (r() - .5) * .9], .62 + r() * .3); }
      for (const sg of [1, -1]) { const ax = (r() - .5) * .5; for (const q of [-1, 1]) { const n = V.norm([q, sg * (.36 + r() * .4), (r() - .5) * .5]); add(n, n[0] * ax + n[1] * sg * 1.06); } }
    }
    const R = u => { let m = 9; for (const p of P) { const c = V.dot(p, u); if (c > .02) m = Math.min(m, p[3] / c); } return m; };
    const nS = 13;
    for (let k = 0; k < nS; k++) {
      const y = 1 - 2 * (k + .5) / nS, a = k * 2.39996 + l * 1.7 + r() * 1.1, s = Math.sqrt(1 - y * y), u = V.norm([Math.cos(a) * s, y * .92 + (r() - .5) * .3, Math.sin(a) * s]);
      const r0 = Math.min(1.12, R(u)), rad = .38 + r() * .95, dep = .045 + r() * .15; const c = r0 + rad - dep; S.push([u[0] * c, u[1] * c, u[2] * c, rad]);
    }
    return { P, S, R };
  }

  // ---- 樣貌：照 MV 裡 O 每一下換出來的輪廓順序排 ----
  // h 半高, w 每個高度的半寬, n 碎片數, splay 往外張, lean 整顆傾斜, len/wid 碎片長寬, lay 用哪些原型
  const FORMS = [
    { name: '扭', claw: 2, h: 1.36, w: y => y > .1 ? .56 : .36, n: 11, splay: .34, lean: .34, len: [.46, .72], wid: [.36, .50], lay: [4, 6, 1, 5, 9], core: [.40, .92, .38], coreAt: [-.12, -.50, 0], coreTilt: .10, body: [[4, .10, .52, .60, .62, .52, .2]] },
    { name: '尖頂', claw: 2, h: 1.20, w: y => .50 - .26 * Math.max(0, y), n: 10, splay: .20, lean: .22, len: [.56, .80], wid: [.34, .46], lay: [2, 5, 0, 7], core: [.56, 1.16, .52], coreAt: [.04, .12, 0], coreTilt: -.05, body: [[5, 0, -.45, .62, .60, .56, .1]] },
    { name: '柱束', claw: 5, h: 1.36, w: () => .42, n: 11, splay: .06, lean: .15, len: [.86, 1.12], wid: [.26, .36], lay: [0, 1, 2, 3], core: [.44, 1.34, .42], coreAt: [0, 0, 0], coreTilt: 0, body: [[1, .10, .10, .50, 1.0, .46, 0]] },
    { name: '斜扇', claw: 5, h: 1.30, w: y => .54 - .12 * y, n: 12, splay: .46, lean: .44, len: [.62, .92], wid: [.26, .38], lay: [8, 0, 10, 3, 9, 2], core: [.46, 1.16, .42], coreAt: [.10, .16, 0], coreTilt: -.08, body: [[6, -.05, -.40, .60, .58, .52, .2]] },
    { name: '塊', claw: 3, h: 1.02, w: () => .48, n: 10, splay: .16, lean: .10, len: [.52, .66], wid: [.44, .56], lay: [4, 5, 6, 7], core: [.72, 1.00, .66], coreAt: [0, 0, 0], coreTilt: .08, body: [[4, .05, .35, .66, .60, .62, .3]] },
    { name: '冠爪', claw: 7, h: 1.30, w: y => .56 - .08 * Math.abs(y), n: 13, splay: .36, lean: .20, len: [.60, .88], wid: [.32, .44], lay: [5, 8, 0, 6, 10, 2], core: [.68, 1.12, .62], coreAt: [.02, .02, 0], coreTilt: -.10, body: [[6, .10, .30, .72, .66, .64, .4], [4, -.06, -.34, .62, .62, .58, 1.4]] },
    { name: '上寬', claw: 4, h: 1.26, w: y => .42 + .22 * y, n: 11, splay: .22, lean: .36, len: [.54, .76], wid: [.38, .52], lay: [6, 4, 9, 5, 7], core: [.60, 1.18, .56], coreAt: [.04, .02, 0], coreTilt: -.06, body: [[7, .08, .45, .76, .62, .68, .6]] },
    { name: '雙尖', claw: 3, h: 1.34, w: y => .52 * (1 - .78 * y * y), n: 10, splay: -.18, lean: .20, len: [.66, .94], wid: [.32, .44], lay: [2, 0, 5, 3], core: [.62, 1.36, .58], coreAt: [0, 0, 0], coreTilt: 0, body: [[5, 0, 0, .66, .80, .60, .8]] },
    { name: '細長', claw: 4, h: 1.50, w: y => .42 * (1 - .5 * y * y), n: 11, splay: .08, lean: .26, len: [.80, 1.08], wid: [.27, .38], lay: [8, 1, 9, 2, 10, 3], core: [.50, 1.48, .46], coreAt: [0, .04, 0], coreTilt: -.04, body: [[8, .04, -.1, .56, 1.05, .50, 1.1]] },
    { name: '圓切', claw: 3, h: 1.08, w: y => .52 * (1 - .45 * y * y), n: 11, splay: .12, lean: .28, len: [.46, .62], wid: [.44, .56], lay: [7, 5, 4, 6], core: [.76, 1.08, .70], coreAt: [0, 0, 0], coreTilt: .05, body: [[7, .06, .28, .72, .62, .66, .2]] },
    { name: '粗柱', claw: 3, h: 1.55, w: y => .46 + .06 * Math.sin(y * 5), n: 14, splay: .10, lean: .05, len: [.56, .82], wid: [.42, .54], lay: [5, 6, 1, 4, 7], core: [.68, 1.50, .64], coreAt: [0, 0, 0], coreTilt: 0, body: [[6, 0, .55, .70, .72, .66, .3], [4, .02, -.55, .68, .72, .66, 1.9]] },
    { name: '梭', claw: 5, h: 1.58, w: y => .52 * (1 - .62 * y * y), n: 14, splay: .20, lean: .24, len: [.60, .88], wid: [.34, .46], lay: [6, 8, 4, 10, 5, 2], core: [.66, 1.54, .62], coreAt: [0, 0, 0], coreTilt: -.03, body: [[4, 0, .35, .68, .76, .62, .5], [6, 0, -.42, .66, .70, .62, 2.1]] }
  ];
  const MAXN = 26;
  const forms = FORMS.map((f, fi) => {
    const r = rng(fi * 7919 + 101), out = [], lean = Q.axis([0, 0, 1], -f.lean);
    out.push({ p: f.coreAt.slice(), q: Q.mul(Q.axis([0, 0, 1], f.coreTilt), Q.axis([0, 1, 0], fi * 1.3)), s: f.core.slice(), l: fi % 4, d: [0, 0, 0] });
    for (const [l, x, y, sx, sy, sz, ry] of f.body) out.push({ p: [x, y, 0], q: Q.mul(Q.axis([0, 0, 1], (r() - .5) * .3), Q.axis([0, 1, 0], ry)), s: [sx, sy, sz], l, d: V.norm([Math.cos(ry * 3), y * 1.2 + .2, Math.sin(ry * 3)]) });
    const m = Math.min(7, Math.round(f.n * .55)); // 大塊的少一點，8 到 12 塊融在一起
    for (let i = 1; i <= m; i++) {
      const t = (i - .5) / m, y = (1 - 2 * t) * .86 + (r() - .5) * .16, a = i * 2.39996 + fi, w = f.w(y), len = f.len[0] + r() * (f.len[1] - f.len[0]), wd = (f.wid[0] + r() * (f.wid[1] - f.wid[0])) * 1.22;
      const rad = [Math.cos(a), 0, Math.sin(a)], sg = y >= 0 ? 1 : -1;
      const dir = V.norm([rad[0] * f.splay * (.3 + .5 * r()) + (r() - .5) * .26, sg, rad[2] * f.splay * (.3 + .5 * r()) + (r() - .5) * .26]);
      const rr = Math.max(.06, w - wd * .42) * (.72 + r() * .40), yy = y * f.h - sg * len * .46;
      out.push({ p: [rad[0] * rr, yy, rad[2] * rr], q: Q.fromY(dir, a > 0 ? Math.PI / 2 - a + (r() - .5) * .9 : 0), s: [wd * 1.08, len, wd * (.46 + r() * .34)], l: i % 3 ? 8 + (i * 5 + fi) % 4 : f.lay[i % f.lay.length], d: [rad[0], y * .8, rad[2]] });
    }
    for (let i = 0; i < Math.min(4, f.claw); i++) { const sg = i % 3 === 0 ? 1 : -1, a = i * 2.1 + fi * 1.7 + 1.1, sp = .12 + r() * .26, L = (sg > 0 ? .38 : .46) + r() * .18, y = sg * f.h * ((sg > 0 ? .54 : .60) + r() * .14), w = f.w(sg * .8) * (.30 + r() * .45); out.push({ p: [Math.cos(a) * w, y, Math.sin(a) * w], q: Q.fromY([Math.cos(a) * sp, sg, Math.sin(a) * sp], r() * 6), s: [.30 + r() * .12, L, .22 + r() * .10], l: [0, 8, 2, 10, 3][i % 5], d: [Math.cos(a), sg * .9, Math.sin(a)] }); }
    for (const o of out) { o.p = Q.rot(lean, o.p); o.q = Q.mul(lean, o.q); o.d = Q.rot(lean, o.d); }
    return { name: f.name, h: f.h, parts: out };
  });

  // 生長固定用這一種形狀。整顆音晶照接合面切成一塊一塊（render.js 的 cell），散開時各有各的形狀，合起來面對面貼滿、不穿模
  // DIR：每一塊退出去的方向和遠近，tools/pack.js 搜出來的，照這條路靠攏不會撞到鄰居
  const GROW = 5, DIR = [[0.877,-0.41,0.105,1],[1.088,-0.196,-0.675,0],[-0.625,-0.994,-0.823,0],[1.131,1.212,0.12,1],[1.088,-0.196,-0.675,0],[0.901,-0.733,-0.258,1],[-0.625,-0.994,-0.823,0],[-0.71,-0.272,-1.418,1],[0.541,-1.095,0.379,1],[-1.357,-1.016,0.147,1],[0.503,1.474,-0.606,0],[0.284,-1.486,-0.614,1],[-0.144,-1.331,0.735,1],[0.503,1.474,-0.606,0]]; DIR.forEach((d, i) => { forms[GROW].parts[i].d = d; });

  // 生長（照 MV 0:58.5 到 1:15.5 的順序）：
  // 第一塊從下半部開始，粗糙的橫切面一路往上推，最後收成尖端；
  // 其他碎片散在周圍，也是從底往上長；再從上到下一塊一塊併進來。
  const CORE = .40, cutW = u => -.46 + .44 * Math.min(1, u / .46) + .52 * Math.min(1, Math.max(0, u - .46) / .46) + 1.10 * sm(.88, 1, u); // 切面高度（碎片自己的座標）。一開始就是一座山（原片也是），第 1 鏡只長到一半，第 2 鏡越長越窄，切鏡前才收成尖
  function pose(part, i, n, g, rank) {
    const core = i === 0, a = core ? 0 : .335 + .06 * ((i * 5) % n) / n, dur = core ? CORE : .10, gi = Math.min(1, Math.max(0, (g - a) / dur));
    const w = core ? cutW(gi) : -1.35 + 2.95 * gi, grow = gi < 1 ? (1 - sm(.88, 1, gi)) : 0;
    const k = (core ? sm(.40, .43, g) : 1) * (1 - sm(.52, .96, g)), sw = k, tw = sm(.35, 1, k); // 大家照同一個進度往中間靠，快貼上時不再轉
    const p = [part.p[0] + part.d[0] * sw, part.p[1] + part.d[1] * sw, part.p[2] + part.d[2] * sw];
    const big = (core ? 1 + .75 * (1 - sm(.40, .47, g)) : 1); // 第一塊剛長的時候特別大，其他碎片聚過來時收回原本的尺寸
    return { big, p, on: core || (gi > 0 && g > .396), /* 第 2 鏡只有一塊，切鏡後其他塊才出現 */ w, grow, twist: tw * (part.d[3] || 0) * (.9 + (i % 3) * .4) * ((i & 1) ? 1 : -1) };
  }
  return { CORE, cutW, rng, V, Q, sm, LAYERS, CUTS, outline, proto, forms, MAXN, pose, GROW };
})();
