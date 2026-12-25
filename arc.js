// Arcaea 的三樣東西：左右關起來再打開的門、COMBO 數字、PURE MEMORY 動畫（關鍵格照遊戲的 GameEnd.csb）
const Arc = (() => {
  const el = (t, p, c) => { const e = document.createElement(t); if (c) e.className = c; p.append(e); return e; }, wait = ms => new Promise(r => setTimeout(r, ms));
  new FontFace('Geosans', `url(${ARC.font})`).load().then(f => document.fonts.add(f)).catch(() => { });
  // ---- 門 ----
  const door = document.getElementById('door'), L = el('img', door, 'l'), R = el('img', door, 'r'); L.src = ARC.l; R.src = ARC.r; L.alt = R.alt = ''; L.decode().catch(() => { }); R.decode().catch(() => { });
  const slide = (to, ms, ease) => Promise.all([[L, -100], [R, 100]].map(([e, d]) => e.animate([{ transform: `translateX(${to ? d : 0}%)` }, { transform: `translateX(${to ? 0 : d}%)` }], { duration: ms, easing: ease, fill: 'forwards' }).finished));
  async function shut() { door.classList.add('on'); Drums.sfx('close'); await slide(1, 330, 'cubic-bezier(.45,0,.75,.6)'); await wait(520); }
  async function open() { Drums.sfx('open'); await slide(0, 480, 'cubic-bezier(.3,.1,.3,1)'); door.classList.remove('on'); }
  // ---- COMBO ----
  const num = document.getElementById('combo'); let off = 0;
  function combo(n) { clearTimeout(off); num.classList.toggle('on', n > 0); if (!n) return; num.textContent = n; off = setTimeout(() => num.classList.remove('on'), Rhythm.combo.IDLE * 1000); }
  // ---- PURE MEMORY ----
  const box = document.getElementById('pm'), HOLD = 54, END = 80 + HOLD; // 遊戲原本 80 格，停在中間那段多留 .9 秒才看得清楚
  // [圖, 寬, 高, 每個關鍵格 [第幾格, x, y, 橫向倍數, 直向倍數, 不透明度]]，座標是 1280×720、左下角起
  const TL = [['', 1, 1, [[0, 640, 360, 1560, 1000, 0], [50, 640, 360, 1560, 1000, .2], [80, 640, 360, 1560, 1000, 0]]], ['back', 1286, 1, [[0, 640, 360, 2.5, 375, 0], [40, 640, 360, 1.3, 150, .6], [60, 640, 360, 1.3, 150, .6], [80, 640, 360, 2, 300, 0]]],
    ['top', 1673, 31, [[0, 300, 500, 1, 1, 0], [40, 640, 450, 1, 1, 1], [60, 640, 450, 1, 1, 1], [80, 780, 500, 1, 1, 0]]], ['bottom', 1675, 31, [[0, 980, 190, 1, 1, 0], [40, 640, 270, 1, 1, 1], [60, 640, 270, 1, 1, 1], [80, 500, 220, 1, 1, 0]]],
    ['mid', 1049, 1049, [[10, 640, 360, 1.5, 1.5, 0], [40, 640, 360, .67, .67, 1], [55, 640, 360, .67, .67, 1], [75, 640, 360, 1, 1, 0]]], ['pure', 837, 103, [[20, 640, 360, 2, 2, 0], [40, 640, 360, 1, 1, 1], [50, 640, 360, 1, 1, 1], [75, 640, 360, 2, 2, 0]]]];
  const parts = TL.map(([k, w, h, K]) => { const e = el(k ? 'img' : 'i', box); if (k) { e.src = ARC[k]; e.alt = ''; } e.style.cssText = `width:${w}px;height:${h}px;margin:${-h / 2}px 0 0 ${-w / 2}px`; return [e, K]; });
  function pure() {
    const w = innerWidth, h = innerHeight; box.style.transform = `scale(${Math.min(Math.max(w / 1280, h / 720), w / 860)})`; Drums.sfx('pm', .7); box.classList.add('on');
    Promise.all(parts.map(([e, K]) => { const F = K.map(([f, x, y, sx, sy, a], i) => ({ offset: (i > 1 ? f + HOLD : f) / END, transform: `translate(${x - 640}px,${360 - y}px) scale(${sx},${sy})`, opacity: a, easing: 'cubic-bezier(.22,.7,.3,1)' })); if (F[0].offset > 0) F.unshift({ ...F[0], offset: 0 }); if (F[F.length - 1].offset < 1) F.push({ ...F[F.length - 1], offset: 1 }); return e.animate(F, { duration: END / 60 * 1000 }).finished; })).then(() => box.classList.remove('on')).catch(() => { });
  }
  return { shut, open, combo, pure };
})();
