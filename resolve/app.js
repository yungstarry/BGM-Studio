/* BGM Studio inside DaVinci Resolve: a window with the website in it, a folder for the finished sounds, and the bridge
   to the timeline. The page has no access to the computer by itself: it can only ask for what preload.js offers. */
'use strict';
const { app, BrowserWindow, Menu, dialog, ipcMain, protocol, screen, session, shell } = require('electron');
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const bridgeTo = require('./bridge.js');

const ID = 'com.bgmstudio.resolve', HOME = 'bgm://app/', TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.md': 'text/plain', '.txt': 'text/plain' };
const SAFE = "default-src 'self' blob: data:; script-src 'self' 'unsafe-inline' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' blob: data:; object-src 'none'; base-uri 'none'; form-action 'none'";

module.exports = function start({ site, plugin }) {
  app.setName('BGM Studio for Resolve');
  app.setPath('userData', process.env.BGM_RESOLVE_DATA || path.join(app.getPath('appData'), 'BGM Studio for Resolve')); // Resolve's extensions would all share one folder otherwise
  if (!app.requestSingleInstanceLock()) { app.quit(); return; } // it is open already: that window comes to the front
  app.commandLine.appendSwitch('js-flags', '--expose-gc'); // so the page can give memory back as soon as a song is recorded
  protocol.registerSchemesAsPrivileged([{ scheme: 'bgm', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);
  let win = null;

  // ------------------------------------------------------------------ what it remembers
  const NOTE = path.join(app.getPath('userData'), 'extension.json');
  let S = { folder: '', top: false, bounds: null, placed: {} };
  try { S = Object.assign(S, JSON.parse(fs.readFileSync(NOTE, 'utf8'))); } catch (e) { /* the first time */ }
  const keep = () => { try { fs.mkdirSync(path.dirname(NOTE), { recursive: true }); fs.writeFileSync(NOTE + '.new', JSON.stringify(S)); fs.renameSync(NOTE + '.new', NOTE); } catch (e) { console.error(e); } };

  // ------------------------------------------------------------------ Resolve
  /** Asks Resolve's own script program which timeline is open. Gives null where scripts are switched off. */
  const SCRIPT = [path.join(process.env.ProgramFiles || 'C:/Program Files', 'Blackmagic Design', 'DaVinci Resolve', 'fuscript.exe'), '/Applications/DaVinci Resolve/DaVinci Resolve.app/Contents/Libraries/Fusion/fuscript'].find((f) => fs.existsSync(f));
  const current = () => new Promise((res) => {
    if (!SCRIPT || process.env.BGM_RESOLVE_FAKE) { res(null); return; }
    let out = ''; const p = spawn(SCRIPT, ['-l', 'lua', path.join(__dirname, 'current.lua')], { windowsHide: true }), clock = setTimeout(() => p.kill(), 8000);
    p.stdout.on('data', (d) => { out += d; }); p.on('error', () => { clearTimeout(clock); res(null); }); p.on('close', () => { clearTimeout(clock); const m = /CURRENT\t(\S+)/.exec(out); res(m && m[1]); });
  });
  const load = () => require(process.env.BGM_RESOLVE_FAKE || path.join(plugin, 'WorkflowIntegration.node')); // (the tests stand in for Resolve)
  const bridge = bridgeTo({ load, id: ID, current, quit: () => app.quit() });

  // ------------------------------------------------------------------ files
  const clean = (s) => String(s).replace(/[\u0000-\u001f\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 150);
  const folder = () => S.folder || path.join(app.getPath('music'), 'BGM Studio');
  /** Seconds of a WAV file, from its header. */
  function lengthOf(b) { let at = 12, rate = 0; while (at + 8 <= b.length) { const k = b.toString('latin1', at, at + 4), n = b.readUInt32LE(at + 4); if (k === 'fmt ') rate = b.readUInt32LE(at + 16); if (k === 'data') return rate ? Math.min(n, b.length - at - 8) / rate : 0; at += 8 + n + (n % 2); } return 0; }
  /** Saves finished files. One that is there already is never written over: a timeline may be using it. The same sound again is the same file. */
  async function save({ files, project }) {
    const dir = project ? path.join(folder(), clean(project) || 'Project') : folder(), out = []; await fs.promises.mkdir(dir, { recursive: true });
    for (const f of files) {
      const ext = path.extname(f.name).toLowerCase(); if (!['.wav', '.json'].includes(ext)) throw new Error('Only sounds and backups can be saved.');
      const base = clean(f.name.slice(0, -ext.length)) || 'BGM Studio', data = Buffer.from(f.data);
      for (let n = 1; ; n++) {
        const file = path.join(dir, base + (n > 1 ? ` (${n})` : '') + ext), was = await fs.promises.stat(file).catch(() => null);
        if (was) { if (was.size === data.length && data.equals(await fs.promises.readFile(file))) { out.push({ file, seconds: lengthOf(data) }); break; } continue; }
        await fs.promises.writeFile(file + '.part', data); await fs.promises.rename(file + '.part', file); out.push({ file, seconds: lengthOf(data) }); break;
      }
    }
    return { files: out, folder: dir };
  }

  // ------------------------------------------------------------------ what the page may ask for
  const asks = {
    state: (o) => bridge.state({ all: !(o && o.quick), sure: !!(o && o.sure), placed: S.placed }),
    save,
    async place(o) {
      const r = await bridge.place(o).catch((e) => { // a swap that didn't work: the old song is there again, as a new clip
        const was = e.back && e.back.length && (S.placed[o.timeline] || []).find((p) => p.items.some((k) => o.swap.includes(k))); if (was) { was.items = e.back; keep(); } throw e;
      }), l = (S.placed[r.timeline] || []).filter((p) => !(o.swap || []).some((k) => p.items.includes(k)));
      if (o.song) { S.placed[r.timeline] = l.concat({ id: String(o.song.id), name: String(o.song.name), items: r.items, apart: !!o.song.apart }).slice(-40); const all = Object.keys(S.placed); if (all.length > 60) delete S.placed[all[0]]; keep(); }
      return r;
    },
    async remove(o) { const n = await bridge.remove(o); if (S.placed[o.timeline]) { S.placed[o.timeline] = S.placed[o.timeline].filter((p) => !p.items.some((k) => o.items.includes(k))); keep(); } return n; },
    about: () => ({ folder: folder(), name: path.basename(folder()), top: S.top }),
    async pick() { const r = await dialog.showOpenDialog(win, { title: 'Where should BGM Studio keep its sounds?', defaultPath: folder(), properties: ['openDirectory', 'createDirectory'] }); if (r.canceled || !r.filePaths[0]) return null; S.folder = r.filePaths[0]; keep(); return asks.about(); },
    async show() { await fs.promises.mkdir(folder(), { recursive: true }); const e = await shell.openPath(folder()); if (e) throw new Error(e); },
    top(on) { S.top = !!on; win.setAlwaysOnTop(S.top); keep(); return S.top; },
  };
  for (const [name, fn] of Object.entries(asks)) ipcMain.handle('bgm:' + name, async (e, arg) => {
    if (!e.senderFrame || !e.senderFrame.url.startsWith(HOME)) return { error: 'Not allowed' };
    try { return { value: await fn(arg) }; } catch (x) { if (!x.code || !/^[A-Z]+$/.test(x.code)) console.error(x); return { error: x.message, code: x.code }; }
  });

  // ------------------------------------------------------------------ the window
  /** The website's files, with the few lines that make it an extension put in at the end. */
  async function serve(req) {
    const url = new URL(req.url); let name = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
    if (url.host !== 'app' || !/^(index\.html|manifest\.webmanifest|resolve\/page\.(js|css)|(css|js|icons|samples)\/[\w.-]+)$/.test(name)) return new Response('Not here', { status: 404 });
    let body; try { body = await fs.promises.readFile(path.join(site, name)); } catch (e) { return new Response('Not here', { status: 404 }); }
    if (name === 'index.html') body = body.toString('utf8').replace('</head>', '  <link rel="stylesheet" href="resolve/page.css">\n</head>').replace(/(\s*<script>MG\.start\()/, '\n  <script src="resolve/page.js"></script>$1');
    return new Response(body, { headers: { 'Content-Type': (TYPES[path.extname(name)] || 'application/octet-stream') + '; charset=utf-8', 'Content-Security-Policy': SAFE, 'Cache-Control': 'no-cache' } });
  }
  function open() {
    const b = S.bounds, on = b && screen.getAllDisplays().some(({ workArea: a }) => b.x + 100 > a.x && b.x < a.x + a.width - 100 && b.y + 20 > a.y && b.y < a.y + a.height - 60), room = screen.getPrimaryDisplay().workArea;
    win = new BrowserWindow(Object.assign({ width: Math.min(1360, room.width - 40), height: Math.min(860, room.height - 60) }, b ? { width: b.width, height: b.height } : {}, on ? { x: b.x, y: b.y } : {}, {
      minWidth: 360, minHeight: 480, show: false, backgroundColor: '#111112', title: 'BGM Studio', icon: path.join(site, 'icons', 'icon-192.png'), alwaysOnTop: S.top,
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, offscreen: !!process.env.BGM_RESOLVE_HIDDEN, backgroundThrottling: false, spellcheck: false },
    }));
    win.once('ready-to-show', () => { if (b && b.max) win.maximize(); if (!process.env.BGM_RESOLVE_HIDDEN) win.show(); });
    let clock = 0; const note = () => { clearTimeout(clock); clock = setTimeout(() => { if (win && !win.isDestroyed() && !win.isMinimized()) { S.bounds = Object.assign(win.getNormalBounds(), { max: win.isMaximized() }); keep(); } }, 500); };
    for (const ev of ['resize', 'move', 'maximize', 'unmaximize']) win.on(ev, note);
    win.on('closed', () => { win = null; });
    const page = win.webContents;
    page.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); else if (url === HOME + 'samples/CREDITS.md') dialog.showMessageBox(win, { title: 'Sources', message: 'Where the instruments come from', detail: fs.readFileSync(path.join(site, 'samples', 'CREDITS.md'), 'utf8').replace(/[#*`|]/g, '').slice(0, 6000) }); return { action: 'deny' }; });
    page.on('will-navigate', (e, url) => { if (!url.startsWith(HOME)) e.preventDefault(); });
    page.on('before-input-event', (e, k) => { if (k.type !== 'keyDown') return; if (k.key === 'F5' || (k.control && k.key.toLowerCase() === 'r')) { e.preventDefault(); page.reload(); } else if (k.key === 'F12') page.toggleDevTools(); });
    win.loadURL(HOME + 'index.html');
  }
  app.on('second-instance', () => { if (!win) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => bridge.close());
  app.whenReady().then(() => {
    Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }]) : null);
    protocol.handle('bgm', serve);
    session.defaultSession.setPermissionRequestHandler((_, what, ok) => ok(['clipboard-sanitized-write', 'clipboard-read'].includes(what)));
    open();
  });
};
