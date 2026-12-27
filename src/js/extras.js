/* Quay số, hẹn giờ tự chuyển, nhật ký & góp ý. */
(function () {
  'use strict';
  const TK = window.TK;
  const { $, h } = TK;
  const api = window.api;

  /* ================= QUAY SỐ ================= */
  let phase = 'idle', last = [], spinTimer = null, parsed = null;
  const R = () => TK.state.random;
  const wkey = (w) => w.name + '|' + (w.code || '');

  function parse(text) {
    const out = [];
    String(text || '').split(/\r?\n/).forEach((line, idx) => {
      const parts = line.split(/\t|;|,|\|/).map((s) => s.trim()).filter(Boolean);
      if (!parts.length) return;
      if (idx === 0 && /họ\s*(và)?\s*tên|mssv|mã\s*s|^stt$/i.test(parts.join(' '))) return; // dòng tiêu đề
      let name = parts[0], code = parts[1] || '';
      if (parts.length >= 3 && /^\d{1,4}$/.test(parts[0])) { name = parts[1]; code = parts[2]; } // bỏ cột STT
      if (/\d{4,}/.test(name) && code && !/\d{4,}/.test(code)) [name, code] = [code, name]; // mã đứng trước tên
      out.push({ name, code });
    });
    return out;
  }
  function entries() {
    const r = R();
    if (r.mode === 'range') {
      const a = Math.round(Number(r.from) || 0), b = Math.round(Number(r.to) || 0);
      const lo = Math.min(a, b), hi = Math.min(Math.max(a, b), lo + 99999);
      const out = [];
      for (let i = lo; i <= hi; i++) out.push({ name: String(i), code: '' });
      return out;
    }
    if (!parsed) parsed = parse(r.listText);
    return parsed;
  }
  function available() {
    const all = entries();
    if (!R().noRepeat) return all;
    const won = new Set(R().winners.map(wkey));
    return all.filter((e) => !won.has(wkey(e)));
  }
  function randInt(n) {
    const a = new Uint32Array(1), lim = Math.floor(4294967296 / n) * n;
    do { crypto.getRandomValues(a); } while (a[0] >= lim);
    return a[0] % n;
  }
  function labels(list) {
    const src = list.length > 400 ? Array.from({ length: 400 }, () => list[randInt(list.length)]) : list;
    return src.map((e) => e.name);
  }
  function scene() {
    return { kind: 'random', title: R().title, phase, pool: phase === 'spin' ? labels(available()) : [], winners: phase === 'result' ? last : [] };
  }
  function send(c) {
    c.t = 'random';
    c.title = R().title;
    TK.cmd(c);
    TK.pg.cmd(c);
  }

  function spin() {
    if (phase === 'spin') return;
    const pool = available();
    if (!pool.length) { TK.toast(entries().length ? 'Mọi người trong danh sách đều đã trúng. Xoá kết quả hoặc bỏ chọn "Không trúng lặp lại".' : 'Danh sách đang trống.', 'warn'); return; }
    phase = 'spin';
    if (TK.live.type !== 'random') TK.take({ type: 'random' });
    else send({ phase: 'spin', pool: labels(pool) });
    clearTimeout(spinTimer);
    spinTimer = setTimeout(stop, Math.max(1, Number(R().spinSec) || 4) * 1000);
    TK.log('quay số', `Bắt đầu quay (${pool.length} người còn lại)`);
    renderRandom();
  }
  function stop() {
    if (phase !== 'spin') return;
    clearTimeout(spinTimer);
    const pool = available().slice();
    const n = Math.min(Math.max(1, Math.round(Number(R().count) || 1)), pool.length);
    last = [];
    for (let i = 0; i < n; i++) last.push(pool.splice(randInt(pool.length), 1)[0]);
    const time = new Date().toISOString();
    last.forEach((w) => R().winners.push({ name: w.name, code: w.code, time }));
    phase = 'result';
    send({ phase: 'result', winners: last });
    TK.save();
    TK.log('quay số', 'Trúng: ' + last.map((w) => w.name + (w.code ? ` (${w.code})` : '')).join('; '));
    renderRandom();
  }
  function idle() {
    clearTimeout(spinTimer);
    phase = 'idle';
    last = [];
    if (TK.live.type === 'random') send({ phase: 'idle', winners: [] });
    renderRandom();
  }

  function renderRandom() {
    const r = R(), all = entries(), left = available().length;
    $('#rndListBox').hidden = r.mode !== 'list';
    $('#rndRangeBox').hidden = r.mode !== 'range';
    $('#rndCount').textContent = `${all.length} người trong danh sách`;
    $('#rndRangeCount').textContent = `${all.length} số`;
    $('#rndLeft').textContent = `Đã trúng ${r.winners.length} · còn ${left}`;
    $('#rndSpin').disabled = phase === 'spin';
    $('#rndStop').disabled = phase !== 'spin';
    const box = $('#rndWinners');
    box.textContent = '';
    if (!r.winners.length) box.append(h('div', {}, h('span', {}, 'Chưa có ai trúng.')));
    r.winners.slice().reverse().forEach((w, ri) => {
      const i = r.winners.length - 1 - ri;
      box.append(h('div', {},
        h('span', {}, String(i + 1) + '.'), h('b', {}, w.name), h('span', {}, w.code || ''),
        h('span', {}, new Date(w.time).toLocaleTimeString('vi-VN')),
        h('button', { title: 'Bỏ kết quả này (người này được quay lại)', onclick: () => { r.winners.splice(i, 1); TK.save(); TK.log('quay số', 'Bỏ kết quả: ' + w.name); renderRandom(); } }, 'Bỏ')));
    });
  }

  function initRandom() {
    const r = R();
    TK.$$('input[name=rndMode]').forEach((el) => {
      el.checked = el.value === r.mode;
      el.onchange = () => { if (el.checked) { r.mode = el.value; TK.save(); idle(); } };
    });
    const txt = $('#rndText');
    txt.value = r.listText;
    txt.addEventListener('input', () => { r.listText = txt.value; parsed = null; TK.save(); renderRandom(); });
    const bindNum = (sel, k, min, max) => {
      const el = $(sel);
      el.value = r[k];
      el.addEventListener('change', () => {
        let v = Math.round(Number(el.value));
        if (!isFinite(v)) v = r[k];
        if (min != null) v = Math.max(min, v);
        if (max != null) v = Math.min(max, v);
        r[k] = v; el.value = v; TK.save(); renderRandom();
      });
    };
    bindNum('#rndFrom', 'from'); bindNum('#rndTo', 'to'); bindNum('#rndN', 'count', 1, 30); bindNum('#rndSec', 'spinSec', 1, 60);
    const title = $('#rndTitle');
    title.value = r.title;
    title.addEventListener('input', () => { r.title = title.value; TK.save(); if (TK.live.type === 'random') send({}); });
    const nr = $('#rndNoRepeat');
    nr.checked = !!r.noRepeat;
    nr.onchange = () => { r.noRepeat = nr.checked; TK.save(); renderRandom(); };
    $('#rndFile').onclick = () => {
      const inp = h('input', { type: 'file', accept: '.txt,.csv,.tsv' });
      inp.onchange = async () => {
        const f = inp.files[0];
        if (!f) return;
        const text = (await f.text()).replace(/^\ufeff/, '');
        txt.value = (txt.value.trim() ? txt.value.trim() + '\n' : '') + text.trim();
        txt.dispatchEvent(new Event('input'));
        TK.toast(`Đã nhập danh sách từ ${f.name}.`, 'ok');
        TK.log('quay số', 'Nhập danh sách từ file ' + f.name);
      };
      inp.click();
    };
    $('#rndShow').onclick = () => TK.setPreview({ type: 'random' });
    $('#rndPin').onclick = () => TK.pin({ type: 'random' });
    $('#rndSpin').onclick = spin;
    $('#rndStop').onclick = stop;
    $('#rndIdle').onclick = idle;
    $('#rndExport').onclick = async () => {
      if (!r.winners.length) { TK.toast('Chưa có kết quả để xuất.', 'warn'); return; }
      const q = (s) => '"' + String(s || '').replace(/"/g, '""') + '"';
      const csv = ['STT,Họ tên / Số,Mã,Thời gian'].concat(r.winners.map((w, i) => [i + 1, q(w.name), q(w.code), q(new Date(w.time).toLocaleString('vi-VN'))].join(','))).join('\r\n');
      const p = await api.exportText('ket-qua-quay-so.csv', csv);
      if (p) TK.toast('Đã lưu: ' + p, 'ok');
    };
    $('#rndClear').onclick = async () => {
      if (!r.winners.length) return;
      if (!(await TK.confirmBox('Xoá toàn bộ kết quả quay số?', `${r.winners.length} kết quả sẽ bị xoá và mọi người được quay lại từ đầu.`, 'Xoá', true))) return;
      r.winners = [];
      TK.save();
      TK.log('quay số', 'Xoá toàn bộ kết quả');
      idle();
    };
    TK.on('live', () => { if (TK.live.type !== 'random' && phase === 'spin') { clearTimeout(spinTimer); phase = 'idle'; TK.toast('Đã huỷ lượt quay vì màn show chuyển sang cảnh khác.', 'warn'); renderRandom(); } });
    renderRandom();
  }
  TK.random = { init: initRandom, scene, spin, stop };

  /* ================= HẸN GIỜ ================= */
  let tm = null; // { end, plan, iv, shown }
  const T = () => TK.state.timer;

  function fillTimerSelects() {
    const sc = $('#timerScene'), mu = $('#timerMusic'), s = TK.state;
    const opt = (v, l) => h('option', { value: v }, l);
    const group = (label, kids) => { const g = h('optgroup', { label }); kids.forEach((k) => g.append(k)); return g; };
    sc.textContent = '';
    sc.append(opt('none', 'Giữ nguyên, không đổi'), opt('preview', 'Cảnh đang ở màn xem trước'), opt('black', 'Màn đen'), opt('preshow', 'Video chờ (vòng lặp)'), opt('random', 'Màn quay số'));
    if (s.banners.length) sc.append(group('Banner', s.banners.map((b) => opt('banner:' + b.id, b.name))));
    if (s.videos.length) sc.append(group('Video', s.videos.map((v) => opt('video:' + v.id, v.name))));
    if (s.decks.length) sc.append(group('Slide (từ trang đầu)', s.decks.map((d) => opt('slide:' + d.id, d.name))));
    mu.textContent = '';
    mu.append(opt('none', 'Giữ nguyên'), opt('fade', 'Nhỏ dần rồi tắt'), opt('stop', 'Dừng ngay'));
    if (s.music.length) mu.append(group('Phát bài', s.music.map((m) => opt('play:' + m.id, m.name))));
    sc.value = [...sc.options].some((o) => o.value === T().scene) ? T().scene : 'none';
    mu.value = [...mu.options].some((o) => o.value === T().music) ? T().music : 'none';
  }
  function sceneDesc(v) {
    if (v === 'preview') return TK.preview ? Object.assign({}, TK.preview) : null;
    if (v === 'black' || v === 'preshow' || v === 'random') return { type: v };
    const [type, id] = v.split(':');
    if (type === 'slide') return { type: 'slide', deckId: id, page: 0 };
    if (type === 'banner' || type === 'video') return { type, id };
    return null;
  }
  function overlay(text) {
    const o = { countdown: text };
    api.bus.send('overlay', o);
    TK.pg.setOverlay(o);
  }
  function startTimer() {
    if (tm) return;
    const t = T(), sec = Math.max(1, Math.round(Number($('#timerSec').value) || 0));
    const desc = t.scene === 'none' ? null : sceneDesc(t.scene);
    if (t.scene !== 'none' && (!desc || !TK.toScene(desc))) { TK.toast(t.scene === 'preview' ? 'Chưa chọn nguồn nào ở màn xem trước.' : 'Cảnh đã chọn không còn tồn tại.', 'warn'); return; }
    if (t.scene === 'none' && t.music === 'none') { TK.toast('Hãy chọn việc cần làm khi hết giờ (đổi cảnh hoặc nhạc).', 'warn'); return; }
    const musicName = t.music.startsWith('play:') ? (TK.find('music', t.music.slice(5)) || {}).name : null;
    const planText = [desc ? 'Chiếu: ' + TK.describe(desc) : null, { fade: 'Nhạc nhỏ dần rồi tắt', stop: 'Dừng nhạc' }[t.music] || (musicName ? 'Phát nhạc: ' + musicName : null)].filter(Boolean).join(' · ');
    tm = { end: Date.now() + sec * 1000, desc, music: t.music, show: !!t.showOnOutput, shown: null, planText };
    tm.off = TK.onTick(tickTimer);
    TK.log('hẹn giờ', `Sau ${sec}s → ${planText}`);
    renderTimer();
    tickTimer();
  }
  function tickTimer() {
    if (!tm) return;
    const left = Math.max(0, Math.ceil((tm.end - Date.now()) / 1000));
    const text = TK.fmt(left).padStart(5, '0');
    $('#timerBig').textContent = text;
    if (tm.show && tm.shown !== text) { tm.shown = text; overlay(text); }
    if (left <= 0) fireTimer();
  }
  function fireTimer() {
    const t = tm;
    endTimer();
    TK.log('hẹn giờ', 'Hết giờ → ' + t.planText);
    if (t.desc) TK.take(t.desc);
    if (t.music === 'fade') TK.music.fadeOut();
    else if (t.music === 'stop') TK.music.stop();
    else if (t.music.startsWith('play:')) { const m = TK.find('music', t.music.slice(5)); if (m) TK.music.play(m); }
  }
  function endTimer() {
    if (!tm) return;
    tm.off();
    if (tm.show) overlay(null);
    tm = null;
    renderTimer();
  }
  function cancelTimer() {
    if (!tm) return;
    TK.log('hẹn giờ', 'Huỷ');
    endTimer();
  }
  function renderTimer() {
    const run = !!tm;
    $('.card.timer').classList.toggle('running', run);
    $('#timerBig').hidden = !run;
    $('#timerForm').hidden = run;
    $('#timerStart').hidden = run;
    $('#timerCancel').hidden = !run;
    $('#timerCancel').classList.toggle('grow', run);
    $('#timerPlan').textContent = run ? 'Khi hết giờ: ' + tm.planText : '';
  }
  function initTimer() {
    const t = T();
    fillTimerSelects();
    $('#timerSec').value = t.seconds;
    $('#timerSec').onchange = (e) => { t.seconds = Math.max(1, Math.round(Number(e.target.value) || 30)); e.target.value = t.seconds; TK.save(); };
    $('#timerChips').onclick = (e) => { const b = e.target.closest('button'); if (b) { $('#timerSec').value = t.seconds = Number(b.dataset.s); TK.save(); } };
    $('#timerScene').onchange = (e) => { t.scene = e.target.value; TK.save(); };
    $('#timerMusic').onchange = (e) => { t.music = e.target.value; TK.save(); };
    $('#timerShow').checked = !!t.showOnOutput;
    $('#timerShow').onchange = (e) => { t.showOnOutput = e.target.checked; TK.save(); };
    $('#timerStart').onclick = startTimer;
    $('#timerCancel').onclick = cancelTimer;
    TK.on('lists', fillTimerSelects);
    TK.on('music-list', fillTimerSelects);
    renderTimer();
  }
  TK.timer = { init: initTimer, cancel: cancelTimer, running: () => !!tm };

  /* ================= NHẬT KÝ & GÓP Ý ================= */
  const CAT = { loi: 'Lỗi', gopy: 'Góp ý cải tiến', ytuong: 'Ý tưởng mới' };
  function logRow(e) {
    return h('div', {},
      h('time', {}, new Date(e.ts).toLocaleTimeString('vi-VN')),
      h('span', { class: 'act' + (e.action === 'error' ? ' err' : '') }, e.action),
      h('span', { class: 'body' }, e.detail));
  }
  function renderLog() {
    const box = $('#logList');
    box.textContent = '';
    TK.logs.slice(-250).reverse().forEach((e) => box.append(logRow(e)));
  }
  async function renderFeedback() {
    const box = $('#fbList');
    let list = [];
    try { list = await api.feedbackList(); } catch {}
    box.textContent = '';
    if (!list.length) box.append(h('div', {}, h('span', { class: 'body hint' }, 'Chưa có góp ý. Trong lúc chạy sự kiện, thấy gì chưa ổn cứ bấm "Góp ý" ở góc trên: tool tự ghi kèm thời gian, tab đang mở và cảnh đang chiếu.')));
    list.slice().reverse().forEach((f) => {
      const c = f.context || {};
      box.append(h('div', {},
        h('time', {}, new Date(f.ts).toLocaleString('vi-VN')),
        h('span', { class: 'act' + (f.category === 'loi' ? ' err' : '') }, CAT[f.category] || f.category),
        h('span', { class: 'body' }, f.text, h('span', { class: 'ctx' }, `Tab: ${c.tab || ''} · Đang chiếu: ${c.live || ''} · Nhạc: ${c.music || 'không'} · Màn show: ${c.output || ''}`))));
    });
    return list;
  }
  async function newFeedback() {
    const ctx = {
      tab: (document.querySelector('#tabs button.on') || {}).textContent || TK.tab,
      live: TK.describe(TK.live), preview: TK.describe(TK.preview),
      music: TK.music.current() ? TK.music.current().name + (TK.music.isPlaying() ? ' (đang phát)' : ' (tạm dừng)') : '',
      output: $('#outState').textContent, timer: TK.timer.running() ? 'đang đếm' : 'không',
      window: `${innerWidth}x${innerHeight}`, version: TK.info.version,
      recent: TK.logs.slice(-8).map((e) => `${e.ts.slice(11, 19)} ${e.action}: ${e.detail}`),
    };
    const r = await TK.dialog({
      title: 'Góp ý cho tool',
      text: `Tự ghi kèm: ${new Date().toLocaleString('vi-VN')} · Tab ${ctx.tab} · ${ctx.live}`,
      select: { value: 'gopy', options: Object.keys(CAT).map((k) => ({ value: k, label: CAT[k] })) },
      textarea: { placeholder: 'Chỗ nào chưa ổn, bạn mong muốn điều gì? (Ctrl+Enter để lưu)' }, ok: 'Lưu góp ý',
    });
    if (!r || !r.value.trim()) return;
    await api.feedbackAdd({ ts: new Date().toISOString(), category: r.select, text: r.value.trim(), context: ctx });
    TK.log('góp ý', `[${CAT[r.select]}] ${r.value.trim()}`);
    TK.toast('Đã lưu góp ý. Cảm ơn bạn!', 'ok');
    renderFeedback();
  }
  function initLog() {
    $('#btnFeedback').onclick = newFeedback;
    $('#fbNew').onclick = newFeedback;
    $('#logFolder').onclick = () => api.openFolder('logs');
    $('#fbExport').onclick = async () => {
      const list = await api.feedbackList();
      if (!list.length) { TK.toast('Chưa có góp ý để xuất.', 'warn'); return; }
      const q = (s) => '"' + String(s == null ? '' : s).replace(/"/g, '""') + '"';
      const csv = ['Thời gian,Loại,Nội dung,Tab,Đang chiếu,Xem trước,Nhạc,Màn show,Thao tác gần nhất']
        .concat(list.map((f) => { const c = f.context || {}; return [q(new Date(f.ts).toLocaleString('vi-VN')), q(CAT[f.category] || f.category), q(f.text), q(c.tab), q(c.live), q(c.preview), q(c.music), q(c.output), q((c.recent || []).join(' | '))].join(','); }))
        .join('\r\n');
      const p = await api.exportText('gop-y-tkup-show.csv', csv);
      if (p) TK.toast('Đã lưu: ' + p, 'ok');
    };
    TK.on('log', (e) => { if (TK.tab === 'log') { const box = $('#logList'); box.prepend(logRow(e)); while (box.children.length > 250) box.lastChild.remove(); } });
    TK.on('tab', (t) => { if (t === 'log') { renderLog(); renderFeedback(); } });
  }
  TK.logView = { init: initLog };
})();
