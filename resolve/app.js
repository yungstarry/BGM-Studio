/* BGM Studio inside DaVinci Resolve: a window with the website in it, a folder for the finished sounds, and the bridge
   to the timeline. The page has no access to the computer by itself: it can only ask for what preload.js offers. */
'use strict';
const { app, BrowserWindow, Menu, dialog, ipcMain, protocol, screen, session, shell } = require('electron');
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const bridgeTo = require('./bridge.js'), { part, rows } = require('./sounds.js'), { projects, same } = require('./projects.js'), cursor = require('./cursor.js'), library = require('./library.js'), alone = require('./alone.js');

const ID = 'com.bgmstudio.resolve', HOME = 'bgm://app/', TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.md': 'text/plain', '.txt': 'text/plain' };
const SAFE = "default-src 'self' blob: data:; script-src 'self' 'unsafe-inline' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' blob: data:; object-src 'none'; base-uri 'none'; form-action 'none'";

module.exports = function start({ site, plugin }) {
  app.setName('BGM Studio for Resolve');
  app.setPath('userData', process.env.BGM_RESOLVE_DATA || path.join(app.getPath('appData'), 'BGM Studio for Resolve')); // Resolve's extensions would all share one folder otherwise
  const one = alone(app); try { if (!one.first()) { app.quit(); return; } } catch (e) { dialog.showErrorBox('BGM Studio can’t open', e.message); app.exit(1); return; } // it is open already: that window comes to the front
  app.commandLine.appendSwitch('js-flags', '--expose-gc'); // so the page can give memory back as soon as a song is recorded
  protocol.registerSchemesAsPrivileged([{ scheme: 'bgm', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);
  let win = null;

  // ------------------------------------------------------------------ what it remembers
  const NOTE = path.join(app.getPath('userData'), 'extension.json');
  let S = { folder: '', top: false, bounds: null, placed: {}, made: {}, sets: {} }; // sets: the user's own sounds that were put on a timeline together, for each timeline
  try { S = Object.assign(S, JSON.parse(fs.readFileSync(NOTE, 'utf8'))); delete S.levels; } catch (e) { /* the first time */ }
  const keep = () => { try { fs.mkdirSync(path.dirname(NOTE), { recursive: true }); fs.writeFileSync(NOTE + '.new', JSON.stringify(S)); fs.renameSync(NOTE + '.new', NOTE); } catch (e) { console.error(e); } };

  // ------------------------------------------------------------------ Resolve
  /** Runs one of our scripts in Resolve's own script program. Gives all it said if it came as far as `word`, or null, also where scripts are switched off. */
  const SCRIPT = [path.join(process.env.ProgramFiles || 'C:/Program Files', 'Blackmagic Design', 'DaVinci Resolve', 'fuscript.exe'), '/Applications/DaVinci Resolve/DaVinci Resolve.app/Contents/Libraries/Fusion/fuscript'].find((f) => fs.existsSync(f));
  const after = (text, word) => { const m = new RegExp(word + '\\t(\\S+)').exec(text || ''); return m && m[1]; };
  const script = (file, word, limit, env = {}) => new Promise((res) => {
    if (!SCRIPT || process.env.BGM_RESOLVE_FAKE) { res(null); return; }
    let out = ''; const p = spawn(SCRIPT, ['-l', 'lua', path.join(__dirname, file)], { windowsHide: true, env: Object.assign({}, process.env, env) }), clock = setTimeout(() => p.kill(), limit);
    p.stdout.setEncoding('utf8').on('data', (d) => { out += d; }); p.on('error', () => { clearTimeout(clock); res(null); }); p.on('close', () => { clearTimeout(clock); res(after(out, word) && out); });
  });
  /** Which timeline is open. */
  const current = async () => after(await script('current.lua', 'CURRENT', 8000), 'CURRENT');
  /** The volume and the fades of every clip, which only such a script can get out of Resolve. The file it writes is read and thrown away.
      all: and everything else about the clips (rows), in the same go. */
  async function told(all) {
    if (process.env.BGM_RESOLVE_FAKE) return require(process.env.BGM_RESOLVE_FAKE).told(all);
    const file = path.join(app.getPath('temp'), `bgm-studio-${process.pid}.otio`);
    try { const out = await script('levels.lua', 'WRITTEN', 25000, Object.assign({ BGM_OUT: file }, all ? { BGM_CLIPS: '1' } : {})); return out ? { id: after(out, 'WRITTEN'), text: await fs.promises.readFile(file, 'utf8'), rows: all ? rows(out) : null } : null; } finally { fs.promises.rm(file, { force: true }).catch(() => {}); }
  }
  const load = () => require(process.env.BGM_RESOLVE_FAKE || path.join(plugin, 'WorkflowIntegration.node')); // (the tests stand in for Resolve)
  const bridge = bridgeTo({ load, id: ID, current, told, quit: () => { one.end(3000); app.quit(); } });

  // ------------------------------------------------------------------ files
  const clean = (s) => String(s).replace(/[\u0000-\u001f\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 150);
  const OURS = process.env.BGM_RESOLVE_FAKE ? path.join(app.getPath('userData'), 'BGM Studio') : path.join(app.getPath('music'), 'BGM Studio'), folder = () => S.folder || OURS; // (the tests never see the real one)
  /** Seconds of a WAV file, from its header. */
  function lengthOf(b) { let at = 12, rate = 0; while (at + 8 <= b.length) { const k = b.toString('latin1', at, at + 4), n = b.readUInt32LE(at + 4); if (k === 'fmt ') rate = b.readUInt32LE(at + 16); if (k === 'data') return rate ? Math.min(n, b.length - at - 8) / rate : 0; at += 8 + n + (n % 2); } return 0; }
  /** Saves finished files. One that is there already is never written over: a timeline may be using it. The same sound again is the same file. */
  async function save({ files, project, inside }) {
    const dir = path.join(folder(), project ? clean(project) || 'Project' : '', inside === 'Levels' ? inside : ''), out = []; await fs.promises.mkdir(dir, { recursive: true });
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

  /** How much a copy was turned up or down, from its name: “Song (-17.5 dB).wav”. */
  const gainOf = (file) => { const m = /\((-?[\d.]+) dB\)(?: \(\d+\))?\.\w+$/.exec(file); return m ? +m[1] : null; };
  const elsewhere = () => projects(['BGM Studio', path.basename(folder())], HOMES(), process.env.BGM_RESOLVE_LIBRARY ? [process.env.BGM_RESOLVE_LIBRARY] : null);
  /** Of these files the ones that are copies of ours, in a folder “Levels” of ours, with a level in their name, and that no other project uses. id: the open project. */
  async function idle(files, id) {
    const far = new Set(); for (const p of (await elsewhere()).projects) if (p.id !== id) for (const f of p.used.keys()) far.add(f);
    const out = [], home = path.resolve(folder()).toLowerCase() + path.sep;
    for (const file of new Set(files.concat(S.rest || []))) { const p = path.resolve(file); if (gainOf(p) == null || path.basename(path.dirname(p)) !== 'Levels' || !p.toLowerCase().startsWith(home) || far.has(same(p))) continue; const st = await fs.promises.stat(p).catch(() => null); if (st && st.isFile()) out.push({ file, size: st.size }); }
    return out;
  }
  // every sound we made, and where it is used
  const HOMES = () => { const l = [folder(), OURS], out = new Map(); for (const d of l) if (!out.has(same(d))) out.set(same(d), d); return [...out.values()]; };
  const EFFECT = /( #\d+\b| 24-bit 48k( \(\d+\))?\.wav$)/i, MUSIC = /( \d+bpm \d+m\d\ds #\d+| cut #\d+)/i;
  /** Our files: {file, name, dir, kind: music | effects | copies, sure (its name is one of ours), size, at}. */
  async function ours() {
    const out = [], own = same(OURS);
    const walk = async (dir, deep) => {
      for (const x of await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => [])) {
        const file = path.join(dir, x.name); if (x.isDirectory()) { if (deep < 2) await walk(file, deep + 1); continue; } if (!x.isFile() || !/\.wav(\.part)?$/i.test(x.name)) continue;
        const copy = path.basename(dir) === 'Levels' && gainOf(x.name) != null, kind = copy ? 'copies' : MUSIC.test(x.name) ? 'music' : 'effects', sure = copy || kind === 'music' || EFFECT.test(x.name) || /\.part$/i.test(x.name); if (!sure && !(same(dir) + path.sep).startsWith(own + path.sep)) continue; // in a folder of the user's own, only what is certainly ours
        const st = await fs.promises.stat(file).catch(() => null); if (st && !(/\.part$/i.test(x.name) && Date.now() - st.mtimeMs < 6e5)) out.push({ file, name: x.name,  dir, kind, sure, size: st.size, at: st.mtimeMs });
      }
    };
    for (const h of HOMES()) await walk(h, 0); const once = new Map(out.map((x) => [same(x.file), x])); return [...once.values()];
  }
  /** All of them with where each is used: used = [{project, spots: [timelines], copy (its level copy is there, not itself)}]. */
  async function survey() {
    const all = await ours(), by = new Map(all.map((x) => [same(x.file), x])), homes = HOMES(); let mute = false; const [live, rest] = await Promise.all([bridge.usage({ same, ours: (f) => by.has(f) }).catch((e) => { if (!e.code) console.error(e); mute = e.code !== 'PROJECT'; return null; }), elsewhere()]); // mute: Resolve has a project open, but doesn't say what is in it
    const list = rest.projects.map((p) => (live && p.id && p.id === live.id ? Object.assign({}, p, { used: new Map([...live.used, ...p.used]) }) : p)); if (live && !rest.projects.some((p) => p.id && p.id === live.id)) list.unshift(live); // the open project: what is saved, and what Resolve counts right now
    for (const x of all) { const f = same(x.file); x.used = []; for (const p of list) { const s = p.used.get(f); if (s) x.used.push({ project: p.name, spots: [...s] }); else if (p.bytes && p.bytes.includes(Buffer.from(x.name).toString('latin1').toLowerCase())) x.used.push({ project: p.name, spots: [] }); } }
    for (const [copy, m] of Object.entries(S.made)) { const c = by.get(same(copy)), src = by.get(same(m.file)); if (c && src && c !== src) for (const u of c.used) if (!u.copy && !src.used.some((v) => v.project === u.project && !v.copy)) { const v = src.used.find((q) => q.project === u.project); if (v) v.spots = [...new Set(v.spots.concat(u.spots))]; else src.used.push({ project: u.project, spots: u.spots.slice(), copy: true }); } } // without it the level of that copy couldn't be changed or put back any more
    const dirs = new Map(); for (const x of all) { const d = dirs.get(same(x.dir)) || { dir: x.dir, home: homes.find((h) => (same(x.dir) + path.sep).startsWith(same(h) + path.sep)), count: 0, bytes: 0 }; d.count++; d.bytes += x.size; dirs.set(same(x.dir), d); }
    return { files: all, open: live ? live.name : null, mute, checked: rest.checked, blind: rest.blind, server: rest.server, folders: [...dirs.values()].map((d) => ({ dir: d.dir, name: [path.basename(d.home), ...path.relative(d.home, d.dir).split(path.sep)].filter(Boolean).join(' / '), count: d.count, bytes: d.bytes })).sort((a, b) => (a.name < b.name ? -1 : 1)) };
  }
  /** To the Recycle Bin. (The tests don't fill it: there a file goes for good, but only one of their own.) */
  async function trash(file) {
    if (!process.env.BGM_RESOLVE_FAKE) return shell.trashItem(path.resolve(file));
    if (!(same(file) + path.sep).startsWith(same(app.getPath('temp')) + path.sep)) throw new Error('Not a file of the test'); return fs.promises.unlink(file);
  }

  // ------------------------------------------------------------------ what the page may ask for
  // the user's own sounds: folders of theirs, which are only read
  const FAKE = process.env.BGM_RESOLVE_FAKE, within = (d, h) => (same(d) + path.sep).startsWith(same(h) + path.sep);
  const own = library({ note: path.join(app.getPath('userData'), 'library.json'), others: FAKE ? [process.env.BGM_RESOLVE_SOUNDS].filter(Boolean) : [path.join(app.getPath('appData'), 'AdorSFX_Resolve_Data', 'config.json')], ours: (d) => HOMES().some((h) => within(d, h)) });
  /** Asks for a folder. at: where to begin looking. */
  async function choose(title, at) { if (FAKE) return require(FAKE).pick(); const r = await dialog.showOpenDialog(win, Object.assign({ title, properties: ['openDirectory'] }, at ? { defaultPath: at } : {})); return r.canceled || !r.filePaths[0] ? null : r.filePaths[0]; }
  let turning = false;
  /** A small dark strip at the top of the screen, which can't be clicked. */
  function strip() {
    const a = screen.getPrimaryDisplay().workArea, w = 460, b = new BrowserWindow({ x: Math.round(a.x + (a.width - w) / 2), y: a.y + 4, width: w, height: 40, show: false, frame: false, resizable: false, focusable: false, skipTaskbar: true, alwaysOnTop: true, hasShadow: false, backgroundColor: '#f4f1ec', webPreferences: { sandbox: true, offscreen: !!process.env.BGM_RESOLVE_HIDDEN } }), up = b.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent('<body style="margin:0;height:40px;display:grid;place-items:center;font:600 14px Segoe UI,sans-serif;color:#111112;user-select:none"></body>')).catch(() => {}); b.setIgnoreMouseEvents(true);
    return { say(t) { up.then(() => { if (b.isDestroyed()) return; b.webContents.executeJavaScript(`document.body.textContent=${JSON.stringify(t)}`).catch(() => {}); if (!process.env.BGM_RESOLVE_HIDDEN && !b.isVisible()) b.showInactive(); }); }, close() { if (!b.isDestroyed()) b.destroy(); } };
  }
  let heard = new Set(); // the files on the timeline that was read last: the page may hear those, and no others
  const asks = {
    /** Every clip on the timeline. was: for a sound the Levels page made, the sound and the volume that were there before. */
    async sounds() {
      const t0 = Date.now(), r = await bridge.sounds(), all = r.tracks.flatMap((t) => t.clips); fs.promises.writeFile(path.join(app.getPath('userData'), 'levels.log'), `${new Date().toISOString()}\n${all.length} clips read in ${Date.now() - t0} ms, ${r.took.way}: the script ${r.took.script} ms, the rest ${r.took.rest} ms\n`).catch(() => {}); // to look at if it is slow again
      heard = new Set(all.flatMap((c) => [c.file, ...(c.inner || []).map((x) => x.file)]).filter(Boolean));
      for (const c of all) { const m = S.made[c.file]; if (!m || !fs.existsSync(m.file)) continue; // (its first sound may have been deleted)
        c.was = Object.assign({ gain: gainOf(c.file) }, m, { volume: m.each && m.each[c.id] != null ? m.each[c.id] : m.volume }); delete c.was.each; heard.add(m.file); }
      return r;
    },
    async sound({ file, a, b, voice }) { if (!heard.has(file)) throw new Error('That file isn’t on the timeline.'); return part(file, +a || 0, +b || 0, !!voice); },
    async level(o) {
      S.rest = (S.rest || []).filter((f) => !o.changes.some((c) => c.file === f)); const r = await bridge.level(o), next = new Map(r.items.filter(Boolean));
      o.changes.forEach((c, i) => { // what each new sound was made from, so the old level can come back
        const w = c.was; if (!r.items[i] || !w || !heard.has(w.file)) return; const m = S.made[c.file], [, id] = r.items[i]; delete S.made[c.file];
        S.made[c.file] = m && m.file === w.file && Math.abs(m.off - w.off) < 0.001 ? Object.assign(m, { back: !!w.back, each: Object.assign(m.each || {}, m.volume === +w.volume ? {} : { [id]: +w.volume }) }) : { file: w.file, off: +w.off || 0, volume: +w.volume || 0, fadeIn: +w.fadeIn || 0, fadeOut: +w.fadeOut || 0, curveIn: w.curveIn || null, curveOut: w.curveOut || null, fa: w.fa == null ? null : +w.fa, fb: w.fb == null ? null : +w.fb, gain: Number.isFinite(w.gain) ? w.gain : null, back: !!w.back };
      });
      for (const k of Object.keys(S.made).slice(0, -500)) delete S.made[k];
      for (const p of S.placed[r.timeline] || []) p.items = p.items.map((k) => next.get(k) || k); // a song that was put here stays that song
      for (const i of (S.sets[r.timeline] || { items: [] }).items) i.id = next.get(i.id) || i.id;
      keep(); return { count: next.size, left: r.left };
    },
    /** The second way: Resolve's own volume, moved with the cursor. The window steps aside meanwhile, and a strip at the top of the screen says how far it is. */
    async turn({ timeline, changes, others }) {
      const fake = process.env.BGM_RESOLVE_FAKE && require(process.env.BGM_RESOLVE_FAKE).hands; if (!cursor.can && !fake) throw Object.assign(new Error('The cursor only works on Windows. Use “With copies”.'), { code: 'HANDS' }); if (turning) throw Object.assign(new Error('It is working already.'), { code: 'BUSY' });
      turning = true; const s = strip(), hidden = !!process.env.BGM_RESOLVE_HIDDEN, min = win && win.isMinimized();
      try {
        return await cursor.turn(Object.assign({ bridge, told, timeline, changes, others, keep: (text) => fs.promises.writeFile(path.join(app.getPath('userData'), 'cursor.log'), `${new Date().toISOString()}\n${text}\n`).catch(() => {}), say: (n, all) => s.say(n < all ? `Setting volume ${n + 1} of ${all}. Don’t touch the mouse. Esc stops it.` : 'Checking them…'),
          async start() { if (!hidden && win) win.minimize(); for (let i = 3; i && !fake; i--) { s.say(`Starting in ${i}. Let go of the mouse and the keyboard.`); await new Promise((r) => setTimeout(r, 1000)); } } }, fake ? { make: fake } : {}));
      } finally { turning = false; s.close(); if (!hidden && win && !win.isDestroyed() && !min) { win.restore(); win.show(); } }
    },
    /** The copies the Levels page made that nothing uses any more: how many, and how big they are. */
    async spare() { const r = await bridge.spare(), l = await idle(r.files, r.id); return { count: l.length, bytes: l.reduce((s, x) => s + x.size, 0) }; },
    /** They go to the Recycle Bin. One that is still open somewhere is tried again the next time. */
    async clear() {
      const r = await bridge.spare({ toss: true }), l = await idle(r.files, r.id), wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), rest = []; let count = 0, bytes = 0;
      for (const x of l) { let ok = false; for (let i = 0; i < 3 && !ok; i++) { if (i) await wait(400); ok = await trash(x.file).then(() => true, () => false); } if (ok) { count++; bytes += x.size; delete S.made[x.file]; } else rest.push(x.file); }
      S.rest = rest; keep(); return { count, bytes, rest: rest.length };
    },
    // the Cleanup page
    cleanup: () => survey(),
    /** files: what to delete. even: those of them that may go although a project uses them. Everything is looked at once more first. */
    async toss({ files, even = [] }) {
      const t0 = Date.now(), log = [], say = (x) => log.push(`${((Date.now() - t0) / 1000).toFixed(1)} s  ${x}`), wait = (ms) => new Promise((r) => setTimeout(r, ms)); say(`${files.length} to delete, ${even.length} of them although they are used`);
      try {
        const seen = await survey(), now = new Map(seen.files.map((x) => [same(x.file), x])), yes = new Set(even.map(same)), out = { count: 0, bytes: 0, kept: 0, rest: 0 }; let go = [];
        for (const f of new Set(files.map(same))) { const x = now.get(f); if (!x) continue; if (x.used.length && !yes.has(f)) out.kept++; else go.push(x); }
        say(`looked again: ${go.length} may go, ${out.kept} stay`); if (seen.mute && go.some((x) => !yes.has(same(x.file)))) throw Object.assign(new Error('DaVinci Resolve isn’t answering, so it’s not certain that nothing uses them. Nothing was deleted. Close any window that is open in Resolve and try again.'), { code: 'BUSY' });
        if (go.length) await bridge.forget({ files: go.map((x) => same(x.file)) }).then((n) => say(`${n} taken out of the media pool`), (e) => say(`media pool: ${e.message}`)); // Resolve lets go of them first
        for (let i = 0; i < 4 && go.length; i++) { if (i) await wait(500 * i); const again = []; for (const x of go) { const e = await trash(x.file).then(() => null, (y) => y); if (e) { again.push(x); if (again.length < 4) say(`${x.name}: ${e.message}`); } else { out.count++; out.bytes += x.size; for (const k of Object.keys(S.made)) if (same(k) === same(x.file)) delete S.made[k]; } } go = again; } // one that is still open somewhere gets another try
        out.rest = go.length; keep(); say(`${out.count} deleted, ${out.rest} could not be`); return out;
      } catch (e) { say(`stopped: ${e.message}`); throw e; } finally { fs.promises.writeFile(path.join(app.getPath('userData'), 'cleanup.log'), `${new Date().toISOString()}\n${log.join('\n')}\n`).catch(() => {}); } // what the last one did, to look at if it didn't work
    },
    async reveal({ file }) { if (!(await ours()).some((x) => same(x.file) === same(file))) throw new Error('That file isn’t one of ours.'); shell.showItemInFolder(path.resolve(file)); },
    async visit({ dir }) { const d = same(dir) + path.sep; if (!HOMES().some((h) => d.startsWith(same(h) + path.sep))) throw new Error('That folder isn’t one of ours.'); const e = await shell.openPath(path.resolve(dir)); if (e) throw new Error(e); },
    // the user's own sounds
    own: () => own.state(),
    ownScan: () => own.scan(),
    /** hint: the folder another extension of theirs uses for its sounds. */
    async ownAdd({ hint } = {}) { const dir = hint ? (await own.hints())[0] : await choose('Choose the folder with your sound effects'); return dir ? own.add(dir) : null; },
    async ownMove({ dir }) { let at = path.dirname(own.dirOf(dir)); while (!fs.existsSync(at) && path.dirname(at) !== at) at = path.dirname(at); const to = await choose(`Where is “${path.basename(dir)}” now?`, at); return to ? own.move(dir, to) : null; },
    ownDrop: ({ dir }) => own.drop(dir),
    ownTake: ({ id }) => own.take(id),
    ownLearn: ({ list }) => own.learn(list),
    ownWhere: ({ id }) => own.where(id),
    async ownOpen({ dir }) { const e = await shell.openPath(own.dirOf(dir)); if (e) throw new Error(e); },
    state: (o) => bridge.state({ all: !(o && o.quick), sure: !!(o && o.sure), placed: S.placed }),
    save,
    async place(o) {
      const r = await bridge.place(o).catch((e) => { // a swap that didn't work: the old song is there again, as a new clip
        const was = e.back && e.back.length && (S.placed[o.timeline] || []).find((p) => p.items.some((k) => o.swap.includes(k))); if (was) { was.items = e.back; keep(); } throw e;
      }), l = (S.placed[r.timeline] || []).filter((p) => !(o.swap || []).some((k) => p.items.includes(k)));
      if (o.song) { S.placed[r.timeline] = l.concat({ id: String(o.song.id), name: String(o.song.name), items: r.items, apart: !!o.song.apart }).slice(-40); const all = Object.keys(S.placed); if (all.length > 60) delete S.placed[all[0]]; keep(); }
      return r;
    },
    /** The set of sounds that was put on a timeline, with where each of them is now, or null. */
    async set({ timeline }) { const x = S.sets[timeline]; if (!x) return null; const at = new Map(await bridge.there({ timeline, items: x.items.map((i) => i.id) })), items = x.items.filter((i) => at.has(i.id)).map((i) => Object.assign({}, i, { now: at.get(i.id) })); return items.length ? Object.assign({}, x, { items }) : null; },
    keepSet({ timeline, set }) { delete S.sets[timeline]; if (set && set.items.length) S.sets[timeline] = set; const all = Object.keys(S.sets); if (all.length > 30) delete S.sets[all[0]]; keep(); return true; },
    async remove(o) { const n = await bridge.remove(o), x = S.sets[o.timeline]; if (x) { x.items = x.items.filter((i) => !o.items.includes(i.id)); if (!x.items.length) delete S.sets[o.timeline]; keep(); } if (S.placed[o.timeline]) { S.placed[o.timeline] = S.placed[o.timeline].filter((p) => !p.items.some((k) => o.items.includes(k))); keep(); } return n; },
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
    if (url.host !== 'app' || !/^(index\.html|manifest\.webmanifest|resolve\/((page|levels|cleanup|own-page)\.(js|css)|own\.js|known\.js)|(css|js|icons|samples)\/[\w.-]+)$/.test(name)) return new Response('Not here', { status: 404 });
    let body; if (name === 'resolve/known.js') body = `window.bgmKnown=${JSON.stringify(own.known()).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, ' ')};`; else try { body = await fs.promises.readFile(path.join(site, name)); } catch (e) { return new Response('Not here', { status: 404 }); }
    if (name === 'index.html') body = body.toString('utf8').replace('</head>', '  <link rel="stylesheet" href="resolve/page.css">\n  <link rel="stylesheet" href="resolve/levels.css">\n  <link rel="stylesheet" href="resolve/cleanup.css">\n  <link rel="stylesheet" href="resolve/own-page.css">\n</head>').replace(/(<script src="js\/fx-song\.js"><\/script>)/, '$1\n  <script src="resolve/known.js"></script>\n  <script src="resolve/own.js"></script>').replace(/(\s*<script>MG\.start\()/, '\n  <script src="resolve/page.js"></script>\n  <script src="resolve/levels.js"></script>\n  <script src="resolve/cleanup.js"></script>\n  <script src="resolve/own-page.js"></script>$1');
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
  one.watch(() => { if (!win) return false; if (win.isMinimized()) win.restore(); if (!process.env.BGM_RESOLVE_HIDDEN) win.show(); win.focus(); return true; });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => { one.end(4000); bridge.close(); });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }]) : null);
    protocol.handle('bgm', serve);
    session.defaultSession.setPermissionRequestHandler((_, what, ok) => ok(['clipboard-sanitized-write', 'clipboard-read'].includes(what)));
    open();
  });
};
