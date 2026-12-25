// 炸開之後接原片：嵌官方影片。加速段一開始就靜音跟著播、藏在後面，切鏡那一刻直接亮出來開聲音，不用等載入
const Mv = (() => {
  const ID = '23Y0NZ3jg5w', OFF = 58.90; // 我們的 0 秒 = 影片的 58.90 秒
  let p = null, ready = false, bad = false, on = false, box = null, onEnd = null, want = null, warm = false, lt = -1, la = 0, chk = 0;
  function load(end) {
    onEnd = end; if (box || !/^http/.test(location.protocol)) return; box = document.getElementById('mv');
    window.onYouTubeIframeAPIReady = () => { p = new YT.Player('mvp', { host: 'https://www.youtube-nocookie.com', videoId: ID, playerVars: { controls: 0, disablekb: 1, fs: 0, rel: 0, playsinline: 1, iv_load_policy: 3, start: 90 }, events: { onReady: () => { ready = true; p.mute(); if (want) cue(want[0] + (performance.now() - want[1]) / 1000); else { warm = true; p.seekTo(106, true); p.playVideo(); } }, onError: () => { bad = true; if (on) onEnd(); }, onStateChange: e => { if (e.data === 1 && warm) { warm = false; p.pauseVideo(); } /* 先偷跑一下讓它緩衝好 */ if (e.data === 0 && on) onEnd(); } } }); };
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { bad = true; }; document.head.append(s);
  }
  const ok = () => ready && !bad;
  function cue(t) { want = [t, performance.now()]; if (!ok()) return; warm = false; p.mute(); if (Math.abs(p.getCurrentTime() - t - OFF) > .6) p.seekTo(t + OFF, true); p.playVideo(); }
  function sync(t) { // 跳轉會重新緩衝，所以差一點就調播放速度追；影片回報的時間一跳一跳的，中間自己補
    const n = performance.now(); if (!ok() || p.getPlayerState() !== 1) { lt = -1; return; } const c = p.getCurrentTime(); if (c !== lt) { lt = c; la = n; } if (n - chk < 150) return; chk = n;
    const d = t + OFF - (c + Math.min(.3, (n - la) / 1000)), r = d > .5 ? 2 : d > .09 ? 1.25 : d < -.5 ? .5 : d < -.09 ? .75 : 1; if (Math.abs(d) > 5) p.seekTo(t + OFF, true); else if (p.getPlaybackRate() !== r) p.setPlaybackRate(r);
  }
  function show(muted) { if (!ok() || p.getPlayerState() !== 1) return false; on = true; p.setPlaybackRate(1); if (!muted) { p.setVolume(100); p.unMute(); } box.classList.add('on'); setTimeout(() => { if (on && p.getPlayerState() === 2) { p.mute(); p.playVideo(); } }, 500); return true; } // 有的手機不准自己開聲音，會停住：改成靜音繼續播
  function hide() { on = false; want = null; if (box) box.classList.remove('on', 'ask'); if (ok()) { p.mute(); p.pauseVideo(); } }
  return { load, cue, sync, show, hide, ask: () => box.classList.add('ask'), get on() { return on; }, get player() { return p; } };
})();
