/* Lõi bảng điều khiển: trạng thái, xem trước / đang chiếu, tiện ích giao diện. */
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  const api = window.api;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  const DEFAULTS = {
    version: 1,
    theme: 'dark',
    settings: {
      transitionMs: 400, slideMs: 150, fadeOutSec: 4, musicVolume: 1, masterVolume: 1, duckOnVideo: true,
      videoEndAction: 'hold', videoVolume: 1, bannerFit: 'contain', videoFit: 'contain', slideFit: 'contain',
      bannerAutoSec: 0, preshowVolume: 0, preshowImageSec: 8, outScreen: 'auto',
    },
    music: [], banners: [], videos: [], preshow: [], decks: [], pins: [],
    random: { mode: 'list', from: 1, to: 300, listText: '', noRepeat: true, spinSec: 4, count: 1, title: 'QUAY SỐ MAY MẮN', winners: [] },
    timer: { seconds: 30, scene: 'none', music: 'fade', showOnOutput: false },
    runtime: { live: null },
    event: { name: '', createdAt: '' },
  };
  function normalize(s) {
    s = s && typeof s === 'object' ? s : {};
    const out = {};
    for (const k in DEFAULTS) {
      const d = DEFAULTS[k], v = s[k];
      if (Array.isArray(d)) out[k] = Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : [];
      else if (d && typeof d === 'object') out[k] = Object.assign({}, d, v && typeof v === 'object' ? v : {});
      else out[k] = v === undefined ? d : v;
    }
    if (!Array.isArray(out.random.winners)) out.random.winners = [];
    out.decks.forEach((d) => { d.pages = d.pages || []; d.thumbs = d.thumbs || []; });
    return out;
  }

  /* ---------- Tiện ích ---------- */
  const h = (tag, props, ...kids) => {
    const e = document.createElement(tag);
    for (const k in props || {}) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'style') e.style.cssText = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'value') e.value = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) {
      if (c == null || c === false) continue;
      e.append(c.nodeType ? c : document.createTextNode(String(c)));
    }
    return e;
  };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const fmt = (sec) => {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(sec / 60), s = sec % 60, hh = Math.floor(m / 60);
    return (hh ? hh + ':' + String(m % 60).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
  };
  const listeners = {};
  const on = (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); };
  const emit = (ev, ...a) => (listeners[ev] || []).forEach((fn) => { try { fn(...a); } catch (e) { console.error(e); TK.log('error', `${ev}: ${e && e.stack || e}`); } });

  function toast(msg, type = '', ms = 4200) {
    const t = h('div', { class: 'toast ' + type }, msg);
    $('#toasts').append(t);
    setTimeout(() => t.remove(), type === 'err' ? 9000 : ms);
  }

  function closeMenu() { $$('.menu').forEach((m) => m.remove()); }
  function menu(ev, items) {
    ev.preventDefault();
    closeMenu();
    const m = h('div', { class: 'menu' });
    for (const it of items) {
      if (!it) continue;
      if (it === '-') { m.append(h('hr')); continue; }
      m.append(h('button', { class: it.danger ? 'danger' : '', onclick: () => { closeMenu(); it.run(); } }, it.label));
    }
    document.body.append(m);
    const r = m.getBoundingClientRect();
    m.style.left = Math.max(4, Math.min(ev.clientX, innerWidth - r.width - 6)) + 'px';
    m.style.top = Math.max(4, Math.min(ev.clientY, innerHeight - r.height - 6)) + 'px';
  }
  document.addEventListener('mousedown', (e) => { if (!e.target.closest('.menu')) closeMenu(); });
  window.addEventListener('blur', closeMenu);

  /* Hộp thoại: trả về giá trị hoặc null khi huỷ. */
  function dialog({ title, text, input, textarea, select, ok = 'Đồng ý', cancel = 'Huỷ', danger }) {
    return new Promise((resolve) => {
      let field = null, sel = null;
      const done = (v) => { back.remove(); resolve(v); };
      const submit = () => done(field || sel ? { value: field ? field.value : '', select: sel ? sel.value : undefined } : true);
      const box = h('div', { class: 'modal' }, h('h3', {}, title), text ? h('p', {}, text) : null);
      if (select) {
        sel = h('select', {}, select.options.map((o) => h('option', { value: o.value }, o.label)));
        sel.value = select.value;
        box.append(sel);
      }
      if (input !== undefined) field = h('input', { type: 'text', value: input });
      if (textarea !== undefined) field = h('textarea', { placeholder: textarea.placeholder || '' });
      if (field) box.append(field);
      box.append(h('div', { class: 'row' },
        cancel ? h('button', { class: 'btn', onclick: () => done(null) }, cancel) : null,
        h('button', { class: 'btn ' + (danger ? 'danger' : 'pri'), onclick: submit }, ok)));
      const back = h('div', { class: 'modal-back', onmousedown: (e) => { if (e.target === back) done(null); } }, box);
      back.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Escape') done(null);
        else if (e.key === 'Enter' && (!field || field.tagName !== 'TEXTAREA' || e.ctrlKey)) { e.preventDefault(); submit(); }
      });
      document.body.append(back);
      const focusEl = field || sel || box.querySelector('.btn.pri, .btn.danger');
      focusEl.focus();
      if (field && field.select && input !== undefined) field.select();
    });
  }
  const confirmBox = (title, text, ok = 'Đồng ý', danger = false) => dialog({ title, text, ok, danger });
  const promptBox = async (title, value = '', text) => { const r = await dialog({ title, text, input: value }); return r ? r.value.trim() : null; };

  /* ---------- Lưu & nhật ký ---------- */
  let saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => api.saveState(TK.state).catch((e) => toast('Không lưu được cấu hình: ' + e.message, 'err')), 350);
  }
  TK.logs = [];
  function log(action, detail) {
    const entry = { ts: new Date().toISOString(), action, detail: detail == null ? '' : String(detail), tab: TK.tab, live: TK.live ? TK.describe(TK.live) : '' };
    TK.logs.push(entry);
    if (TK.logs.length > 600) TK.logs.shift();
    try { api.log(entry); } catch {}
    emit('log', entry);
  }
  window.addEventListener('error', (e) => log('error', `${e.message} @ ${(e.filename || '').split('/').pop()}:${e.lineno}`));
  window.addEventListener('unhandledrejection', (e) => log('error', 'promise: ' + (e.reason && e.reason.message || e.reason)));

  /* ---------- Nguồn hình ---------- */
  const url = (rel) => TK.baseUrl + String(rel).split('/').map(encodeURIComponent).join('/');
  const find = (list, id) => TK.state[list].find((x) => x.id === id);
  const key = (d) => (d ? d.type + ':' + (d.type === 'slide' ? d.deckId + ':' + d.page : d.id || '') : '');

  function describe(d) {
    if (!d) return 'Chưa chọn nguồn';
    switch (d.type) {
      case 'black': return 'Màn đen';
      case 'banner': { const x = find('banners', d.id); return 'Banner: ' + (x ? x.name : '(đã xoá)'); }
      case 'video': { const x = find('videos', d.id); return 'Video: ' + (x ? x.name : '(đã xoá)'); }
      case 'slide': { const x = find('decks', d.deckId); return x ? `Slide: ${x.name} (${d.page + 1}/${x.pages.length})` : 'Slide (đã xoá)'; }
      case 'preshow': return `Video chờ (${TK.state.preshow.length} mục, lặp)`;
      case 'random': return 'Quay số';
    }
    return d.type;
  }

  function toScene(d, opt = {}) {
    const S = TK.state.settings;
    if (!d) return null;
    switch (d.type) {
      case 'black': return { kind: 'black' };
      case 'banner': { const x = find('banners', d.id); return x ? { kind: 'image', src: url(x.path), fit: S.bannerFit } : null; }
      case 'slide': {
        const x = find('decks', d.deckId);
        return x && x.pages[d.page] ? { kind: 'image', src: url(x.dir + '/' + x.pages[d.page]), fit: S.slideFit } : null;
      }
      case 'video': {
        const x = find('videos', d.id);
        return x ? { kind: 'video', src: url(x.path), loop: !!x.loop, volume: S.videoVolume, fit: S.videoFit, paused: !!opt.preview } : null;
      }
      case 'preshow': {
        const items = TK.state.preshow.map((x) => ({ src: url(x.path), type: x.kind === 'image' ? 'image' : 'video' }));
        if (!items.length) return null;
        return { kind: 'playlist', items, index: 0, volume: S.preshowVolume, muted: !!opt.preview || S.preshowVolume === 0, imageSec: S.preshowImageSec, fit: S.videoFit, paused: !!opt.preview };
      }
      case 'random': return TK.random.scene();
    }
    return null;
  }

  let sid = 0;
  TK.preview = null;
  TK.live = { type: 'black' };
  TK.prevLive = { type: 'black' };
  TK.liveScene = null;
  TK.status = null;

  function setPreview(d) {
    const sc = toScene(d, { preview: true });
    if (!sc) { toast('Nguồn này không còn tồn tại hoặc đang trống.', 'warn'); return false; }
    TK.preview = d;
    TK.pv.set(sc, { ms: 0 });
    refreshLabels();
    emit('mark');
    return true;
  }

  function take(d, opt = {}) {
    d = d || TK.preview;
    if (!d) { toast('Chưa chọn nguồn nào ở màn xem trước.', 'warn'); return false; }
    const scene = toScene(d);
    if (!scene) { toast('Nguồn này không còn tồn tại hoặc đang trống.', 'err'); return false; }
    const S = TK.state.settings;
    const ms = opt.ms != null ? opt.ms : d.type === 'slide' && TK.live.type === 'slide' ? S.slideMs : S.transitionMs;
    scene.sid = ++sid;
    if (d.type === 'video' && TK.live.type !== 'video') TK.prevLive = TK.live;
    TK.live = d;
    TK.liveScene = scene;
    TK.status = null;
    api.bus.send('set', { scene, opt: { ms } });
    TK.pg.set(scene, { ms });
    TK.state.runtime.live = d;
    save();
    const loud = d.type === 'video' || (d.type === 'preshow' && S.preshowVolume > 0);
    if (loud && S.duckOnVideo && TK.music.isPlaying()) TK.music.fadeOut();
    refreshLabels();
    emit('mark');
    emit('live');
    if (!opt.quiet) log('chiếu', describe(d));
    return true;
  }
  const black = () => take({ type: 'black' });

  /* Chiếu lại cảnh hiện tại khi nội dung của nó thay đổi (ví dụ đổi cách đặt hình). */
  function retake() {
    if (TK.live && TK.live.type !== 'black' && TK.live.type !== 'video') take(TK.live, { ms: 0, quiet: true });
    if (TK.preview) setPreview(TK.preview);
  }

  function refreshLabels() {
    $('#pvLabel').textContent = describe(TK.preview);
    $('#pgLabel').textContent = describe(TK.live);
    const media = TK.live.type === 'video' || TK.live.type === 'preshow';
    $('#transport').hidden = !media;
    $('#tpPrev').hidden = $('#tpNext').hidden = TK.live.type !== 'preshow';
    $('#tpRestart').hidden = TK.live.type !== 'video';
    const S = TK.state.settings;
    $('#tpVol').value = Math.round((TK.live.type === 'preshow' ? S.preshowVolume : S.videoVolume) * 100);
  }

  function markCards() {
    const pk = key(TK.preview), lk = key(TK.live);
    $$('[data-key]').forEach((el) => {
      el.classList.toggle('is-pv', el.dataset.key === pk);
      el.classList.toggle('is-live', el.dataset.key === lk);
    });
  }
  on('mark', markCards);

  /* ---------- Cảnh nhanh (như danh sách Scenes của OBS) ---------- */
  function renderPins() {
    const bar = $('#pinBar'), pins = TK.state.pins;
    bar.textContent = '';
    pins.forEach((p, i) => {
      const ok = !!toScene(p.desc, { preview: true });
      bar.append(h('button', {
        class: 'scene-btn' + (ok ? '' : ' gone'), 'data-key': key(p.desc),
        title: describe(p.desc) + '\nBấm: xem trước · Bấm đúp: chiếu ngay · Chuột phải: tuỳ chọn',
        onclick: () => setPreview(p.desc), ondblclick: () => take(p.desc),
        oncontextmenu: (e) => menu(e, [
          { label: 'Chiếu ngay', run: () => take(p.desc) },
          { label: 'Đổi tên nút', run: async () => { const n = await promptBox('Tên nút cảnh nhanh', p.label || describe(p.desc)); if (n) { p.label = n; save(); renderPins(); } } },
          '-',
          i > 0 && { label: 'Chuyển sang trái', run: () => { pins.splice(i - 1, 0, pins.splice(i, 1)[0]); save(); renderPins(); } },
          i < pins.length - 1 && { label: 'Chuyển sang phải', run: () => { pins.splice(i + 1, 0, pins.splice(i, 1)[0]); save(); renderPins(); } },
          '-',
          { label: 'Bỏ ghim', danger: true, run: () => { pins.splice(i, 1); save(); renderPins(); } },
        ]),
      }, p.label || describe(p.desc)));
    });
    bar.append(h('button', { class: 'scene-add', title: 'Ghim cảnh đang ở màn xem trước thành một nút bấm nhanh', onclick: () => pin(TK.preview) }, '+ Ghim cảnh đang xem trước'));
    if (!pins.length) bar.append(h('span', { class: 'hint' }, 'Ghim banner, video, slide hay dùng vào đây để chuyển cảnh bằng một cú bấm.'));
    markCards();
  }
  function pin(d) {
    if (!d || !toScene(d, { preview: true })) { toast('Hãy chọn một nguồn lên màn xem trước rồi bấm ghim.', 'warn'); return; }
    if (TK.state.pins.some((p) => key(p.desc) === key(d))) { toast('Cảnh này đã được ghim rồi.', 'warn'); return; }
    TK.state.pins.push({ desc: Object.assign({}, d), label: '' });
    save();
    renderPins();
    log('cảnh nhanh', 'Ghim: ' + describe(d));
  }
  on('lists', renderPins);

  /* ---------- Trạng thái từ màn show ---------- */
  let seeking = false;
  function onStatus(st) {
    outSeen(st);
    if (st.error) { toast(st.error, 'err'); log('error', st.error + ' — ' + decodeURIComponent(String(st.src || '').split('/').pop())); return; }
    if (st.sid !== sid) return;
    if (st.ended) { onVideoEnded(); return; }
    TK.status = st;
    TK.pg.sync(st);
    if (st.t != null) {
      if (!seeking) $('#tpSeek').value = st.d ? Math.round((st.t / st.d) * 1000) : 0;
      $('#tpTime').textContent = `${fmt(st.t)} / ${fmt(st.d)}`;
      $('#tpPlay').textContent = st.paused ? 'Phát' : 'Tạm dừng';
    }
  }
  function onVideoEnded() {
    if (TK.live.type !== 'video') return;
    const act = TK.state.settings.videoEndAction;
    log('video', 'Hết video: ' + describe(TK.live));
    if (act === 'black') black();
    else if (act === 'back') take(TK.prevLive && toScene(TK.prevLive) ? TK.prevLive : { type: 'black' });
    else if (act === 'next') {
      const i = TK.state.videos.findIndex((v) => v.id === TK.live.id);
      const nx = TK.state.videos[i + 1];
      if (nx) take({ type: 'video', id: nx.id });
    }
  }
  function resendLive() {
    if (!TK.liveScene) return;
    const sc = Object.assign({}, TK.liveScene);
    const pv = TK.pg.layer && TK.pg.layer._video;
    if (sc.kind === 'video' && pv && pv.currentTime > 0.5) sc.startAt = pv.currentTime; // nối tiếp đúng chỗ đang phát
    else if (TK.status) {
      if (sc.kind === 'video' && TK.status.t) sc.startAt = TK.status.t;
      if (sc.kind === 'playlist' && TK.status.pl != null) sc.index = TK.status.pl;
    }
    if (sc.kind === 'random') Object.assign(sc, TK.random.scene(), { sid: sc.sid });
    api.bus.send('set', { scene: sc, opt: { ms: 0 } });
    log('output', 'Màn show nạp lại — đã gửi lại cảnh đang chiếu');
  }
  function initBus() {
    api.bus.on((ch, m) => {
      if (ch === 'status') onStatus(m || {});
      else if (ch === 'ready') resendLive();
      else if (ch === 'hello-back' && m && m.sid && !TK.liveScene) {
        // Bảng điều khiển vừa nạp lại trong khi màn show vẫn đang chiếu: nối lại, không làm gián đoạn.
        const d = TK.state.runtime.live, sc = d && toScene(d);
        if (sc && sc.kind === m.kind) {
          sid = m.sid;
          sc.sid = sid;
          TK.live = d;
          TK.liveScene = sc;
          TK.pg.set(sc, { ms: 0 });
          refreshLabels();
          emit('live');
          emit('mark');
        }
      }
    });
    api.bus.send('hello', {});
  }
  /* Lệnh điều khiển video. Màn "Đang chiếu" trong bảng điều khiển là nơi phát tiếng nên luôn nhận lệnh âm lượng;
     khi chưa mở màn show, nó nhận luôn mọi lệnh để vẫn chạy thử được. */
  function cmd(c) {
    api.bus.send('cmd', c);
    if (c.t === 'volume' || (!outInfo.alive && c.t !== 'random')) TK.pg.cmd(c);
  }
  function setVideoVolume(v) {
    v = Math.min(1, Math.max(0, Number(v) || 0));
    const S = TK.state.settings;
    if (TK.live.type === 'preshow') S.preshowVolume = v; else S.videoVolume = v;
    if (TK.liveScene) { TK.liveScene.volume = v; TK.liveScene.muted = v === 0; }
    cmd({ t: 'volume', v });
    save();
    emit('settings', 'videoVolume');
    refreshLabels();
  }
  /* Chưa mở màn show: lấy thời gian video từ màn "Đang chiếu" để thanh điều khiển vẫn hoạt động. */
  function soloTick() {
    if (outInfo.alive) return;
    const L = TK.pg.layer, v = L && L._video;
    if (!v) return;
    TK.status = { sid, t: v.currentTime, d: isFinite(v.duration) ? v.duration : 0, paused: v.paused, pl: TK.pg.pl ? TK.pg.pl.i : null };
    if (!seeking) $('#tpSeek').value = TK.status.d ? Math.round((TK.status.t / TK.status.d) * 1000) : 0;
    $('#tpTime').textContent = `${fmt(TK.status.t)} / ${fmt(TK.status.d)}`;
    $('#tpPlay').textContent = v.paused ? 'Phát' : 'Tạm dừng';
  }
  function pgStatus(st) {
    if (st.error) { toast(st.error, 'err'); log('error', st.error); } else if (st.ended) onVideoEnded();
  }

  function initTransport() {
    $('#tpPlay').onclick = () => cmd({ t: 'toggle' });
    $('#tpRestart').onclick = () => cmd({ t: 'restart' });
    $('#tpPrev').onclick = () => cmd({ t: 'prev' });
    $('#tpNext').onclick = () => cmd({ t: 'next' });
    const seek = $('#tpSeek');
    seek.addEventListener('pointerdown', () => { seeking = true; });
    seek.addEventListener('change', () => {
      seeking = false;
      if (TK.status && TK.status.d) cmd({ t: 'seek', time: (seek.value / 1000) * TK.status.d });
    });
    $('#tpVol').addEventListener('input', (e) => setVideoVolume(e.target.value / 100));
    setInterval(soloTick, 250);
  }

  /* ---------- Màn show ---------- */
  let outLast = 0, outInfo = { alive: false }, outWarned = false, actWarned = false;
  function outSeen(st) {
    outLast = Date.now();
    const info = { alive: true, fs: !!st.fs, act: true, w: st.w, h: st.h, pw: st.pw || st.w, ph: st.ph || st.h };
    if (info.alive !== outInfo.alive || info.fs !== outInfo.fs || info.act !== outInfo.act || info.w !== outInfo.w || info.h !== outInfo.h || info.pw !== outInfo.pw) { outInfo = info; renderOutState(); }
  }
  function renderOutState() {
    const b = $('#btnOutput'), o = $('#outState'), on = outInfo.alive;
    b.textContent = on ? 'Đóng màn Show' : 'Mở màn Show';
    b.classList.toggle('live-on', on);
    b.classList.toggle('pri', !on);
    o.textContent = !on ? 'Màn show: tắt' : outInfo.fs ? `Màn show: kín màn ${outInfo.pw}×${outInfo.ph}` : 'Màn show: CHƯA KÍN MÀN';
    o.classList.toggle('on', on && outInfo.fs);
    o.classList.toggle('warn', on && !outInfo.fs);
    o.title = on && !outInfo.fs ? 'Màn show đang là cửa sổ thường nên hình bị thu nhỏ. Bấm đúp vào màn show hoặc nhấn F11 ở đó.' : '';
    if (on && outInfo.w > 0 && outInfo.h > 0) document.documentElement.style.setProperty('--ar', `${outInfo.w} / ${outInfo.h}`);
  }
  function initOutput() {
    renderOutState();
    setInterval(() => {
      if (outInfo.alive && Date.now() - outLast > 2500) { outInfo = { alive: false }; renderOutState(); log('output', 'Màn show đã đóng hoặc mất tín hiệu'); }
    }, 700);
    $('#btnOutput').onclick = async () => {
      if (outInfo.alive) {
        api.bus.send('close', {});
        log('output', 'Đóng màn show');
        setTimeout(() => { if (outInfo.alive) toast('Màn show chưa tự đóng được. Hãy bấm vào cửa sổ đó rồi nhấn Alt+F4.', 'warn'); }, 3200);
        return;
      }
      try {
        await loadScreens();
        const b = $('#btnOutput');
        b.disabled = true;
        let r;
        try { r = await api.outputOpen($('#outScreen').value || 'auto'); } finally { b.disabled = false; }
        log('output', r.external ? `Mở màn show kín màn hình ${r.screen} (${r.w}×${r.h})` : 'Mở màn show dạng cửa sổ');
        if (!r.external) toast('Màn show đã mở dạng cửa sổ. Kéo sang màn cần chiếu rồi bấm đúp để kín màn hình.', 'ok', 8000);
        else if (!r.full) toast('Màn show đã mở nhưng chưa tự phủ kín được. Hãy bấm đúp vào màn show (hoặc nhấn F11 ở đó).', 'warn', 10000);
      } catch (e) { toast(e.message, 'err'); }
    };
    const sel = $('#outScreen');
    sel.addEventListener('change', () => {
      TK.state.settings.outScreen = sel.value;
      save();
      if (outInfo.alive) toast('Đóng màn Show rồi mở lại để chuyển sang màn hình vừa chọn.', 'warn');
    });
    window.addEventListener('focus', () => { if (document.activeElement !== sel) loadScreens(); });
    loadScreens();
  }
  /* Danh sách màn hình để chọn nơi chiếu (nạp lại mỗi khi quay về cửa sổ, phòng khi vừa cắm màn LED). */
  let screenSig = '';
  async function loadScreens() {
    let list = [];
    try { list = await api.screens(); } catch {}
    const sel = $('#outScreen'), want = TK.state.settings.outScreen || 'auto';
    const sig = JSON.stringify(list) + want;
    if (sig === screenSig) return;
    screenSig = sig;
    const ext = list.find((x) => !x.primary);
    sel.textContent = '';
    sel.append(h('option', { value: 'auto' }, ext ? `Tự chọn: màn hình ${ext.id} (${ext.pw}×${ext.ph})` : 'Tự chọn (chưa cắm màn hình phụ)'));
    list.forEach((x) => sel.append(h('option', { value: x.id }, `Màn hình ${x.id} — ${x.pw}×${x.ph}${x.primary ? ' (màn chính)' : ''}`)));
    sel.append(h('option', { value: 'window' }, 'Cửa sổ thường'));
    sel.value = want;
    if (sel.value !== want) sel.value = 'auto'; // màn hình đã chọn không còn cắm
  }

  /* ---------- Cài đặt gắn theo data-set ---------- */
  function bindSettings() {
    const S = TK.state.settings;
    $$('[data-set]').forEach((el) => {
      const k = el.dataset.set;
      const read = () => { if (el.type === 'checkbox') el.checked = !!S[k]; else el.value = S[k]; };
      read();
      el.addEventListener('change', () => {
        if (el.type === 'checkbox') S[k] = el.checked;
        else if (el.type === 'number') {
          let v = Number(el.value);
          if (!isFinite(v)) v = DEFAULTS.settings[k];
          if (el.min !== '') v = Math.max(Number(el.min), v);
          if (el.max !== '') v = Math.min(Number(el.max), v);
          S[k] = v;
          el.value = v;
        } else S[k] = el.value;
        save();
        log('cài đặt', `${k} = ${S[k]}`);
        emit('settings', k);
        if (/Fit$/.test(k)) retake();
      });
    });
  }

  function applyTheme() {
    document.documentElement.dataset.theme = TK.state.theme === 'light' ? 'light' : 'dark';
    $('#btnTheme').textContent = TK.state.theme === 'light' ? 'Tối' : 'Sáng';
  }

  function initTabs() {
    TK.tab = 'slides';
    $('#tabs').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-tab]');
      if (!b) return;
      TK.tab = b.dataset.tab;
      $$('#tabs button').forEach((x) => x.classList.toggle('on', x === b));
      $$('.panel').forEach((p) => p.classList.toggle('on', p.dataset.panel === TK.tab));
      emit('tab', TK.tab);
    });
  }

  function initKeys() {
    document.addEventListener('keydown', (e) => {
      const t = e.target;
      if ($('.modal-back') || e.ctrlKey || e.altKey || e.metaKey) return;
      if (t.matches && t.matches('input:not([type=range]):not([type=checkbox]):not([type=radio]), textarea, select')) return;
      let hit = true;
      switch (e.key) {
        case 'ArrowRight': case 'PageDown': case ' ': TK.slides.step(1); break;
        case 'ArrowLeft': case 'PageUp': TK.slides.step(-1); break;
        case 'Enter': take(); break;
        case 'b': case 'B': black(); break;
        case 'f': case 'F': TK.music.fadeOut(); break;
        case 'Escape': TK.timer.cancel(); break;
        default: hit = false;
      }
      if (hit) e.preventDefault();
    });
    // Nút vừa bấm không giữ tiêu điểm, để phím Space/Enter không kích lại nút đó.
    document.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !b.closest('.modal')) b.blur(); });
    document.addEventListener('change', (e) => { if (e.target.matches('input[type=range]')) e.target.blur(); });
  }

  /* ---------- Kéo thả file ---------- */
  function initDrop() {
    const hint = $('#dropHint');
    let depth = 0;
    const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
    window.addEventListener('dragenter', (e) => { if (hasFiles(e)) { depth++; hint.hidden = false; } });
    window.addEventListener('dragleave', () => { depth = Math.max(0, depth - 1); if (!depth) hint.hidden = true; });
    window.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
    window.addEventListener('drop', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      hint.hidden = true;
      const paths = [...e.dataTransfer.files].filter((f) => f.size > 0);
      if (!paths.length) return;
      if (e.target.closest && e.target.closest('.music')) return TK.music.add(paths);
      if (TK.tab === 'slides') TK.slides.importPaths(paths);
      else if (TK.tab === 'banners' || TK.tab === 'videos' || TK.tab === 'preshow') TK.media.add(TK.tab, paths);
      else if (paths.every((f) => /\.(mp3|wav|m4a|aac|ogg|flac|opus)$/i.test(f.name))) TK.music.add(paths);
      else toast('Hãy mở đúng tab (Slide, Banner, Video, Video chờ) rồi thả file vào.', 'warn');
    });
  }

  /* ---------- Kiểm tra file thiếu ---------- */
  TK.missing = new Set();
  async function checkMissing() {
    const s = TK.state, rels = [];
    for (const k of ['music', 'banners', 'videos', 'preshow']) s[k].forEach((x) => rels.push(x.path));
    s.decks.forEach((d) => { if (d.pages[0]) rels.push(d.dir + '/' + d.pages[0]); });
    try {
      const ok = await api.check(rels);
      TK.missing = new Set(rels.filter((_, i) => !ok[i]));
      if (TK.missing.size) { toast(`Có ${TK.missing.size} file không còn tại chỗ cũ. Các mục đó được đánh dấu "Thiếu file".`, 'warn', 8000); log('cảnh báo', 'Thiếu file: ' + [...TK.missing].join('; ')); }
      emit('missing');
    } catch {}
  }

  /* ---------- Nhập file vào thư viện ---------- */
  const ACCEPT = {
    music: '.mp3,.wav,.m4a,.aac,.ogg,.flac,.opus', banners: '.png,.jpg,.jpeg,.webp,.gif,.bmp', videos: '.mp4,.m4v,.webm,.mov,.mkv',
    preshow: '.mp4,.m4v,.webm,.mov,.mkv,.png,.jpg,.jpeg,.webp,.gif,.bmp', slides: '.pptx,.ppt,.ppsx,.pps,.pptm,.pdf,.png,.jpg,.jpeg,.webp',
  };
  function progress(text) { const p = $('#progress'); p.hidden = !text; p.textContent = text || ''; }
  async function importMedia(cat, files) {
    if (!files) files = await api.pick(ACCEPT[cat]);
    const out = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i], head = `Đang chép ${i + 1}/${files.length}: ${f.name}`;
      progress(head);
      try { out.push(await api.upload(cat, f, { onProgress: (k) => progress(`${head} — ${Math.round(k * 100)}%`) })); }
      catch (e) { out.push({ error: e.message, name: f.name }); }
    }
    progress(null);
    return out;
  }
  /* Nhịp đếm chạy trong Worker: không bị trình duyệt làm chậm khi cửa sổ bị thu nhỏ. */
  const tickFns = new Set();
  try {
    const wk = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),200)'], { type: 'text/javascript' })));
    wk.onmessage = () => tickFns.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
  } catch { setInterval(() => tickFns.forEach((fn) => fn()), 200); }
  const onTick = (fn) => { tickFns.add(fn); return () => tickFns.delete(fn); };

  Object.assign(TK, {
    ACCEPT, progress, importMedia, onTick, pin, renderPins, setVideoVolume, pgStatus, outAlive: () => outInfo.alive,
    $, $$, h, uid, fmt, on, emit, toast, menu, dialog, confirmBox, promptBox, save, log, url, find, key, describe, toScene,
    setPreview, take, black, retake, cmd, normalize, applyTheme, checkMissing, refreshLabels,
    core: { initBus, initTransport, initOutput, bindSettings, initTabs, initKeys, initDrop },
  });
})();
