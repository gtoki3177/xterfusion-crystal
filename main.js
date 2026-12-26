// 操作：按鍵、拉桿、視角、生長和爆炸的流程
{
  const $ = i => document.getElementById(i), cv = $('c'), msg = $('msg'), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const store = { get(k) { try { return localStorage.getItem('xc-' + k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem('xc-' + k, v); } catch (e) { } } };
  let R = null, stopped = false, meter = false;
  const st = { g: calm ? 1 : 0, pg: 1, growing: 0, spin: store.get('spin') ? store.get('spin') === '1' : !calm, bare: false, idle: 9, lite: false };

  // ---- 視角 ----
  const aspect = () => innerWidth / Math.max(1, innerHeight), base = () => ({ yaw: .35, pitch: -.36, dist: aspect() < 1 ? 10.5 + (1 - aspect()) * 3.2 : 10.5 });
  const cam = base(), want = base(); let shift = 0, vy = 0, vp = 0;
  const pts = new Map(); let pinch = 0, tm = 0, drag = 0, film = !calm, fw = film ? 1 : 0; // film：照原片運鏡，只有剛進頁面的第一次；使用者自己轉、拉進度條、或長完一次之後都是自由視角
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; vy = vp = 0; st.idle = 0; cv.classList.add('held'); drag = 0; });
  cv.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; st.idle = 0; if (drag < 6 && (drag += Math.hypot(dx, dy)) < 6 && film) return; film = false; if (drag >= 6) grab(); // 只點一下（例如要放聲音）不搶走運鏡，真的拖了才接手
    tm = e.timeStamp; const k = 3.4 / Math.min(innerWidth, innerHeight * 1.4) / (pts.size > 1 ? 2 : 1); want.yaw -= dx * k; want.pitch = clamp(want.pitch + dy * k, -1.45, 1.45); vy = -dx * k; vp = dy * k;
    if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) want.dist = clamp(want.dist * pinch / d, 3.4, 20); pinch = d; }
  });
  const lift = e => { if (!pts.delete(e.pointerId)) return; pinch = 0; if (!pts.size) { cv.classList.remove('held'); if (e.timeStamp - tm < 70) { want.yaw += clamp(vy * 3, -.9, .9); want.pitch = clamp(want.pitch + clamp(vp * 3, -.5, .5), -1.45, 1.45); } } vy = vp = 0; };
  cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift); cv.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('wheel', e => { if (e.target !== cv) return; e.preventDefault(); st.idle = 0; film = false; want.dist = clamp(want.dist * Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -160, 160) * .0011), 3.4, 20); }, { passive: false });
  const home = () => { const b = base(), turn = Math.PI * 2; b.yaw += Math.round((want.yaw - b.yaw) / turn) * turn; Object.assign(want, b); st.idle = 0; };
  cv.addEventListener('dblclick', home);

  // 剛開始長的時候從略高的地方看著切面，碎片併好後退回原本的角度。使用者的轉動和縮放照樣疊在上面
  const stage = (g, c) => { const k = 1 - Crystal.sm(.37, .58, g); return { look: 0, cam: { rot: rest, yaw: c.yaw, pitch: clamp(c.pitch + k * .32, -1.45, 1.45), dist: c.dist } }; };

  // 這一格的鏡頭：自由視角和原片運鏡照 fw 混合
  let white = 0; // 炸完的白光退掉
  const turn = Math.PI * 2, blend = (a, b, k) => { const o = {}; for (const n of ['yaw', 'pitch', 'dist', 'x', 'y', 'roll', 'look', 'rot']) o[n] = (a[n] || 0) + ((b[n] || 0) - (a[n] || 0)) * k; o.f = 1 + ((b.f || 1) - 1) * k; for (const n of ['def', 'warm', 'white', 'hot', 'disc', 'glow', 'pale', 'top', 'cu', 'crisp', 'pr']) o[n] = (b[n] || 0) * k; o.shot = b.shot; o.st = b.st; o.k = b.k; o.arcs = 1 + ((b.arcs === undefined ? 1 : b.arcs) - 1) * k; return o; };
  const runCam = (p, w) => { const c = Film.run(p); if (aspect() < 1) c.dist *= 1 + (1 - aspect()) * .45; c.yaw += end.yaw; c.rot += end.rot; return blend(end.from, c, Crystal.sm(0, 1, w)); };
  function view(dt) {
    if (coast) return coasting(dt);
    if (end) { if (end.boomed) { const c = Film.boom(end.p); if (aspect() < 1) c.dist *= 1 + (1 - aspect()) * .72; return { cam: c, boom: c.e }; } end.w = Math.min(1, end.w + dt / 1.1); const m = runCam(end.p, end.w); return { cam: m, look: m.look }; }
    fw += ((film && st.g < .999 ? 1 : 0) - fw) * (1 - Math.exp(-dt * 7)); if (st.g >= .999) fw = 0; const f = stage(st.g, cam); if (fw < .003) { f.cam.white = white *= Math.exp(-dt * 7); return f; }
    const s = Film.grow(st.g); if (aspect() < 1) { s.dist *= 1 + (1 - aspect()) * .5; s.x *= .5; } if (fw > .997) { s.white = white *= Math.exp(-dt * 7); return { cam: s, look: s.look || 0, fw: 1 }; }
    s.yaw += Math.round((f.cam.yaw - s.yaw) / turn) * turn; f.cam.look = f.look; const m = blend(f.cam, s, fw); return { cam: m, look: m.look, fw };
  }

  // ---- X / O ----
  const flash = b => { b.classList.add('hit'); clearTimeout(b._t); b._t = setTimeout(() => b.classList.remove('hit'), 90); };
  const show = k => { flash($(k)); if (R) k === 'x' ? R.hitX() : R.hitO(); };
  // 真正按下去的時間；畫面卡一下的時候，程式會晚一點才收到。不合理的值就不用
  const when = e => { const n = performance.now(), t = e ? e.timeStamp : n; return (n - t >= 0 && n - t < 300 ? t : n) / 1000; };
  const hit = (k, e) => {
    const now = when(e), r = Rhythm.press(k, now); Drums.hit(k, r.cut); if (!end || !end.boomed) show(k); else flash($(k)); wake(); if (end) return;
    if (r.sure) { line(r.phrase); mark(k, r.n); } $('beat').classList.toggle('show', r.sure); if (r.sure) $('nth').textContent = '第 ' + (r.phrase + 1) + ' 句'; clearTimeout(hit.t); hit.t = setTimeout(() => $('beat').classList.remove('show'), r.end ? 500 : 2600);
    const c = st.g > .97 ? Rhythm.combo.press(k, now, r) : { n: 0 }; Arc.combo(c.n); if (c.off) Arc.far(c.off.late, r.sure && shown === c.off.phrase && cells[c.off.kind][c.off.n]); if (Rhythm.last(k, now, c) && st.g >= .999) finale(c.grade);
  };
  // 鏡像：按鈕和 D F、J K 一起左右對調，下次開還記得
  let mirror = false;
  function setMirror(on) {
    mirror = on; document.body.classList.toggle('mirror', on); $('mirror').setAttribute('aria-pressed', on); store.set('mirror', on ? '1' : '0');
    for (const [k, l, n] of [['x', on ? 'JK' : 'DF', 'X：電光，音晶往外脹一下'], ['o', on ? 'DF' : 'JK', 'O：音晶換一種樣貌']]) { const b = $(k); b.querySelector('kbd').textContent = l; b.setAttribute('aria-keyshortcuts', l[0] + ' ' + l[1]); b.setAttribute('aria-label', `${n}（${l[0]} 或 ${l[1]}）`); }
  }
  $('mirror').onclick = () => setMirror(!mirror); setMirror(store.get('mirror') === '1');

  // 懶人模式：隨便敲，節奏從第 1 句自己接下去，最後一下接加速和爆炸
  let lazy = false; const L = Rhythm.lazy;
  function setLazy(on) { lazy = on; L.reset(); Rhythm.reset(); Arc.combo(0); $('lazy').setAttribute('aria-pressed', on); $('lazy').blur(); document.body.classList.toggle('lazy', on); clearTimeout(hit.t); $('beat').classList.remove('show'); }
  function tap(k, e) {
    if (!lazy) return hit(k, e); wake(); if (end) return; if (st.growing) { Drums.hit('x'); show('x'); return; } // 還在長的時候先不往下走，長完才從第 1 句開始
    L.tap(when(e)); runLazy();
  }
  function runLazy() {
    if (!lazy || end || st.growing) return; const h = L.next(performance.now() / 1000); if (!h) return;
    Drums.hit(h.kind, h.cut, h.wait); show(h.kind); line(h.phrase); mark(h.kind, h.n); $('nth').textContent = '第 ' + (h.phrase + 1) + ' 句'; clearTimeout(hit.t); $('beat').classList.add('show'); Arc.combo(h.combo); if (h.off) Arc.far(true, cells[h.kind][h.n]);
    if (h.end) { st.g = 1; film = false; draw(); L.reset(); finale(h.grade); }
  }
  for (const k of ['x', 'o']) {
    const b = $(k); b.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); if (document.activeElement) document.activeElement.blur(); tap(k, e); });
    b.addEventListener('click', e => { if (e.detail === 0) tap(k); }); // 鍵盤或輔助工具觸發的點擊
    b.addEventListener('contextmenu', e => e.preventDefault());
  }

  // ---- 認出來的那一句：X 先走一遍，O 再照同樣的節奏走一遍 ----
  const ROWS = SONG.phrases.map(p => [...p.x.map(t => ['x', t]), ...p.o.map(t => ['o', t])]), [G0, G1] = SONG.grow;
  let shown = -1, cells = {}; const ol = $('seq');
  function line(p) { // 換成第 p 句；字的位置照時間排，太擠的稍微撐開
    if (p === shown) return; shown = p; const r = ROWS[p], a = r[0][1], T = r[r.length - 1][1] - a, N = r.length - 1; let x = 0; cells = { x: [], o: [] };
    ol.replaceChildren(...r.map(([k, t], i) => { if (i) x += .55 / N + .45 * (t - r[i - 1][1]) / T; const li = document.createElement('li'); li.textContent = k.toUpperCase(); li.className = k; li.style.left = x * 100 + '%'; cells[k].push(li); return li; })); ol.classList.toggle('many', N > 13);
  }
  const mark = (k, n) => { ol.querySelectorAll('.on').forEach(e => e.classList.remove('on')); const c = cells[k][Math.min(n, cells[k].length - 1)]; if (c) c.classList.add('on'); };
  const swap = (b, on) => { b.querySelector('[data-a]').toggleAttribute('hidden', on); b.querySelector('[data-b]').toggleAttribute('hidden', !on); };

  // ---- 最後：接原曲一路加速，鏡頭越轉越快越近，炸開，再重新長 ----
  let pace = 0, back = 0; // pace：最近一格花多久；back：爆炸段之前的解析度
  let end = null, mvAt = 0, leaving = false;
  const again = () => { if (performance.now() - mvAt < Arc.TIME) return; leave(); }; // 成績還在播的時候不收，免得還在狂按的手直接跳掉
  function replay() { Mv.hide(); if (back) { R.scale = back; back = 0; } film = !calm; Object.assign(want, base()); Object.assign(cam, want); st.idle = 0; last = performance.now(); regrow(Film.LEAD); }
  async function leave() { // 門關起來、聲音淡掉，再打開的時候重新長
    if (leaving) return; leaving = true; Mv.add('go'); Drums.stop(.4); await Arc.shut(); replay(); leaving = false; Arc.open();
  }
  $('again').addEventListener('click', again);
  function finale(grade) { // 從第 14 句最後一個 O 接進去，剛好疊在使用者按的這一下
    const at = SONG.phrases[13].o[1], song = Drums.play(at, SONG.done);
    if (pace > .0105) { const s = Math.max(1 / R.top, R.scale * .72); if (s < R.scale) { back = back || R.scale; R.scale = s; } } // 爆炸這段最重：顯示卡沒有餘裕的話一開始就先降，途中不再換
    end = { p: at, was: at + .02, clock: at, song, yaw: cam.yaw - Film.run(at).yaw, rot: rest, to: [want.pitch, want.dist], from: Object.assign({ rot: rest }, cam), w: 0, boomed: false, grade: grade || 'normal' }; Arc.ready(end.grade); if (Drums.full) Mv.prime(); Rhythm.combo.reset(); setTimeout(() => Arc.combo(0), 900); $('beat').classList.remove('show');
  }
  // 取消（R）：按下去就把操控還給玩家；剩下的慣性疊在玩家的鏡頭上，照當下的轉速慢慢停，音樂跟著慢下來，鏡頭同時退回進爆炸前的遠近
  const STOP = 2.5, BACK = [.2, 2.2], ZOOM = .7; let coast = null, rest = 0; // ZOOM：往前衝的那股力幾秒散掉；rest：停下來之後音晶自己轉到哪個角度
  const gone = (t, T) => { const n = Drums.SLOW + 1; return T / n * (1 - Math.pow(1 - Math.min(1, t / T), n)); }; // 剩下的速度 = (1 - t/T)^SLOW，這是它走掉的距離
  function cancel() {
    if (!end || end.boomed) return; const h = .016, m = runCam(end.p, end.w), n = runCam(end.p - h, Math.max(0, end.w - h / 1.1)), S = gone(STOP, STOP), yaw = (m.yaw - n.yaw) / h, rot = (m.rot - n.rot) / h; [want.pitch, want.dist] = end.to; cam.pitch = want.pitch; cam.dist = want.dist; // 加速中鏡頭不聽操作，那段時間亂拖、亂滾的不算
    coast = { t: 0, k: 1, m, yaw, rot, pitch: m.pitch - cam.pitch, dist: Math.log(m.dist / cam.dist), zoom: Math.max(Math.log(m.dist / n.dist) / h, Math.log(1.1 / m.dist) / gone(ZOOM, ZOOM)) };
    want.yaw += m.yaw + yaw * S - cam.yaw; cam.yaw = m.yaw + yaw * S; rest = m.rot + rot * S; end = null; Drums.brake(STOP); Mv.hide(); Arc.unready();
  }
  function grab() { if (!coast || !coast.yaw) return; const d = coast.yaw * (gone(STOP, STOP) - gone(coast.t, STOP)), q = coast.pitch * coast.k; cam.yaw -= d; want.yaw -= d; cam.pitch += q; want.pitch = clamp(want.pitch + q, -1.45, 1.45); coast.yaw = coast.pitch = 0; } // 玩家抓住畫面：鏡頭的慣性就停在手上，音晶繼續自己慢下來
  function coasting(dt) {
    const c = coast, m = c.m; c.t += dt; st.idle = 0; const left = gone(STOP, STOP) - gone(c.t, STOP), v = Math.pow(1 - Math.min(1, c.t / ZOOM), 2), x = clamp((c.t - BACK[0]) / (BACK[1] - BACK[0]), 0, 1), k = c.k = 1 - x * x * x * (x * (x * 6 - 15) + 10), f = stage(st.g, cam), o = f.cam;
    o.yaw -= c.yaw * left; o.rot -= c.rot * left; o.pitch = clamp(o.pitch + c.pitch * k, -1.45, 1.45); o.dist *= Math.exp((c.dist + c.zoom * gone(c.t, ZOOM)) * k); o.roll = m.roll * k; o.arcs = 1 + (m.arcs - 1) * k; o.f = 1 + (m.f - 1) * v; for (const n of ['warm', 'hot', 'disc']) o[n] = m[n] * v;
    if (c.t >= STOP) { coast = null; rest %= Math.PI * 2; if (back) { R.scale = back; back = 0; } } return f;
  }
  function runEnd(dt) {
    if (!end) return; end.clock += dt; const p = end.song && Drums.playing ? Drums.pos() : end.clock; end.p = Math.max(end.p, p); if (end.song && Math.abs(end.clock - end.p) > .25) end.clock = end.p;
    if (!end.boomed) { for (const [t, k] of SONG.run) if (t > end.was && t <= end.p) k === 'x' ? R.hitX() : R.hitO(); if (end.p >= SONG.boom) end.boomed = true; }
    if (Drums.full) Mv.sync(end.p);
    end.was = end.p; if (Mv.cut(end.p)) { Arc.result(end.grade); end = null; rest = 0; Object.assign(want, base()); Object.assign(cam, want); st.idle = 0; white = 1; st.g = 0; if (Drums.full && Mv.show()) { white = 0; const id = mvAt = performance.now(), then = (ms, f) => setTimeout(() => { if (Mv.on && mvAt === id && !leaving) f(); }, Arc.TIME + ms); then(100, () => Mv.add('ask')); then(1500, () => Mv.add('how')); then(2500, () => { Mv.add('haze'); Drums.muffle(3.5); }); } else { Mv.hide(); replay(); } }
  }

  // ---- 生長 ----
  const sl = $('g'), draw = () => { const g = Math.max(0, st.g), p = Math.round(g * 100); sl.value = Math.round(g * 1000); sl.style.setProperty('--p', g * 100 + '%'); $('gv').value = p + '%'; sl.setAttribute('aria-valuetext', p + '%'); };
  let grow = null, join = false; // grow：正在跟著音樂長；join：等音樂載好就接進來
  let skip = 0; // 跳過生長：剩下的用 .7 秒快轉長完
  const setGrow = r => { if (r) skip = 0; $('grow').title = r ? '暫停' : '生長（空白鍵）'; if (!r) { if (grow) Drums.stop(); grow = null; join = false; } st.growing = r; swap($('grow'), !!r); };
  function regrow(from = .6) { st.g = from; fw = film ? 1 : 0; draw(); setGrow(1 / 16.5); join = true; } // 第一次和看完原片之後從 0 長；按鈕重長從 60% 接著長
  let touched = 0; function wake() { touched = touched || performance.now(); Drums.init(); if (st.growing && !grow) join = true; } // 瀏覽器要使用者先動一下才能出聲：第一次碰頁面就從現在長到的地方接上音樂
  sl.addEventListener('input', () => { end = null; setGrow(0); skip = 0; Drums.stop(); st.g = sl.value / 1000; film = false; draw(); });
  const skipGrow = () => { setGrow(0); film = false; skip = Math.max(.01, 1 - st.g) / .7; };
  const toggle = () => { if (end || skip) return; if (st.growing) return setGrow(0); Drums.init(); if (st.g >= .999) return regrow(); if (!st.g) st.g = Film.LEAD; setGrow(1 / 16.5); join = true; };
  $('grow').addEventListener('click', toggle); addEventListener('pointerdown', e => { if (!e.target.closest('#grow,#g')) wake(); }); addEventListener('pointerup', e => { if (e.pointerType !== 'mouse' && !e.target.closest('#grow,#g')) wake(); }); // 觸控要放開手指才算「碰過」

  // ---- 其他按鈕 ----
  const setSnd = on => { Drums.mute(!on); $('snd').setAttribute('aria-pressed', on); swap($('snd'), !on); store.set('snd', on ? '1' : '0'); };
  const setSpin = on => { st.spin = on; $('spin').setAttribute('aria-pressed', on); store.set('spin', on ? '1' : '0'); };
  const setBare = on => { st.bare = on; document.body.classList.toggle('bare', on); const t = on ? '顯示操作' : '只看音晶'; $('hide').title = t + '（H）'; $('hide').setAttribute('aria-label', t); };
  const full = () => { const d = document, el = d.documentElement; if (d.fullscreenElement) d.exitFullscreen().catch(() => { }); else if (el.requestFullscreen) el.requestFullscreen().catch(() => { }); };
  $('snd').onclick = () => setSnd(Drums.muted); $('spin').onclick = () => setSpin(!st.spin); $('home').onclick = () => end ? cancel() : home(); $('hide').onclick = () => setBare(!st.bare); $('lazy').onclick = () => setLazy(!lazy); $('full').onclick = full;
  if (!document.fullscreenEnabled) $('full').hidden = true;
  if (store.get('snd') === '0') setSnd(false); setSpin(st.spin); setGrow(st.growing); draw();

  // ---- 開場：音晶和音樂都載好、而且真的能出聲才開始，第一秒就有音樂。瀏覽器擋聲音時停在播放圖示，碰一下畫面或按任何鍵就從頭開始 ----
  const gate = $('gate'), t0 = performance.now(); let open = false, held = 0; document.body.classList.add('gated');
  function begin() { if (open) return; open = true; gate.classList.add('off'); document.body.classList.remove('gated'); setTimeout(() => { gate.hidden = true; }, 700); Drums.init(); if (!calm) regrow(Film.LEAD); }
  (function poll() {
    if (open) return; const v = R && (Drums.loaded || performance.now() - t0 > 20000) ? 1 : .15 * !!R + .8 * Drums.progress; // 網路太慢就先放行，音樂載好會自己接進來
    $('bar').style.transform = `scaleX(${v})`; gate.setAttribute('aria-valuenow', Math.round(v * 100)); 
    if (v < 1) return setTimeout(poll, 80);
    if (!held) { held = performance.now(); if (!Drums.init()) return begin(); }
    if (calm || Drums.live || (touched && performance.now() - Math.max(held, touched) > 1500)) return begin(); // 碰過了還是沒有聲音裝置，就直接開始
    if (performance.now() - held > 350 && !touched) { gate.classList.add('wait'); gate.setAttribute('role', 'button'); gate.setAttribute('aria-label', '播放'); gate.removeAttribute('aria-valuenow'); } setTimeout(poll, 30);
  })();

  addEventListener('keydown', e => {
    if (Mv.on) { if (e.ctrlKey || e.metaKey || e.altKey || /^(F\d+|Tab|Shift|Control|Alt|Meta|Escape)$/.test(e.key)) return; e.preventDefault(); if (!e.repeat) again(); return; }
    wake(); if (!open) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return; const k = e.key.toLowerCase(), code = e.code;
    if (code === 'Space' && st.growing && !(e.target.closest && e.target.closest('button'))) { e.preventDefault(); if (!e.repeat) skipGrow(); return; }
    if (code === 'KeyR' && end) { if (!e.repeat) cancel(); return; }
    if (lazy && !/^(f\d+|tab|escape|shift|control|alt|altgraph|meta|contextmenu|capslock|numlock|scrolllock|pause|printscreen|audio.*|media.*|browser.*|launch.*)$/.test(k)) { if ((k === 'enter' || k === ' ') && e.target.closest && e.target.closest('button')) return; e.preventDefault(); if (!e.repeat) tap('x'); return; }
    if (code === 'KeyD' || code === 'KeyF') { if (!e.repeat) hit(mirror ? 'o' : 'x', e); }
    else if (code === 'KeyJ' || code === 'KeyK') { if (!e.repeat) hit(mirror ? 'x' : 'o', e); }
    else if (code === 'KeyX' || k === 'x') { if (!e.repeat) hit('x', e); }
    else if (code === 'KeyO' || k === 'o') { if (!e.repeat) hit('o', e); }
    else if (code === 'Space') { if (e.target.closest && e.target.closest('button')) return; e.preventDefault(); if (!e.repeat) toggle(); }
    else if (e.repeat && !/^arrow|^[+=-]$/.test(k)) return;
    else if (code === 'KeyM') setSnd(Drums.muted); else if (code === 'KeyT') setSpin(!st.spin); else if (code === 'KeyR') home(); else if (code === 'KeyH' || (k === 'escape' && st.bare)) setBare(!st.bare); else if (code === 'KeyW') full(); else if (code === 'KeyP') { meter = !meter; $('fps').hidden = !meter; }
    else if (k.startsWith('arrow') && e.target !== sl) { e.preventDefault(); st.idle = 0; if (k === 'arrowleft') want.yaw -= .16; if (k === 'arrowright') want.yaw += .16; if (k === 'arrowup') want.pitch = clamp(want.pitch + .12, -1.45, 1.45); if (k === 'arrowdown') want.pitch = clamp(want.pitch - .12, -1.45, 1.45); }
    else if (k === '+' || k === '=') want.dist = clamp(want.dist * .9, 3.4, 20); else if (k === '-') want.dist = clamp(want.dist * 1.1, 3.4, 20);
  });

  // 滑鼠點過的按鈕不留焦點，空白鍵才會一直是生長的開關
  document.addEventListener('click', e => { const b = e.detail && e.target.closest('button'); if (b) b.blur(); });

  // ---- 迴圈 ----
  let probe = 0, last = 0, T = 0, acc = 0, floor = 0, rec = [], mN = 0, mT = 0;
  function loop(ms) {
    if (stopped) return; requestAnimationFrame(loop); if (Mv.on) { last = ms; if (Drums.full && !leaving) Mv.sync(Drums.pos()); return; } const raw = (ms - last) / 1000; last = ms; const dt = clamp(raw, 0, .05); T += dt; st.idle += dt;
    runEnd(dt); runLazy();
    st.pg = st.g; if (skip) { st.g = Math.min(1, st.g + skip * dt); if (st.g >= 1) skip = 0; draw(); }
    if (st.growing) {
      if (join && Drums.ready && Drums.live) { join = false; grow = Drums.play(G0 + st.g * (G1 - G0), G1 + .09); }
      st.g = grow ? clamp((Drums.pos() - G0) / (G1 - G0), st.g, 1) : Math.min(1, st.g + st.growing * dt); if (st.g >= 1) { setGrow(0); film = false; } draw();
    }
    if (st.spin && !pts.size && st.idle > 1.6) want.yaw += .11 * dt * Math.min(1, (st.idle - 1.6) / 1.5);
    const e = 1 - Math.exp(-dt * 11); cam.yaw += (want.yaw - cam.yaw) * e; cam.pitch += (want.pitch - cam.pitch) * e; cam.dist += (want.dist - cam.dist) * e;
    shift += ((st.bare ? 0 : clamp(document.querySelector('footer').offsetHeight / innerHeight * .62, 0, .34)) - shift) * (1 - Math.exp(-dt * 6));
    const w = view(dt); R.frame(Object.assign({ t: T, dt, g: st.g, pg: st.pg, shift: end ? shift * .4 : coast ? shift * (1 - .6 * coast.k) : shift, calm, lite: st.lite || !!((end || coast) && back) }, w));
    if (meter) { mN++; mT += raw; if (mT > .5) { const f = R.info(); $('fps').textContent = Math.round(mN / mT) + ' fps，' + f.W + '×' + f.H; mN = mT = 0; } }
    // 跟不上就降解析度，跟得上再慢慢加回去
    if (end && end.p > SONG.boom - 1.5) { acc = 0; rec = []; } else if (T > 1 && raw > 0 && raw < .6) {
      acc += raw; rec.push(raw); if (rec.length >= 45 || acc > .6 && rec.length > 4) {
        const a = rec.sort((x, y) => x - y)[rec.length >> 1], nat = 1 / R.top; acc = 0; rec = []; pace = a; // 取中間值，偶爾卡一下不算
        if (a > (R.scale > nat + .001 ? .029 : .0215)) { // 先降到螢幕的解析度，再簡化算法，還是跑不動才降到比螢幕低
          const lo = st.lite ? nat * .6 : nat; if (R.scale > lo + .001) { floor = R.scale; R.scale = Math.max(lo, R.scale * clamp(Math.sqrt((R.scale > nat + .001 ? .023 : .0165) / a), .4, .92)); } else st.lite = true;
        } else if (a < .0125 && R.scale < 1) { const n = Math.min(1, R.scale * 1.08); if (!floor || n < floor * .97) R.scale = n; }
      }
    }
  }
  const fail = t => { gate.hidden = true; msg.hidden = false; msg.textContent = t; };
  requestAnimationFrame(() => setTimeout(() => {
    try { R = createRenderer(cv); } catch (e) { console.error(e); }
    Mv.load(leave); // 趁載入畫面還在先備好，之後才不會頓一下
    if (!R) return fail('這個瀏覽器開不了 WebGL2，畫不出音晶。換新版的 Chrome 或 Edge 試試。');
    shift = clamp(document.querySelector('footer').offsetHeight / innerHeight * .62, 0, .34); R.frame({ t: 0, dt: 0, g: 1, pg: 1, shift: 0, calm, cam: Film.boom(SONG.boom + 1.6), boom: 1.6 }); /* 爆炸先畫一次，之後第一次炸才不會卡 */ // 趁載入畫面還在先試跑最重的開頭，跑不動的顯示卡一開始就用低一點的設定
    { const g = R.gl, px = new Uint8Array(4), go = () => { const a = performance.now(); R.frame(Object.assign({ t: 0, dt: 0, g: .1, pg: .1, shift: 0, calm, lite: st.lite, fw: 1 }, (c => ({ cam: c, look: c.look || 0 }))(Film.grow(.1)))); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); return performance.now() - a; }; go(); probe = Math.min(go(), go());
      if (probe > 75) { R.scale = 1 / R.top; st.lite = true; go(); const p = Math.min(go(), go()); if (p > 30) R.scale = Math.max(.6, Math.sqrt(26 / p)) / R.top; } }
    last = performance.now(); window.xc = { get probe() { return probe; }, R, st, cam, want, stage, finale, cancel, begin, get coast() { return coast; }, get end() { return end; }, get film() { return film; }, stop: () => { stopped = true; } }; requestAnimationFrame(loop);
  }, 30));
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); stopped = true; fail('顯示卡把畫面收走了，重新整理一下就會回來。'); });
}
