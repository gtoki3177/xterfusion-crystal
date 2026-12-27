// 聽使用者按的節奏：X 那半句拿去跟原曲每一句比，O 就照那一句的順序放。只算時間，不碰畫面和聲音，之後做遊戲也能直接用。
const Rhythm = (() => {
  const P = SONG.phrases, gaps = a => a.slice(1).map((v, i) => v - a[i]), G = P.map(p => gaps(p.x));
  // 兩串間隔有多不像：先扣掉整體快慢再比形狀；快慢差太多也算一點分
  function dist(u, p) {
    if (!u.length) return 0; const r = u.map((v, i) => Math.log(Math.max(.03, v) / p[i])), m = r.reduce((a, b) => a + b) / r.length;
    return r.reduce((a, b) => a + Math.abs(b - m), 0) / r.length + .25 * Math.abs(m);
  }
  let prior = -1;
  // times: 每一下 X 的時間（秒）。part=true 表示還沒按完，只比開頭那幾下
  function match(times, part) {
    const u = gaps(times), n = times.length; let best = [];
    G.forEach((g, i) => { const N = g.length + 1, k = Math.min(n, N) - 1; let d = dist(part ? u.slice(0, k) : u.slice(u.length - k), g.slice(0, k)); d += n > N ? .5 * (n - N) : part ? 0 : .35 * (N - n); best.push({ i, d, same: n === N }); });
    best.sort((a, b) => a.d - b.d);
    // 節奏一樣的好幾句（X X O O）：輪流換下一句，音高才會跟原曲一樣一直變
    const tie = best.filter(b => b.d < best[0].d + .02 || (P[b.i].x.length === 2 && best[0].same && n === 2)), pick = tie.sort((a, b) => (a.i - prior - 1 + 99) % 99 - (b.i - prior - 1 + 99) % 99)[0];
    return { i: pick.i, d: pick.d, sure: part ? n > 2 && pick.d < .2 && best.length > 1 && (best.find(b => b.i !== pick.i).d - pick.d > .06) : pick.same && pick.d < .32 };
  }
  let xs = [], os = 0, cur = 0, sure = false, prev = null, t0 = -9;
  const BASE = P[0].cut[0]; // 沒有在彈哪一句的時候，O 固定的音
  // 每按一下呼叫一次，回傳這一下是哪一句的第幾個。一句的 O 打滿、停太久、或認不出是哪一句，就回到固定的音（sure = false）
  function press(kind, t) {
    const gap = t - t0; t0 = t;
    if (kind === 'x') { if (prev !== 'x' || gap > 1.2) xs = []; xs.push(t); prev = 'x'; const m = match(xs, true); if (m.sure) cur = m.i; return { kind, phrase: cur, n: xs.length - 1, sure: sure = m.sure }; }
    if (prev === 'x' && gap < 2.5) { const m = match(xs); prior = cur = m.i; sure = m.sure; os = 0; } else if (prev !== 'o' || gap > 1.6) sure = false;
    prev = 'o'; const c = P[cur].cut, n = os++; if (n >= c.length) sure = false; return { kind, phrase: cur, n, sure, end: sure && n === c.length - 1, cut: sure ? c[n] : BASE };
  }
  // 要不要進入最後的加速：照譜打到第 14 句的最後一個 O 才進。c 是 combo.press() 的結果。
  // 三種都算：從第 11 句開始，X X O O 連續四輪都沒按錯（手滑就再打四輪；快到像在滾鍵盤的不算）；拍子跟得上（COMBO 一路算到最後）；或拍子歪了，但最後五句按的順序對，多按、少按、按錯加起來不超過 SLIP 下。
  const TAIL = P.slice(9).map(p => 'x'.repeat(p.x.length) + 'o'.repeat(p.o.length)).join(''), SLIP = 2, LOOP = TAIL.slice(-16), QUICK = .11;
  let H = [], keys = '';
  // 剛按的這一串跟 TAIL 的前面 n 個字最少差幾下（從這一串的哪裡開始比都可以），回傳每個 n 的結果
  function slips(u) { let r = Array.from({ length: TAIL.length + 1 }, (_, i) => i); for (const k of u) { const q = [0]; for (let i = 1; i <= TAIL.length; i++) q[i] = Math.min(r[i - 1] + (TAIL[i - 1] !== k), r[i] + 1, q[i - 1] + 1); r = q; } return r; }
  function last(kind, t, c) {
    if (H.length && t - H[H.length - 1] > 4) keys = ''; keys = (keys + kind).slice(-TAIL.length - 4); H.push(t); if (H.length > LOOP.length) H.shift(); if (kind !== 'o') return false;
    if (c.end && (c.n >= 20 || c.n >= 4 && combo.k.got >= 20 && (t - H[Math.max(0, H.length - 4)]) / 3 >= .12)) return true;
    if (keys.endsWith(LOOP) && (t - H[0]) / (LOOP.length - 1) >= QUICK) return true;
    const r = slips(keys), n = TAIL.length; return r[n] <= SLIP && r[n] <= r[n - 1]; // 後面那個條件：還差最後一個 O 的時候不能先進
  }
  // 懶人模式：隨便敲都照原曲的順序往下走。連著敲（兩下隔不到 .32 秒）就照原速一直走，停手就停；慢慢敲就一下走一個，不會比原速快
  const SEQ = P.flatMap((p, i) => ['x', 'o'].flatMap(k => p[k].map((t, n) => ({ kind: k, t, phrase: i, n, cut: k === 'o' ? p.cut[n] : undefined })))), HOLD = .32;
  const lazy = {
    i: 0, last: -9, tapped: -9, roll: -9, queued: false, late: 0, n: 0, far: 0, lost: 0,
    reset() { lazy.i = 0; lazy.last = lazy.tapped = lazy.roll = -9; lazy.queued = false; lazy.late = lazy.n = lazy.far = lazy.lost = 0; },
    due() { return lazy.last + SEQ[lazy.i].t - SEQ[lazy.i - 1].t; },
    // 該響的時候手已經停了、之後才補按，就算晚；手沒停只是畫面卡住不算
    tap(t) { if (lazy.i && lazy.i < SEQ.length && !lazy.queued && lazy.due() >= lazy.roll) lazy.late = Math.max(0, t - lazy.due()); if (t - lazy.tapped < HOLD) lazy.roll = t + HOLD; lazy.tapped = t; lazy.queued = true; },
    // 每一格問一次：該響的話回傳那一下，wait 是還要等幾秒才到準確的時間（提早一點點排進去，快的地方才不會忽快忽慢）
    next(t) {
      if (lazy.i >= SEQ.length || !(lazy.queued || t < lazy.roll)) return null; const h = SEQ[lazy.i], due = lazy.i ? lazy.due() : t, end = lazy.i === SEQ.length - 1; if (t < due - (end ? 0 : .025)) return null;
      lazy.last = t - due < .05 ? due : t; lazy.queued = false; lazy.i++; const e = lazy.late, off = e > PURE + EPS && e <= FAR + EPS; lazy.late = 0; if (e > FAR + EPS) { lazy.n = 0; lazy.lost++; } else lazy.n++; if (off) lazy.far++;
      return Object.assign({ wait: Math.max(0, due - t), end, off, combo: lazy.n, grade: lazy.lost ? '' : lazy.far ? 'full' : 'pure' }, h);
    }
  };
  // 照譜打的判定。每一下跟「照你目前的拍子這一下該在哪」比：±50 毫秒內是 PURE，±100 毫秒內是 FAR，再外面或漏掉是 LOST（COMBO 斷掉）。
  // 沒有伴奏可以對，所以拍子從第 1 下開始跟著你走：每一下只修正一半的誤差，快慢最多容許差 8%
  const PURE = .05, FAR = .1, EPS = 1e-6;
  const track = (i, t, n, clean) => ({ i, a: t, s: 1, n, clean, far: 0, lost: 0, got: n }); // i：下一下是第幾個，a：上一下（修正過）的時間，s：快慢
  function judge(k, kind, t) { // 回傳這一下是 'pure'、'far'、'lost'，或 '' 表示多按的
    k.off = null; const at = j => k.a + k.s * (SEQ[j].t - SEQ[k.i - 1].t), h = SEQ[k.i]; if (!h) return '';
    let j = k.i, e = t - at(j); if (h.kind !== kind || Math.abs(e) > FAR + EPS) for (let q = k.i + 1; q < Math.min(SEQ.length, k.i + 4); q++) if (SEQ[q].kind === kind && Math.abs(t - at(q)) <= FAR + EPS) { j = q; e = t - at(q); break; } // 漏了前面的，對到後面那一下
    if (SEQ[j].kind === kind && Math.abs(e) <= FAR + EPS) {
      if (j > k.i) { k.lost += j - k.i; k.n = 0; k.clean = false; } const g = at(j) - k.a, x = at(j) + e * .5; k.s = Math.min(1.08, Math.max(.92, k.s + .12 * Math.max(-.1, Math.min(.1, e / Math.max(.2, g))))); k.a = x; k.i = j + 1; k.n++; k.got++;
      if (Math.abs(e) <= PURE + EPS) return 'pure'; k.far++; k.off = { late: e > 0, kind, phrase: SEQ[j].phrase, n: SEQ[j].n }; return 'far';
    }
    k.lost++; k.n = 0; k.clean = false; if (h.kind === kind && e < -Math.max(FAR, (at(k.i) - k.a) * .5)) return ''; // 早太多：多按了一下，等真的那一下
    k.a = t; k.i++; k.s = 1; return 'lost';
  }
  const combo = {
    IDLE: 4, k: null, c: null, t: -9, get n() { return combo.k ? combo.k.n : 0; }, // k：已經認得的進度；c：可能正從第 1 句開始
    reset() { combo.k = combo.c = null; combo.t = -9; H = []; keys = ''; }, // 進過加速就重新算，取消之後不會再打一輪就又進
    // r 是 press() 認出來的結果。回傳現在的 COMBO（還看不出是照著打之前是 0）、有沒有打完、成績
    press(kind, t, r) {
      if (t - combo.t > combo.IDLE) combo.k = combo.c = null; combo.t = t; if (combo.k) judge(combo.k, kind, t);
      if (combo.c) { judge(combo.c, kind, t); if (!combo.c.clean) combo.c = null; } if (!combo.c && kind === 'x' && r.n === 0) combo.c = track(1, t, 1, true);
      const k = combo.k, c = combo.c; if (c && c.n > 2 && (!k || (k.n < c.n && r.sure && r.phrase === 0))) { combo.k = c; combo.c = null; } // 從第 1 句（重新）開始打
      else if ((!k || !k.n) && r.sure && r.phrase + r.n > 0 && !(c && r.phrase === 0)) combo.k = track(SEQ.findIndex(s => s.phrase === r.phrase && s.kind === kind && s.n === r.n) + 1, t, r.n + 1, false); // 從認得出來的那一句接著算
      const q = combo.k, end = !!q && q.i === SEQ.length && q.got >= 16; // 只剩最後幾下才被認出來的不算打完
      return { n: q ? q.n : 0, off: q ? q.off : null, end, grade: end && q.clean ? (q.far ? 'full' : 'pure') : '' };
    }
  };
  return { match, press, last, lazy, combo, SEQ, phrases: P, reset() { combo.reset(); xs = []; os = 0; sure = false; prev = null; prior = -1; } };
})();
