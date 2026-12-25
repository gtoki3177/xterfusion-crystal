// 第一顆石頭（生長的第 1、2 鏡）：照原片量出來的天際線和前緣，換算成石頭自己的高度。只算數字，不碰畫面。
const Stone = (() => {
  const { V, sm } = Crystal, TAN = Math.tan(Math.PI / 12), CUT = 3.133, END = 6.6, mix = (a, b, k) => a + (b - a) * k, ASP = 16 / 9;
  // [秒, 後面的稜線, 前面的邊]，座標是畫面的百分比（左上角起）
  const KEY = [
    [-.52, [-10, 150, 10, 135, 30, 118, 35, 112, 41, 107, 45, 108, 50, 114, 57, 108, 61, 108, 66, 122, 72, 128, 80, 132], [-10, 150, 12, 148, 30, 142, 50, 146, 66, 140, 80, 133]],
    [-.3, [-2, 122, 10, 113, 25, 104, 31, 97, 35, 92, 38, 89, 41, 86.5, 45, 87, 47, 91, 50, 96, 53, 92, 57, 88, 61, 87, 64, 92, 66, 100, 71, 108, 80, 112], [-2, 122, 12, 124, 25, 128, 40, 134, 50, 138, 60, 130, 70, 122, 80, 113]],
    [.2, [2, 84, 7, 76, 10, 72, 14, 66, 20, 60, 27, 57, 34, 53, 38, 51.5, 42, 50, 46, 53, 49, 59, 52, 57, 56, 57, 59, 63, 62, 72, 65, 80, 70, 83, 75, 84, 79, 86], [2, 85, 7, 77, 15, 80, 25, 90, 40, 98, 50, 103, 60, 99, 70, 93, 79, 87]],
    [.9, [3, 67, 6, 64, 11, 62, 14, 51, 20, 45, 26, 40.5, 31, 39.5, 36, 42, 41, 44, 45, 46, 49, 42, 52, 41.5, 55, 48, 58, 59, 60, 66, 64, 69, 70, 70, 74, 71], [3, 68, 12, 65, 20, 70, 27, 72, 35, 75, 42, 78, 48, 84, 54, 89, 60, 88, 66, 80, 74, 72]],
    [1.6, [3, 65, 6, 54, 10, 50, 14, 43, 18, 36, 23, 32, 30, 28.5, 34, 34, 38, 41, 43, 41, 48, 38, 52, 39, 55, 46, 59, 55, 62, 58, 68, 59, 73, 60, 75, 64], [3, 66, 10, 56, 18, 53, 25, 64, 32, 68, 40, 69, 47, 73, 52, 76, 57, 82, 62, 81, 67, 74, 75, 65]],
    [2.3, [5, 61, 10, 43, 13, 34, 17, 27, 22, 24, 29, 21, 34, 25, 38, 33, 41, 36, 45, 33.5, 50, 37, 55, 42, 60, 46, 65, 47, 70, 49, 74, 53, 75, 56], [5, 62, 10, 45, 18, 42, 26, 49, 33, 51, 40, 56, 47, 56, 54, 58, 58, 64, 64, 66, 70, 63, 75, 57]],
    [3.0, [6, 60, 11, 41, 14, 30, 20, 25, 24, 21, 28, 16, 34, 14.5, 38, 19, 42, 25, 46, 29, 49, 27, 54, 26, 58, 32, 62, 38, 68, 41, 73, 46, 76, 54], [6, 61, 11, 42, 20, 28, 27, 35, 34, 38, 40, 40, 47, 45, 54, 48, 58, 52, 64, 55, 70, 52, 76, 55]],
    [3.2, [22, 100, 25, 87, 30, 72, 34, 65, 37, 61, 40, 51, 43, 47, 46, 45, 50, 46, 54, 48.5, 57, 47, 59.5, 47, 61.5, 54, 62.5, 63], [22, 101, 30, 95, 38, 86, 45, 72, 51, 60, 56, 52, 60, 50, 62.5, 64]],
    [3.9, [21.5, 96, 25, 87, 30, 73, 35, 64, 38, 56, 42, 52, 45, 46.5, 50, 45, 54, 46.5, 57, 46, 59, 44, 59.8, 47, 60.3, 53, 61.5, 62, 62.2, 70], [21.5, 99, 30, 94, 36, 86, 42, 75, 48, 63, 53, 54, 57, 49, 60, 50, 62.2, 71]],
    [4.7, [20, 95, 25, 84, 30, 76, 34, 67, 38, 60, 43, 53, 47, 48, 50, 45.5, 55, 44.5, 57, 43, 58, 44, 58.4, 50, 59.5, 57, 61, 66, 61.8, 73], [20, 96, 28, 93, 34, 84, 40, 74, 46, 63, 51, 55, 55, 50, 58, 48, 59.5, 58, 61.8, 74]],
    [5.5, [18.5, 100, 24, 90, 29, 81, 33, 71, 36, 65, 41, 59, 46, 52, 50, 47.5, 54, 44, 56.3, 42, 56.5, 47, 56.8, 53, 57.8, 57, 59.5, 63, 61, 73], [18.5, 101, 26, 98, 31, 89, 36, 80, 42, 70, 47, 62, 52, 55, 55, 50, 56.6, 50, 59.5, 64, 61, 74]],
    [6.2, [16, 107, 21, 98, 26, 89, 31, 77, 35, 70, 40, 63, 45, 56, 50, 49, 53, 44, 54.5, 41.5, 54.8, 47, 55.1, 53, 56.4, 58, 58.5, 62, 60, 70], [16, 108, 21, 99, 27, 95, 31, 84, 36, 75, 42, 66, 47, 59, 51, 53, 54, 49, 55.1, 54, 58.5, 63, 60, 71]]
  ];
  // 最亮的地方：[秒, 畫面 x, y, 亮度]
  const GLOW = [[-.52, 45, 118, .5], [-.3, 45, 100, .7], [.2, 44, 54, 1.4], [.9, 47, 48, 1.5], [1.6, 47, 45, 1.25], [2.3, 49, 47, .95], [3.0, 48, 53, 1.05], [3.2, 58, 74, .16], [4.7, 58, 80, .22], [6.2, 57, 86, .30]];
  // 原片的鏡頭：第 1 鏡沿著石頭的軸往上走（石頭在畫面裡斜 28 度），第 2 鏡退遠一點
  function cam(t) {
    if (t < CUT) { const k = (t + .5) / 3.6; return { yaw: mix(-.05, .07, k), pitch: .16, dist: 2.4, roll: .49, x: -.10, y: .0, look: .217 * t }; }
    const k = (t - CUT) / (END - CUT); return { yaw: mix(-.05, .06, k), pitch: .10, dist: 4.4, roll: .05, x: -.08, y: 0, look: 1.02 + 1.18 * k };
  }
  function basis(c) { const cp = Math.cos(c.pitch), d = c.dist, eye = [Math.sin(c.yaw) * cp * d, Math.sin(c.pitch) * d + c.look, Math.cos(c.yaw) * cp * d], fw = V.norm([-eye[0], c.look - eye[1], -eye[2]]), r0 = V.norm(V.cross(fw, [0, 1, 0])), u0 = V.cross(r0, fw), C = Math.cos(c.roll || 0), S = Math.sin(c.roll || 0), rt = r0.map((v, k) => v * C + u0[k] * S); return { eye, fw, rt, up: V.cross(rt, fw) }; }
  function ray(c, u, v) { const b = basis(c), X = (u * .02 - 1 - (c.x || 0)) * TAN * ASP, Y = (1 - v * .02 - (c.y || 0)) * TAN; return [b.eye, b.fw.map((f, k) => f + b.rt[k] * X + b.up[k] * Y)]; }
  const onZ = (c, u, v, z) => { const [e, d] = ray(c, u, v), k = (z - e[2]) / d[2]; return [e[0] + d[0] * k, e[1] + d[1] * k, z]; };
  const N = 128, X0 = -1.6, X1 = 1.6, ZR = -.10, ZF = .34;
  const front = x => ZF - .42 * Math.pow(Math.abs(x + .02), 2.2); // 前面是微凸的
  function column(pts, c, z) { // 畫面上的折線 → 每個 x 的高度
    const P = []; for (let i = 0; i < pts.length; i += 2) { let p = onZ(c, pts[i], pts[i + 1], z === null ? ZF : z); if (z === null) for (let k = 0; k < 4; k++) p = onZ(c, pts[i], pts[i + 1], front(p[0])); if (!P.length || p[0] > P[P.length - 1][0] + .002) P.push(p); }
    const o = new Float32Array(N); let j = 0; for (let i = 0; i < N; i++) { const x = X0 + (X1 - X0) * i / (N - 1); while (j < P.length - 2 && x > P[j + 1][0]) j++; const a = P[j], b = P[j + 1]; o[i] = x < P[0][0] ? P[0][1] - (P[0][0] - x) * 2.2 : x > P[P.length - 1][0] ? P[P.length - 1][1] - (x - P[P.length - 1][0]) * 2.2 : mix(a[1], b[1], (x - a[0]) / (b[0] - a[0])); } o.lo = P[0][0]; o.hi = P[P.length - 1][0]; return o;
  }
  const COL = KEY.map(([t, a, b]) => { const c = cam(t); return { a: column(a, c, ZR), b: column(b, c, null) }; });
  // 斷面上每一點各自等速往上長，但每一點的速度不一樣：每一欄照原片量到的點擬合一條直線，斷面的細節再由著色器各自從一種破法等速長成另一種
  const X = n => X0 + (X1 - X0) * n / (N - 1), pick = (c, x) => { const f = Math.min(N - 1.001, Math.max(0, (x - X0) / (X1 - X0) * (N - 1))), i = Math.floor(f); return mix(c[i], c[i + 1], f - i); };
  const FREE = .62, avg = a => a.reduce((x, y) => x + y) / a.length, M = 97; // 自由視角鏡頭不動，整體慢一點才不會長出畫面
  const line = (T, Y) => { const mt = avg(T), my = avg(Y); let p = 0, q = 0; T.forEach((t, i) => { p += (t - mt) * (Y[i] - my); q += (t - mt) * (t - mt); }); return [my - p / q * mt, p / q]; };
  const blur = (a, r) => a.map((_, i) => { let s = 0, w = 0; for (let k = -r * 2; k <= r * 2; k++) { const j = Math.min(a.length - 1, Math.max(0, i + k)), g = Math.exp(-k * k / (r * r)); s += a[j] * g; w += g; } return s / w; });
  const FIT = [[q => q > 0 && q < CUT, 0], [q => q > CUT, .06]].map(([f, add]) => {
    const I = KEY.map((k, i) => i).filter(i => f(KEY[i][0])), T = I.map(i => KEY[i][0]), mt = avg(T), lo = avg(I.map(i => COL[i].a.lo)), hi = avg(I.map(i => COL[i].a.hi));
    const one = s => { const L = Array.from({ length: M }, (_, m) => line(T, I.map(i => { const c = COL[i]; return pick(c[s], c.a.lo + (c.a.hi - c.a.lo) * m / (M - 1)); }))), v = blur(L.map(l => Math.min(.80, Math.max(.26, l[1])) + add), 3); return { v, p: L.map((l, i) => l[0] + (l[1] - v[i]) * mt) }; };
    const J = GLOW.filter(g => f(g[0])), G = J.map(g => [...onZ(cam(g[0]), g[1], g[2], 0), g[3]]), A = one('a'), B = one('b'), o = new Float32Array(N * 4);
    for (let n = 0; n < N; n++) { const x = X(n), u = (x - lo) / (hi - lo), m = Math.min(M - 1.001, Math.max(0, u * (M - 1))), i = Math.floor(m), out = (u < 0 ? lo - x : u > 1 ? x - hi : 0) * 2.2; [A, B].forEach((c, k) => { o[n * 4 + k] = mix(c.p[i], c.p[i + 1], m - i) - out; o[n * 4 + 2 + k] = mix(c.v[i], c.v[i + 1], m - i); }); }
    const gv = avg(A.v); return { o, lo, hi, gv, glow: [0, 1, 2, 3].map(n => avg(G.map((g, i) => g[n] - (n === 1 ? gv * J[i][0] : 0)))) }; });
  const RISE = .85, TAU = .30, rise = t => RISE * Math.exp(-(t + .52) / TAU); // 開頭從畫面底下上來，速度一路平順地降到等速
  const data = new Float32Array(N * 4);
  // fw：1 照原片（3.133 秒切鏡時換成第 2 鏡的角度量到的形狀），0 自由視角（從頭到尾同一塊）
  function at(t, fw) {
    const [A, B] = FIT, two = t < CUT ? 0 : fw, T = mix(FREE, 1, fw) * t, r = t < CUT ? rise(t) : 0; let top = -9; const H = (F, n) => F.o[n] + F.o[n + 2] * T;
    for (let n = 0; n < N * 4; n += 4) { const h = mix(H(A, n), H(B, n), two) - r; data[n] = h; data[n + 1] = mix(H(A, n + 1), H(B, n + 1), two) - r; if (h > top) top = h; }
    const glow = [0, 1, 2, 3].map(n => mix(A.glow[n], B.glow[n], two)); glow[1] += mix(A.gv, B.gv, two) * T - r; glow[3] *= .35 + .65 * sm(-.52, .3, t);
    const k = mix((t + .52) / (END + 1.22), t < CUT ? (t + .52) / (CUT + .52) : (t - CUT) / (END - CUT), fw); // 斷面從第一種破法長到第二種，走到哪裡（等速）
    return { data, top, lo: mix(A.lo, B.lo, two), hi: mix(A.hi, B.hi, two), glow, two, k };
  }
  return { at, cam, basis, onZ, N, X0, X1, ZR, ZF, CUT, END, KEY, COL };
})();
