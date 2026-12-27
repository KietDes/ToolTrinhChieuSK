/* Nhạc sự kiện: mỗi ô một bài, bấm là phát; nhỏ dần rồi tắt; nối bài mượt. */
(function () {
  'use strict';
  const TK = window.TK;
  const { $, h } = TK;
  let cur = null; // { audio, track, gain, iv, fading }
  let seeking = false;

  const master = () => Math.min(1, Math.max(0, Number(TK.state.settings.musicVolume)));
  function applyVol(p) {
    const tv = p.track.volume == null ? 1 : p.track.volume;
    p.audio.volume = Math.min(1, Math.max(0, master() * tv * p.gain * p.gain)); // đường cong bình phương: nghe giảm đều tai
  }
  function ramp(p, to, sec, done) {
    clearInterval(p.iv);
    const from = p.gain, t0 = performance.now(), dur = Math.max(0.05, sec) * 1000;
    p.iv = setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / dur);
      p.gain = from + (to - from) * k;
      applyVol(p);
      if (k >= 1) { clearInterval(p.iv); p.iv = null; if (done) done(); }
    }, 30);
  }
  function kill(p, sec = 0.5) {
    if (!p) return;
    p.dead = true;
    ramp(p, 0, sec, () => { try { p.audio.pause(); p.audio.removeAttribute('src'); p.audio.load(); } catch {} });
  }

  function play(track) {
    if (!track) return;
    if (TK.missing.has(track.path)) { TK.toast('Không tìm thấy file nhạc: ' + track.name, 'err'); return; }
    kill(cur);
    const audio = new Audio();
    const p = { audio, track, gain: 1, iv: null, fading: false };
    audio.preload = 'auto';
    audio.loop = !!track.loop;
    audio.src = TK.url(track.path);
    applyVol(p);
    audio.addEventListener('ended', () => { if (cur === p) { TK.log('nhạc', 'Hết bài: ' + track.name); renderNow(); } });
    audio.addEventListener('error', () => {
      if (p.dead) return;
      TK.toast('Không phát được: ' + track.name, 'err');
      TK.log('error', 'Lỗi phát nhạc: ' + track.name);
      if (cur === p) { cur = null; renderNow(); }
    });
    cur = p;
    audio.play().catch((e) => { if (!p.dead && e.name !== 'AbortError') TK.toast('Không phát được: ' + track.name, 'err'); });
    TK.log('nhạc', 'Phát: ' + track.name);
    renderNow();
  }

  const isPlaying = () => !!(cur && !cur.audio.paused && !cur.audio.ended);

  /* Nhỏ dần rồi tạm dừng (giữ vị trí). Bấm lần nữa khi đang nhỏ dần = to trở lại. */
  function fadeOut(sec) {
    if (!cur || !isPlaying()) return;
    const p = cur;
    if (p.fading) {
      p.fading = false;
      ramp(p, 1, 0.6);
      TK.log('nhạc', 'Huỷ nhỏ dần');
      renderNow();
      return;
    }
    p.fading = true;
    const s = sec || Number(TK.state.settings.fadeOutSec) || 4;
    ramp(p, 0, s, () => { p.fading = false; p.audio.pause(); renderNow(); });
    TK.log('nhạc', `Nhỏ dần ${s}s: ${p.track.name}`);
    renderNow();
  }
  function toggle() {
    if (!cur) return;
    const p = cur;
    if (isPlaying()) { p.fading = false; clearInterval(p.iv); p.audio.pause(); TK.log('nhạc', 'Tạm dừng'); }
    else {
      if (p.audio.ended) p.audio.currentTime = 0;
      p.fading = false;
      p.gain = 0;
      applyVol(p);
      p.audio.play().catch(() => {});
      ramp(p, 1, 0.8);
      TK.log('nhạc', 'Phát tiếp: ' + p.track.name);
    }
    renderNow();
  }
  function stop() {
    if (!cur) return;
    TK.log('nhạc', 'Dừng hẳn: ' + cur.track.name);
    kill(cur, 0.15);
    cur = null;
    renderNow();
  }

  /* ---------- Giao diện ---------- */
  function renderPads() {
    const box = $('#pads');
    box.textContent = '';
    const list = TK.state.music;
    if (!list.length) { box.append(h('div', { class: 'empty', style: 'grid-column:1/-1;padding:18px 8px' }, 'Chưa có nhạc. Bấm "Thêm nhạc" hoặc kéo thả file vào đây.')); return; }
    list.forEach((t, i) => {
      const pad = h('button', {
        class: 'pad' + (TK.missing.has(t.path) ? ' missing' : ''), 'data-id': t.id, title: t.name + '\n(chuột phải để chỉnh)',
        onclick: () => play(t),
        oncontextmenu: (e) => TK.menu(e, [
          { label: t.loop ? 'Tắt lặp lại' : 'Bật lặp lại', run: () => { t.loop = !t.loop; if (cur && cur.track === t) cur.audio.loop = t.loop; TK.save(); renderPads(); } },
          { label: 'Đổi tên', run: async () => { const n = await TK.promptBox('Đổi tên bài nhạc', t.name); if (n) { t.name = n; TK.save(); renderPads(); renderNow(); TK.emit('music-list'); } } },
          { label: `Âm lượng riêng (${Math.round((t.volume == null ? 1 : t.volume) * 100)}%)`, run: async () => {
            const n = await TK.promptBox('Âm lượng riêng của bài (0–100)', String(Math.round((t.volume == null ? 1 : t.volume) * 100)));
            if (n !== null && isFinite(Number(n))) { t.volume = Math.min(1, Math.max(0, Number(n) / 100)); if (cur && cur.track === t) applyVol(cur); TK.save(); renderPads(); }
          } },
          '-',
          i > 0 && { label: 'Chuyển lên trước', run: () => { list.splice(i - 1, 0, list.splice(i, 1)[0]); TK.save(); renderPads(); } },
          i < list.length - 1 && { label: 'Chuyển ra sau', run: () => { list.splice(i + 1, 0, list.splice(i, 1)[0]); TK.save(); renderPads(); } },
          '-',
          { label: 'Xoá khỏi tool', danger: true, run: () => remove(t) },
        ]),
      }, h('span', { class: 'bar' }), h('span', { class: 'pname' }, t.name), t.loop ? h('span', { class: 'loop-tag' }, 'LẶP') : null);
      box.append(pad);
    });
    renderNow();
  }
  async function remove(t) {
    if (!(await TK.confirmBox('Xoá bài nhạc?', t.name, 'Xoá', true))) return;
    if (cur && cur.track === t) stop();
    TK.state.music = TK.state.music.filter((x) => x !== t);
    await window.api.remove(t.path); // chỉ xoá file nằm trong thư viện của tool
    TK.save();
    TK.log('nhạc', 'Xoá: ' + t.name);
    renderPads();
    TK.emit('music-list');
  }
  function renderNow() {
    const playing = isPlaying();
    $('#nowName').textContent = cur ? cur.track.name : 'Chưa phát bài nào';
    $('#musicToggle').textContent = playing ? 'Tạm dừng' : 'Phát tiếp';
    $('#musicToggle').disabled = !cur;
    $('#musicStop').disabled = !cur;
    const f = $('#musicFade');
    f.disabled = !playing;
    f.classList.toggle('fading', !!(cur && cur.fading));
    f.textContent = cur && cur.fading ? 'ĐANG NHỎ DẦN… (bấm để huỷ)' : 'NHỎ DẦN RỒI TẮT';
    TK.$$('#pads .pad').forEach((el) => {
      const mine = cur && el.dataset.id === cur.track.id;
      el.classList.toggle('playing', !!mine && playing);
      el.classList.toggle('paused', !!mine && !playing);
      if (!mine) el.querySelector('.bar').style.width = '0';
    });
  }
  function tick() {
    if (!cur) { $('#musicSeek').value = 0; $('#musicTime').textContent = '0:00'; $('#musicLeft').textContent = '-0:00'; return; }
    const a = cur.audio, d = isFinite(a.duration) ? a.duration : 0, t = a.currentTime || 0;
    if (!seeking) $('#musicSeek').value = d ? Math.round((t / d) * 1000) : 0;
    $('#musicTime').textContent = TK.fmt(t);
    $('#musicLeft').textContent = '-' + TK.fmt(d - t);
    const pad = document.querySelector(`#pads .pad[data-id="${cur.track.id}"] .bar`);
    if (pad) pad.style.width = (d ? (t / d) * 100 : 0) + '%';
  }

  async function add(paths) {
    const res = await TK.importMedia('music', paths);
    let n = 0;
    for (const r of res) {
      if (r.error) { TK.toast(`${r.name}: ${r.error}`, 'err'); continue; }
      TK.state.music.push({ id: TK.uid(), name: r.name, path: r.path, loop: false, volume: 1 });
      n++;
    }
    if (n) { TK.save(); TK.log('nhạc', `Thêm ${n} bài`); renderPads(); TK.emit('music-list'); }
  }

  function init() {
    $('#musicAdd').onclick = () => add();
    $('#musicToggle').onclick = toggle;
    $('#musicStop').onclick = stop;
    $('#musicFade').onclick = () => fadeOut();
    const vol = $('#musicVol');
    vol.value = Math.round(master() * 100);
    vol.addEventListener('input', () => { TK.state.settings.musicVolume = vol.value / 100; if (cur) applyVol(cur); TK.save(); });
    const seek = $('#musicSeek');
    seek.addEventListener('pointerdown', () => { seeking = true; });
    seek.addEventListener('change', () => {
      seeking = false;
      if (cur && isFinite(cur.audio.duration)) cur.audio.currentTime = (seek.value / 1000) * cur.audio.duration;
    });
    setInterval(tick, 200);
    TK.on('missing', renderPads);
    renderPads();
  }

  TK.music = { init, play, fadeOut, toggle, stop, add, isPlaying, current: () => (cur ? cur.track : null) };
})();
