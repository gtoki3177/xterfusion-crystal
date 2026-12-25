// 炸開之後的下一個分鏡接原片。聲音從加速段開始就是原片那一整條（audio.js），這裡只有畫面，跟著聲音走
const Mv = (() => {
  // 沒有重新壓縮，直接從原始檔剪。at：影片的 0 秒 = 我們的第幾秒；cut：原片切鏡那一格在影片裡的時間
  const BIG = { src: 'mv1440.mp4', cut: 1.3833 }, HD = { src: 'mv.mp4', cut: 1.3167 };
  let v = null, f = HD, on = false, box = null, run = false, chk = 0;
  async function load(end) {
    if (v) return; box = document.getElementById('mv'); v = document.createElement('video'); v.playsInline = true; v.muted = true; v.preload = 'auto';
    v.onended = v.onerror = () => { if (on) end(); }; box.prepend(v);
    try { const c = await navigator.mediaCapabilities.decodingInfo({ type: 'file', video: { contentType: 'video/mp4; codecs="av01.0.12M.08"', width: 2560, height: 1440, bitrate: 6400000, framerate: 60 } }); if (c.supported && c.smooth && !matchMedia('(pointer:coarse)').matches) f = BIG; } catch (e) { }
    v.src = f.src;
  }
  const play = () => { const p = v.play(); if (p) p.catch(() => {}); }, at = t => t - SONG.done + f.cut;
  function sync(t) { // t：現在聽到第幾秒。從影片的第 0 秒先跑起來藏在後面（不跳轉，起跑才快）；之後差一點就用播放速度追，差太多才跳
    if (!v || v.error || v.ended) return; const w = at(t);
    if (!run) { if (w < -.08 || v.readyState < 3) return; run = true; if (w > .15) v.currentTime = w + .1; play(); return; }
    const n = performance.now(); if (n - chk < (on ? 200 : 60) || v.seeking) return; chk = n; if (v.paused) play(); const d = w - v.currentTime; if (Math.abs(d) > .4) v.currentTime = w + .04; else { const m = on ? .12 : .4; v.playbackRate = Math.abs(d) < (on ? .025 : .008) ? 1 : 1 + Math.max(-m, Math.min(m, d * (on ? 1.5 : 4))); }
  }
  const cut = t => run && !v.paused ? v.currentTime >= f.cut + .004 || t > SONG.done + .2 : t >= SONG.done; // 等影片真的走到切鏡那一格才換
  function show() { if (!run || v.error || v.paused || v.readyState < 2) return false; on = true; box.classList.add('on'); return true; }
  function hide() { on = run = false; if (!v) return; box.classList.remove('on', 'ask', 'go'); v.pause(); v.playbackRate = 1; if (v.currentTime) v.currentTime = 0; }
  return { load, sync, cut, show, hide, ask: () => box.classList.add('ask'), go: () => box.classList.add('go'), get on() { return on; }, get player() { return v; }, get file() { return f; } };
})();
