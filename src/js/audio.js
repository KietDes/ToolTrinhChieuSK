/* Bàn trộn âm: mọi âm thanh (nhạc, tiếng video) đi qua đây → âm lượng tổng → loa. Có đồng hồ mức âm cho từng kênh. */
(function () {
  'use strict';
  const TK = window.TK;
  const { $ } = TK;
  const CH = ['master', 'music', 'video'];
  let ctx = null, masterGain = null, muted = false;
  const chan = {}, an = {}, meter = {};

  function applyMaster() {
    if (!masterGain) return;
    const v = muted ? 0 : Math.min(1, Math.max(0, Number(TK.state.settings.masterVolume)));
    masterGain.gain.setTargetAtTime(v * v, ctx.currentTime, 0.02);
  }
  const wake = () => { if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); };

  /* Nối một thẻ audio/video vào kênh 'music' hoặc 'video'. */
  function connect(el, ch) {
    if (!ctx) return;
    try { ctx.createMediaElementSource(el).connect(chan[ch]); wake(); }
    catch (e) { TK.log('error', 'audio-connect: ' + e.message); }
  }

  function draw() {
    const st = $('#audioState');
    if (!ctx) { st.textContent = ''; return; }
    const blocked = ctx.state !== 'running';
    st.textContent = blocked ? 'Bấm vào bất kỳ đâu để bật tiếng' : '';
    st.classList.toggle('warn', blocked);
    for (const k of CH) {
      const m = meter[k];
      an[k].getFloatTimeDomainData(m.buf);
      let peak = 0;
      for (let i = 0; i < m.buf.length; i++) { const a = Math.abs(m.buf[i]); if (a > peak) peak = a; }
      const db = peak > 0.00001 ? 20 * Math.log10(peak) : -100;
      m.show = Math.max(db, m.show - 2.5);                       // rơi dần cho dễ nhìn
      if (db >= m.hold) { m.hold = db; m.holdAt = Date.now(); } else if (Date.now() - m.holdAt > 1200) m.hold = Math.max(db, m.hold - 2);
      const pct = (x) => Math.min(100, Math.max(0, ((x + 60) / 60) * 100));
      m.cover.style.width = 100 - pct(m.show) + '%';
      m.peak.style.left = `calc(${pct(m.hold)}% - 2px)`;
      m.peak.style.opacity = m.hold > -59 ? '1' : '0';
      m.db.textContent = m.show <= -59 ? '-∞' : m.show.toFixed(0) + ' dB';
    }
  }

  function init() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC({ latencyHint: 'interactive' });
      masterGain = ctx.createGain();
      an.master = ctx.createAnalyser();
      masterGain.connect(an.master);
      an.master.connect(ctx.destination);
      for (const c of ['music', 'video']) {
        chan[c] = ctx.createGain();
        an[c] = ctx.createAnalyser();
        chan[c].connect(an[c]);
        chan[c].connect(masterGain);
      }
      for (const k of CH) {
        an[k].fftSize = 1024;
        const row = document.querySelector(`.mx-row[data-ch="${k}"]`);
        meter[k] = { buf: new Float32Array(1024), show: -100, hold: -100, holdAt: 0, cover: row.querySelector('i'), peak: row.querySelector('u'), db: row.querySelector('.mx-db') };
      }
      applyMaster();
      setInterval(draw, 60);
    } catch (e) {
      ctx = null;
      TK.log('error', 'audio-init: ' + (e && e.message));
    }
    ['pointerdown', 'keydown'].forEach((ev) => document.addEventListener(ev, wake, true));
    wake();

    const S = TK.state.settings;
    const fMaster = $('#mx-master'), fMusic = $('#mx-music'), fVideo = $('#mx-video'), mute = $('#mxMute');
    const sync = () => {
      fMaster.value = Math.round(S.masterVolume * 100);
      fMusic.value = Math.round(S.musicVolume * 100);
      fVideo.value = Math.round((TK.live && TK.live.type === 'preshow' ? S.preshowVolume : S.videoVolume) * 100);
    };
    sync();
    fMaster.addEventListener('input', () => { S.masterVolume = fMaster.value / 100; applyMaster(); TK.save(); });
    fMusic.addEventListener('input', () => { S.musicVolume = fMusic.value / 100; TK.music.refreshVolume(); TK.save(); });
    fVideo.addEventListener('input', () => TK.setVideoVolume(fVideo.value / 100));
    mute.onclick = () => {
      muted = !muted;
      applyMaster();
      mute.classList.toggle('on', muted);
      mute.textContent = muted ? 'Bật tiếng' : 'Tắt tiếng';
      document.querySelector('.card.mixer').classList.toggle('muted', muted);
      TK.log('âm thanh', muted ? 'Tắt tiếng toàn bộ' : 'Bật tiếng lại');
    };
    TK.on('settings', sync);
    TK.on('live', sync);
  }

  TK.audio = { init, connect };
})();
