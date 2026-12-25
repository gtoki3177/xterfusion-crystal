// WebGL2 繪圖：場景 → 景深 → 加亮層 → 泛光 → 調色
function createRenderer(canvas) {
  const { rng, V, Q, sm, LAYERS, CUTS, outline, proto, forms, pose, GROW } = Crystal;
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (!gl) return null;
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  const coarse = matchMedia('(pointer:coarse)').matches;
  const Qh = { shard: coarse ? 256 : 512, sub: coarse ? 5 : 6, ms: 4, steps: coarse ? 6 : 16, vsteps: coarse ? 10 : 30, volA: coarse ? [48, 80, 48] : [72, 116, 72], volB: coarse ? [28, 44, 28] : [40, 64, 40], dofN: coarse ? 20 : 40, frags: coarse ? 750 : 1300, bloom: 6,
    ss: coarse ? 1 : 2, maxDpr: coarse ? 2.5 : 3, maxPx: coarse ? 3.2e6 : 9.2e6 }; // ss：畫面用螢幕的幾倍解析度算再縮回來

  // ---- 編譯 ----
  const progs = {};
  function prog(name, vs, fs) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); p['s' + t] = h; }
    gl.linkProgram(p); const u = {}; progs[name] = { p, u, get(n) { return n in u ? u[n] : (u[n] = gl.getUniformLocation(p, n)); } }; return p;
  }
  prog('volA', GLSL.fsq, GLSL.volA); prog('volB', GLSL.fsq, GLSL.volB); prog('noise3', GLSL.fsq, GLSL.noise3); prog('bake', GLSL.fsq, GLSL.bake); prog('cell', GLSL.fsq, GLSL.cell); prog('env', GLSL.fsq, GLSL.env); prog('bg', GLSL.fsq, GLSL.bg);
  prog('stoneH', GLSL.fsq, GLSL.stoneH); prog('stoneN', GLSL.fsq, GLSL.stoneN); prog('stone', GLSL.fsq, GLSL.stoneFS); prog('macro', GLSL.fsq, GLSL.macroFS);
  prog('hero', GLSL.heroVS, GLSL.heroFS); prog('depth', GLSL.heroVS, GLSL.depthFS); prog('frag', GLSL.fragVS, GLSL.fragFS); prog('arc', GLSL.arcVS, GLSL.arcFS);
  prog('line', GLSL.lineVS, GLSL.lineFS); prog('spark', GLSL.sparkVS, GLSL.sparkFS); prog('dot', GLSL.dotVS, GLSL.dotFS);
  prog('gold', GLSL.goldVS, GLSL.goldFS); prog('fly', GLSL.flyVS, GLSL.flyFS); prog('pet', GLSL.petVS, GLSL.petFS);
  prog('dof', GLSL.fsq, GLSL.dof); prog('mix', GLSL.fsq, GLSL.mix); prog('down', GLSL.fsq, GLSL.down); prog('up', GLSL.fsq, GLSL.up); prog('final', GLSL.fsq, GLSL.final);
  for (const n in progs) { const p = progs[n].p; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { const l = [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].map(t => gl.getShaderInfoLog(p['s' + t])).join('\n') + gl.getProgramInfoLog(p); console.error('shader ' + n + ': ' + l); return null; } }
  const LK = { dense: .85, warm: .85, clear: .55, mottle: .9, wrinkle: 1 }; // 音晶的濃度、裡面的粉、透明度、明暗斑塊、皺褶
  let cur; const use = n => { cur = progs[n]; gl.useProgram(cur.p); if (!cur.ok) { cur.ok = 1; gl.uniform1i(cur.get('uOct'), 4); gl.uniform1i(cur.get('uFive'), 5); } }, u1 = (n, v) => gl.uniform1f(cur.get(n), v), ui = (n, v) => gl.uniform1i(cur.get(n), v),
    u2 = (n, a, b) => gl.uniform2f(cur.get(n), a, b), u3 = (n, a) => gl.uniform3f(cur.get(n), a[0], a[1], a[2]), u4 = (n, a) => gl.uniform4f(cur.get(n), a[0], a[1], a[2], a[3]), um = (n, m) => gl.uniformMatrix4fv(cur.get(n), false, m);
  const bind = (n, unit, target, tex) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target, tex); ui(n, unit); };
  const vaoNone = gl.createVertexArray(); const fsq = () => { gl.bindVertexArray(vaoNone); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  // ---- 貼圖 / 畫布 ----
  const T2 = gl.TEXTURE_2D, TA = gl.TEXTURE_2D_ARRAY, TC = gl.TEXTURE_CUBE_MAP;
  const par = (t, min, mag) => { gl.texParameteri(t, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(t, gl.TEXTURE_MAG_FILTER, mag); gl.texParameteri(t, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(t, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); };
  const target = (w, h, mips) => { const t = gl.createTexture(); gl.bindTexture(T2, t); gl.texStorage2D(T2, mips || 1, gl.RGBA16F, w, h); par(T2, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR, gl.LINEAR); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, T2, t, 0); return { t, f, w, h }; };

  // ---- 烘碎片 ----
  const SS = Qh.shard, shTex = [gl.RGBA16F, gl.RGBA8].map(fmt => { const t = gl.createTexture(); gl.bindTexture(TA, t); gl.texStorage3D(TA, 1, fmt, SS, SS, LAYERS + CUTS.length); par(TA, gl.LINEAR, gl.LINEAR); return t; });
  { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, SS, SS); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); use('bake'); u1('uSize', SS);
    for (let l = 0; l < LAYERS + CUTS.length; l++) { const { P, S } = l < LAYERS ? proto(l) : outline(l - LAYERS); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, shTex[0], 0, l); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, shTex[1], 0, l); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      const p = new Float32Array(96), s = new Float32Array(72); P.slice(0, 24).forEach((v, i) => p.set(v, i * 4)); S.slice(0, 18).forEach((v, i) => s.set(v, i * 4)); gl.uniform4fv(cur.get('uP'), p); gl.uniform4fv(cur.get('uS'), s); ui('uNP', Math.min(24, P.length)); ui('uNS', Math.min(18, S.length)); u1('uSeed', l + 1); u1('uWarp', l < 4 ? .42 : l < LAYERS ? .78 : .10); fsq(); }
    gl.deleteFramebuffer(f); }
  const envTex = gl.createTexture(); { const n = 256; gl.bindTexture(TC, envTex); gl.texStorage2D(TC, 7, gl.RGBA16F, n, n); par(TC, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, n, n); use('env');
    for (let i = 0; i < 6; i++) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, envTex, 0); ui('uFace', i); fsq(); } gl.bindTexture(TC, envTex); gl.generateMipmap(TC); gl.deleteFramebuffer(f); }

  // ---- 體積貼圖：音晶裡面有多濃、光透進去多少 ----
  const T3 = gl.TEXTURE_3D, vol = (dim, wrap) => { const t = gl.createTexture(); gl.bindTexture(T3, t); gl.texStorage3D(T3, 1, gl.RGBA8, ...dim); par(T3, gl.LINEAR, gl.LINEAR); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(T3, w, wrap || gl.CLAMP_TO_EDGE); return { t, dim }; };
  const VA = vol(Qh.volA), VB = vol(Qh.volB), NZ = vol([32, 32, 32], gl.REPEAT), volF = gl.createFramebuffer();
  const slices = v => { gl.bindFramebuffer(gl.FRAMEBUFFER, volF); gl.viewport(0, 0, v.dim[0], v.dim[1]); gl.bindVertexArray(vaoNone); for (let z = 0; z < v.dim[2]; z++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, v.t, 0, z); u1('uZ', z); gl.drawArrays(gl.TRIANGLES, 0, 3); } };
  use('noise3'); slices(NZ);
  const L1 = V.norm([-.42, .80, -.42]), L2 = V.norm([.70, -.25, .55]); let volKey = '', litKey = '', volRot = 0, lo = [-1, -2, -1], hi = [1, 2, 1];
  // 整顆自轉的時候，厚度不用重算：照沒轉的樣子算一次，查的時候把座標轉回去，只有光要重算
  function bakeVolume(list, tex, key, rot) {
    volRot = rot; if (key === volKey) { if (rot !== litKey) bakeLight(); return; } volKey = key;
    if (rot) { const a = trs([0, 0, 0], Q.axis([0, 1, 0], -rot), [1, 1, 1]), b = trs([0, 0, 0], Q.axis([0, 1, 0], rot), [1, 1, 1]); list = list.map(h => Object.assign({}, h, { M: mul(a, h.M), Mi: mul(h.Mi, b) })); }
    lo = [9, 9, 9]; hi = [-9, -9, -9];
    for (const h of list) { const m = h.M; for (let k = 0; k < 3; k++) { const e = Math.hypot(m[k], m[4 + k], m[8 + k]) * 1.12; lo[k] = Math.min(lo[k], m[12 + k] - e); hi[k] = Math.max(hi[k], m[12 + k] + e); } }
    const mi = new Float32Array(256), ct = new Float32Array(64), pr = new Float32Array(64); list.forEach((h, i) => { mi.set(h.Mi, i * 16); ct.set(h.cut, i * 4); pr.set([h.grow, h.seed, h.sc, h.l], i * 4); });
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    use('volA'); bind('uSh', 0, TA, tex); u1('uShSize', SS); u3('uLo', lo); u3('uHi', hi); u3('uRes3', VA.dim); ui('uN', list.length); gl.uniformMatrix4fv(cur.get('uMiA'), false, mi); gl.uniform4fv(cur.get('uCut'), ct); gl.uniform4fv(cur.get('uPar'), pr); slices(VA);
    bakeLight();
  }
  function bakeLight() {
    litKey = volRot; const back = Q.axis([0, 1, 0], -volRot); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    use('volB'); bind('uVA', 0, T3, VA.t); u3('uLo', lo); u3('uHi', hi); u3('uRes3', VB.dim); u3('uL1', Q.rot(back, L1)); u3('uL2', Q.rot(back, L2)); slices(VB);
  }

  // ---- 幾何 ----
  function ico(sub) {
    const t = (1 + Math.sqrt(5)) / 2; let v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(V.norm);
    let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    for (let s = 0; s < sub; s++) { const m = new Map(), mid = (a, b) => { const k = a < b ? a * 65536 + b : b * 65536 + a; if (!m.has(k)) { m.set(k, v.length); v.push(V.norm([v[a][0] + v[b][0], v[a][1] + v[b][1], v[a][2] + v[b][2]])); } return m.get(k); }; const n = []; for (const [a, b, c] of f) { const x = mid(a, b), y = mid(b, c), z = mid(c, a); n.push([a, x, z], [b, y, x], [c, z, y], [x, y, z]); } f = n; }
    return { v: new Float32Array(v.flat()), i: new Uint16Array(f.flat()) };
  }
  const buf = (d, t, usage) => { const b = gl.createBuffer(); gl.bindBuffer(t || gl.ARRAY_BUFFER, b); gl.bufferData(t || gl.ARRAY_BUFFER, d, usage || gl.STATIC_DRAW); return b; };
  function mesh(verts, comps, idx, inst, dyn) { // inst: Float32Array 每筆 12
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); buf(verts); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, comps, gl.FLOAT, false, 0, 0);
    let ib = null; if (inst) { ib = buf(inst, gl.ARRAY_BUFFER, dyn ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(k + 1); gl.vertexAttribPointer(k + 1, 4, gl.FLOAT, false, 48, k * 16); gl.vertexAttribDivisor(k + 1, 1); } }
    if (idx) buf(idx, gl.ELEMENT_ARRAY_BUFFER); gl.bindVertexArray(null); return { vao, ib, n: idx ? idx.length : verts.length / comps, data: inst, count: inst ? inst.length / 12 : 0 };
  }
  const drawInst = (m, count) => { gl.bindVertexArray(m.vao); gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0, count === undefined ? m.count : count); };
  const upload = (m, count) => { gl.bindBuffer(gl.ARRAY_BUFFER, m.ib); gl.bufferSubData(gl.ARRAY_BUFFER, 0, m.data, 0, (count === undefined ? m.count : count) * 12); };
  const grid = (nu, us, vs) => { const v = [], ix = []; for (let i = 0; i <= nu; i++) for (const b of vs) v.push(us(i / nu), b); const k = vs.length; for (let i = 0; i < nu; i++) for (let j = 0; j < k - 1; j++) { const a = i * k + j; ix.push(a, a + k, a + 1, a + 1, a + k, a + k + 1); } return [new Float32Array(v), new Uint16Array(ix)]; };
  const R = rng(4242);
  const H = ico(Qh.sub), heroM = mesh(H.v, 3, H.i), Hs = ico(Qh.sub - 1), heroS = mesh(Hs.v, 3, Hs.i); // 大塊用細網格，小塊用粗一級的
  const [cv0, ci0] = grid(112, u => u * 2 - 1, Array.from({ length: 113 }, (_, i) => i / 56 - 1)), capV = new Float32Array(cv0.length / 2 * 3); for (let i = 0; i < cv0.length / 2; i++) { capV[i * 3] = cv0[i * 2]; capV[i * 3 + 1] = cv0[i * 2 + 1]; } const capM = mesh(capV, 3, ci0); // 切面
  // 中型碎片
  const midN = 64, mid = new Float32Array(midN * 12); for (let i = 0; i < midN; i++) { const far = i < 40, r = far ? 3.2 + R() * 6.2 : 1.7 + R() * 2.2, big = R() < .22; const s = (far ? .10 + R() * .20 : .045 + R() * .11) * (big ? 1.75 : 1); mid.set([R() * 6.283, r, -3.1 + R() * 6.6, i / midN, s * (.6 + R() * .6), s * (.9 + R() * .9), s * (.45 + R() * .5), Math.floor(R() * LAYERS), R() - .5, R() - .5, R() - .5, (R() - .5) * .9], i * 12); }
  const I2 = ico(3), midM = mesh(I2.v, 3, I2.i, mid);
  // 碎屑環
  const fr = new Float32Array(Qh.frags * 12), rings = [1.15, 1.75, 2.35, 2.95, 3.5]; for (let i = 0; i < Qh.frags; i++) { const k = Math.floor(Math.pow(R(), .75) * 5), s = .011 + Math.pow(R(), 4) * .046; let a = R() * 6.283; a += .35 * Math.sin(a * 2 + k); fr.set([a, rings[k], -1.55 - .10 * k, R(), s, s * (1 + R()), s * .8, Math.floor(R() * LAYERS), R() - .5, R() - .5, R() - .5, (R() - .5) * 2.4], i * 12); }
  const I1 = ico(1), fragM = mesh(I1.v, 3, I1.i, fr);
  // 生長第 1、2 鏡旁邊的碎片：[畫面 x, y（0–1，左上角起）開頭, 結尾, 遠近（鏡頭距離的倍數）, 寬, 高（佔畫面高）]，位置是從原片量的
  const PROP = [[[.79, .16, .70, .29, 1.75, .045, .12], [.42, .22, .36, .13, 1.8, .025, .05], [.62, .05, .66, .10, 1.9, .03, .05], [.12, .30, .03, .20, .72, .03, .03]],
    [[.915, .43, .90, .34, 1.12, .125, .150], [.565, .01, .515, .32, 1.05, .036, .080], [.605, .41, .72, .79, 1.1, .018, .040], [.76, .31, .88, .58, 1.2, .024, .026], [.03, .02, .17, .69, .90, .036, .042], [.02, -.04, .012, .30, .80, .125, .150], [.33, -.20, .285, .12, .86, .120, .23], [.70, .53, .80, .78, 1.3, .020, .024], [.02, .62, .11, .98, 1.1, .014, .016], [.64, .88, .70, 1.2, 1.2, .03, .075]]];
  PROP[0] = []; for (const q of []) { const l = 0, x = l ? R() * .24 : .66 + R() * .24, y = l ? .34 + R() * .5 : .72 + R() * .2, z = .006 + R() * .007; PROP[1].push([x, y, x + .02 + R() * .07, y + .34 + R() * .16, .92 + R() * .3, z, z * (1 + R())]); }
  PROP[3] = [[.20, .29, .11, .16, .8, .05, .085], [.16, .36, -.02, .22, .85, .04, .06], [1.06, .33, .80, .39, .9, .035, .05], [.345, .19, .26, .11, .95, .02, .028], [.355, .405, .28, .365, 1, .018, .028], [.55, .49, .43, .50, 1.05, .02, .026], [.70, .49, .60, .53, 1.05, .018, .03], [.825, .34, .765, .395, .95, .012, .024], [.09, .65, -.01, .60, .8, .04, .045]];
  PROP[4] = [[.74, .95, 1.3, 1.08, .7, .04, .07], [.76, .22, .75, -.12, .9, .024, .045], [.95, .32, .97, -.02, .85, .03, .045], [.79, .345, .92, .02, .9, .018, .032], [.12, .01, -.05, -.15, .8, .05, .06], [.47, .47, .48, .505, 1, .012, .022], [.88, -.03, 1.02, .12, .8, .03, .05]];
  PROP[5] = [[.15, .09, .01, .23, .8, .035, .06], [.32, .10, .17, .20, .85, .03, .06], [.42, .76, .39, .75, .95, .02, .04], [.53, .52, .405, .51, .95, .022, .045]];
  PROP[6] = [[.105, .215, .005, .37, .6, .06, .10], [.31, .04, .235, .10, .7, .05, .06], [.835, .25, .96, .12, .7, .035, .05], [.76, .59, .82, .46, .75, .022, .05], [.78, .785, .855, .65, .8, .035, .045], [.895, .33, .95, .09, .7, .02, .025], [.105, .67, .03, .94, .7, .018, .025]];
  const propM = mesh(I2.v, 3, I2.i, new Float32Array(420 * 12), true), trkM = mesh(I1.v, 3, I1.i, new Float32Array(1400 * 12), true), propS = Array.from({ length: 420 }, () => [Math.floor(R() * LAYERS), R(), R() - .5, R() - .5, R() - .5, (R() - .5) * 1.1]), bokeh = Array.from({ length: 84 }, () => [R() * 1.1 - .05, R() * .95, R(), R()]);
  // 弧線
  const arcs = []; const addArc = (r, dr, y, dy, th, len, w, hot, o) => arcs.push(Object.assign({ r, dr, y, dy, th, len, w, hot, seed: R(), p: 1, spd: (.035 + R() * .05) * (R() < .3 ? -1 : 1), g0: .36 + R() * .16 }, o));
  for (let i = 0; i < 9; i++) addArc(1.7 + i * .38 + R() * .5, (R() - .4) * .8, .35 + i * .33 + (R() - .5) * .4, .10 + R() * .45, R() * 6.283, 2.6 + R() * 3.4, .013 + R() * .013, .75 + R() * .7);
  for (let i = 0; i < 5; i++) addArc(3.0 + i * .75 + R() * .6, (R() - .5) * .7, -2.5 - i * .30, (R() - .5) * .5, R() * 6.283, 1.8 + R() * 2.6, .014 + R() * .012, .30);
  addArc(4.9, .5, 1.75, .5, 2.2, 4.4, .034, 1.1); addArc(5.6, -.6, 2.6, .5, 4.9, 3.8, .034, .9); addArc(4.0, .3, 2.2, .6, .6, 4.9, .026, 1.2);
  const [av, ai] = grid(170, u => u, [0, 1, 2, 3, 4, 5, 6].map(k => k / 6 * Math.PI * 2)), arcM = mesh(av, 2, ai, new Float32Array(arcs.length * 12), true), curM = mesh(av, 2, ai, new Float32Array(32 * 12), true);
  // 網格線：放在環外面很遠的地方，比音晶近的那一側在 lineFS 裡淡掉，所以從哪個角度看都在音晶後面
  const lines = [], FAR = 2.1; const ln = (a, b, w, win) => lines.push([...a.map(v => v * FAR), R() * .86, ...b.map(v => v * FAR), w, ...win]); const tl = Q.mul(Q.axis([0, 0, 1], -.16), Q.axis([1, 0, 0], .10));
  const seg = (a, b, w, win, cut) => { a = Q.rot(tl, a); b = Q.rot(tl, b); if (R() < cut) return; ln(a, b, w, win); };
  { const st = .82, n = 4, win = [.44, .62, .84, 0]; for (let i = -n; i <= n; i++) for (let j = -2; j <= 2; j++) { const s = () => R() * 1.6; seg([i * st, -n * st * .8 + s(), j * 1.5], [i * st, n * st * .8 - s(), j * 1.5], -1, win, .45); seg([-n * st + s(), i * st * .8, j * 1.5], [n * st - s(), i * st * .8, j * 1.5], -1, win, .5); if (Math.abs(j) < 2) seg([i * st, j * 1.5, -3 + s()], [i * st, j * 1.5, 3 - s()], -1, win, .55); }
    for (let k = 0; k < 13; k++) { const p = [(R() - .5) * 7, (R() - .5) * 5, (R() - .5) * 5], h = R() < .5; ln(p, [p[0] + (h ? .55 : 0), p[1] + (h ? 0 : .55), p[2]], 1.5, [.46 + R() * .1, .60, .86, .12]); lines[lines.length - 1][3] = .91 + R() * .08; } }
  const patch = (c, ax, ay, nx, ny, s) => { const win = [.62 + R() * .1, .85, 1.5, 1]; for (let i = 0; i < nx; i++) { const o = i * s, e = .18 + R() * .3; ln([0, 1, 2].map(k => c[k] + ax[k] * o - ay[k] * e), [0, 1, 2].map(k => c[k] + ax[k] * o + ay[k] * (ny * s * (.55 + R() * .5))), .85, win); } for (let j = 0; j < ny; j++) { const o = j * s, e = R() * .3; ln([0, 1, 2].map(k => c[k] + ay[k] * o - ax[k] * e), [0, 1, 2].map(k => c[k] + ay[k] * o + ax[k] * (nx * s * (.4 + R() * .7))), .85, win); } };
  const px = V.norm([.92, -.30, .25]), py = V.norm([.22, .95, -.2]); patch([-3.1, .75, -1.6], px, py, 6, 5, .17); patch([1.5, -.15, -1.1], V.norm([.98, -.05, -.2]), V.norm([.1, .98, .1]), 4, 3, .16); patch([.6, 1.4, 2.6], V.norm([.3, -.1, .95]), py, 5, 4, .17); patch([-1.6, -.4, 2.7], V.norm([.9, .1, .4]), py, 4, 4, .16); patch([3.0, .9, .4], V.norm([.1, -.2, .97]), py, 5, 4, .17);
  for (const l of lines.filter(l => l[11] === 1)) lines.push([-l[0], l[1] * .6 - 1, -l[2], l[3], -l[4], l[5] * .6 - 1, -l[6], ...l.slice(7)]); // 小片方格對面也放一份，轉到哪邊後面都有
  { const o = Q.rot(tl, [.41 * FAR, .33 * FAR, .75 * FAR]); for (const l of lines.filter(l => l[7] === -1)) lines.push([l[0] + o[0], l[1] + o[1], l[2] + o[2], (l[3] * 1.7) % .86, l[4] + o[0], l[5] + o[1], l[6] + o[2], ...l.slice(7)]); } // 大方格錯開半格再放一份，密度才跟原片一樣
  const [lv, li] = grid(1, u => u, [-1, 1]), lineM = mesh(lv, 2, li, new Float32Array(lines.flat()));
  // 電光
  const SPK = 27, sparks = Array.from({ length: SPK }, () => ({ t: 9, on: 0 })), [sv, si] = grid(150, u => u, [-1, 0, 1]), sparkM = mesh(sv, 2, si, new Float32Array(SPK * 12), true);
  // 爆炸：碎片、蝴蝶、花（隨機數另開一組，不影響其他東西的位置）
  const Rb = rng(777), dir3 = () => { const y = Rb() * 2 - 1, a = Rb() * 6.283, q = Math.sqrt(1 - y * y); return [Math.cos(a) * q, y, Math.sin(a) * q]; };
  const BIT = coarse ? 260 : 460, bit = new Float32Array(BIT * 12); for (let i = 0; i < BIT; i++) { const d = dir3(), z = .022 + Math.pow(Rb(), 3) * .085; bit.set([...d, (i + .5) / BIT, z * (.6 + Rb() * .5), z * (1 + Rb() * .9), z * .55, Math.floor(Rb() * LAYERS), Rb() - .5, Rb() - .5, Rb() - .5, (Rb() - .5) * 9], i * 12); } const bitM = mesh(I1.v, 3, I1.i, bit);
  const FLY = coarse ? 150 : 230, fl = new Float32Array(FLY * 12); for (let i = 0; i < FLY; i++) { const d = dir3(), near = i < FLY * .5; fl.set([...d, near ? .7 + Rb() * 1.5 : 2 + Math.pow(Rb(), .8) * 6.5, .10 + Rb() * .12, .16 + Rb() * .30, 9 + Rb() * 9, Rb() * 6.283, ...(q => { const l = Math.hypot(...q); return q.map(v => v / l); })([Rb() - .5, Rb() - .5, Rb() - .5, Rb() - .5])], i * 12); }
  const wing = []; const wi = []; for (const sd of [1, -1]) { const o = wing.length / 3; wing.push(0, -.85, sd, 1.15, -.85, sd, 1.15, 1.05, sd, 0, 1.05, sd); wi.push(o, o + 1, o + 2, o, o + 2, o + 3); } const flyM = mesh(new Float32Array(wing), 3, new Uint16Array(wi), fl);
  const pets = []; {
    const orth = d => { const a = V.norm(V.cross(d, Math.abs(d[1]) < .9 ? [0, 1, 0] : [1, 0, 0])); return [a, V.cross(d, a)]; }, add = (p, dl, d, L, sd, w) => pets.push(...p, dl, ...d, L, ...sd, w);
    for (let k = 0; k < 54; k++) { const d = dir3(), r = .55 + Rb() * 1.35, c = d.map(v => v * r), [a, b] = orth(d), dl = .62 + r * .35 + Rb() * .35, z = .28 + Rb() * .30, rings = k % 3 === 0 ? 3 : 2; // 一朵花：兩三圈花瓣
      for (let q = 0; q < rings; q++) { const n = 6 + (k % 3) * 2 - q, open = .95 - q * .36; for (let i = 0; i < n; i++) { const t = (i + q * .5 + Rb() * .2) / n * 6.283, o = [0, 1, 2].map(j => a[j] * Math.cos(t) + b[j] * Math.sin(t)), dd = V.norm([0, 1, 2].map(j => o[j] * open + d[j] * (1.15 - open * .7))); add(c, dl + q * .05, dd, z * (1 - q * .18), V.cross(d, o), z * (k % 3 === 0 ? .13 : .26)); } } }
    for (let k = 0; k < 17; k++) { const d = k < 11 ? V.norm([Math.cos(.9 + (k - 5) * .06), (k - 4) * .13, -Math.sin(.9) + (Rb() - .5) * .5]) : dir3(), [a, b] = orth(d), len = 1.7 + Rb() * 1.1, bd = (Rb() - .5) * .8, dl = .50 + Rb() * .2, at = s => [0, 1, 2].map(j => d[j] * (.4 + s * len) + a[j] * bd * s * s); // 枝條：一根莖，兩邊排滿小葉
      for (let i = 0; i < 9; i++) { const p = at(i / 9), q = at((i + 1) / 9), v = [0, 1, 2].map(j => q[j] - p[j]); add(p, dl + i * .045, V.norm(v), -Math.hypot(...v) * 1.15, a, .007); }
      const m = 44; for (let i = 0; i < m; i++) { const s = .22 + .78 * i / m, t = i * 2.4, o = [0, 1, 2].map(j => a[j] * Math.cos(t) + b[j] * Math.sin(t)), z = .21 * (1.15 - s * .75); add(at(s), dl + .12 + s * .42, V.norm([0, 1, 2].map(j => o[j] + d[j] * .75)), -z, V.cross(d, o), z * .24); } } }
  const [pv, pi] = grid(4, u => u * 2 - 1, [0, .14, .32, .52, .74, 1]), petM = mesh(pv, 2, pi, new Float32Array(pets)), GOLD = coarse ? 9000 : 26000;

  // 光斑與塵
  const DOT = 460, dotM = mesh(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2, new Uint16Array([0, 1, 2, 0, 2, 3]), new Float32Array(DOT * 12), true);
  const dust = Array.from({ length: 130 }, () => [R() * 6.283, .8 + R() * 6.5, (R() - .5) * 7, R()]), ringsD = Array.from({ length: 58 }, () => [R() * 6.283, 2.6 + R() * 5, (R() - .5) * 6.5, R()]), rise = Array.from({ length: 330 }, () => [(R() - .5) * 4.6, R(), (R() - .5) * 4.6, R()]);
  const lumps = []; let lumpI = 0; const LUMP = 170; for (let i = 0; i < LUMP; i++) lumps.push({ t: 9, life: 1 });

  // ---- 第一顆石頭：高度圖每格重畫 ----
  const STW = coarse ? 768 : 1536, STH = coarse ? 384 : 768, SBOX = [Stone.X0, Stone.X1, -.62, .46], f32 = !!gl.getExtension('EXT_color_buffer_float');
  const tex2 = (fmt, w, h, flt) => { const t = gl.createTexture(); gl.bindTexture(T2, t); gl.texStorage2D(T2, 1, fmt, w, h); par(T2, flt, flt); return t; }, fbo = t => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, T2, t, 0); return f; };
  const proT = tex2(gl.RGBA16F, Stone.N, 1, gl.LINEAR), stH = tex2(f32 ? gl.RG32F : gl.RGBA16F, STW, STH, gl.NEAREST), stN = tex2(gl.RGBA16F, STW, STH, gl.LINEAR), stHf = fbo(stH), stNf = fbo(stN);
  function stoneMap(s, t) {
    gl.bindTexture(T2, proT); gl.texSubImage2D(T2, 0, 0, 0, Stone.N, 1, gl.RGBA, gl.FLOAT, s.data); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.viewport(0, 0, STW, STH);
    gl.bindFramebuffer(gl.FRAMEBUFFER, stHf); use('stoneH'); bind('uPro', 0, T2, proT); u4('uBox', SBOX); u1('uAmp', 1 - .72 * s.two); u1('uGk', s.k); u1('uTwo', s.two); fsq();
    gl.bindFramebuffer(gl.FRAMEBUFFER, stNf); use('stoneN'); bind('uH', 0, T2, stH); u4('uBox', SBOX); fsq();
  }

  // ---- 尺寸 ----
  let W = 0, HH = 0, scale = 1, F = null, ssK = 1, top = 1; // ssK：算圖解析度是螢幕的幾倍；top：scale 是 1 的時候的 ssK
  function free() { if (!F) return; for (const k in F) { const o = F[k]; if (Array.isArray(o)) o.forEach(x => { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); }); else if (o && o.f) { if (o.t) gl.deleteTexture(o.t); if (o.c) gl.deleteRenderbuffer(o.c); if (o.d) gl.deleteRenderbuffer(o.d); gl.deleteFramebuffer(o.f); } } F = null; }
  let msaa = Math.min(Qh.ms, gl.getParameter(gl.MAX_SAMPLES) || 0);
  function build(w, h) {
    free(); W = w; HH = h; F = {}; const rb = (fmt, s) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); if (s > 1) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, fmt, w, h); else gl.renderbufferStorage(gl.RENDERBUFFER, fmt, w, h); return r; };
    F.scene = target(w, h);
    if (msaa > 1) { const f = gl.createFramebuffer(), c = rb(gl.RGBA16F, msaa), d = rb(gl.DEPTH_COMPONENT24, msaa); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); F.ms = { f, c, d }; if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { msaa = 0; return build(w, h); } }
    else { const d = rb(gl.DEPTH_COMPONENT24, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, F.scene.f); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); F.scene.d = d; }
    const q = Math.max(1, ssK), nw = Math.round(w / q), nh = Math.round(h / q); // 螢幕的解析度
    F.back = target(Math.max(1, nw >> 2), Math.max(1, nh >> 2), 4); F.dof = target(nw, nh); F.st = ssK > 1.05 ? target(nw, nh) : null; const hw = Math.max(1, nw >> 1), hh = Math.max(1, nh >> 1); F.pre = ssK > 1.4 ? target(nw, nh) : null; F.hdr = target(w, h); F.bl = []; let bw = hw, bh = hh; for (let i = 0; i < Qh.bloom; i++) { F.bl.push(target(Math.max(2, bw), Math.max(2, bh))); bw >>= 1; bh >>= 1; }
  }
  function resize() { const r = canvas.getBoundingClientRect(), dp = Math.min(window.devicePixelRatio || 1, Qh.maxDpr); top = Math.max(1, Math.min(Qh.ss, Math.sqrt(Qh.maxPx / Math.max(1, r.width * r.height)) / dp)); const d = dp * top * scale, w = Math.max(2, Math.round(r.width * d)), h = Math.max(2, Math.round(r.height * d)); if (w !== canvas.width || h !== canvas.height || !F) { canvas.width = w; canvas.height = h; ssK = top * scale; build(w, h); } }

  // ---- 矩陣 ----
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
  function inv(m) { const o = new Float32Array(16), a = m, b = [a[0] * a[5] - a[1] * a[4], a[0] * a[6] - a[2] * a[4], a[0] * a[7] - a[3] * a[4], a[1] * a[6] - a[2] * a[5], a[1] * a[7] - a[3] * a[5], a[2] * a[7] - a[3] * a[6], a[8] * a[13] - a[9] * a[12], a[8] * a[14] - a[10] * a[12], a[8] * a[15] - a[11] * a[12], a[9] * a[14] - a[10] * a[13], a[9] * a[15] - a[11] * a[13], a[10] * a[15] - a[11] * a[14]], d = 1 / (b[0] * b[11] - b[1] * b[10] + b[2] * b[9] + b[3] * b[8] - b[4] * b[7] + b[5] * b[6]);
    o[0] = (a[5] * b[11] - a[6] * b[10] + a[7] * b[9]) * d; o[1] = (a[2] * b[10] - a[1] * b[11] - a[3] * b[9]) * d; o[2] = (a[13] * b[5] - a[14] * b[4] + a[15] * b[3]) * d; o[3] = (a[10] * b[4] - a[9] * b[5] - a[11] * b[3]) * d; o[4] = (a[6] * b[8] - a[4] * b[11] - a[7] * b[7]) * d; o[5] = (a[0] * b[11] - a[2] * b[8] + a[3] * b[7]) * d; o[6] = (a[14] * b[2] - a[12] * b[5] - a[15] * b[1]) * d; o[7] = (a[8] * b[5] - a[10] * b[2] + a[11] * b[1]) * d; o[8] = (a[4] * b[10] - a[5] * b[8] + a[7] * b[6]) * d; o[9] = (a[1] * b[8] - a[0] * b[10] - a[3] * b[6]) * d; o[10] = (a[12] * b[4] - a[13] * b[2] + a[15] * b[0]) * d; o[11] = (a[9] * b[2] - a[8] * b[4] - a[11] * b[0]) * d; o[12] = (a[5] * b[7] - a[4] * b[9] - a[6] * b[6]) * d; o[13] = (a[0] * b[9] - a[1] * b[7] + a[2] * b[6]) * d; o[14] = (a[13] * b[1] - a[12] * b[3] - a[14] * b[0]) * d; o[15] = (a[8] * b[3] - a[9] * b[1] + a[10] * b[0]) * d; return o; }
  const trs = (p, q, s) => { const [x, y, z, w] = q, m = new Float32Array(16); m[0] = (1 - 2 * (y * y + z * z)) * s[0]; m[1] = 2 * (x * y + z * w) * s[0]; m[2] = 2 * (x * z - y * w) * s[0]; m[4] = 2 * (x * y - z * w) * s[1]; m[5] = (1 - 2 * (x * x + z * z)) * s[1]; m[6] = 2 * (y * z + x * w) * s[1]; m[8] = 2 * (x * z + y * w) * s[2]; m[9] = 2 * (y * z - x * w) * s[2]; m[10] = (1 - 2 * (x * x + y * y)) * s[2]; m[12] = p[0]; m[13] = p[1]; m[14] = p[2]; m[15] = 1; return m; };

  // ---- 把生長用的那顆音晶切成一塊一塊 ----
  const CP = forms[GROW].parts, ceTex = [gl.RGBA16F, gl.RGBA8].map(fmt => { const t = gl.createTexture(); gl.bindTexture(TA, t); gl.texStorage3D(TA, 1, fmt, SS, SS, CP.length); par(TA, gl.LINEAR, gl.LINEAR); return t; });
  { const f = gl.createFramebuffer(), M = CP.map(p => trs(p.p, p.q, p.s)), I = M.map(inv), L = new Float32Array(16); CP.forEach((p, i) => { L[i] = p.l; }); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, SS, SS); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); use('cell'); bind('uSh', 0, TA, shTex[0]); bind('uSh2', 1, TA, shTex[1]); u1('uShSize', SS); u1('uSize', SS); ui('uN', CP.length); ui('uK', 20); ui('uBi', 7); gl.uniform1fv(cur.get('uLs'), L);
    CP.forEach((p, i) => { const m = new Float32Array(256); I.forEach((v, j) => m.set(mul(v, M[i]), j * 16)); ui('uMe', i); gl.uniformMatrix4fv(cur.get('uMji'), false, m); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, ceTex[0], 0, i); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, ceTex[1], 0, i); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); fsq(); }); gl.deleteFramebuffer(f); }

  // ---- 動作狀態 ----
  const S = { form: 5, oT: 9, xT: 9, xs: 0, xv: 0, kick: 0, flash: 0, oCount: 0, doneT: 9 };
  const P = rng(99);
  const TILT = Q.mul(Q.axis([0, 0, 1], -.17), Q.axis([1, 0, 0], .06));
  const now = { t: 0 };
  function spawnSparks(k) {
    let made = 0; for (let i = 0; i < SPK && made < 9; i++) { const s = sparks[i]; if (s.t < .20) continue; Object.assign(s, { t: -made * .004, r: 1.5 + P() * 3.6, y: -2.1 + (made + P()) / 9 * 4.5, a: P() * 6.283, l: (1.3 + P() * 2.1) * (P() < .5 ? -1 : 1), sd: P(), w: P() < .22 ? .013 : .006 + P() * .004, j: P() < .62 ? .10 + P() * .22 : .6 + P() * .7, sl: (P() - .5) * .8, k: k * (.7 + P() * .5) }); made++; }
  }
  function burst(n, center) {
    for (let i = 0; i < n; i++) { const o = lumps[lumpI++ % LUMP], a = P() * 6.283, up = P() * 3.4 - 1.2, r = .55 + P() * .55, v = 1.6 + P() * 7; Object.assign(o, { t: -P() * .03, life: 1.3 + P() * 1.9, p: [center[0] + Math.cos(a) * r, center[1] + (P() - .5) * 2.0, center[2] + Math.sin(a) * r], v: [Math.cos(a) * v, up * .8, Math.sin(a) * v], s: .06 + P() * P() * .22, sd: P(), k: .10 + Math.pow(P(), 3) * 2.6, ring: false, drag: 4.5 }); }
  }
  function stream() { // 一整串光斑從音晶旁邊拉過去
    const a = P() * 6.283, d = [Math.cos(a), -.45 + P() * .3, Math.sin(a)], b = [-Math.sin(a) * .5, .25, Math.cos(a) * .5]; for (let i = 0; i < 34; i++) { const s = (i / 34 - .5) * 6.2, w = .10 + Math.abs(s) * .07; const o = lumps[lumpI++ % LUMP]; Object.assign(o, { t: -Math.abs(s) * .03, life: 1.0 + P() * .9, p: [d[0] * s + b[0] + (P() - .5) * w * 2, d[1] * s + b[1] + (P() - .5) * w * 2, d[2] * s + b[2] + (P() - .5) * w * 2], v: [(P() - .5) * .25, (P() - .5) * .25, (P() - .5) * .25], s: .030 + P() * .055, sd: P(), k: .3 + P() * 1.1, ring: false, drag: 1 }); }
  }
  function hitX() { S.xv = Math.min(14, S.xv + 9.5); S.xT = 0; S.flash = Math.max(S.flash, .55); S.pulse = 1; spawnSparks(1); }
  function hitO() {
    if (S.g >= .985) { S.form = (S.form + 1) % forms.length; S.pack = false; } /* 還在長的時候不換形狀 */ /* 連打時光斑和閃光少一點 */ const ease = Math.max(.28, Math.min(1, S.oT / .42)); S.oT = 0; S.oCount++; S.kick = 1; S.flash = Math.max(S.flash * .8, ease); burst(Math.round(22 * ease), [0, .1, 0]); if (S.oCount % 5 === 3) stream();
    const n = 3 + (S.oCount % 2); for (let i = 0; i < n; i++) { const a = arcs[Math.floor(P() * arcs.length)]; a.p = 0; a.th = P() * 6.283; if (P() < .5) a.len = -a.len; }
    if (S.oCount % 3 === 1) { const a = arcs[arcs.length - 1 - (S.oCount % 2)]; a.p = 0; a.th = P() * 6.283; }
  }
  function setForm(i) { S.form = ((i % forms.length) + forms.length) % forms.length; S.oT = 9; S.pack = false; }

  // ---- 每一格 ----
  { // 第 4 鏡左下那一大片暗的碎屑：太暗追不到，照原片的範圍和漂的方向補上
    const r = rng(313), add = []; for (let i = 0; i < 520; i++) { const u = r() * 1.25 - .02, dn = r(), y = .40 + .42 * u - .06 * u * u + dn * (.42 - .1 * u), n = .5 + dn * .9, x0 = u * 1000, y0 = y * 1000, vx = -95 * n - 20 * r(), vy = -45 * n, z = 6 + 15 * Math.pow(r(), 3); add.push([713, 1027, x0, y0, x0 + vx * .5, y0 + vy * .5 - 4, x0 + vx, y0 + vy, z * (.7 + r() * .7), z, 40, 0]); }
    if (TRACKS[3]) TRACKS[3] = TRACKS[3].concat(add); }
  const mix1 = (a, b, k) => a + (b - a) * k;
  const face = pt => { const m = pt.s.indexOf(Math.min(...pt.s)), e = [0, 0, 0]; e[m] = 1; const a = Q.rot(pt.q, e); return -Math.atan2(a[0], a[2]); }; // 把最薄的那面轉過來對著鏡頭
  function frame(o) { // o: t, dt, g, cam{yaw,pitch,dist}, shift, calm
    resize(); const dt = Math.min(.05, o.dt), t = o.t, g = o.g; now.t = t; const calm = o.calm ? .35 : 1;
    S.oT += dt; S.xT += dt; S.doneT += dt; for (let k = 0; k < 4; k++) { S.xv += (-420 * S.xs - 26 * S.xv) * dt / 4; S.xs += S.xv * dt / 4; } S.kick *= Math.exp(-dt * 5); S.flash *= Math.exp(-dt * 9); S.pulse = (S.pulse || 0) * Math.exp(-dt * 11);
    if (o.pg !== undefined && o.pg < .985 && g >= .985 && g - o.pg < .2) { S.doneT = 0; S.flash = 1.3; burst(20, [0, .1, 0]); }
    // 攝影機
    const asp = W / HH, fov = 30 * Math.PI / 180, d = o.cam.dist, cp = Math.cos(o.cam.pitch), look = o.look || 0, eye = [Math.sin(o.cam.yaw) * cp * d, Math.sin(o.cam.pitch) * d + look, Math.cos(o.cam.yaw) * cp * d], fw = V.norm([-eye[0], look - eye[1], -eye[2]]), rl = o.cam.roll || 0, r0 = V.norm(V.cross(fw, [0, 1, 0])), u0 = V.cross(r0, fw), rt = [0, 1, 2].map(k => r0[k] * Math.cos(rl) + u0[k] * Math.sin(rl)), up = V.cross(rt, fw), E = o.boom === undefined ? -1 : o.boom, foc = d * (o.cam.f || 1), f = 1 / Math.tan(fov / 2), zn = .1, zf = 80;
    const view = new Float32Array([rt[0], up[0], -fw[0], 0, rt[1], up[1], -fw[1], 0, rt[2], up[2], -fw[2], 0, -V.dot(rt, eye), -V.dot(up, eye), V.dot(fw, eye), 1]);
    const proj = new Float32Array([f / asp, 0, 0, 0, 0, f, 0, 0, -(o.cam.x || 0), -(o.shift || 0) - (o.cam.y || 0), (zf + zn) / (zn - zf), -1, 0, 0, 2 * zf * zn / (zn - zf), 0]);
    const VP = mul(proj, view), IVP = inv(VP), pix = 2 * Math.tan(fov / 2) / HH * ssK;
    // 畫面座標 → 世界座標，照原片的位置擺
    const spot = (u, v, z) => { const X = (u * 2 - 1 - (o.cam.x || 0)) * z * asp / f, Y = (1 - v * 2 - (o.shift || 0) - (o.cam.y || 0)) * z / f; return [0, 1, 2].map(k => eye[k] + fw[k] * z + rt[k] * X + up[k] * Y); };
    const fv = E < 0 && g < 1 ? (o.fw || 0) * (1 - sm(.985, 1, g)) : 0, sh = o.cam.shot, crv = fv > .003 && sh > 2, gat = crv && Gather.has(sh), tNow = Film.G0 + g * (Film.G1 - Film.G0), camQ = gat ? Q.basis(rt, up, [-fw[0], -fw[1], -fw[2]]) : null;
    // 音晶這一格的形狀。X 和 O 的脹縮是整顆一起縮放，體積貼圖只有換樣貌或生長時才要重烤
    S.g = g; if (g < .985) { S.pack = true; S.form = GROW; } const cells = S.pack, H0 = cells ? ceTex[0] : shTex[0], H1 = cells ? ceTex[1] : shTex[1], fo = forms[S.form], n = fo.parts.length, ot = S.oT, pop = ot > .6 ? 1 : ot < .034 ? .85 : 1 + .045 * Math.exp(-(ot - .034) * 14) * Math.cos((ot - .034) * 30), swell = pop * (1 + S.xs * .16) * (S.doneT < .5 ? 1 + .04 * Math.exp(-S.doneT * 9) : 1), list = [];
    const ts = Film.G0 + g * (Film.G1 - Film.G0), melt = Math.min(1, Math.max(0, (.95 - (o.fw || 0)) / .9)), stone = E < 0 && ts < Stone.END && melt < 1 ? Stone.at(ts, 1) : null; /* 大石頭只有運鏡的特寫才畫；自由視角看到的是一群小顆，各自在長 */ if (stone) stoneMap(stone, ts);
    if (sh === 2 && fv > .5) { const m = ts - 6.6, e = 1 - Math.exp(-m * 3.6), w = .085 * Math.exp(-m * 5.6) + .003; gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, HH); use('macro'); u1('uK', o.cam.k); u1('uW', w); u1('uT', t); u1('uAsp', asp); u2('uSf', .175 * (1 - e) - .03, -.24 * (1 - e) + .04); fsq(); return; }
    const ry = Q.axis([0, 1, 0], o.cam.rot || 0), lk = crv && Gather.LOOK[sh];
    if (E < 0 && (!stone || melt)) fo.parts.forEach((pt, i) => {
      const q0 = S.pack ? pose(pt, i, g) : { p: pt.p, on: true }, gp = gat ? Gather.piece(sh, i, tNow) : null; if (gat && fv > .5 ? !gp : !q0.on) return;
      let p = Q.rot(ry, q0.p), q = Q.mul(ry, pt.q), k = 1; const b = gp ? gp[6] : lk ? lk[i] : 0, w = b ? fv : 0;
      if (gp) { // 照原片的路擺，形狀就是最後那一塊，只有移動、轉向和遠近
        const dz = d * Gather.deep[sh].z[i], pa = spot(gp[1] / 100, gp[2] / 100, dz), sa = 1.22 * gp[3] * 2 * dz / f / 100 / 1.98 / pt.s[1], qa = Q.mul(Q.mul(camQ, Q.axis([0, 0, 1], -gp[4] * Math.PI / 180)), Q.mul(Q.axis([0, 1, 0], pt.l < LAYERS ? face(pt) + .4 + .14 * (tNow - 12) : .12 * Math.sin(tNow * .5 + i)), pt.l < LAYERS ? pt.q : [0, 0, 0, 1]));
        const W = q0.on ? fv : 1; p = V.mix(p, pa, W); q = Q.lerp(q, qa, W); k = mix1(1, sa, W); }
      const M = trs(p, q, pt.s.map(v => v * k)); const sp = Crystal.sprout(i, g); list.push({ M, Mi: inv(M), Mh: trs(pt.p, pt.q, pt.s), cut: sp.cut, grow: sp.grow, seed: i * .37, sc: Math.cbrt(pt.s[0] * pt.s[1] * pt.s[2]) * k, l: cells ? i : pt.l, m: Math.max(...pt.s) > .45 ? heroM : heroS, br: 1 + (b * .30 - 1) * w, fr: b * w });
    });
    if (list.length) bakeVolume(list, H0, (cells ? 'p' : '') + S.form + '/' + (g >= .98 ? 1 : g.toFixed(5)), o.cam.rot || 0);
    const sc = msaa > 1 ? F.ms.f : F.scene.f; const camU = () => { u3('uCam', eye); u3('uFwd', fw); um('uVP', VP); };
    gl.bindFramebuffer(gl.FRAMEBUFFER, sc); gl.viewport(0, 0, W, HH); gl.disable(gl.BLEND); gl.depthMask(true); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST);
    use('bg'); um('uIVP', IVP); u1('uAsp', asp); u1('uT', t); u1('uG', g); u1('uPr', Math.max(o.cam.pr || 0, sh > 1 ? fv * .45 : 0)); u1('uBk', sh > 2 ? fv : 0); u1('uFlash', S.flash * calm); fsq();
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    // 弧線
    const db = crv ? Gather.deep[sh] || null : null, apart = z => !db || z < db.lo - .02 || z > db.hi + .02 ? z : z < 1 ? db.lo - .02 - (1 - z) * .3 : db.hi + .02 + (z - 1) * .3; // 碎屑和弧線讓開大塊佔的深度
    const pr = o.cam.pr || 0, cu = o.cam.cu || 0, early = .22 * cu;
    arcs.forEach((a, i) => { a.p = Math.min(1, a.p + dt / .55); const e = 1 - Math.pow(1 - a.p, 4), vis = sm(a.g0, a.g0 + .16, g + early) * (o.cam.arcs === undefined ? 1 : sm(0, .06, o.cam.arcs - (i * .618) % 1)); a.th += a.spd * dt; const head = E >= 0 ? 0 : Math.min(e, vis); arcM.data.set([a.r * (1 + S.xs * .012) * (1 + .16 * cu), a.dr, a.y * (1 - .35 * cu) + (a.y > 0 ? (i & 1 ? -3.0 : .75) * cu : 0), a.dy * (1 - .5 * cu), a.th - (1 - e) * 1.6 * Math.sign(a.len), a.len, a.w * (1 + cu * .15), a.seed, 0, vis <= 0 || E >= 0 ? 0 : head, a.hot * (1 + S.pulse * .5), (1 - a.p) * .55 * calm], i * 12); });
    upload(arcM); use('arc'); u1('uBz', 0); camU(); u1('uCu', cu); u1('uT', t); u1('uPix', pix); u1('uAsp', asp); u4('uTiltQ', cu ? Q.mul(Q.axis([0, 0, 1], .30 * cu), Q.mul(Q.axis([1, 0, 0], .16 * cu), TILT)) : TILT); if (!(crv && (gat || fv > .5))) drawInst(arcM);
    if (crv && (gat || fv > .5)) { const L = Gather.curves(sh, o.cam.k); L.forEach(([w, z0, p, br], i) => { const z = apart(z0); const a = spot(p[0] / 100, p[1] / 100, d * z), b = spot(p[2] / 100, p[3] / 100, d * z), c = spot(p[4] / 100, p[5] / 100, d * z); curM.data.set([...a, .0027 * w * d * z, ...b, (i * .618) % 1, ...c, .8 * (br || 1)], i * 12); }); if (L.length) { upload(curM, L.length); u1('uBz', 1); drawInst(curM, L.length); u1('uBz', 0); } }
    // 碎片
    use('frag'); camU(); bind('uSh', 0, TA, shTex[0]); bind('uSh2', 1, TA, shTex[1]); bind('uEnv', 2, TC, envTex); u1('uShSize', SS); u1('uT', t); u1('uG', g + early); u1('uLit', cu); u1('uKick', S.kick + (E >= 0 ? 9 * (1 - Math.exp(-E * 3)) : 0)); u1('uE', E); u1('uPulse', S.pulse); u4('uTiltQ', TILT);
    const tkw = sh > 2 ? (fv > .5 ? 1 : 0) : pr, TK = E < 0 && tkw > .01 && TRACKS[o.cam.shot], tcs = ts * 100, first = o.cam.shot === 0, tkAt = q => { const a = first && q[0] < -5 ? -52 : q[0]; if (tcs < a || tcs > q[1]) return null; const v = (tcs - q[0]) / (q[1] - q[0]), A = (1 - v) * (1 - 2 * v), B = 4 * v * (1 - v), C = v * (2 * v - 1), e = Math.min(1, (tcs - a) / 9 + .15, (q[1] - tcs) / 9 + .15); return [(q[2] * A + q[4] * B + q[6] * C) / 1000, (q[3] * A + q[5] * B + q[7] * C) / 1000, e]; };
    const props = tkw > .01 && (PROP[o.cam.shot] || TK) ? (PROP[o.cam.shot] || []).slice() : null; let nTrk = 0; if (props && TK && !first) TK.forEach((q, i) => { const p = nTrk < 1400 && tkAt(q); if (!p) return; const z = apart(.92 + (i * .618 % 1) * .3) * d, e = z / f * tkw * 1.35 * p[2], b = Math.min(1, 24 / Math.max(q[8], q[9])), w = q[8] / 1000 * b * e, h = q[9] / 1000 * b * e, r = propS[i % 420]; trkM.data.set([...spot(p[0], p[1], z), r[1], w, h, Math.min(w, h), r[0], r[2], r[3], r[4], r[5]], nTrk++ * 12); }); if (nTrk) upload(trkM, nTrk);
    if (props) { const k = o.cam.k; props.forEach((p, i) => { const z = apart(p[4]) * d, s = z / f * tkw * 1.8, q = propS[(p[7] || i) % 420]; propM.data.set([...spot(p[0] + (p[2] - p[0]) * k, p[1] + (p[3] - p[1]) * k, z), q[1], p[5] * s, p[6] * s, p[5] * s * .8, q[0], q[2], q[3], q[4], q[5]], i * 12); }); upload(propM, props.length); }
    gl.enable(gl.CULL_FACE); if (props) { u1('uMode', 3); u1('uLit', 1); drawInst(propM, props.length); if (nTrk) { u1('uLit', .3); drawInst(trkM, nTrk); } u1('uLit', cu); } u1('uMode', 0); if (!props) drawInst(midM); if (E < 0) { u1('uMode', 1); if (!TK || sh < 3) drawInst(fragM); } else {
      u1('uMode', 2); drawInst(bitM); gl.disable(gl.CULL_FACE); const eu = () => { camU(); u1('uE', E); };
      use('fly'); eu(); drawInst(flyM); if (E > .4) { use('pet'); eu(); bind('uEnv', 2, TC, envTex); drawInst(petM); }
    }
    // 給音晶折射用的背景
    const resolve = () => { if (msaa > 1) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, F.ms.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, F.scene.f); gl.blitFramebuffer(0, 0, W, HH, 0, 0, W, HH, gl.COLOR_BUFFER_BIT, gl.NEAREST); } };
    resolve(); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.bindFramebuffer(gl.FRAMEBUFFER, F.back.f); gl.viewport(0, 0, F.back.w, F.back.h); use('down'); bind('uTex', 0, T2, F.scene.t); u2('uPx', 1.5 * ssK / W, 1.5 * ssK / HH); u1('uFirst', 0); fsq(); gl.bindTexture(T2, F.back.t); gl.generateMipmap(T2);
    // 音晶本體
    gl.bindFramebuffer(gl.FRAMEBUFFER, sc); gl.viewport(0, 0, W, HH); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE);
    for (const h of list) h.z = V.dot([h.M[12] - eye[0], h.M[13] - eye[1], h.M[14] - eye[2]], fw); list.sort((a, b) => a.z - b.z);
    const each = full => { u1('uSwell', swell); for (const h of list) { um('uM', h.M); u1('uLayer', h.l); u4('uCutP', h.cut); u4('uCutQ', [h.grow, h.seed, 0, 0]); if (full) { um('uMi', h.Mi); um('uMh', h.Mh); u1('uBr', h.br || 1); u1('uFr', h.fr || 0); } u1('uCap', 0); gl.bindVertexArray(h.m.vao); gl.drawElements(gl.TRIANGLES, h.m.n, gl.UNSIGNED_SHORT, 0); if (h.grow > 0) { gl.disable(gl.CULL_FACE); u1('uCap', 1); gl.bindVertexArray(capM.vao); gl.drawElements(gl.TRIANGLES, capM.n, gl.UNSIGNED_SHORT, 0); gl.enable(gl.CULL_FACE); } } };
    // 先只寫深度，再上色：每個像素只算一次
    if (list.length) { use('depth'); um('uVP', VP); bind('uSh', 0, TA, H0); u1('uShSize', SS); gl.colorMask(false, false, false, false); each(false); gl.colorMask(true, true, true, true); gl.depthMask(false);
    use('hero'); camU(); bind('uSh', 0, TA, H0); bind('uSh2', 1, TA, H1); bind('uEnv', 2, TC, envTex); bind('uBack', 3, T2, F.back.t); bind('uVA', 4, T3, VA.t); bind('uVB', 5, T3, VB.t); bind('uNz', 6, T3, NZ.t); u1('uShSize', SS); u2('uVr', Math.cos(volRot), Math.sin(volRot)); u1('uT', t); ui('uSteps', o.lite ? 5 : Qh.steps); ui('uVSteps', o.lite ? 9 : Qh.vsteps); u3('uLo', lo); u3('uHi', hi); u3('uL1', L1); u3('uL2', L2); u1('uGlow', (S.flash * .22 + S.pulse * .10) * calm + (o.cam.glow || 0)); u1('uDense', LK.dense); u1('uWarm', LK.warm + (o.cam.warm || 0)); u1('uClear', LK.clear); u1('uPale', o.cam.pale || 0); u1('uTop', o.cam.top || 0);  u1('uMot', LK.mottle); u1('uWr', LK.wrinkle); u1('uYoung', 0); u1('uDim', (1 - sm(.92, 1, g)) * (1 - fv)); u1('uGain', 1 - .55 * fv);
    each(true); } gl.depthMask(true);
    if (stone) { gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); use('stone'); camU(); um('uIVP', IVP); bind('uHt', 0, T2, stN); bind('uEnv', 2, TC, envTex); bind('uNz', 6, T3, NZ.t); u4('uBox', SBOX); u4('uKey', stone.glow); u3('uOff', [0, 0, 0]); u1('uSc', 1); u1('uT', t); u1('uTwo', stone.two); u1('uBase', 0); u1('uMelt', melt);
      const w = stone.two, pl = [[0, .02, 1, .345], [-.50, 0, .866, .60], [.42, 0, .907, .47], [1, -.02 + .10 * w, 0, .60 + .10 * w], [.93, -.30 * w, .30, .62 + .05 * w], [-1, -.02, 0, .94 + .6 * w], [0, 0, -1, .44], [.7, 0, -.7, .62], [-.7, 0, -.7, .80 + .4 * w], [0, -1, 0, 3]], pa = new Float32Array(40); pl.forEach((p, i) => { const l = Math.hypot(p[0], p[1], p[2]); pa.set(p.map(v => v / l), i * 4); });
      gl.uniform4fv(cur.get('uPl'), pa); ui('uNP', 10); ui('uN1', o.lite ? 36 : 72); ui('uN2', o.lite ? 14 : 30); ui('uBi', 3);
      if (F.st) { // 先用螢幕解析度算一遍，再用高解析度只重算邊緣
        gl.bindFramebuffer(gl.FRAMEBUFFER, F.st.f); gl.viewport(0, 0, F.st.w, F.st.h); gl.disable(gl.DEPTH_TEST); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, -1]); u3('uFast', [0, 0, 0]); u1('uMelt', 0); bind('uS1', 9, T2, null); fsq();
        gl.bindFramebuffer(gl.FRAMEBUFFER, sc); gl.viewport(0, 0, W, HH); gl.enable(gl.DEPTH_TEST); u3('uFast', [Math.abs(ssK - 2) < .001 ? 2 : 1, -proj[10], proj[14]]); u1('uMelt', melt); bind('uS1', 9, T2, F.st.t);
      } else { bind('uS1', 9, T2, null); u3('uFast', [0, 0, 0]); }
      fsq(); }
    gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST); resolve(); if (msaa > 1) gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    // 景深
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.dof.f); gl.viewport(0, 0, F.dof.w, F.dof.h); use('dof'); bind('uScene', 0, T2, F.scene.t); u2('uPx', 1 / F.dof.w, 1 / F.dof.h); u1('uFocus', foc); const dk = 1 - (o.cam.crisp || 0) + 2.6 * pr * (o.cam.shot === 0 ? 1 : 0), df = o.cam.def || 0, mx = F.dof.h * (.020 * (.25 + .75 * Math.min(2, dk)) + df); u1('uDef', F.dof.h * df); u1('uDz', o.cam.shot === 0 ? .13 - .10 * pr : .13); u1('uMax', mx); u1('uK', F.dof.h * .026 * dk); ui('uN', Math.round((o.lite ? 10 : Qh.dofN) * (1 + Math.min(1.6, df * 60)))); fsq();
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.hdr.f); gl.viewport(0, 0, W, HH); use('mix'); bind('uScene', 0, T2, F.scene.t); bind('uDof', 1, T2, F.dof.t); u2('uPx', 1 / F.dof.w, 1 / F.dof.h); fsq();
    // 加亮層
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); const add = () => { camU(); bind('uScene', 0, T2, F.scene.t); u2('uPx', 1 / W, 1 / HH); u2('uRes', W * .5, HH * .5); u1('uRt', ssK); u1('uT', t); };
    if (E < 0) { use('line'); add(); u1('uTn', sh > 2 ? fv : 0); u1('uLk', 1 - fv * (sh === 7 ? .93 : sh === 6 ? .55 : sh === 5 ? .45 : 0)); u1('uG', g); drawInst(lineM); } else { use('gold'); add(); u1('uE', E); gl.bindVertexArray(vaoNone); gl.drawArrays(gl.POINTS, 0, GOLD); }
    let live = 0; sparks.forEach((s, i) => { s.t += dt; const L = .15, on = s.t >= 0 && s.t < L; const k = on ? s.k * (s.t < .02 ? .6 : 1) * Math.pow(1 - s.t / L, .55) * calm : 0, st = Math.floor(Math.max(0, s.t) / .042); if (k > 0) live++; sparkM.data.set([s.r || 1, s.y || 0, (s.a || 0) + st * .05, s.l || 1, ((s.sd || 0) + st * .013) % 1, k * 1.15, s.w || .01, s.j || 1, s.sl || 0, 0, 0, 0], i * 12); });
    if (live) { upload(sparkM); use('spark'); add(); u4('uTiltQ', TILT); drawInst(sparkM); }
    let c = 0; const D = dotM.data, put = (p, s, col, k, kind, rot, ar, sd) => { if (c >= DOT || !(k > .003)) return; D.set([p[0], p[1], p[2], s, col[0] * k, col[1] * k, col[2] * k, kind, rot || 0, ar || 1, sd || 0, 0], c * 12); c++; };
    const dsz = o.cam.def ? o.cam.def * 2 : 0;
    for (const [a, r, y, k] of dust) { const an = a + t * .02 * (1 + k); put([Math.cos(an) * r, ((y + t * .04 * (k - .3) + 3.5) % 7 + 7) % 7 - 3.5, Math.sin(an) * r], .005 + k * .007, [.55, .50, 1], .25 + .6 * Math.pow(Math.abs(Math.sin(t * (.4 + k) + k * 50)), 6), 0); }
    for (const [a, r, y, k] of ringsD) { const an = a - t * .025 * (.5 + k), q = Q.rot(TILT, [Math.cos(an) * r, y + .2 * Math.sin(t * .3 + k * 9), Math.sin(an) * r]); const z = V.dot([q[0] - eye[0], q[1] - eye[1], q[2] - eye[2]], fw), bl = Math.min(1, Math.abs(z - d) / z * 1.4); put(q, (.014 + .105 * bl * (.35 + k)) * (1 + dsz * 30), k > .75 ? [.80, .82, 1.15] : [.34, .29, .95], (.22 + .75 * k * k) * sm(.02, .2, g) * (1 - .75 * pr) * (sh > 2 ? 1 - .92 * fv : 1) / (1 + dsz * 45), bl > .16 ? (k * 7 % 1 < .3 ? 1 : 2) : 0, 0, .78, k); }
    const rg = sm(.02, .10, g) * (1 - sm(.34, .52, g)) * (1 - pr); if (rg > .01) for (const [x, y, z, k] of rise) { const h = (y + t * (.05 + .07 * k)) % 1; put([x * (.45 + .55 * h), -1.6 + h * 4.6, z * (.45 + .55 * h)], .009 + .015 * k * k, k > .8 ? [.85, .84, 1.15] : [.50, .42, 1.05], rg * Math.sin(h * Math.PI) * (k > .88 ? .8 : .45 + k * 1.5), k > .88 ? 2 : 1, 0, .68, k); }
    if (TK && first) TK.forEach((q, i) => { const p = tkAt(q); if (!p) return; const h = i * .618 % 1, w = q[8] / 1000, H1 = q[9] / 1000, L = q[10] / 100, z = d * (1.25 + .5 * h), big = Math.max(w, H1) > .062 || h > .72; if (H1 < .014) { put(spot(p[0], p[1], z), H1 * .8 * z / f, [.9, .86, 1.2], pr * p[2] * L * 1.2, 0); return; }
      put(spot(p[0], p[1], z), Math.max(.036, H1 * 1.25) * z / f, L > .55 ? [.92, .88, 1.12] : [.50, .38, 1.02], pr * p[2] * (.10 + L * L * 1.9), big ? 2 : 1, 0, Math.min(.9, Math.max(.6, w / H1)), big ? h : .15 + .85 * h * L); });
    if (TK && first) { const T = [[-.52, .84, .30], [-.3, .81, .215], [.2, .806, .15], [.9, .73, .13], [1.6, .70, .15], [2.3, .695, .20], [3.13, .69, .23]]; let i = 0; while (i < 5 && ts > T[i + 1][0]) i++; const k = Math.min(1, Math.max(0, (ts - T[i][0]) / (T[i + 1][0] - T[i][0]))), x = T[i][1] + (T[i + 1][1] - T[i][1]) * k, y = T[i][2] + (T[i + 1][2] - T[i][2]) * k, z = d * 1.6, ro = -1.1 * (1 - sm(-.4, .5, ts)) - .18, B = 1 - .65 * sm(1.6, 2.6, ts); /* 右上角那塊失焦的大碎片 */
      put(spot(x, y, z), .19 * z / f, [.42, .36, .95], 1.1 * pr * B, 2, ro, .52, .31); put(spot(x - .012, y - .015, z), .12 * z / f, [.92, .90, 1.1], 1.5 * pr * B, 2, ro, .55, .77); }
    for (const l of lumps) { if (l.t > l.life) continue; l.t += dt; if (l.t < 0 || !l.p) continue; const e = Math.exp(-l.drag * dt); for (let k = 0; k < 3; k++) { l.p[k] += l.v[k] * dt; l.v[k] *= e; } l.p[1] += .05 * dt; const u = Math.min(1, l.t / l.life), z = V.dot([l.p[0] - eye[0], l.p[1] - eye[1], l.p[2] - eye[2]], fw), bl = Math.min(1, Math.abs(z - d) / Math.max(z, .5) * 1.6); put(l.p, l.s * (2.1 + 1.4 * bl), [.60, .58, 1.10], l.k * calm * Math.min(1, l.t * 30) * Math.pow(1 - u, 1.3) * .80, l.ring ? 1 : 2, l.sd * 6.3, .62 + l.sd * .4, l.sd); }
    if (E >= 0) { const z = .55 + 2.9 * Math.exp(-E * 6.5) + .9 * sm(1.5, 2.1, E); put([0, 0, 0], z * 1.5, [1, .93, .90], 1.0, 4, 0, 1, E * 3); }
    if (c) { gl.blendFunc(gl.ONE, gl.ONE); upload(dotM, c); use('dot'); add(); drawInst(dotM, c); }
    gl.disable(gl.BLEND);
    // 泛光
    let src = F.hdr; use('down'); (F.pre ? [F.pre, ...F.bl] : F.bl).forEach((b, i) => { gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); bind('uTex', 0, T2, src.t); u2('uPx', 1 / src.w, 1 / src.h); u1('uFirst', i ? 0 : 1); fsq(); src = b; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); use('up'); for (let i = F.bl.length - 1; i > 0; i--) { const a = F.bl[i], b = F.bl[i - 1]; gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); bind('uTex', 0, T2, a.t); u2('uPx', 1 / a.w, 1 / a.h); u1('uW', .80); fsq(); } gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, HH); use('final'); bind('uHdr', 0, T2, F.hdr.t); bind('uBloom', 1, T2, F.bl[0].t); u1('uT', t); u1('uAsp', asp); u1('uCA', 1 + S.flash * 1.1 * calm); u1('uBl', .17 + (E >= 0 ? .05 : 0)); u1('uRt', ssK); u3('uWh', [(o.cam.disc || 0), (o.cam.white || 0) * calm, (o.cam.hot || 0) * calm]); fsq();
  }
  return { gl, frame, LK, hitX, hitO, setForm, S, forms, get scale() { return scale; }, set scale(v) { scale = v; }, get rt() { return ssK; }, get top() { return top; }, info: () => ({ W, H: HH, msaa, coarse, scale, rt: ssK, shard: SS }) };
}
