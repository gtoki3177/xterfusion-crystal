// 照原片的運鏡。時間都用 song.mp3 的秒數；只算數字，不碰畫面。
const Film = (() => {
  const [G0, G1] = SONG.grow, mix = (a, b, k) => a + (b - a) * k, sm = Crystal.sm;
  // 生長的七個鏡頭（原片剪接點）：[開始, 開頭的鏡頭, 結尾的鏡頭]。yaw、pitch 角度，dist 距離，x/y 看的點在畫面上往左右、上下偏多少，roll 畫面傾斜，f 對焦距離的倍數
  const SHOTS = [
    [0.065, { glow: -0.2, pale: 0.75, pr: 1, yaw: .02, pitch: .06, dist: 1.75, x: -.10, y: -1.75, roll: .06, ty: -.05, arcs: 0 }, { glow: -0.2, pale: 0.75, pr: 1, yaw: .66, pitch: .02, dist: 2.7, x: -.12, y: .05, roll: .16, ty: -.05, arcs: 0 }],
    [3.133, { glow: -0.42, pale: 0.85, pr: 1, yaw: 2.0, pitch: .02, dist: 3.7, x: .16, y: -.35, roll: .16, ty: 0, arcs: 0 }, { glow: -0.42, pale: 0.85, pr: 1, yaw: 1.25, pitch: -.14, dist: 2.45, x: .12, y: .30, roll: .48, ty: 0, arcs: 0 }],
    [6.600, { warm: 1.6, glow: 3, hot: 0.55, yaw: 2.3, pitch: .10, dist: 2.1, x: .42, y: .30, roll: .5, f: 9, arcs: 0 }, { warm: 1.6, glow: 3, hot: 0.55, yaw: 2.7, pitch: .16, dist: 2.2, x: .22, y: .25, roll: .4, f: 9, arcs: 0 }],
    [7.133, { glow: 2.8, pale: 0.85, top: 0.45, cu: 1, crisp: 0.8, warm: -0.8, yaw: 2.55, pitch: .10, dist: 8.6, x: .30, y: .24, roll: .24, arcs: .28 }, { glow: 2.8, pale: 0.85, top: 0.45, cu: 1, crisp: 0.8, warm: -0.8, yaw: 3.7, pitch: .26, dist: 11.4, x: .36, y: .02, roll: .14, arcs: .28 }],
    [10.267, { glow: 2.8, pale: 0.85, top: 0.45, cu: 1, crisp: 0.85, warm: -0.8, yaw: 3.5, pitch: .46, dist: 12.8, x: .02, y: .04, roll: .26, arcs: .3 }, { glow: 2.8, pale: 0.85, top: 0.45, cu: 1, crisp: 0.85, warm: -0.8, yaw: 4.75, pitch: .14, dist: 10.6, x: .04, y: .04, roll: -.10, arcs: .3 }],
    [13.600, { glow: 2.2, pale: 0.85, top: 0.3, cu: 0.8, crisp: 0.1, warm: -0.8, hot: 0.2, yaw: 6.18, pitch: -.06, dist: 5.7, x: .31, y: .16, roll: .05, arcs: .3 }, { glow: 2.2, pale: 0.85, top: 0.3, cu: 0.8, crisp: 0.1, warm: -0.8, hot: 0.2, yaw: 5.98, pitch: -.10, dist: 5.5, x: .02, y: .20, roll: .02, arcs: .3 }],
    [14.500, { glow: 1.8, pale: 0.85, cu: 1, crisp: 0.9, warm: -0.8, yaw: 5.4, pitch: 1.50, dist: 17.6, x: .02, y: 0, roll: 0, arcs: .25 }, { glow: 1.8, pale: 0.85, cu: 1, crisp: 0.9, warm: -0.8, yaw: 6.1, pitch: 1.50, dist: 15.6, x: .02, y: 0, roll: 0, arcs: .25 }],
    [15.467, { def: .012, glow: 3.2, crisp: -0.9, pale: 0.9, top: 1, cu: 0.5, warm: -0.85, hot: 0.3, yaw: 6.20, pitch: -.04, dist: 2.75, x: -.07, y: .15, roll: 0, f: .55, arcs: .15 }, { def: .003, glow: 0.1, crisp: -0.9, pale: 0.9, top: 1, cu: 0.5, warm: -0.85, hot: 0.3, yaw: 6.36, pitch: -.02, dist: 2.55, x: -.09, y: .06, roll: 0, f: .62, arcs: .15 }]
  ];
  // 前兩個鏡頭跟著切面往上走；最後收尖那一下長得快，鏡頭不跟著衝上去
  const cutY = g => Math.min(.44, Crystal.cutW(Math.min(1, g / Crystal.CORE))) * 1.96 + .2;
  // 切進生長鏡頭到 0% 之間的半秒：音晶從畫面底下升上來（g 是負的）
  const LEAD = (SONG.start - G0) / (G1 - G0);
  function grow(g) {
    const t = G0 + g * (G1 - G0); if (t < Stone.END) { const c = Stone.cam(t), s = t < Stone.CUT ? 0 : 1, a = SHOTS[s][0], b = SHOTS[s + 1][0]; return Object.assign(c, { shot: s, st: t - a, k: Math.min(1, Math.max(0, (t - a) / (b - a))), f: 1, pr: 1, arcs: 0, def: s ? .060 * Math.pow(sm(6.28, 6.66, t), 1.1) : 0 }); }
    const rise = t < G0 ? .8 * Math.pow((G0 - t) / .365, 1.9) : 0; let i = SHOTS.length - 1; while (i && t < SHOTS[i][0]) i--;
    const [a, A, B] = SHOTS[i], b = i + 1 < SHOTS.length ? SHOTS[i + 1][0] : G1, k = Math.min(1, Math.max(0, (t - a) / (b - a))), o = { shot: i, st: t - a, k, f: 1 }; for (const n in A) o[n] = mix(A[n], B[n], k); if (o.ty !== undefined) o.look = cutY(Math.max(0, g)) + o.ty; o.y -= rise; return o;
  }
  // 加速到爆炸：量原片音晶佔畫面的大小換算出來的距離
  const D = [[42.5, 15.4], [45.5, 13], [47.1, 11.2], [48.1, 8.8], [48.6, 7.0], [49.0, 5.6], [49.3, 4.2], [49.75, 2.8], [50.1, 1.9], [50.35, 1.5], [50.65, 1.15]];
  // 量到的點之間用平滑的曲線接（不超過量到的值），速度才不會一段一段突然變
  const LD = D.map(d => Math.log(d[1])), DS = D.slice(1).map((d, i) => (LD[i + 1] - LD[i]) / (d[0] - D[i][0])), DM = D.map((d, i) => i === 0 ? DS[0] : i === D.length - 1 ? DS[i - 1] : DS[i - 1] * DS[i] <= 0 ? 0 : 2 / (1 / DS[i - 1] + 1 / DS[i]));
  const R0 = SONG.run[0][0], BOOM = SONG.boom, END = SONG.done;
  const spin = t => { const T = BOOM - R0, p = Math.max(0, t - R0) / T; return -(.45 * p * T + 4.4 * T * p * p * p / 3); };
  const turn = t => { const T = BOOM - R0, p = Math.max(0, t - R0) / T; return (.5 * p * p + 8 * p * p * p / 3) * T; }; // 音晶自己也越轉越快，方向跟鏡頭相反，看起來才會疊加
  function run(t) {
    let i = 0; while (i < D.length - 2 && t > D[i + 1][0]) i++; const k = Math.min(1, Math.max(0, (t - D[i][0]) / (D[i + 1][0] - D[i][0])));
    const p = sm(48.4, BOOM, t); return { rot: turn(t), yaw: spin(t), pitch: mix(.34, .02, sm(42.5, 46.5, t)) - .10 * sm(47, 49, t), dist: Math.exp((h => (2 * k * k * k - 3 * k * k + 1) * LD[i] + (k * k * k - 2 * k * k + k) * h * DM[i] + (3 * k * k - 2 * k * k * k) * LD[i + 1] + (k * k * k - k * k) * h * DM[i + 1])(D[i + 1][0] - D[i][0])), x: 0, y: 0, roll: .05 * Math.sin(t * 1.3), f: 1 + 3 * sm(BOOM - .55, BOOM - .15, t), arcs: .4 * (1 - sm(44, 47.5, t)), warm: 4 * p, disc: t > BOOM - .10 ? 1 : 0, hot: t > BOOM - .10 ? 0 : sm(48.8, BOOM, t) };
  }
  // 炸開之後：照原片每一格量的（tools/boomflow.py）。先越退越慢，1.2 秒起往光裡推，越推越快，推到整片白；畫面一路逆時針越轉越快；光從左邊移到正中間
  const curve = P => t => { let i = 0; while (i < P.length - 2 && t > P[i + 1][0]) i++; const s = n => { const a = P[Math.max(0, n - 1)], b = P[Math.min(P.length - 1, n + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); }, [x, a] = P[i], [y, b] = P[i + 1], h = y - x, k = Math.min(1, Math.max(0, (t - x) / h)); return (2 * k * k * k - 3 * k * k + 1) * a + (k * k * k - 2 * k * k + k) * h * s(i) + (3 * k * k - 2 * k * k * k) * b + (k * k * k - k * k) * h * s(i + 1); };
  const bx = curve([[0, -.39], [.03, -.29], [.065, -.247], [.13, -.185], [.26, -.17], [.36, -.13], [.46, -.105], [.6, -.09], [.8, -.062], [1, -.04], [1.2, -.023], [1.73, -.01]]), by = curve([[0, .036], [.03, -.04], [.097, -.13], [.2, -.06], [.26, 0], [.35, .06], [.5, .028], [.8, .025], [1.2, .017], [1.73, .01]]);
  // 時機照原片；多近是量「單一物件在畫面上變大多少」對出來的（tools/objsize.py），已經扣掉我們的花和金粉自己長大、散開的份
  const pushed = curve([[1.10, 0], [1.16, 0], [1.22, -.012], [1.28, -.036], [1.33, -.060], [1.38, -.100], [1.43, -.152], [1.48, -.208], [1.53, -.280], [1.58, -.385], [1.62, -.510], [1.655, -.680], [1.69, -.910], [1.731, -1.22]]), push = e => e < 1.16 ? 1 : Math.exp(pushed(e));
  const away = curve([[0, 6.6], [.1, 9.2], [.25, 11.3], [.5, 13.4], [.8, 15.4], [1.05, 16.8], [1.2, 17.2], [1.5, 17.4], [1.8, 17.5]]);
  function boom(t) { const e = t - BOOM, r = Math.min(e, 1.33); return { yaw: .9 + e * .10, pitch: .06, dist: away(e) * push(e), x: bx(e), y: by(e), roll: -(.17 * r + .185 * r * r + .66 * (e - r)), f: 1, white: Math.pow(sm(1.63, 1.731, e), 2), e }; }
  return { grow, LEAD, run, boom, R0, BOOM, END, G0, G1, SHOTS };
})();
