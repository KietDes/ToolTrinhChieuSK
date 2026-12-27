/* Khởi động bảng điều khiển. */
(async function () {
  'use strict';
  const TK = window.TK, api = window.api, { $ } = TK;
  try {
    // Chỉ cho một bảng điều khiển hoạt động: hai cửa sổ cùng điều khiển sẽ ghi đè cấu hình của nhau.
    if (navigator.locks) {
      const mine = await new Promise((res) => navigator.locks.request('tkup-control', { ifAvailable: true }, (lock) => { res(!!lock); return lock ? new Promise(() => {}) : undefined; }));
      if (!mine) {
        document.body.insertAdjacentHTML('beforeend', '<div class="modal-back"><div class="modal"><h3>TKUP Show đang mở ở cửa sổ khác</h3><p>Hãy dùng cửa sổ bảng điều khiển đang mở sẵn và đóng cửa sổ này.</p></div></div>');
        return;
      }
    }
    const init = await api.init();
    TK.info = init;
    TK.baseUrl = init.baseUrl;
    TK.state = TK.normalize(init.state);
    TK.applyTheme();

    TK.pv = new TK.Stage($('#pvStage'), { muted: true });
    // Màn "Đang chiếu" là nơi phát tiếng video; màn show chỉ có hình nên không bao giờ bị trình duyệt chặn tiếng.
    TK.audio.init();
    TK.pg = new TK.Stage($('#pgStage'), { muted: false, tight: true, solo: () => !TK.outAlive(), onVideo: (v) => TK.audio.connect(v, 'video'), onStatus: TK.pgStatus });

    TK.core.initTabs();
    TK.core.bindSettings();
    TK.core.initTransport();
    TK.core.initOutput();
    TK.music.init();
    TK.media.init();
    TK.random.init();
    TK.timer.init();
    TK.logView.init();
    TK.event.init();
    TK.core.initKeys();
    TK.core.initDrop();
    TK.refreshLabels();
    TK.renderPins();
    TK.core.initBus();

    $('#btnTake').onclick = () => TK.take();
    $('#btnCut').onclick = () => TK.take(null, { ms: 0 });
    $('#btnBlack').onclick = () => TK.black();
    $('#btnTheme').onclick = () => { TK.state.theme = TK.state.theme === 'light' ? 'dark' : 'light'; TK.applyTheme(); TK.save(); };
    $('#openData').onclick = () => api.openFolder('data');
    $('#dataPath').textContent = init.dataDir;

    const clock = $('#clock');
    const tick = () => { clock.textContent = new Date().toLocaleTimeString('vi-VN', { hour12: false }); };
    tick();
    setInterval(tick, 500);

    api.connect({ progress: TK.progress, online: (ok) => { $('#offline').hidden = ok; } });
    window.addEventListener('beforeunload', (e) => { if (TK.leaving) return; e.preventDefault(); e.returnValue = ''; });
    const wake = () => { if (navigator.wakeLock && document.visibilityState === 'visible') navigator.wakeLock.request('screen').catch(() => {}); };
    wake();
    document.addEventListener('visibilitychange', wake);

    TK.log('app', `Mở tool (bản ${init.version})`);
    TK.checkMissing();
  } catch (e) {
    console.error(e);
    document.body.insertAdjacentHTML('beforeend', '<div class="modal-back"><div class="modal"><h3>Tool không khởi động được</h3><p></p></div></div>');
    document.querySelector('.modal-back p').textContent = String(e && e.stack || e);
    try { api.log({ ts: new Date().toISOString(), action: 'error', detail: 'boot: ' + (e && e.stack || e) }); } catch {}
  }
})();
