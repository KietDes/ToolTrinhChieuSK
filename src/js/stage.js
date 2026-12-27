/* Stage — bộ dựng hình dùng chung cho màn show (master) và 2 màn xem trong bảng điều khiển.
   Chỉ dùng setTimeout/setInterval (không dùng requestAnimationFrame) để vẫn chạy đúng khi cửa sổ bị ẩn. */
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, Number(v) || 0));
  const fit = (f) => (f === 'cover' || f === 'fill' ? f : 'contain');
  const settle = (p, ms) => new Promise((res) => {
    let done = false;
    const f = () => { if (!done) { done = true; res(); } };
    setTimeout(f, ms);
    Promise.resolve(p).then(f, f);
  });
  const CONFETTI = ['#FFC928', '#0A84FF', '#FFFFFF', '#67B3FF', '#FFA800'];

  class Stage {
    constructor(root, opt = {}) {
      this.root = root;
      this.master = !!opt.master;
      this.muted = !!opt.muted;
      this.onStatus = opt.onStatus || (() => {});
      this.solo = opt.solo || null;   // hàm: true khi không có màn show nào đang chạy
      this.tight = !!opt.tight;       // bám sát thời gian (dùng cho nơi phát tiếng)
      this.onVideo = opt.onVideo || null;
      this.token = 0;
      this.layer = null;
      this.scene = { kind: 'black' };
      this.pl = null;
      root.classList.add('stage');
      this.ov = document.createElement('div');
      this.ov.className = 'stage-overlay';
      root.appendChild(this.ov);
      if (this.master) setInterval(() => this._report(), 250);
    }

    /* Nơi quyết định nhịp chạy: màn show; hoặc màn xem trong bảng điều khiển khi chưa mở màn show. */
    _lead() { return this.master || !!(this.solo && this.solo()); }

    set(scene, opt = {}) {
      scene = scene || { kind: 'black' };
      const ms = opt.ms == null ? 400 : Math.max(0, opt.ms | 0);
      this.scene = scene;
      clearTimeout(this._plTimer);
      this.pl = null;
      if (scene.kind === 'playlist') {
        const items = (scene.items || []).filter((x) => x && x.src);
        if (!items.length) return this._show({ kind: 'black' }, ms);
        this.pl = { items, i: clamp(scene.index | 0, 0, items.length - 1) };
        return this._show(this._plItem(), ms);
      }
      this._show(scene, ms);
    }

    _plItem() {
      const it = this.pl.items[this.pl.i], s = this.scene;
      if (it.type === 'image') return { kind: 'image', src: it.src, fit: s.fit };
      return { kind: 'video', src: it.src, fit: s.fit, volume: s.volume, muted: s.muted, loop: this.pl.items.length === 1, paused: s.paused };
    }
    _plGo(i, ms = 350) {
      if (!this.pl) return;
      const n = this.pl.items.length;
      this.pl.i = ((i % n) + n) % n;
      clearTimeout(this._plTimer);
      this._show(this._plItem(), ms);
    }

    _show(sc, ms) {
      const token = ++this.token;
      const layer = document.createElement('div');
      layer.className = 'stage-layer';
      layer.style.opacity = '0';
      layer._sc = sc;
      layer._pli = this.pl ? this.pl.i : null;
      let ready = null;
      if (sc.kind === 'image') {
        const img = new Image();
        img.decoding = 'async';
        img.draggable = false;
        img.style.objectFit = fit(sc.fit);
        img.src = sc.src;
        layer.appendChild(img);
        ready = img.decode().catch(() => this._error(sc, 'Không mở được ảnh'));
      } else if (sc.kind === 'video') {
        const v = document.createElement('video');
        v.preload = 'auto';
        v.playsInline = true;
        v.disablePictureInPicture = true;
        v.loop = !!sc.loop;
        v.volume = clamp(sc.volume == null ? 1 : sc.volume);
        v.muted = this.muted || !!sc.muted || v.volume === 0;
        v.style.objectFit = fit(sc.fit);
        ready = new Promise((res) => {
          v.addEventListener('loadeddata', res, { once: true });
          v.addEventListener('error', () => {
            this._error(sc, 'Không phát được video (định dạng/codec không hỗ trợ hoặc thiếu file)');
            res();
            if (this._lead() && this.pl && this.pl.items.length > 1) {
              setTimeout(() => { if (this.token === token && this.pl && this._lead()) this._plGo(this.pl.i + 1); }, 1200);
            }
          }, { once: true });
        });
        if (sc.startAt > 0) {
          v.addEventListener('loadedmetadata', () => {
            if (isFinite(v.duration)) v.currentTime = Math.min(sc.startAt, Math.max(0, v.duration - 0.3));
          }, { once: true });
        }
        v.addEventListener('ended', () => this._ended(layer));
        if (this.onVideo && !this.muted) { try { this.onVideo(v); } catch {} }
        v.src = sc.src;
        layer.appendChild(v);
        layer._video = v;
      } else if (sc.kind === 'random') {
        this._rndBuild(layer, sc);
      }
      this.root.insertBefore(layer, this.ov);
      settle(ready, sc.kind === 'video' ? 4000 : 3000).then(() => this._commit(layer, token, ms));
    }

    _commit(layer, token, ms) {
      if (token !== this.token) { this._dispose(layer); return; }
      const old = this.layer, sc = layer._sc;
      this.layer = layer;
      layer.style.transition = ms > 0 ? `opacity ${ms}ms linear` : 'none';
      void layer.offsetWidth;
      layer.style.opacity = '1';
      const v = layer._video;
      if (v && !sc.paused) {
        const p = v.play();
        if (p && p.catch) p.catch((e) => {
          if (layer !== this.layer || !e || e.name === 'AbortError') return;
          if (e.name === 'NotAllowedError' && !v.muted) {
            // Trình duyệt chặn tiếng khi cửa sổ chưa từng được bấm: vẫn chiếu hình, báo về bảng điều khiển.
            v.muted = true;
            v.play().catch(() => {});
            this.onStatus({ error: 'Trình duyệt đang chặn tiếng video. Hãy bấm một lần vào bảng điều khiển rồi chiếu lại.', src: sc.src });
          } else this._error(sc, 'Không phát được video: ' + e.message);
        });
      }
      if (layer._rnd) this._rndApply(layer);
      if (this._lead() && this.pl && this.pl.items.length > 1 && sc.kind === 'image') {
        this._plTimer = setTimeout(() => { if (this.pl && this._lead()) this._plGo(this.pl.i + 1); }, Math.max(1, Number(this.scene.imageSec) || 8) * 1000);
      }
      if (old) {
        this._fadeAudio(old, ms);
        setTimeout(() => this._dispose(old), ms + 80);
      }
    }

    _fadeAudio(layer, ms) {
      const v = layer._video;
      if (!v || v.muted || ms < 80) return;
      const v0 = v.volume, t0 = Date.now();
      layer._fa = setInterval(() => {
        const k = Math.min(1, (Date.now() - t0) / ms);
        try { v.volume = v0 * (1 - k); } catch {}
        if (k >= 1) clearInterval(layer._fa);
      }, 30);
    }

    _dispose(layer) {
      clearInterval(layer._iv);
      clearInterval(layer._fa);
      const v = layer._video;
      if (v) { try { v.pause(); v.removeAttribute('src'); v.load(); } catch {} }
      layer.remove();
    }

    _ended(layer) {
      if (layer !== this.layer || !this._lead()) return;
      if (this.pl) this._plGo(this.pl.i + 1);
      else this.onStatus({ ended: true, sid: this.scene.sid });
    }

    _error(sc, msg) {
      if (this._lead()) this.onStatus({ error: msg, src: sc.src });
    }

    _report() {
      const v = this.layer && this.layer._video;
      const st = { sid: this.scene.sid, kind: this.scene.kind, pl: this.pl ? this.pl.i : null, ts: Date.now() };
      if (v) { st.t = v.currentTime; st.d = isFinite(v.duration) ? v.duration : 0; st.paused = v.paused; }
      this.onStatus(st);
    }

    /* Màn xem trong bảng điều khiển bám theo màn show thật. */
    sync(st) {
      if (this.master || !st || st.sid !== this.scene.sid) return;
      if (this.pl && st.pl != null && st.pl !== this.pl.i && st.pl < this.pl.items.length) { this._plGo(st.pl, 300); return; }
      const L = this.layer, v = L && L._video;
      if (!v || st.t == null || L._sc.paused) return;
      if (this.pl && L._pli !== st.pl) return;
      // Thời điểm thật của màn show lúc này (bù độ trễ truyền tin).
      const target = st.paused ? st.t : st.t + Math.min(1, Math.max(0, (Date.now() - (st.ts || Date.now())) / 1000));
      const drift = v.currentTime - target;
      if (this.tight) {
        // Nơi phát tiếng: lệch lớn thì nhảy, lệch nhỏ thì chỉnh nhẹ tốc độ để không vấp tiếng.
        if (Math.abs(drift) > 0.3) { try { v.currentTime = target; } catch {} v.playbackRate = 1; }
        else if (Math.abs(drift) > 0.045) v.playbackRate = drift > 0 ? 0.96 : 1.04;
        else if (v.playbackRate !== 1) v.playbackRate = 1;
      } else if (Math.abs(drift) > 0.6) { try { v.currentTime = target; } catch {} }
      if (st.paused && !v.paused) v.pause();
      else if (!st.paused && v.paused && !v.ended) v.play().catch(() => {});
    }

    cmd(c) {
      if (!c) return;
      if (c.t === 'random') return this._rndCmd(c);
      if (c.t === 'next' || c.t === 'prev') {
        if (this._lead() && this.pl) this._plGo(this.pl.i + (c.t === 'next' ? 1 : -1));
        return;
      }
      if (c.t === 'volume') {
        this.scene.volume = clamp(c.v);
        this.scene.muted = this.scene.volume === 0;
      }
      const v = this.layer && this.layer._video;
      if (!v) return;
      switch (c.t) {
        case 'play': v.play().catch(() => {}); break;
        case 'pause': v.pause(); break;
        case 'toggle': if (v.paused) v.play().catch(() => {}); else v.pause(); break;
        case 'seek': if (isFinite(c.time)) v.currentTime = clamp(c.time, 0, v.duration || 0); break;
        case 'restart': v.currentTime = 0; v.play().catch(() => {}); break;
        case 'volume': if (!this.muted) { v.volume = this.scene.volume; v.muted = this.scene.volume === 0; } break;
      }
    }

    setOverlay(o) {
      this.ov.textContent = '';
      if (o && o.countdown) {
        const d = document.createElement('div');
        d.className = 'stage-count';
        d.textContent = o.countdown;
        this.ov.appendChild(d);
      }
    }

    /* ----- Quay số ----- */
    _rndBuild(layer, sc) {
      layer.innerHTML = '<div class="rnd"><div class="rnd-title"></div><div class="rnd-box"><div class="rnd-main"></div><div class="rnd-sub"></div></div><div class="rnd-list"></div><div class="rnd-confetti"></div></div>';
      layer._rnd = { phase: sc.phase || 'idle', pool: sc.pool || [], winners: sc.winners || [], title: sc.title || '' };
    }
    _rndCmd(c) {
      const L = this.layer;
      if (!L || !L._rnd) return;
      for (const k of ['phase', 'pool', 'winners', 'title']) if (c[k] !== undefined) L._rnd[k] = c[k];
      this._rndApply(L);
    }
    _rndApply(L) {
      const r = L._rnd, root = L.firstChild, q = (s) => root.querySelector(s);
      clearInterval(L._iv);
      L._iv = null;
      root.className = 'rnd ' + r.phase;
      q('.rnd-title').textContent = r.title || '';
      const main = q('.rnd-main'), sub = q('.rnd-sub'), list = q('.rnd-list'), box = q('.rnd-box'), conf = q('.rnd-confetti');
      list.textContent = '';
      conf.textContent = '';
      box.hidden = false;
      const setMain = (t) => {
        t = String(t);
        main.textContent = t;
        main.className = 'rnd-main' + (t.length > 24 ? ' s' : t.length > 12 ? ' m' : '');
      };
      if (r.phase === 'spin') {
        sub.textContent = '';
        const pool = r.pool && r.pool.length ? r.pool : ['?'];
        const roll = () => setMain(pool[Math.floor(Math.random() * pool.length)]);
        roll();
        L._iv = setInterval(roll, 70);
      } else if (r.phase === 'result' && r.winners && r.winners.length) {
        if (r.winners.length === 1) {
          setMain(r.winners[0].name);
          sub.textContent = r.winners[0].code || '';
        } else {
          box.hidden = true;
          list.className = 'rnd-list' + (r.winners.length > 6 ? ' many' : '');
          r.winners.forEach((w, i) => {
            const d = document.createElement('div');
            d.className = 'rnd-item';
            const n = document.createElement('b');
            n.textContent = `${i + 1}. ${w.name}`;
            d.appendChild(n);
            if (w.code) { const c = document.createElement('span'); c.textContent = w.code; d.appendChild(c); }
            list.appendChild(d);
          });
        }
        for (let i = 0; i < 70; i++) {
          const p = document.createElement('i');
          p.style.cssText = `left:${Math.random() * 100}%;background:${CONFETTI[i % CONFETTI.length]};animation-delay:${(Math.random() * 1.8).toFixed(2)}s;animation-duration:${(2.4 + Math.random() * 2.2).toFixed(2)}s`;
          conf.appendChild(p);
        }
      } else {
        setMain('? ? ?');
        sub.textContent = '';
      }
    }
  }

  TK.Stage = Stage;
})();
