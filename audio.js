// 生長、最後的加速和爆炸播 song.mp3（原曲片段）；手動按的 X、O 用 hits.mp3（同一段原曲的單音，補了尾音）。還沒載入完之前先用 samples.js 的短採樣。
const Drums = (() => {
  let ctx = null, master, bus, bufs = {}, hits = null, tail = null, voices = [], muted = false, song = null, failed = false, cur = null, old = null; const vol = .8, SLOW = 1.5; // SLOW：慢下來的曲線，剩下的速度 = (1 - 過了多少)^SLOW
  // 開頁就先下載並解碼，不用等使用者點（離線的音訊環境不受「要先點一下」限制）
  const got = [0, 0, 0], size = [1717292, 1207244, 0]; let left = 2;
  async function load(url, n) {
    const pack = window.OFFLINE && window.OFFLINE[url]; // 離線版：音檔直接包在網頁裡（雙擊開的網頁不能用 fetch）
    const r = pack ? new Response(Uint8Array.from(atob(pack), c => c.charCodeAt(0))) : await fetch(url); if (!r.ok) throw 0; let b;
    if (r.body) { const rd = r.body.getReader(), parts = []; for (; ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got[n] += value.length; } b = await new Blob(parts).arrayBuffer(); } else b = await r.arrayBuffer();
    got[n] = size[n]; const O = window.OfflineAudioContext || window.webkitOfflineAudioContext; return new Promise((ok, no) => { const p = new O(2, 1, 48000).decodeAudioData(b, ok, no); if (p && p.catch) p.catch(no); });
  }
  load(SONG.file, 0).then(d => { song = d; }).catch(() => { failed = true; }).finally(() => left--);
  load(SONG.hits, 1).then(d => { hits = d; }).catch(() => { }).finally(() => left--).then(() => load(SONG.tail, 2)).then(d => { tail = d; }).catch(() => { }); // 加速段開始到片尾的原片聲音，不擋開場
  // WAV 自己拆：同步就能用，第一下按下去不會等解碼
  function wav(c, b64) {
    const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    const v = new DataView(u.buffer); let p = 12, ch = 2, sr = 48000;
    while (p < u.length - 8) {
      const id = String.fromCharCode(u[p], u[p + 1], u[p + 2], u[p + 3]), n = v.getUint32(p + 4, true);
      if (id === 'fmt ') { ch = v.getUint16(p + 10, true); sr = v.getUint32(p + 12, true); }
      if (id === 'data') { const N = n / 2 / ch, b = c.createBuffer(ch, N, sr); for (let k = 0; k < ch; k++) { const d = b.getChannelData(k); for (let i = 0; i < N; i++) d[i] = v.getInt16(p + 8 + (i * ch + k) * 2, true) / 32768; } return b; }
      p += 8 + n + (n & 1);
    }
    return null;
  }
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { return null; }
    master = ctx.createGain(); master.gain.value = muted ? 0 : vol; const cap = ctx.createDynamicsCompressor(); cap.threshold.value = -2; cap.knee.value = 0; cap.ratio.value = 20; cap.attack.value = .001; cap.release.value = .08; const trim = ctx.createGain(); trim.gain.value = .9; master.connect(cap); cap.connect(trim); trim.connect(ctx.destination);
    bus = ctx.createGain(); const lim = ctx.createDynamicsCompressor(), out = ctx.createGain(); bus.gain.value = .9; lim.threshold.value = -7; lim.knee.value = 5; lim.ratio.value = 10; lim.attack.value = .002; lim.release.value = .14; out.gain.value = 1.12; bus.connect(lim); lim.connect(out); out.connect(master);
    for (const k of ['x', 'o']) bufs[k] = wav(ctx, SAMPLES[k]); warm();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  // 手動按的一下。cut: [在 hits.mp3 裡的起點, 長度]。每一下都會自己響完，不會被下一下切掉；舊的只稍微讓一點音量，再由限幅器收住疊起來的低音
  function hit(kind, cut, wait = 0) { // wait：幾秒後才響
    if (!init()) return; const t = ctx.currentTime + wait, c = cut || SONG.x, lv = cur && cur.from > SONG.grow[1] ? .3 : 1; // 只有最後加速段讓一點音量（原曲裡已經有 X、O）；生長時照原本的大小
    for (const v of voices) { v.lv *= v.kind === kind ? .5 : .8; v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(v.lv, t, .025); }
    const s = ctx.createBufferSource(), g = ctx.createGain(), v = { s, g, lv, kind }; s.connect(g); g.connect(bus); g.gain.value = lv;
    if (hits) { s.buffer = hits; s.start(t, c[0], c[1]); } else { s.buffer = bufs[kind]; s.start(t); }
    voices.push(v); s.onended = () => { const i = voices.indexOf(v); if (i >= 0) voices.splice(i, 1); g.disconnect(); };
    if (voices.length > 16) { const o = voices.shift(); o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, .02); o.s.stop(t + .12); }
  }
  // 加速段（tail 有載到時）一路播到片尾，中間不換檔，切到原片時聲音不會斷
  // 從 from 秒開始播原曲，到 until 收掉。song.mp3 比時間表的 0 秒早 SONG.lead 秒開始，所以 from 可以是負的
  function play(from, until) {
    if (!init() || !song) return false; stop(); if (old) { old.g.gain.cancelScheduledValues(0); old.g.gain.setTargetAtTime(0, ctx.currentTime, .015); old = null; } const T = tail && from > SONG.grow[1]; if (T) until = SONG.tailAt + tail.duration; const s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime + .012, z = t + until - from;
    s.buffer = T ? tail : song; s.connect(g); let lp = null; if (T) { lp = ctx.createBiquadFilter(); lp.frequency.value = 22000; lp.Q.value = 0; g.connect(lp); lp.connect(master); } else g.connect(master); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + .006); g.gain.setValueAtTime(1, Math.max(t + .007, z - .09)); g.gain.linearRampToValueAtTime(0, Math.max(t + .01, z)); s.start(t, T ? from - SONG.tailAt : from + SONG.lead, until - from + .05); cur = { s, g, lp, t, from, full: !!T }; return true;
  }
  function muffle(sec) { if (!cur || !cur.lp) return; const f = cur.lp.frequency, t = ctx.currentTime; f.setValueAtTime(16000, t); f.exponentialRampToValueAtTime(420, t + sec); } // 高音慢慢悶掉
  const fx = {}; // 門和 Pure Memory 的音效
  async function sfx(k, v = 1) { try { if (!init()) return; if (!fx[k]) fx[k] = await ctx.decodeAudioData(Uint8Array.from(atob(ARC['s_' + k]), c => c.charCodeAt(0)).buffer); const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = fx[k]; g.gain.value = v; s.connect(g); g.connect(master); s.start(); } catch (e) { } }
  function warm() { for (const k of ['close', 'open', 'pm', 'clear']) if (!fx[k]) ctx.decodeAudioData(Uint8Array.from(atob(ARC['s_' + k]), c => c.charCodeAt(0)).buffer).then(b => { fx[k] = b; }).catch(() => { }); }
  function stop(fade = .06) { // fade：幾秒淡掉
    if (!cur) return; const c = cur, t = ctx.currentTime; cur = null; try { c.g.gain.cancelScheduledValues(t); c.g.gain.setValueAtTime(c.g.gain.value, t); c.g.gain.setTargetAtTime(0, t, fade / 3); c.s.stop(t + fade * 2 + .03); } catch (e) { } }
  // 像唱片被關掉：越轉越慢、音越來越低，sec 秒後停住。還在響的 X、O 一起慢下來
  function brake(sec) {
    if (!ctx) return; const t = ctx.currentTime, N = 20;
    const slow = ({ s, g }) => { try { const r = s.playbackRate; r.setValueAtTime(1, t); for (let i = 1; i <= N; i++) r.linearRampToValueAtTime(Math.pow(1 - i / N, SLOW), t + sec * i / N); const v = g.gain.value; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(v, t); g.gain.setValueAtTime(v, t + sec * .7); g.gain.linearRampToValueAtTime(0, t + sec); s.stop(t + sec + .02); } catch (e) { } };
    voices.forEach(slow); voices = []; if (cur) { slow(cur); old = cur; cur = null; }
  }
  // 耳朵現在聽到哪裡（扣掉輸出延遲，藍牙耳機也對得上）
  function pos() { return cur ? cur.from + Math.max(0, ctx.currentTime - cur.t - (ctx.outputLatency || ctx.baseLatency || 0)) : -1; }
  return { init, hit, play, stop, brake, SLOW, sfx, muffle, pos, get ready() { return !!song; }, get loaded() { return left === 0; }, get progress() { return Math.min(1, (got[0] + got[1]) / (size[0] + size[1])); }, get failed() { return failed; }, get playing() { return !!cur; }, get full() { return !!cur && cur.full; }, get song() { return song; }, mute(m) { muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : vol, ctx.currentTime, .015); }, get muted() { return muted; }, get now() { return ctx ? ctx.currentTime : 0; }, get live() { return !!ctx && ctx.state === 'running'; } };
})();
