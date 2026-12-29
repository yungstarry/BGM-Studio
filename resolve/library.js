/* The user's own sounds: the whooshes, risers, booms, falls and glitches in a folder of theirs, found by name. The files are
   only read, never changed, moved or copied. A sound is known by what is in it, not by where it lies: in another folder, or
   under another name, it is still the same sound, and whatever uses it goes on working. Runs in the extension's main process. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), { createHash } = require('crypto'), { part, wav } = require('./sounds.js');

const SOUND = /\.(wav|mp3|flac|ogg|m4a|aac|aiff?)$/i, SKIP = /^([.$]|__MACOSX$|node_modules$)/, FILES = 80000, DEEP = 14, LONG = 45;
/** What each sort is called. sure: the word says it all. maybe: such a sound has to prove itself when it is listened to. */
const SORTS = [
  ['fall', /\b(down ?lifters?|downers?|power ?downs?|wind ?downs?)\b/, /\b(falls?|falling)\b/],
  ['riser', /\b(risers?|up ?lifters?|build ?ups?|drum ?rolls?|crescendos?)\b/, /\b(rise|rising|tension|swells?|builds?)\b/],
  ['boom', /\b(booms?|impacts?|sub ?(drop|hit|boom)s?|bass ?(drop|hit)s?|braa?ms?|cinematic hits?|trailer hits?)\b/, /\b(drops?|slams?|thuds?|hits?)\b/],
  ['whoosh', /(wh?oo+sh|swoo+sh|\bwhsh\b|\bswish|\bswoops?\b|\bwhip ?pans?\b)/, /\b(whips?|fly ?bys?|pass ?bys?|transitions?)\b/],
  ['glitch', /\bgli?tch/, null],
];
/** Music, and pieces of it, is not what we look for. */
const MUSIC = /\b(loops?|looped|\d+ ?bpm|bpm|music|songs?|melod(y|ies)|soundtracks?|instrumental)\b/;
const plain = (s) => s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([A-Za-z])(\d)/g, '$1 $2').replace(/[^A-Za-z0-9#]+/g, ' ').trim().toLowerCase();
/** What sorts a file could be, the likeliest first, or null. weak: its own name doesn't say so for certain. */
function sortOf(rel) {
  const p = rel.split(/[\\/]/), name = plain(p.pop().replace(/\.\w+$/, '')); if (MUSIC.test(name)) return SORTS.some((s) => s[1].test(name) || (s[2] && s[2].test(name))) ? { music: true } : null;
  const sure = SORTS.filter((s) => s[1].test(name)).map((s) => s[0]); if (sure.length) return { sorts: sure, weak: false };
  const maybe = SORTS.filter((s) => s[2] && s[2].test(name)).map((s) => s[0]); if (maybe.length) return { sorts: maybe, weak: true };
  for (const d of p.reverse().map(plain)) { if (MUSIC.test(d)) return null; const l = SORTS.filter((s) => s[1].test(d) || (s[0] === 'whoosh' && /\btransitions?\b/.test(d))).map((s) => s[0]); if (l.length) return { sorts: l, weak: true }; } // the folder says it
  return null;
}
/** Its name as something to read. */
const tidy = (s) => s.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s\-.]+|[\s\-.]+$/g, '');
const nameOf = (file) => {
  const s = tidy(path.basename(file).replace(/\.\w+$/, '')); if (/[^\W\d_]{2}|[^\x00-\x7f]/.test(s)) return s.slice(0, 80);
  const d = tidy(path.basename(path.dirname(file)).replace(/\b(sounds?|sfx|fx|effects?|packs?)\b/gi, ' ').replace(/\s-(?=\s)/g, ' ')); return [d.slice(0, 70), s].filter(Boolean).join(' - ') || path.basename(file); // “01” says nothing: its folder's name comes before it
};

/** An AIFF as a WAV, which the page can open. */
function fromAiff(b) {
  let at = 12, form = null, data = null;
  while (at + 8 <= b.length) {
    const k = b.toString('latin1', at, at + 4), n = b.readUInt32BE(at + 4), p = at + 8;
    if (k === 'COMM') { const e = b.readUInt16BE(p + 8) & 0x7fff, hi = b.readUInt32BE(p + 10); form = { ch: b.readUInt16BE(p), bits: b.readUInt16BE(p + 6), rate: Math.round(hi * Math.pow(2, e - 16383 - 31)), type: n >= 22 ? b.toString('latin1', p + 18, p + 22) : 'NONE' }; } else if (k === 'SSND') data = b.subarray(p + 8 + b.readUInt32BE(p), Math.min(b.length, p + n));
    at = p + n + (n % 2);
  }
  if (!form || !data || !form.rate) throw new Error('This sound can’t be read.'); const float = /^fl32$/i.test(form.type), B = Math.ceil(form.bits / 8); if (![2, 3, 4].includes(B) || !/^(NONE|sowt|fl32|FL32|twos|in24|in32)$/.test(form.type)) throw new Error('This sound can’t be read.');
  const out = Buffer.from(data.subarray(0, Math.min(data.length - (data.length % (B * form.ch)), LONG * form.rate * B * form.ch))); if (form.type !== 'sowt') for (let i = 0; i + B <= out.length; i += B) for (let x = 0; x < B >> 1; x++) { const y = out[i + x]; out[i + x] = out[i + B - 1 - x]; out[i + B - 1 - x] = y; }
  const fmt = Buffer.alloc(16); fmt.writeUInt16LE(float ? 3 : 1, 0); fmt.writeUInt16LE(form.ch, 2); fmt.writeUInt32LE(form.rate, 4); fmt.writeUInt32LE(form.rate * B * form.ch, 8); fmt.writeUInt16LE(B * form.ch, 12); fmt.writeUInt16LE(B * 8, 14); return wav(fmt, out);
}

/** note: the file it remembers everything in. others: the settings of other extensions that keep such a folder. ours(dir): whether that folder is one BGM Studio fills itself. */
module.exports = function library({ note, others = [], ours = () => false }) {
  const same = (a) => path.resolve(String(a)).toLowerCase(), fail = (code, text) => Object.assign(new Error(text), { code });
  let B = { v: 1, folders: [], sounds: {} }, saving = Promise.resolve(); // folders: [{dir, files: {place in it: [size, time, id]}, music: left out as music}]; sounds: {id: {n: name, s: sorts, w: weak, f: what was heard in it}}
  try { const x = JSON.parse(fs.readFileSync(note, 'utf8')); if (x && x.v === 1 && Array.isArray(x.folders)) B = x; } catch (e) { /* the first time */ }
  const keep = () => { const text = JSON.stringify(B); saving = saving.then(async () => { await fs.promises.mkdir(path.dirname(note), { recursive: true }); await fs.promises.writeFile(note + '.new', text); await fs.promises.rename(note + '.new', note); }).catch((e) => console.error(e)); return saving; };
  let places = new Map(); // where each sound is: id → [files]
  const spread = () => { places = new Map(); for (const f of B.folders) if (!f.gone) for (const rel in f.files) { const id = f.files[rel][2], l = places.get(id); if (l) l.push(path.join(f.dir, rel)); else places.set(id, [path.join(f.dir, rel)]); } };
  const there = async (d) => { const s = await fs.promises.stat(d).catch(() => null); return !!s && s.isDirectory(); };

  /** The same sound always has the same name: made of its size and of how it begins and ends. */
  async function idOf(file, size) {
    const h = await fs.promises.open(file, 'r'), n = 65536; try { const a = Buffer.alloc(Math.min(n, size)), z = Buffer.alloc(size > n ? Math.min(n, size - n) : 0); await h.read(a, 0, a.length, 0); if (z.length) await h.read(z, 0, z.length, size - z.length); return '@' + createHash('sha1').update(size + ':').update(a).update(z).digest('hex').slice(0, 14); } finally { await h.close(); }
  }
  /** Looks through one folder. What it knew already isn't read again. met: what each sound is called, in all folders: of several copies the one whose name says most counts, then the shortest. */
  async function walk(f, met) {
    const found = [], out = {}; let seen = 0; f.music = 0;
    const go = async (dir, deep) => {
      for (const x of await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => [])) {
        if (SKIP.test(x.name) || seen > FILES) continue; const p = path.join(dir, x.name);
        if (x.isDirectory()) { if (deep < DEEP && !ours(p)) await go(p, deep + 1); } else if (x.isFile() && SOUND.test(x.name)) { seen++; const rel = path.relative(f.dir, p), s = sortOf(rel); if (s && s.music) f.music++; else if (s) found.push([p, rel, s]); }
      }
    };
    await go(f.dir, 0); f.seen = seen;
    let i = 0; const next = async () => { while (i < found.length) { const [p, rel, s] = found[i++]; try {
      const st = await fs.promises.stat(p); if (st.size < 400) continue; const was = f.files[rel], id = was && was[0] === st.size && was[1] === Math.round(st.mtimeMs) ? was[2] : await idOf(p, st.size); out[rel] = [st.size, Math.round(st.mtimeMs), id];
      const x = { n: nameOf(p), s: s.sorts, w: s.weak }, y = met.get(id); if (!y || y.w > x.w || (y.w === x.w && (y.n.length - x.n.length || (y.n > x.n ? 1 : -1)) > 0)) met.set(id, x);
    } catch (e) { /* it can't be read: it isn't there for us */ } } };
    await Promise.all(Array.from({ length: 8 }, next)); f.files = out;
  }
  /** A folder that isn't where it was: on another drive, somewhere near, or renamed. It is only taken for the same one if the same files lie in it. */
  async function seek(f) {
    const all = Object.keys(f.files), some = Array.from({ length: Math.min(12, all.length) }, (_, i) => all[Math.floor(((i + 0.5) * all.length) / Math.min(12, all.length))]); if (!some.length) return null;
    const is = async (d) => { if (same(d) === same(f.dir)) return false; let n = 0; for (const r of some) { const s = await fs.promises.stat(path.join(d, r)).catch(() => null); if (s && s.size === f.files[r][0]) n++; } return n >= Math.max(1, some.length * 0.7); };
    if (process.platform === 'win32' && /^[a-z]:/i.test(f.dir)) for (const l of 'CDEFGHIJKLMNOPQRSTUVWXYZ') { const d = l + f.dir.slice(1); if ((await there(d)) && (await is(d))) return d; }
    for (const d of await elsewhere()) if (await is(d)) return d;
    let up = path.dirname(f.dir); while (!(await there(up)) && path.dirname(up) !== up) up = path.dirname(up);
    const home = os.homedir(), line = [up, ...['Desktop', 'Documents', 'Downloads', 'Music', 'Videos', 'Movies'].map((x) => path.join(home, x))].filter((d, i, a) => a.findIndex((x) => same(x) === same(d)) === i).map((d) => [d, 0]), end = Date.now() + 8000, met = new Set(); let n = 0;
    while (line.length && n++ < 6000 && Date.now() < end) { const [d, deep] = line.shift(); if (met.has(same(d))) continue; met.add(same(d)); if (await is(d)) return d; if (deep < 4) for (const x of await fs.promises.readdir(d, { withFileTypes: true }).catch(() => [])) if (x.isDirectory() && !SKIP.test(x.name) && x.name !== 'AppData') line.push([path.join(d, x.name), deep + 1]); }
    return null;
  }
  /** Folders that other extensions of the user already use for this (AdordevSFX). */
  async function elsewhere() {
    const out = []; for (const file of others) try { for (const d of [].concat(JSON.parse(await fs.promises.readFile(file, 'utf8')).userLibraryPaths || [])) if (typeof d === 'string' && path.isAbsolute(d) && (await there(d)) && !out.some((x) => same(x) === same(d))) out.push(d); } catch (e) { /* it isn't installed */ } return out;
  }
  /** Everything the page shows. sounds: [[id, name, sorts, weak, what was heard or null, folder]]. */
  async function state() {
    for (const f of B.folders) f.gone = !(await there(f.dir)); spread(); const ids = new Map(); B.folders.forEach((f, i) => { if (!f.gone) for (const r in f.files) if (!ids.has(f.files[r][2])) ids.set(f.files[r][2], i); });
    const hint = (await elsewhere()).find((d) => !B.folders.some((f) => same(f.dir) === same(d)));
    return { folders: B.folders.map((f) => ({ dir: f.dir, name: path.basename(f.dir) || f.dir, gone: !!f.gone, seen: f.seen || 0, music: f.music || 0 })), sounds: [...ids].map(([id, i]) => { const x = B.sounds[id]; return [id, x.n, x.s, x.w ? 1 : 0, x.f || null, i]; }), hint: hint ? { dir: hint, name: path.basename(hint) } : null };
  }
  let busy = null;
  /** Looks through all of them again. Gives the state, and moved: [names of folders that were found somewhere else]. */
  const scan = () => busy || (busy = (async () => {
    const moved = [], met = new Map(); for (const f of B.folders) { f.gone = !(await there(f.dir)); if (f.gone) { const d = await seek(f); if (d && !B.folders.some((x) => x !== f && same(x.dir) === same(d))) { f.dir = d; f.gone = false; moved.push(d); } } if (!f.gone) await walk(f, met); }
    for (const [id, x] of met) { const y = B.sounds[id]; if (y && y.w === x.w && y.s.join() === x.s.join()) y.n = x.n; else B.sounds[id] = x; } // under a name that says something else it has to be heard again
    await keep(); return Object.assign(await state(), { moved });
  })().finally(() => { busy = null; }));
  const own = (dir) => { const f = B.folders.find((x) => same(x.dir) === same(dir)); if (!f) throw fail('FOLDER', 'That folder isn’t on your list any more.'); return f; };
  const whereIs = async (id) => { for (const p of places.get(id) || []) if (await fs.promises.stat(p).then((s) => s.isFile(), () => false)) return p; throw fail('GONE', 'That sound can’t be found. Its folder may have been moved.'); };
  spread();
  return {
    state, scan, hints: elsewhere,
    /** Every sound that was ever listened to, also from folders that aren't here now: the page has to know them before it opens a song they are on. */
    known: () => ({ folders: B.folders.length, sounds: Object.entries(B.sounds).filter(([, x]) => x.f).map(([id, x]) => [id, x.n, x.f]) }),
    async add(dir) { if (ours(dir)) throw fail('FOLDER', 'That is where BGM Studio keeps the sounds it makes. Choose the folder with your own sound effects.'); if (!(await there(dir))) throw fail('FOLDER', 'That folder can’t be opened.'); const inside = B.folders.find((f) => (same(dir) + path.sep).startsWith(same(f.dir) + path.sep)); if (inside && !inside.gone) return scan(); B.folders = B.folders.filter((f) => !(same(f.dir) + path.sep).startsWith(same(dir) + path.sep)).concat({ dir, files: {}, music: 0 }); return scan(); },
    /** It lies here now. */
    async move(from, to) { const f = own(from); if (!(await there(to))) throw fail('FOLDER', 'That folder can’t be opened.'); if (ours(to)) throw fail('FOLDER', 'That is where BGM Studio keeps the sounds it makes. Choose the folder with your own sound effects.'); f.dir = to; f.gone = false; B.folders = B.folders.filter((x) => x === f || same(x.dir) !== same(to)); return scan(); },
    async drop(dir) { const f = own(dir); B.folders = B.folders.filter((x) => x !== f); await keep(); return state(); }, // what was heard in its sounds is kept: it may come back
    dirOf: (dir) => own(dir).dir,
    async take(id) {
      const file = await whereIs(id), { size } = await fs.promises.stat(file); if (/\.aiff?$/i.test(file)) { if (size > 80e6) throw new Error('LONG'); return { data: fromAiff(await fs.promises.readFile(file)) }; } const r = await part(file, 0, LONG); return { data: r.data };
    },
    /** What the page heard in some of them. */
    learn(list) { for (const [id, f] of list) if (B.sounds[id] && f && typeof f === 'object') B.sounds[id].f = f; return keep(); },
    /** The file itself, to put it on a timeline as it is. */
    async where(id) { return { file: await whereIs(id) }; },
  };
};
Object.assign(module.exports, { sortOf, nameOf });
