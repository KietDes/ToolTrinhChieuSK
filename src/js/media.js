/* Thư viện hình: banner, video, video chờ và slide. */
(function () {
  'use strict';
  const TK = window.TK;
  const { $, h } = TK;
  const api = window.api;

  const CATS = {
    banners: { grid: '#bannerGrid', type: 'banner', empty: 'Chưa có banner. Bấm "Thêm banner" hoặc kéo thả ảnh vào đây (thêm nhiều ảnh một lúc được).', word: 'banner' },
    videos: { grid: '#videoGrid', type: 'video', empty: 'Chưa có video. Bấm "Thêm video" hoặc kéo thả file vào đây.', word: 'video' },
    preshow: { grid: '#preshowGrid', type: 'preshow', empty: 'Chưa có video chờ. Thêm video (hoặc ảnh) vào đây, tool sẽ tự chiếu lần lượt và lặp lại.', word: 'mục chờ' },
  };

  const inUse = (cat, it) =>
    (cat === 'banners' && TK.live.type === 'banner' && TK.live.id === it.id) ||
    (cat === 'videos' && TK.live.type === 'video' && TK.live.id === it.id) ||
    (cat === 'preshow' && TK.live.type === 'preshow');

  function render(cat) {
    const C = CATS[cat], list = TK.state[cat], grid = $(C.grid);
    grid.textContent = '';
    if (!list.length) { grid.append(h('div', { class: 'empty click', onclick: () => add(cat) }, C.empty + '\nBấm vào đây để chọn file.')); return; }
    list.forEach((it, i) => {
      const isVideo = cat === 'videos' || (cat === 'preshow' && it.kind !== 'image');
      const src = TK.url(it.path);
      const thumb = isVideo
        ? h('video', { class: 'thumb', src: src + '#t=1', preload: 'metadata', muted: true, tabindex: '-1' })
        : h('img', { class: 'thumb', src, loading: 'lazy', decoding: 'async', alt: '' });
      const desc = cat === 'preshow' ? { type: 'preshow' } : { type: C.type, id: it.id };
      // Nhãn độ phân giải gốc: video nhỏ hơn 720p sẽ bị mờ khi phóng lên màn LED.
      const res = isVideo ? h('span', { class: 'res-tag' }, '') : null;
      if (res) thumb.addEventListener('loadedmetadata', () => {
        const vh = thumb.videoHeight, vw = thumb.videoWidth;
        if (!vh) return;
        res.textContent = vh >= 2160 ? '4K' : vh + 'p';
        res.classList.toggle('low', vh < 720);
        res.title = `File gốc ${vw}×${vh}.` + (vh < 720 ? ' Độ phân giải thấp: lên màn LED 1920×1080 sẽ bị mờ. Nên xin file gốc từ 1080p.' : '');
      }, { once: true });
      const el = h('div', {
        class: 'item' + (TK.missing.has(it.path) ? ' missing' : ''), title: it.name,
        'data-key': cat === 'preshow' ? null : TK.key(desc),
        onclick: () => { if (cat !== 'preshow') TK.setPreview(desc); },
        ondblclick: () => { if (cat !== 'preshow') TK.take(desc); },
        oncontextmenu: (e) => TK.menu(e, [
          cat !== 'preshow' && { label: 'Chiếu ngay', run: () => TK.take(desc) },
          cat !== 'preshow' && { label: 'Ghim vào Cảnh nhanh', run: () => TK.pin(desc) },
          cat === 'videos' && { label: it.loop ? 'Tắt lặp lại' : 'Bật lặp lại', run: () => { it.loop = !it.loop; TK.save(); render(cat); } },
          { label: 'Đổi tên', run: async () => { const n = await TK.promptBox('Đổi tên', it.name); if (n) { it.name = n; TK.save(); render(cat); TK.refreshLabels(); TK.emit('lists'); } } },
          '-',
          i > 0 && { label: 'Chuyển lên trước', run: () => move(cat, i, -1) },
          i < list.length - 1 && { label: 'Chuyển ra sau', run: () => move(cat, i, 1) },
          '-',
          { label: 'Xoá khỏi tool', danger: true, run: () => remove(cat, it) },
        ]),
      },
        thumb, res,
        h('span', { class: 'badge' }, ''),
        h('span', { class: 'num-tag' }, String(i + 1)),
        h('div', { class: 'cap' }, h('span', {}, it.name),
          cat === 'videos' ? h('button', { class: 'mini' + (it.loop ? ' on' : ''), title: 'Lặp lại video này', onclick: (e) => { e.stopPropagation(); it.loop = !it.loop; TK.save(); render(cat); } }, 'Lặp') : null));
      grid.append(el);
    });
    TK.emit('mark');
  }
  function move(cat, i, dir) {
    const list = TK.state[cat];
    list.splice(i + dir, 0, list.splice(i, 1)[0]);
    TK.save();
    render(cat);
    if (cat === 'preshow' && TK.live.type === 'preshow') TK.toast('Thứ tự mới sẽ áp dụng ở lần chạy vòng lặp chờ kế tiếp.');
  }
  async function remove(cat, it) {
    if (inUse(cat, it)) { TK.toast('Mục này đang được chiếu. Hãy chuyển sang cảnh khác rồi mới xoá.', 'warn'); return; }
    if (!(await TK.confirmBox(`Xoá ${CATS[cat].word}?`, it.name, 'Xoá', true))) return;
    TK.state[cat] = TK.state[cat].filter((x) => x !== it);
    if (TK.preview && TK.preview.id === it.id) { TK.preview = null; TK.pv.set({ kind: 'black' }, { ms: 0 }); TK.refreshLabels(); }
    await api.remove(it.path);
    TK.save();
    TK.log(CATS[cat].word, 'Xoá: ' + it.name);
    render(cat);
    TK.emit('lists');
  }
  async function add(cat, paths) {
    const res = await TK.importMedia(cat, paths);
    let n = 0;
    for (const r of res) {
      if (r.error) { TK.toast(`${r.name}: ${r.error}`, 'err'); continue; }
      TK.state[cat].push({ id: TK.uid(), name: r.name, path: r.path, kind: r.kind, loop: false });
      n++;
    }
    if (n) { TK.save(); TK.log(CATS[cat].word, `Thêm ${n} mục`); render(cat); TK.emit('lists'); }
  }

  /* ----- Banner tự chuyển ----- */
  let bannerTimer = null;
  function armBannerAuto() {
    clearTimeout(bannerTimer);
    const sec = Number(TK.state.settings.bannerAutoSec) || 0, list = TK.state.banners;
    if (TK.live.type !== 'banner' || sec <= 0 || list.length < 2) return;
    bannerTimer = setTimeout(() => {
      if (TK.live.type !== 'banner') return;
      const i = list.findIndex((b) => b.id === TK.live.id);
      TK.take({ type: 'banner', id: list[(i + 1) % list.length].id }, { quiet: true });
    }, sec * 1000);
  }

  /* ---------- SLIDE ---------- */
  const slides = { sel: null };
  const deckOf = (id) => TK.find('decks', id);

  function renderDecks() {
    const box = $('#deckList');
    box.textContent = '';
    const decks = TK.state.decks;
    if (!decks.length) box.append(h('div', { class: 'empty', style: 'padding:18px 8px' }, 'Chưa có bộ slide nào.'));
    if (!deckOf(slides.sel)) slides.sel = decks[0] ? decks[0].id : null;
    decks.forEach((d, i) => {
      box.append(h('div', {
        class: 'deck' + (d.id === slides.sel ? ' sel' : '') + (TK.live.type === 'slide' && TK.live.deckId === d.id ? ' is-live' : ''),
        onclick: () => { slides.sel = d.id; renderDecks(); },
        oncontextmenu: (e) => TK.menu(e, [
          { label: 'Chiếu từ slide đầu', run: () => TK.take({ type: 'slide', deckId: d.id, page: 0 }) },
          { label: 'Ghim slide đầu vào Cảnh nhanh', run: () => TK.pin({ type: 'slide', deckId: d.id, page: 0 }) },
          { label: 'Đổi tên', run: async () => { const n = await TK.promptBox('Đổi tên bộ slide', d.name); if (n) { d.name = n; TK.save(); renderDecks(); TK.refreshLabels(); TK.emit('lists'); } } },
          '-',
          i > 0 && { label: 'Chuyển lên trên', run: () => { decks.splice(i - 1, 0, decks.splice(i, 1)[0]); TK.save(); renderDecks(); } },
          i < decks.length - 1 && { label: 'Chuyển xuống dưới', run: () => { decks.splice(i + 1, 0, decks.splice(i, 1)[0]); TK.save(); renderDecks(); } },
          '-',
          { label: 'Xoá bộ slide', danger: true, run: () => removeDeck(d) },
        ]),
      }, h('b', {}, d.name), h('span', {}, `${d.pages.length} slide · ${{ pptx: 'PowerPoint', pdf: 'PDF', gslides: 'Google Slides', images: 'Bộ ảnh' }[d.source] || ''}`)));
    });
    renderPages();
  }
  function renderPages() {
    const grid = $('#slideGrid'), d = deckOf(slides.sel);
    grid.textContent = '';
    if (!d) { grid.append(h('div', { class: 'empty click', onclick: () => importPaths() }, 'Bấm vào đây để chọn file. Nhập file PowerPoint, PDF hoặc bộ ảnh để bắt đầu.\nCanva: Chia sẻ → Tải xuống → PDF tiêu chuẩn hoặc PPTX. Google Slides: dán link, hoặc Tệp → Tải xuống → PDF.')); updateInfo(); return; }
    d.pages.forEach((p, i) => {
      const desc = { type: 'slide', deckId: d.id, page: i };
      grid.append(h('div', {
        class: 'item', 'data-key': TK.key(desc),
        onclick: () => TK.setPreview(desc),
        ondblclick: () => TK.take(desc),
        oncontextmenu: (e) => TK.menu(e, [
          { label: 'Chiếu ngay', run: () => TK.take(desc) },
          { label: 'Ghim slide này vào Cảnh nhanh', run: () => TK.pin(desc) },
        ]),
      },
        h('img', { class: 'thumb', src: TK.url(d.dir + '/' + (d.thumbs[i] || p)), loading: 'lazy', decoding: 'async', alt: '' }),
        h('span', { class: 'badge' }, ''), h('span', { class: 'num-tag' }, String(i + 1))));
    });
    TK.emit('mark');
    updateInfo();
  }
  function updateInfo() {
    const L = TK.live, d = L.type === 'slide' ? deckOf(L.deckId) : null;
    $('#slInfo').textContent = d ? `Đang chiếu slide ${L.page + 1}/${d.pages.length}` : '';
    TK.$$('#slideGrid .item.is-live').forEach((el) => el.scrollIntoView({ block: 'nearest' }));
  }
  /* Chuyển slide: đang chiếu slide thì đổi trực tiếp trên màn show, chưa chiếu thì đổi ở màn xem trước. */
  function step(dir) {
    const L = TK.live, P = TK.preview;
    if (L.type === 'slide') {
      const d = deckOf(L.deckId);
      if (!d) return;
      const n = L.page + dir;
      if (n < 0 || n >= d.pages.length) { TK.toast(n < 0 ? 'Đang ở slide đầu.' : 'Đã hết slide.', 'warn', 1500); return; }
      TK.take({ type: 'slide', deckId: d.id, page: n }, { quiet: true });
      const nx = n + dir;
      if (nx >= 0 && nx < d.pages.length) TK.setPreview({ type: 'slide', deckId: d.id, page: nx });
      TK.log('slide', `${d.name}: ${n + 1}/${d.pages.length}`);
    } else if (P && P.type === 'slide') {
      const d = deckOf(P.deckId);
      const n = d ? P.page + dir : -1;
      if (d && n >= 0 && n < d.pages.length) TK.setPreview({ type: 'slide', deckId: d.id, page: n });
    }
  }
  async function removeDeck(d) {
    if (TK.live.type === 'slide' && TK.live.deckId === d.id) { TK.toast('Bộ slide này đang được chiếu. Hãy chuyển sang cảnh khác rồi mới xoá.', 'warn'); return; }
    if (!(await TK.confirmBox('Xoá bộ slide?', `${d.name} (${d.pages.length} slide)`, 'Xoá', true))) return;
    TK.state.decks = TK.state.decks.filter((x) => x !== d);
    if (TK.preview && TK.preview.deckId === d.id) { TK.preview = null; TK.pv.set({ kind: 'black' }, { ms: 0 }); TK.refreshLabels(); }
    await api.remove(d.dir);
    TK.save();
    TK.log('slide', 'Xoá bộ: ' + d.name);
    renderDecks();
    TK.emit('lists');
  }

  /* ---------- Nhập slide ---------- */
  const IMG = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'], PPT = ['pptx', 'ppt', 'ppsx', 'pps', 'pptm'];
  const extOf = (f) => f.name.split('.').pop().toLowerCase();
  const pageName = (n, ext = 'png') => String(n).padStart(4, '0') + '.' + ext;
  let pdfReady = null;
  function loadPdfJs() {
    if (!pdfReady) {
      pdfReady = new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = 'vendor/pdf.min.js';
        s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js'; res(window.pdfjsLib); };
        s.onerror = () => { pdfReady = null; rej(new Error('Thiếu bộ đọc PDF trong tool.')); };
        document.head.append(s);
      });
    }
    return pdfReady;
  }
  /* PDF → ảnh PNG độ phân giải cao (ngang tối đa 3840px). */
  async function renderPdf(deck, data) {
    const lib = await loadPdfJs();
    const doc = await lib.getDocument({ data: new Uint8Array(data) }).promise;
    try {
      for (let n = 1; n <= doc.numPages; n++) {
        TK.progress(`Đang dựng slide ${n}/${doc.numPages}: ${deck.name}`);
        const page = await doc.getPage(n);
        const base = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale: Math.min(3840 / base.width, 2400 / base.height, 6) });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(vp.width);
        canvas.height = Math.round(vp.height);
        const ctx = canvas.getContext('2d', { alpha: false });
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
        if (!blob) throw new Error('Không dựng được trang ' + n);
        await api.upload('deck', blob, { dir: deck.dir, name: pageName(n) });
        deck.pages.push(pageName(n));
        page.cleanup();
        canvas.width = canvas.height = 0;
      }
    } finally { try { doc.destroy(); } catch {} }
  }
  /* Ảnh nhỏ cho lưới slide, để bảng điều khiển không phải giải mã hàng chục ảnh 4K. */
  async function makeThumbs(deck) {
    deck.thumbs = [];
    for (let i = 0; i < deck.pages.length; i++) {
      if (i % 3 === 0) TK.progress(`Đang tạo ảnh xem trước ${i + 1}/${deck.pages.length}: ${deck.name}`);
      let t = null;
      try {
        const blob = await (await fetch(TK.url(deck.dir + '/' + deck.pages[i]))).blob();
        const bmp = await createImageBitmap(blob, { resizeWidth: 480, resizeQuality: 'high' });
        const canvas = document.createElement('canvas');
        canvas.width = bmp.width;
        canvas.height = bmp.height;
        canvas.getContext('2d').drawImage(bmp, 0, 0);
        bmp.close();
        const jpg = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.82));
        t = 't_' + deck.pages[i] + '.jpg';
        await api.upload('deck', jpg, { dir: deck.dir, name: t });
      } catch { t = null; }
      deck.thumbs.push(t);
    }
  }
  async function finishDeck(deck) {
    if (!deck.pages.length) throw new Error('File không có slide nào.');
    await makeThumbs(deck);
    TK.state.decks.push(deck);
    slides.sel = deck.id;
    TK.save();
    renderDecks();
    TK.emit('lists');
    TK.log('slide', `Nhập "${deck.name}" — ${deck.pages.length} slide`);
    TK.toast(`Đã nhập "${deck.name}": ${deck.pages.length} slide.`, 'ok');
  }
  function failDeck(deck, name, e) {
    TK.toast(`${name}: ${e.message}`, 'err');
    TK.log('error', `Nhập slide "${name}": ${e.message}`);
    if (deck) api.remove(deck.dir);
  }
  const newDeck = async (name, source) => { const d = await api.deckNew(); return { id: d.id, name, dir: d.dir, pages: [], thumbs: [], source }; };

  let importing = false;
  async function importPaths(files) {
    if (importing) { TK.toast('Đang nhập slide, vui lòng chờ xong.', 'warn'); return; }
    importing = true;
    try {
      if (!files) files = await api.pick(TK.ACCEPT.slides);
      const images = files.filter((f) => IMG.includes(extOf(f))).sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }));
      for (const f of files) {
        const e = extOf(f), name = f.name.replace(/\.[^.]+$/, '');
        if (IMG.includes(e)) continue;
        let deck = null;
        try {
          if (PPT.includes(e)) {
            deck = await newDeck(name, 'pptx');
            await api.upload('deck', f, { dir: deck.dir, name: 'nguon.' + e, onProgress: (k) => TK.progress(`Đang chép ${f.name} — ${Math.round(k * 100)}%`) });
            TK.progress('Đang mở PowerPoint: ' + f.name);
            deck.pages = (await api.deckPptx(deck.dir, 'nguon.' + e)).pages;
          } else if (e === 'pdf') {
            deck = await newDeck(name, 'pdf');
            await renderPdf(deck, await f.arrayBuffer());
          } else throw new Error('Định dạng không hỗ trợ. Dùng PowerPoint, PDF hoặc ảnh.');
          await finishDeck(deck);
        } catch (err) { failDeck(deck, f.name, err); }
      }
      if (images.length) {
        let deck = null;
        const name = images.length === 1 ? images[0].name.replace(/\.[^.]+$/, '') : `Bộ ảnh (${images.length} ảnh)`;
        try {
          deck = await newDeck(name, 'images');
          for (let i = 0; i < images.length; i++) {
            TK.progress(`Đang chép ảnh ${i + 1}/${images.length}`);
            const pn = pageName(i + 1, extOf(images[i]));
            await api.upload('deck', images[i], { dir: deck.dir, name: pn });
            deck.pages.push(pn);
          }
          await finishDeck(deck);
        } catch (err) { failDeck(deck, name, err); }
      }
    } finally { importing = false; TK.progress(null); }
  }
  async function importLink() {
    const link = await TK.promptBox('Nhập từ Google Slides', '', 'Dán link Google Slides (file phải bật chia sẻ "Bất kỳ ai có đường liên kết"). Tool tải về và lưu lại, khi chiếu không cần mạng.');
    if (!link) return;
    if (importing) { TK.toast('Đang nhập slide, vui lòng chờ xong.', 'warn'); return; }
    importing = true;
    let deck = null;
    try {
      TK.progress('Đang tải Google Slides…');
      const d = await api.deckGslides(link);
      deck = { id: d.id, name: 'Google Slides ' + new Date().toLocaleDateString('vi-VN'), dir: d.dir, pages: [], thumbs: [], source: 'gslides' };
      await renderPdf(deck, await (await fetch(TK.url(d.pdf))).arrayBuffer());
      await finishDeck(deck);
    } catch (err) { failDeck(deck, 'Google Slides', err); } finally { importing = false; TK.progress(null); }
  }

  function init() {
    $('#bannerAdd').onclick = () => add('banners');
    $('#videoAdd').onclick = () => add('videos');
    $('#preshowAdd').onclick = () => add('preshow');
    $('#preshowGo').onclick = () => TK.take({ type: 'preshow' });
    $('#preshowPin').onclick = () => TK.pin({ type: 'preshow' });
    const pv = $('#preshowVol'), pvt = $('#preshowVolTxt');
    const syncVol = () => { const v = Math.round(TK.state.settings.preshowVolume * 100); pv.value = v; pvt.textContent = v ? v + '%' : 'Tắt tiếng'; };
    syncVol();
    pv.addEventListener('input', () => {
      const v = pv.value / 100;
      TK.state.settings.preshowVolume = v;
      if (TK.live.type === 'preshow') { if (TK.liveScene) { TK.liveScene.volume = v; TK.liveScene.muted = v === 0; } TK.cmd({ t: 'volume', v }); TK.refreshLabels(); }
      TK.save();
      syncVol();
    });
    TK.on('settings', syncVol);
    $('#deckAdd').onclick = () => importPaths();
    $('#deckLink').onclick = importLink;
    $('#slNext').onclick = () => step(1);
    $('#slPrev').onclick = () => step(-1);
    $('#slFirst').onclick = () => { const d = deckOf(slides.sel); if (d) TK.take({ type: 'slide', deckId: d.id, page: 0 }); else TK.toast('Chưa có bộ slide nào.', 'warn'); };
    TK.on('live', () => { armBannerAuto(); updateInfo(); TK.$$('#deckList .deck').forEach((el, i) => el.classList.toggle('is-live', TK.live.type === 'slide' && TK.state.decks[i] && TK.state.decks[i].id === TK.live.deckId)); });
    TK.on('settings', (k) => { if (k === 'bannerAutoSec') armBannerAuto(); });
    TK.on('missing', () => { Object.keys(CATS).forEach(render); });
    Object.keys(CATS).forEach(render);
    renderDecks();
  }

  TK.media = { init, add, render };
  TK.slides = Object.assign(slides, { step, importPaths });
})();
