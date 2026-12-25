// 聽使用者按的節奏：X 那半句拿去跟原曲每一句比，O 就照那一句的順序放。只算時間，不碰畫面和聲音，之後做遊戲也能直接用。
const Rhythm = (() => {
  const P = SONG.phrases, gaps = a => a.slice(1).map((v, i) => v - a[i]), G = P.map(p => gaps(p.x));
  // 兩串間隔有多不像：先扣掉整體快慢再比形狀；快慢差太多也算一點分
  function dist(u, p) {
    if (!u.length) return 0; const r = u.map((v, i) => Math.log(Math.max(.03, v) / p[i])), m = r.reduce((a, b) => a + b) / r.length;
    return r.reduce((a, b) => a + Math.abs(b - m), 0) / r.length + .25 * Math.abs(m);
  }
  let last = -1;
  // times: 每一下 X 的時間（秒）。part=true 表示還沒按完，只比開頭那幾下
  function match(times, part) {
    const u = gaps(times), n = times.length; let best = [];
    G.forEach((g, i) => { const N = g.length + 1, k = Math.min(n, N) - 1; let d = dist(part ? u.slice(0, k) : u.slice(u.length - k), g.slice(0, k)); d += n > N ? .5 * (n - N) : part ? 0 : .35 * (N - n); best.push({ i, d, same: n === N }); });
    best.sort((a, b) => a.d - b.d);
    // 節奏一樣的好幾句（X X O O）：輪流換下一句，音高才會跟原曲一樣一直變
    const tie = best.filter(b => b.d < best[0].d + .02 || (P[b.i].x.length === 2 && best[0].same && n === 2)), pick = tie.sort((a, b) => (a.i - last - 1 + 99) % 99 - (b.i - last - 1 + 99) % 99)[0];
    return { i: pick.i, d: pick.d, sure: part ? n > 2 && pick.d < .2 && best.length > 1 && (best.find(b => b.i !== pick.i).d - pick.d > .06) : pick.same && pick.d < .32 };
  }
  let xs = [], os = 0, cur = 0, sure = false, prev = null, t0 = -9;
  const BASE = P[0].cut[0]; // 沒有在彈哪一句的時候，O 固定的音
  // 每按一下呼叫一次，回傳這一下是哪一句的第幾個。一句的 O 打滿、停太久、或認不出是哪一句，就回到固定的音（sure = false）
  function press(kind, t) {
    const gap = t - t0; t0 = t;
    if (kind === 'x') { if (prev !== 'x' || gap > 1.2) xs = []; xs.push(t); prev = 'x'; const m = match(xs, true); if (m.sure) cur = m.i; return { kind, phrase: cur, n: xs.length - 1, sure: sure = m.sure }; }
    if (prev === 'x' && gap < 2.5) { const m = match(xs); last = cur = m.i; sure = m.sure; os = 0; } else if (prev !== 'o' || gap > 1.6) sure = false;
    prev = 'o'; const c = P[cur].cut, n = os++; if (n >= c.length) sure = false; return { kind, phrase: cur, n, sure, end: sure && n === c.length - 1, cut: sure ? c[n] : BASE };
  }
  // 要不要進入最後的加速：X 和 O 一起狂按（只按同一個鍵不算），或連打四輪最後那幾句（X X O O）。回傳換算成「X 到 X」的間隔（秒），沒有就是 0
  let H = [];
  function rush(kind, t) {
    if (H.length && t - H[H.length - 1].t > .6) H = []; H.push({ k: kind, t }); if (H.length > 18) H.shift();
    const avg = n => (t - H[H.length - n].t) / (n - 1), sw = n => { let c = 0; for (let i = H.length - n + 1; i < H.length; i++) if (H[i].k !== H[i - 1].k) c++; return c; }, N = H.length;
    if (N >= 18 && sw(18) >= 9 && Math.abs(H.filter(h => h.k === 'x').length - 9) <= 3 && avg(18) < .17) return kind === 'x' ? avg(18) * 2 : 0; // 等到 X 才接，拍點才會疊上
    if (N >= 16 && avg(16) < .30 && H.slice(-16).map(h => h.k).join('') === 'xxoo'.repeat(4)) return .3;
    return 0;
  }
  // 懶人模式：隨便敲都照原曲的順序往下走。連著敲（兩下隔不到 .32 秒）就照原速一直走，停手就停；慢慢敲就一下走一個，不會比原速快
  const SEQ = P.flatMap((p, i) => ['x', 'o'].flatMap(k => p[k].map((t, n) => ({ kind: k, t, phrase: i, n, cut: k === 'o' ? p.cut[n] : undefined })))), HOLD = .32;
  const lazy = {
    i: 0, last: -9, tapped: -9, roll: -9, queued: false,
    reset() { lazy.i = 0; lazy.last = lazy.tapped = lazy.roll = -9; lazy.queued = false; },
    tap(t) { if (t - lazy.tapped < HOLD) lazy.roll = t + HOLD; lazy.tapped = t; lazy.queued = true; },
    // 每一格問一次：該響的話回傳那一下，wait 是還要等幾秒才到準確的時間（提早一點點排進去，快的地方才不會忽快忽慢）
    next(t) {
      if (lazy.i >= SEQ.length || !(lazy.queued || t < lazy.roll)) return null; const h = SEQ[lazy.i], due = lazy.i ? lazy.last + h.t - SEQ[lazy.i - 1].t : t, end = lazy.i === SEQ.length - 1; if (t < due - (end ? 0 : .025)) return null;
      lazy.last = t - due < .05 ? due : t; lazy.queued = false; lazy.i++; return Object.assign({ wait: Math.max(0, due - t), end }, h);
    }
  };
  // 照原曲的順序一下一下打，COMBO 就一直加；按錯鍵、節奏跑掉、停太久就斷。從第 1 句第 1 下打到最後都沒斷過才是 Pure Memory
  const combo = {
    IDLE: 4, n: 0, i: 0, t: -9, clean: false, known: false, // known：已經看得出打到哪了
    reset() { combo.n = combo.i = 0; combo.t = -9; combo.clean = combo.known = false; },
    // r 是 press() 認出來的結果。回傳現在的 COMBO（還看不出是照著打之前是 0）、有沒有打完、有沒有全程沒斷
    press(kind, t, r) {
      const gap = t - combo.t, h = SEQ[combo.i], b = SEQ[combo.i - 1]; combo.t = t; const on = combo.n > 0 || combo.known; let ok = on && h && h.kind === kind;
      if (ok) { const g = h.t - b.t, same = b.kind === kind && b.phrase === h.phrase; ok = same ? Math.abs(gap - g) < Math.max(.09, g * .42) : gap > g * .4 && gap < combo.IDLE; } // 同半句裡照節奏；換手、換句可以等一下
      if (ok) { combo.i++; if (++combo.n > 2) combo.known = true; }
      else if (combo.known && combo.n && h && gap < combo.IDLE) { combo.i++; combo.n = 0; combo.clean = false; } // 這一下斷掉，從下一下重新算
      else if (r.sure && r.phrase + r.n > 0) { combo.i = SEQ.findIndex(s => s.phrase === r.phrase && s.kind === kind && s.n === r.n) + 1; combo.n = r.n + 1; combo.clean = kind === 'x' && r.phrase === 0; combo.known = true; } // 斷了之後從認得出來的那一句接著算
      else { combo.n = combo.i = kind === 'x' ? 1 : 0; combo.clean = kind === 'x'; combo.known = false; }
      return { n: combo.known ? combo.n : 0, end: combo.known && combo.i > 2 && combo.i === SEQ.length, pure: combo.clean && combo.i === SEQ.length };
    }
  };
  return { match, press, rush, lazy, combo, SEQ, phrases: P, reset() { combo.reset(); H = []; xs = []; os = 0; sure = false; prev = null; last = -1; } };
})();
