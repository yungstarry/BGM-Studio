/* For the Cleanup page: which files of ours are used in the projects that aren't open. Resolve itself only answers for the
   open one. Its other projects are files on this computer (a small SQLite database each), so those are read: never written,
   never opened in place. Runs in the extension's main process. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');

const HOME = process.platform === 'darwin' ? path.join(os.homedir(), 'Library') : process.env.APPDATA || os.homedir();
const RESOLVE = process.platform === 'darwin' ? [path.join(HOME, 'Application Support', 'Blackmagic Design', 'DaVinci Resolve'), path.join(HOME, 'Preferences', 'Blackmagic Design', 'DaVinci Resolve')] : [path.join(HOME, 'Blackmagic Design', 'DaVinci Resolve', 'Support'), path.join(HOME, 'Blackmagic Design', 'DaVinci Resolve', 'Preferences')];
const same = (f) => path.resolve(String(f)).toLowerCase();

/** The project libraries Resolve knows: folders on this computer, and whether there are others, on a server. */
async function libraries() {
  const out = new Set([path.join(RESOLVE[0], 'Resolve Project Library')]); let server = false;
  for (const dir of RESOLVE) {
    const text = await fs.promises.readFile(path.join(dir, 'dblist.conf'), 'utf8').catch(() => '');
    for (const line of text.replace(/\0/g, '').split(/\r?\n/)) { const p = line.split(':'); if (p.length < 3) continue; if (p[p.length - 1].trim().toUpperCase() !== 'DISK') { server = true; continue; } let d = p[1]; if (!d && /^[\\/]/.test(p[2])) d = p[2]; if (/^[A-Za-z][\\/]/.test(d)) d = d[0] + ':' + d.slice(1); if (path.isAbsolute(d)) out.add(d); } // “C:\…” is written there without its colon
  }
  const own = new Map(); for (const d of out) own.set(same(d), d); return { dirs: [...own.values()], server };
}
/** Every Project.db below a folder. */
async function find(dir, deep = 0, out = []) {
  if (deep > 12) return out; const list = await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => []);
  if (list.some((x) => x.isFile() && x.name === 'Project.db')) out.push(path.join(dir, 'Project.db')); else for (const x of list) if (x.isDirectory()) await find(path.join(dir, x.name), deep + 1, out);
  return out;
}
const WHERE = `SELECT i.MediaFilePath AS file, t.Name AS timeline, m.Name AS inside FROM Sm2TiItem i LEFT JOIN Sm2TiTrack k ON k.Sm2TiTrack_id = COALESCE(i.Sm2TiTrack_id, i.Track) LEFT JOIN Sm2Sequence s ON s.Sm2Sequence_id = COALESCE(k.Sequence, k.Sm2Sequence_id) LEFT JOIN Sm2Timeline t ON t.Sm2Timeline_id = s.Sm2Timeline_id LEFT JOIN Sm2MpMedia m ON m.Sm2MpMedia_id = s.Sm2MpMedia_id WHERE i.MediaFilePath IS NOT NULL AND i.MediaFilePath <> ''`;
/** What one project uses. A copy of its database is opened, so the project itself isn't touched. */
async function ask(bytes, homes) {
  const { DatabaseSync } = require('node:sqlite'), tmp = path.join(os.tmpdir(), `bgm-studio-${process.pid}-${Math.random().toString(36).slice(2)}.db`); let db = null;
  try {
    await fs.promises.writeFile(tmp, bytes); db = new DatabaseSync(tmp, { readOnly: true }); const used = new Map(), id = (db.prepare('SELECT SM_Project_id AS id FROM SM_Project').get() || {}).id || '';
    for (const r of db.prepare(WHERE).all()) { const f = same(r.file); if (!homes.some((h) => f.startsWith(h))) continue; if (!used.has(f)) used.set(f, new Set()); const n = r.timeline || r.inside; if (n) used.get(f).add(n); }
    return { id, used };
  } finally { if (db) db.close(); await fs.promises.rm(tmp, { force: true }).catch(() => {}); }
}
const seen = new Map(); // a project that hasn't changed since isn't read again
/** marks: words that are in every project that has files of ours. homes: our folders. Gives {projects: [{name, id, used: Map(file → Set of timelines), rough}], checked, blind: [names], server}. */
async function projects(marks, homes, only) {
  const { dirs, server } = only ? { dirs: only, server: false } : await libraries(), out = { projects: [], checked: 0, blind: [], server }, keys = marks.map((m) => Buffer.from(m)), key = marks.concat(homes).join('|'); homes = homes.map((h) => same(h) + path.sep);
  const files = new Map(); for (const d of dirs) for (const f of await find(d)) files.set(same(f), f);
  for (const file of files.values()) {
    const name = path.basename(path.dirname(file));
    try {
      const st = await fs.promises.stat(file), tag = [st.mtimeMs, st.size, key].join('|'); let x = seen.get(file);
      if (!x || x.tag !== tag) {
        const bytes = await fs.promises.readFile(file); x = { tag, found: null };
        if (keys.some((k) => bytes.includes(k))) x.found = await ask(bytes, homes).catch(() => ({ id: '', used: new Map(), bytes: bytes.toString('latin1').toLowerCase() })); // it can't be read as it should: then every file whose name is in there counts as used
        seen.set(file, x);
      }
      out.checked++; if (x.found) out.projects.push(Object.assign({ name }, x.found));
    } catch (e) { out.blind.push(name); }
  }
  return out;
}
module.exports = { projects, same };
