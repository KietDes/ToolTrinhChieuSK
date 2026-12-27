'use strict';
/* TKUP Show — máy chủ cục bộ (chỉ nghe trên 127.0.0.1).
   Giao diện chạy trong Microsoft Edge / Chrome ở chế độ cửa sổ ứng dụng.
   Mọi dữ liệu nằm trong thư mục "DuLieu" cạnh tool. Không dùng thư viện ngoài. */
const http = require('http');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { spawn, execFile } = require('child_process');

const PORT = Number(process.env.TKUP_PORT) || 47615;
const BASE = __dirname;
const SRC = path.join(BASE, 'src');
const DATA = process.env.TKUP_DATA ? path.resolve(BASE, process.env.TKUP_DATA) : path.join(BASE, 'DuLieu');
const MEDIA = path.join(DATA, 'media');
const LOGS = path.join(DATA, 'logs');
const EXPORTS = path.join(DATA, 'xuat');
const STATE_FILE = path.join(DATA, 'state.json');
const FEEDBACK_FILE = path.join(DATA, 'gop-y.jsonl');
const ORIGINS = [`http://127.0.0.1:${PORT}`, `http://localhost:${PORT}`];
const VERSION = (() => { try { return require('./package.json').version; } catch { return '1.0.0'; } })();

const DIRS = { music: 'nhac', banners: 'banner', videos: 'video', preshow: 'cho', slides: 'slide' };
const AUDIO = ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac', 'opus'];
const IMAGE = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'];
const VIDEO = ['mp4', 'm4v', 'webm', 'mov', 'mkv'];
const PPT = ['pptx', 'ppt', 'ppsx', 'pps', 'pptm'];
const EXT = { music: AUDIO, banners: IMAGE, videos: VIDEO, preshow: [...VIDEO, ...IMAGE] };
const MIME = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', svg: 'image/svg+xml', ico: 'image/x-icon',
  mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', flac: 'audio/flac', opus: 'audio/ogg',
  mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mkv: 'video/x-matroska', pdf: 'application/pdf',
};

const rel = (abs) => path.relative(BASE, abs).split(path.sep).join('/');
const abs = (r) => path.resolve(BASE, String(r || ''));
const inside = (p, root) => { const a = path.resolve(p), b = path.resolve(root); return a === b || a.startsWith(b + path.sep); };
const extOf = (p) => path.extname(p).slice(1).toLowerCase();
const natural = (a, b) => a.localeCompare(b, 'vi', { numeric: true, sensitivity: 'base' });
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const cleanName = (n) => path.basename(String(n || 'file')).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').slice(0, 180) || 'file';

/* ---------- Nhật ký ---------- */
function logLine(entry) {
  try {
    fs.mkdirSync(LOGS, { recursive: true });
    const d = new Date();
    const name = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.jsonl`;
    fs.appendFile(path.join(LOGS, name), JSON.stringify(entry) + '\n', () => {});
  } catch {}
}
const sysLog = (action, detail) => logLine({ ts: new Date().toISOString(), action, detail, src: 'server' });
process.on('uncaughtException', (e) => { sysLog('error', 'server: ' + (e && e.stack || e)); });
process.on('unhandledRejection', (e) => { sysLog('error', 'server-promise: ' + (e && e.stack || e)); });

/* ---------- Trạng thái ---------- */
async function loadState() {
  for (const f of [STATE_FILE, STATE_FILE + '.bak']) {
    try { return JSON.parse(await fsp.readFile(f, 'utf8')); } catch {}
  }
  // Lần chạy đầu: nạp sẵn thư mục "Nhạc sự kiện" nếu có.
  const st = { music: [] };
  try {
    const dir = path.join(BASE, 'Nhạc sự kiện');
    const files = (await fsp.readdir(dir)).filter((f) => AUDIO.includes(extOf(f))).sort(natural);
    st.music = files.map((f) => ({ id: uid(), name: path.basename(f, path.extname(f)), path: rel(path.join(dir, f)), loop: false, volume: 1 }));
  } catch {}
  return st;
}
let saveChain = Promise.resolve();
function saveState(json) {
  saveChain = saveChain.then(async () => {
    JSON.parse(json); // không ghi dữ liệu hỏng
    await fsp.mkdir(DATA, { recursive: true });
    const tmp = STATE_FILE + '.tmp';
    await fsp.writeFile(tmp, json, 'utf8');
    try { await fsp.copyFile(STATE_FILE, STATE_FILE + '.bak'); } catch {}
    await fsp.rename(tmp, STATE_FILE);
  }).catch((e) => sysLog('error', 'save-state: ' + e.message));
  return saveChain;
}

/* ---------- Tiện ích HTTP ---------- */
function send(res, code, body, headers) {
  const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(code, Object.assign({ 'Content-Type': typeof body === 'string' ? 'text/plain; charset=utf-8' : MIME.json, 'Cache-Control': 'no-store' }, headers));
  res.end(data);
}
function readBody(req, limit = 64 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('Dữ liệu quá lớn')); req.destroy(); } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
const readJson = async (req) => { const b = await readBody(req); return b.length ? JSON.parse(b.toString('utf8')) : {}; };

function sendFile(req, res, file, cache) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'Không tìm thấy');
    const headers = {
      'Content-Type': MIME[extOf(file)] || 'application/octet-stream',
      'Accept-Ranges': 'bytes', 'Cache-Control': cache || 'no-cache', 'Last-Modified': st.mtime.toUTCString(),
    };
    let start = 0, end = st.size - 1, code = 200;
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (m && (m[1] || m[2])) {
      if (m[1]) { start = Number(m[1]); if (m[2]) end = Math.min(end, Number(m[2])); }
      else start = Math.max(0, st.size - Number(m[2]));
      if (start > end || start >= st.size) return send(res, 416, '', { 'Content-Range': `bytes */${st.size}` });
      code = 206;
      headers['Content-Range'] = `bytes ${start}-${end}/${st.size}`;
    }
    headers['Content-Length'] = st.size ? end - start + 1 : 0;
    res.writeHead(code, headers);
    if (req.method === 'HEAD' || !st.size) return res.end();
    const stream = fs.createReadStream(file, { start, end });
    stream.on('error', () => res.destroy());
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  });
}

async function uniquePath(dir, name) {
  const ext = path.extname(name), stem = path.basename(name, ext);
  let p = path.join(dir, name), i = 2;
  while (fs.existsSync(p)) p = path.join(dir, `${stem} (${i++})${ext}`);
  return p;
}
/* Ghi nguyên luồng dữ liệu xuống đĩa: file nhập vào giữ đúng từng byte, không nén lại. */
function streamToFile(req, dest) {
  return new Promise((resolve, reject) => {
    const tmp = dest + '.part';
    const out = fs.createWriteStream(tmp);
    const fail = (e) => { out.destroy(); fs.unlink(tmp, () => {}); reject(e); };
    req.on('error', fail);
    req.on('aborted', () => fail(new Error('Bị ngắt giữa chừng')));
    out.on('error', fail);
    out.on('finish', () => fs.rename(tmp, dest, (e) => (e ? fail(e) : resolve())));
    req.pipe(out);
  });
}

/* ---------- PowerPoint → ảnh ---------- */
const PPT_SCRIPT = `param([string]$Src,[string]$OutDir,[int]$Width=3840)
$ErrorActionPreference='Stop'
try { $app = New-Object -ComObject PowerPoint.Application } catch { Write-Output 'NOPPT'; exit 3 }
$pres = $null
try {
  $pres = $app.Presentations.Open($Src, -1, 0, 0)
  $w = $pres.PageSetup.SlideWidth; $h = $pres.PageSetup.SlideHeight
  $H = [int][math]::Round($Width * $h / $w)
  $n = 0
  foreach ($s in $pres.Slides) {
    if ($s.SlideShowTransition.Hidden -eq -1) { continue }
    $n++
    $s.Export((Join-Path $OutDir ('{0:D4}.png' -f $n)), 'PNG', $Width, $H)
    Write-Output "PAGE $n"
  }
} finally {
  if ($pres) { $pres.Close() }
  if ($app.Presentations.Count -eq 0) { $app.Quit() }
  [void][Runtime.InteropServices.Marshal]::ReleaseComObject($app)
}
`;
function exportPptx(src, outDir) {
  return new Promise((resolve, reject) => {
    const ps1 = path.join(DATA, '_app', 'pptx-export.ps1');
    fs.mkdirSync(path.dirname(ps1), { recursive: true });
    fs.writeFileSync(ps1, '\ufeff' + PPT_SCRIPT, 'utf8');
    const ps = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', ps1, '-Src', src, '-OutDir', outDir, '-Width', '3840'], { windowsHide: true });
    let out = '', err = '';
    const timer = setTimeout(() => { try { ps.kill(); } catch {} reject(new Error('PowerPoint phản hồi quá lâu (quá 10 phút).')); }, 600000);
    ps.stdout.on('data', (d) => {
      out += d;
      const m = /PAGE (\d+)\s*$/.exec(out.trim());
      if (m) push('progress', `Đang xuất slide ${m[1]} từ PowerPoint…`);
    });
    ps.stderr.on('data', (d) => { err += d; });
    ps.on('error', (e) => { clearTimeout(timer); reject(e); });
    ps.on('close', (code) => {
      clearTimeout(timer);
      if (out.includes('NOPPT')) reject(new Error('Máy này chưa cài PowerPoint. Hãy xuất file sang PDF (File → Export → PDF) rồi nhập file PDF.'));
      else if (code !== 0) reject(new Error('Không xuất được slide: ' + (err.trim().split('\n')[0] || 'mã lỗi ' + code)));
      else resolve();
    });
  });
}
const deckDirOk = (dir) => inside(dir, path.join(MEDIA, DIRS.slides)) && path.resolve(dir) !== path.resolve(path.join(MEDIA, DIRS.slides));
async function listPages(dir) {
  return (await fsp.readdir(dir)).filter((f) => IMAGE.includes(extOf(f)) && !f.startsWith('t_')).sort(natural);
}

/* ---------- Trình duyệt ---------- */
function findBrowser() {
  const roots = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean);
  const names = ['Microsoft\\Edge\\Application\\msedge.exe', 'Google\\Chrome\\Application\\chrome.exe'];
  for (const n of names) for (const r of roots) { const p = path.join(r, n); if (fs.existsSync(p)) return p; }
  return null;
}
function openWindow(page, extra = []) {
  const url = `http://127.0.0.1:${PORT}/app/${page}`;
  const exe = findBrowser();
  const child = exe
    ? spawn(exe, [`--app=${url}`, ...extra], { detached: true, stdio: 'ignore' })
    : spawn('cmd.exe', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true });
  child.on('error', (e) => sysLog('error', 'Không mở được trình duyệt: ' + e.message));
  child.unref();
  return !!exe;
}
function externalScreen() {
  return new Promise((resolve) => {
    const cmd = "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Screen]::AllScreens | ForEach-Object { '{0}|{1}|{2}|{3}|{4}' -f $_.Primary,$_.Bounds.X,$_.Bounds.Y,$_.Bounds.Width,$_.Bounds.Height }";
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { windowsHide: true, timeout: 8000 }, (err, out) => {
      if (err) return resolve(null);
      const screens = String(out).trim().split(/\r?\n/).map((l) => l.trim().split('|')).filter((a) => a.length === 5)
        .map((a) => ({ primary: a[0] === 'True', x: +a[1], y: +a[2], w: +a[3], h: +a[4] }));
      resolve(screens.find((s) => !s.primary) || null);
    });
  });
}

/* ---------- Kênh sự kiện (tiến trình → bảng điều khiển) ---------- */
const clients = new Set();
let everConnected = false, quitTimer = null;
function push(event, data) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const c of clients) { try { c.write(msg); } catch {} }
}
function armQuit(ms) {
  clearTimeout(quitTimer);
  if (process.env.TKUP_KEEP) return;
  quitTimer = setTimeout(() => {
    if (clients.size) return;
    sysLog('app', 'Không còn bảng điều khiển nào mở — tắt máy chủ');
    process.exit(0);
  }, ms);
}

/* ---------- API ---------- */
const api = {
  'GET /api/init': async () => ({ state: await loadState(), baseUrl: '/files/', dataDir: DATA, version: VERSION }),
  'POST /api/state': async (req) => { await saveState((await readBody(req)).toString('utf8')); return { ok: true }; },
  'POST /api/upload': async (req, q) => {
    const cat = q.get('cat'), name = cleanName(q.get('name')), ext = extOf(name);
    let dest;
    if (cat === 'deck') {
      const dir = abs(q.get('dir'));
      if (!deckDirOk(dir)) throw new Error('Đường dẫn không hợp lệ');
      if (![...IMAGE, ...PPT, 'pdf'].includes(ext)) throw new Error('Định dạng không hỗ trợ');
      await fsp.mkdir(dir, { recursive: true });
      dest = path.join(dir, name);
    } else {
      if (!EXT[cat]) throw new Error('Loại không hợp lệ');
      if (!EXT[cat].includes(ext)) throw new Error('Định dạng không hỗ trợ');
      const dir = path.join(MEDIA, DIRS[cat]);
      await fsp.mkdir(dir, { recursive: true });
      dest = await uniquePath(dir, name);
    }
    await streamToFile(req, dest);
    return { name: path.basename(name, path.extname(name)), file: path.basename(dest), path: rel(dest), kind: VIDEO.includes(ext) ? 'video' : IMAGE.includes(ext) ? 'image' : AUDIO.includes(ext) ? 'audio' : 'doc' };
  },
  'POST /api/deck/new': async () => {
    const id = uid(), dir = path.join(MEDIA, DIRS.slides, id);
    await fsp.mkdir(dir, { recursive: true });
    return { id, dir: rel(dir) };
  },
  'POST /api/deck/pptx': async (req) => {
    const { dir, file } = await readJson(req);
    const d = abs(dir);
    if (!deckDirOk(d)) throw new Error('Đường dẫn không hợp lệ');
    try { await exportPptx(path.join(d, cleanName(file)), d); } finally { push('progress', null); }
    return { pages: await listPages(d) };
  },
  'POST /api/deck/gslides': async (req) => {
    const { url } = await readJson(req);
    const m = /\/presentation\/d\/([\w-]+)/.exec(String(url || ''));
    if (!m) throw new Error('Link không phải Google Slides. Với Canva: bấm Chia sẻ → Tải xuống → PDF hoặc PPTX rồi nhập file.');
    const res = await fetch(`https://docs.google.com/presentation/d/${m[1]}/export/pdf`, { redirect: 'follow' });
    if (!res.ok || !(res.headers.get('content-type') || '').includes('pdf')) throw new Error('Không tải được. Hãy bật chia sẻ "Bất kỳ ai có đường liên kết" cho file Google Slides.');
    const id = uid(), dir = path.join(MEDIA, DIRS.slides, id);
    await fsp.mkdir(dir, { recursive: true });
    await fsp.writeFile(path.join(dir, 'nguon.pdf'), Buffer.from(await res.arrayBuffer()));
    return { id, dir: rel(dir), pdf: rel(path.join(dir, 'nguon.pdf')) };
  },
  'POST /api/remove': async (req) => {
    const p = abs((await readJson(req)).rel);
    // Chỉ xoá file tool tự chép vào thư viện; file gốc bên ngoài không bao giờ bị đụng.
    if (!inside(p, MEDIA) || path.resolve(p) === path.resolve(MEDIA)) return { ok: false };
    try { await fsp.rm(p, { recursive: true, force: true }); return { ok: true }; } catch { return { ok: false }; }
  },
  'POST /api/check': async (req) => ({ ok: ((await readJson(req)).rels || []).map((r) => fs.existsSync(abs(r))) }),
  'POST /api/export': async (req) => {
    const { name, content } = await readJson(req);
    await fsp.mkdir(EXPORTS, { recursive: true });
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const n = cleanName(name), p = path.join(EXPORTS, `${path.basename(n, path.extname(n))}_${stamp}${path.extname(n)}`);
    await fsp.writeFile(p, '\ufeff' + String(content || ''), 'utf8');
    spawn('explorer.exe', ['/select,', p], { detached: true, stdio: 'ignore' }).unref();
    return { path: p };
  },
  'POST /api/open': async (req) => {
    const which = (await readJson(req)).which;
    const p = which === 'logs' ? LOGS : which === 'media' ? MEDIA : DATA;
    await fsp.mkdir(p, { recursive: true });
    spawn('explorer.exe', [p], { detached: true, stdio: 'ignore' }).unref();
    return { ok: true };
  },
  'POST /api/log': async (req) => { logLine(await readJson(req)); return { ok: true }; },
  'POST /api/feedback': async (req) => {
    await fsp.mkdir(DATA, { recursive: true });
    await fsp.appendFile(FEEDBACK_FILE, JSON.stringify(await readJson(req)) + '\n', 'utf8');
    return { ok: true };
  },
  'GET /api/feedback': async () => {
    try {
      return { list: (await fsp.readFile(FEEDBACK_FILE, 'utf8')).split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean) };
    } catch { return { list: [] }; }
  },
  'POST /api/output/open': async () => {
    const s = await externalScreen();
    const args = s ? [`--window-position=${s.x},${s.y}`, `--window-size=${s.w},${s.h}`] : ['--window-size=1280,760'];
    openWindow('output.html', args);
    sysLog('output', s ? `Mở màn show trên màn hình phụ (${s.w}x${s.h})` : 'Mở màn show dạng cửa sổ');
    return { external: !!s };
  },
};

const server = http.createServer(async (req, res) => {
  try {
    const host = req.headers.host || '';
    if (host !== `127.0.0.1:${PORT}` && host !== `localhost:${PORT}`) return send(res, 403, 'Từ chối');
    const u = new URL(req.url, `http://${host}`);
    const p = decodeURIComponent(u.pathname);
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      // Chặn trang web khác trên máy gọi vào tool.
      if (!ORIGINS.includes(req.headers.origin || '')) return send(res, 403, 'Từ chối');
    }
    if (p === '/') return send(res, 302, '', { Location: '/app/control.html' });
    if (p === '/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      res.write('retry: 1500\n\n');
      clients.add(res);
      everConnected = true;
      clearTimeout(quitTimer);
      req.on('close', () => { clients.delete(res); if (!clients.size) armQuit(25000); });
      return;
    }
    if (p.startsWith('/app/')) {
      const f = path.join(SRC, p.slice(5));
      if (!inside(f, SRC)) return send(res, 403, 'Từ chối');
      return sendFile(req, res, f, 'no-cache');
    }
    if (p.startsWith('/files/')) {
      const f = abs(p.slice(7)), ext = extOf(f);
      if (!inside(f, BASE) || !(AUDIO.includes(ext) || IMAGE.includes(ext) || VIDEO.includes(ext) || ext === 'pdf')) return send(res, 403, 'Từ chối');
      return sendFile(req, res, f, 'no-cache');
    }
    const h = api[`${req.method} ${p}`];
    if (!h) return send(res, 404, 'Không tìm thấy');
    send(res, 200, await h(req, u.searchParams));
  } catch (e) {
    sysLog('error', `${req.method} ${req.url}: ${e && e.message}`);
    if (!res.headersSent) send(res, 500, { error: String(e && e.message || e) });
    else res.destroy();
  }
});
server.requestTimeout = 0; // cho phép chép video rất lớn
server.headersTimeout = 60000;

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    // Tool đang chạy sẵn: chỉ cần mở lại bảng điều khiển.
    if (!process.env.TKUP_NO_BROWSER) openWindow('control.html');
    setTimeout(() => process.exit(0), 500);
  } else { console.error(e); process.exit(1); }
});
server.listen(PORT, '127.0.0.1', () => {
  fs.mkdirSync(DATA, { recursive: true });
  sysLog('app', `Khởi động bản ${VERSION} — dữ liệu tại ${DATA}`);
  console.log(`TKUP Show đang chạy tại http://127.0.0.1:${PORT}`);
  console.log('Giữ cửa sổ này mở trong suốt sự kiện. Đóng bảng điều khiển thì tool tự tắt.');
  if (!process.env.TKUP_NO_BROWSER) openWindow('control.html', ['--start-maximized']);
  if (!everConnected) armQuit(180000);
  setInterval(() => push('ping', Date.now()), 5000);
});
