// 炸開之後接原片：mv.mp4 從切鏡前 1 秒開始剪。前 1 秒先靜音跑起來、藏在後面，切鏡那一刻直接亮出來開聲音
const Mv = (() => {
  const FROM = SONG.done - 1; // 影片的 0 秒 = 我們的這一秒
  let v = null, on = false, box = null, run = false;
  function load(end) {
    if (v) return; box = document.getElementById('mv'); v = document.createElement('video'); v.playsInline = true; v.muted = true; v.preload = 'auto'; v.src = 'mv.mp4';
    v.onended = () => { if (on) end(); }; v.onerror = () => { if (on) end(); }; box.prepend(v);
  }
  const play = () => { const p = v.play(); if (p) p.catch(() => {}); };
  function sync(t) { if (run || t < FROM || v.error || v.readyState < 3) return; run = true; v.muted = true; v.currentTime = t - FROM + .04; play(); }
  function show(muted) { if (!run || v.error || v.paused || v.readyState < 2) return false; on = true; if (!muted) { v.volume = 1; v.muted = false; } box.classList.add('on'); setTimeout(() => { if (on && v.paused && !v.ended) { v.muted = true; play(); } }, 500); return true; } // 有的手機不准自己開聲音，會停住：改成靜音繼續播
  function hide() { on = run = false; if (!v) return; box.classList.remove('on', 'ask'); v.muted = true; v.pause(); if (v.currentTime) v.currentTime = 0; }
  return { load, sync, show, hide, ask: () => box.classList.add('ask'), get on() { return on; }, get player() { return v; } };
})();
