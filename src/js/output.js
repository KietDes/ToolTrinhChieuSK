/* Màn hình show: nhận lệnh từ bảng điều khiển và báo trạng thái về. */
(function () {
  'use strict';
  const api = window.api;
  const log = (detail) => api.log({ ts: new Date().toISOString(), action: 'error', detail: 'output: ' + detail, src: 'output' });
  /* Kín màn hình: do bấm đúp, do tool mở sẵn ở chế độ toàn màn hình, hoặc F11. */
  const isFull = () => !!document.fullscreenElement || matchMedia('(display-mode: fullscreen)').matches || (innerWidth >= screen.width && innerHeight >= screen.height);
  const extra = () => ({
    w: innerWidth, h: innerHeight, fs: isFull(),
    pw: Math.round(innerWidth * devicePixelRatio), ph: Math.round(innerHeight * devicePixelRatio),
    act: navigator.userActivation ? navigator.userActivation.hasBeenActive : true,
  });
  const stage = new TK.Stage(document.getElementById('stage'), { master: true, muted: true, onStatus: (s) => api.bus.send('status', Object.assign(s, extra())) });

  api.bus.on((ch, m) => {
    try {
      if (ch === 'set') stage.set(m.scene, m.opt);
      else if (ch === 'cmd') stage.cmd(m);
      else if (ch === 'overlay') stage.setOverlay(m);
      else if (ch === 'hello') api.bus.send('hello-back', { sid: stage.scene.sid, kind: stage.scene.kind });
      else if (ch === 'close') window.close();
    } catch (e) { log(e && e.stack || e); }
  });
  window.addEventListener('error', (e) => log(e.message));

  /* Bấm đúp: bật / tắt toàn màn hình trên màn hình đang chứa cửa sổ. */
  document.addEventListener('dblclick', () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch((e) => log('fullscreen: ' + e.message));
  });
  const markFull = () => document.body.classList.toggle('full', isFull());
  document.addEventListener('fullscreenchange', markFull);
  window.addEventListener('resize', markFull);
  markFull();

  /* Ẩn con trỏ và dòng hướng dẫn khi chuột đứng yên. */
  let idleTimer = null;
  const wakeUi = () => {
    document.body.classList.remove('idle');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => document.body.classList.add('idle'), 6000);
  };
  document.addEventListener('mousemove', wakeUi);
  wakeUi();

  /* Giữ màn hình không tắt. */
  const wake = () => { if (navigator.wakeLock && document.visibilityState === 'visible') navigator.wakeLock.request('screen').catch(() => {}); };
  wake();
  document.addEventListener('visibilitychange', wake);

  api.bus.send('ready', {});
})();
