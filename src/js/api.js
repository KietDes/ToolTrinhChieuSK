/* Cầu nối giữa giao diện và máy chủ cục bộ của tool (server.js). */
(function () {
  'use strict';
  const role = /output\.html/.test(location.pathname) ? 'output' : 'control';

  async function call(method, url, body) {
    const opt = { method };
    if (body !== undefined) { opt.headers = { 'Content-Type': 'application/json' }; opt.body = typeof body === 'string' ? body : JSON.stringify(body); }
    let r;
    try { r = await fetch(url, opt); } catch { throw new Error('Mất kết nối với máy chủ của tool. Hãy mở lại tool bằng file chạy.'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Lỗi máy chủ ' + r.status);
    return j;
  }

  /* Tải file lên máy chủ cục bộ: dữ liệu được ghi nguyên từng byte. */
  function upload(cat, file, opt = {}) {
    return new Promise((resolve, reject) => {
      const q = new URLSearchParams({ cat, name: opt.name || file.name });
      if (opt.dir) q.set('dir', opt.dir);
      const x = new XMLHttpRequest();
      x.open('POST', '/api/upload?' + q);
      x.upload.onprogress = (e) => { if (opt.onProgress && e.lengthComputable) opt.onProgress(e.loaded / e.total); };
      x.onload = () => {
        let j = {};
        try { j = JSON.parse(x.responseText); } catch {}
        if (x.status === 200) resolve(j); else reject(new Error(j.error || 'Lỗi máy chủ ' + x.status));
      };
      x.onerror = () => reject(new Error('Mất kết nối với máy chủ của tool.'));
      x.send(file);
    });
  }
  /* Hộp chọn file. Ô input phải nằm trong trang: nếu để rời, trình duyệt có thể dọn nó đi trước khi người dùng chọn xong và việc chọn file sẽ không có tác dụng. */
  function pick(accept, multiple = true) {
    return new Promise((resolve) => {
      document.querySelectorAll('input.tk-pick').forEach((x) => x.remove());
      const i = document.createElement('input');
      i.type = 'file';
      i.className = 'tk-pick';
      i.multiple = multiple;
      i.accept = accept;
      i.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      const done = (files) => { i.remove(); resolve(files); };
      i.addEventListener('change', () => done([...i.files]));
      i.addEventListener('cancel', () => done([]));
      document.body.appendChild(i);
      i.click();
    });
  }

  const bc = new BroadcastChannel('tkup-bus');
  const busCbs = [];
  bc.onmessage = (e) => { if (e.data && e.data.from !== role) busCbs.forEach((cb) => cb(e.data.ch, e.data.m)); };

  window.api = {
    role,
    init: () => call('GET', '/api/init'),
    saveState: (s) => call('POST', '/api/state', s),
    upload, pick,
    deckNew: () => call('POST', '/api/deck/new', {}),
    deckPptx: (dir, file) => call('POST', '/api/deck/pptx', { dir, file }),
    deckGslides: (url) => call('POST', '/api/deck/gslides', { url }),
    remove: (rel) => call('POST', '/api/remove', { rel }).catch(() => ({ ok: false })),
    check: async (rels) => (await call('POST', '/api/check', { rels })).ok,
    exportText: async (name, content) => (await call('POST', '/api/export', { name, content })).path,
    openFolder: (which) => call('POST', '/api/open', { which }),
    log: (entry) => { fetch('/api/log', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry), keepalive: true }).catch(() => {}); },
    feedbackAdd: (entry) => call('POST', '/api/feedback', entry),
    feedbackList: async () => (await call('GET', '/api/feedback')).list,
    outputOpen: (screen) => call('POST', '/api/output/open', { screen }),
    screens: async () => (await call('GET', '/api/screens')).screens,
    eventArchive: (name, state) => call('POST', '/api/event/archive', { name, state }),
    eventList: async () => (await call('GET', '/api/event/list')).list,
    eventRestore: (dir) => call('POST', '/api/event/restore', { dir }),
    /* Sự kiện từ máy chủ; đồng thời báo cho máy chủ biết bảng điều khiển còn mở. */
    connect: (handlers) => {
      const es = new EventSource('/events');
      es.addEventListener('progress', (e) => handlers.progress && handlers.progress(JSON.parse(e.data)));
      es.onopen = () => handlers.online && handlers.online(true);
      es.onerror = () => handlers.online && handlers.online(false);
      return es;
    },
    bus: {
      send: (ch, m) => bc.postMessage({ from: role, ch, m }),
      on: (cb) => busCbs.push(cb),
    },
  };
})();
