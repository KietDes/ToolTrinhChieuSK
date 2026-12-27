/* Sự kiện: đặt tên, "Lưu & kết thúc" (cất trọn bộ video, ảnh, slide, cấu hình vào thư mục SuKien rồi dọn sạch, chỉ giữ nhạc), mở lại. */
(function () {
  'use strict';
  const TK = window.TK, api = window.api;
  const { $, $$ } = TK;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const counts = (s) => `${s.decks.length} bộ slide, ${s.banners.length} banner, ${s.videos.length} video, ${s.preshow.length} video/ảnh chờ`;
  const total = (s) => s.decks.length + s.banners.length + s.videos.length + s.preshow.length;

  function label() {
    const e = TK.state.event, b = $('#btnEvent');
    b.textContent = e.name ? 'Sự kiện: ' + e.name : 'Tạo sự kiện';
    b.title = e.name ? 'Bấm để lưu & kết thúc, đổi tên hoặc mở lại sự kiện đã lưu' : 'Đặt tên cho sự kiện đang chuẩn bị';
  }
  function reloadNow() { TK.leaving = true; location.reload(); }

  async function rename(isNew) {
    const n = await TK.promptBox(isNew ? 'Tạo sự kiện' : 'Đổi tên sự kiện', TK.state.event.name, 'Tên sự kiện, ví dụ: Lễ tốt nghiệp 2026');
    if (!n) return false;
    TK.state.event.name = n;
    if (!TK.state.event.createdAt) TK.state.event.createdAt = new Date().toISOString();
    TK.save();
    label();
    TK.log('sự kiện', (isNew ? 'Tạo: ' : 'Đổi tên: ') + n);
    return true;
  }

  /* Tắt hết hình đang mở để ổ đĩa nhả file trước khi chuyển thư mục. */
  async function release() {
    TK.black();
    TK.pv.set({ kind: 'black' }, { ms: 0 });
    $$('.grid').forEach((g) => { g.textContent = ''; });
    await sleep(1600);
  }

  async function finish() {
    const S = TK.state;
    if (!total(S) && !S.event.name) { TK.toast('Chưa có gì để lưu: sự kiện đang trống.', 'warn'); return; }
    if (!S.event.name && !(await rename(true))) return;
    const ok = await TK.confirmBox('Lưu & kết thúc sự kiện',
      `"${S.event.name}" gồm ${counts(S)}.\n\nToàn bộ sẽ được cất vào thư mục SuKien, sau đó tool được dọn sạch để chuẩn bị sự kiện khác. Nhạc và cài đặt giữ nguyên. Màn show sẽ chuyển sang màn đen và nhạc đang phát sẽ dừng.`, 'Lưu & kết thúc');
    if (!ok) return;
    const snap = JSON.parse(JSON.stringify(S));
    snap.runtime = { live: null };
    TK.progress('Đang lưu sự kiện…');
    await release();
    let r;
    try { r = await api.eventArchive(S.event.name, snap); }
    catch (e) {
      await TK.dialog({ title: 'Chưa lưu được sự kiện', text: e.message + '\n\nKhông có gì bị xoá. Tool sẽ nạp lại như cũ.', cancel: null });
      return reloadNow();
    }
    TK.state = TK.normalize({ theme: S.theme, settings: S.settings, music: S.music });
    try { await api.saveState(TK.state); } catch {}
    await TK.dialog({ title: 'Đã lưu sự kiện', text: `Đã cất trọn bộ vào:\n${r.path}\n\nTool đã sẵn sàng cho sự kiện mới.`, ok: 'Bắt đầu sự kiện mới', cancel: null });
    reloadNow();
  }

  async function reopen() {
    if (total(TK.state)) { TK.toast('Hãy "Lưu & kết thúc" sự kiện đang mở trước khi mở lại sự kiện khác.', 'warn', 7000); return; }
    let list = [];
    try { list = await api.eventList(); } catch (e) { TK.toast(e.message, 'err'); return; }
    if (!list.length) { TK.toast('Chưa có sự kiện nào được lưu.', 'warn'); return; }
    const r = await TK.dialog({
      title: 'Mở lại sự kiện đã lưu', text: 'Video, ảnh, slide và cấu hình của sự kiện sẽ được đưa trở lại tool.', ok: 'Mở lại',
      select: { value: list[0].dir, options: list.map((e) => ({ value: e.dir, label: `${e.name} — lưu ${new Date(e.savedAt).toLocaleDateString('vi-VN')} (${e.decks} slide, ${e.banners} banner, ${e.videos} video)` })) },
    });
    if (!r) return;
    try {
      const st = (await api.eventRestore(r.select)).state, S = TK.state;
      TK.state = TK.normalize(Object.assign({}, st, { theme: S.theme, settings: S.settings, music: S.music, runtime: { live: null } }));
      await api.saveState(TK.state);
      reloadNow();
    } catch (e) { TK.toast(e.message, 'err', 9000); }
  }

  function init() {
    label();
    $('#btnEvent').onclick = (ev) => {
      if (!TK.state.event.name && !total(TK.state)) {
        return TK.menu(ev, [
          { label: 'Tạo sự kiện mới', run: () => rename(true) },
          { label: 'Mở lại sự kiện đã lưu', run: reopen },
          { label: 'Mở thư mục các sự kiện đã lưu', run: () => api.openFolder('events') },
        ]);
      }
      TK.menu(ev, [
        { label: 'Lưu & kết thúc sự kiện', run: finish },
        { label: TK.state.event.name ? 'Đổi tên sự kiện' : 'Đặt tên sự kiện', run: () => rename(!TK.state.event.name) },
        '-',
        { label: 'Mở thư mục các sự kiện đã lưu', run: () => api.openFolder('events') },
      ]);
    };
  }

  TK.event = { init, finish, reopen, label };
})();
