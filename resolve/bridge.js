/* Everything that talks to DaVinci Resolve: reading the open timeline, putting sounds on it, and taking them off again.
   It runs in the extension's main process and uses Resolve's promise API. Frames are counted from the start of the timeline. */
'use strict';
const path = require('path'), { read, filmed } = require('./sounds.js');

const BIN = 'BGM Studio', TRACK = 'BGM';
const fail = (code, text) => Object.assign(new Error(text), { code });
/** Resolve hands lists over as arrays or as objects with numbers for keys. */
const list = (x) => (Array.isArray(x) ? x : x && typeof x === 'object' ? Object.values(x) : []).filter(Boolean);

// ------------------------------------------------------------------ frames and timecode
/** The true frame rate: "23.976" stands for 24000/1001. */
function rate(text) {
  const f = parseFloat(text) || 24, whole = Math.round(f);
  return Math.abs(f - whole) > 0.005 ? (whole * 1000) / 1001 : whole;
}
/** Timecode to frames. A semicolon marks drop-frame, which leaves out numbers, not frames. */
function toFrames(tc, fps) {
  const m = /^(\d+)[:;](\d+)[:;](\d+)([:;.])(\d+)$/.exec(String(tc).trim()); if (!m) return null;
  const n = Math.round(fps), [h, min, s, f] = [m[1], m[2], m[3], m[5]].map(Number); let out = (h * 3600 + min * 60 + s) * n + f;
  if (/;/.test(tc) && n % 30 === 0) { const all = h * 60 + min; out -= (n / 15) * (all - Math.floor(all / 10)); }
  return out;
}

/** Frames to timecode, the other way round. */
function toTc(at, fps, drop) {
  const n = Math.round(fps), two = (x) => String(x).padStart(2, '0'); let f = Math.max(0, Math.round(at));
  if (drop && n % 30 === 0) { const d = n / 15, ten = n * 600 - 9 * d, one = n * 60 - d, r = f % ten; f += 9 * d * Math.floor(f / ten) + (r >= d ? d * Math.floor((r - d) / one) : 0); }
  return `${two(Math.floor(f / (n * 3600)) % 24)}:${two(Math.floor(f / (n * 60)) % 60)}:${two(Math.floor(f / n) % 60)}${drop ? ';' : ':'}${two(f % n)}`;
}

/** load: gives Resolve's module; id: the plugin's id; current: asks for the id of the open timeline another way (or null); told: what Resolve writes about the clips of the open timeline ({id, text}, or null); quit: called when Resolve closes. */
module.exports = function bridge({ load, id, current = async () => null, told = async () => null, quit = () => {} }) {
  let link = null, last = Promise.resolve(), leaving = false;
  async function connect() {
    if (link) { try { if (await link.GetProjectManager()) return link; } catch (e) { /* Resolve was restarted */ } link = null; }
    let module; try { module = load(); } catch (e) { throw fail('OFF', 'This window isn’t running inside DaVinci Resolve.'); }
    if (!(await module.InitializePromise(id))) throw fail('OFF', 'DaVinci Resolve didn’t accept the connection. Close this window and open it again from Workspace, Workflow Integrations.');
    link = await module.GetResolvePromise(); if (!link) throw fail('OFF', 'DaVinci Resolve didn’t answer.');
    try { module.RegisterCallback('ResolveQuit', () => { leaving = true; quit(); }); } catch (e) { /* the window then stays open until it is closed by hand */ }
    return link;
  }
  /** The open project and timeline. sure: checks that it really is the one on screen, or the id of that one, if it is known already. */
  async function open(sure) {
    const resolve = await connect(), project = await (await resolve.GetProjectManager()).GetCurrentProject(); if (!project) throw fail('PROJECT', 'No project is open in DaVinci Resolve.');
    let timeline = await project.GetCurrentTimeline();
    if (sure) {
      const real = typeof sure === 'string' ? sure : await current().catch(() => null);
      if (real && (!timeline || (await timeline.GetUniqueId()) !== real)) {
        for (let i = 1, n = await project.GetTimelineCount(); i <= n; i++) { const t = await project.GetTimelineByIndex(i); if (t && (await t.GetUniqueId()) === real) { await project.SetCurrentTimeline(t); timeline = t; break; } }
      }
    }
    if (!timeline) throw fail('TIMELINE', 'Open a timeline in DaVinci Resolve first.');
    return { resolve, project, timeline };
  }
  async function basics(timeline) {
    const [name, uid, fpsText, start, end, tc] = [await timeline.GetName(), await timeline.GetUniqueId(), await timeline.GetSetting('timelineFrameRate'), await timeline.GetStartFrame(), await timeline.GetEndFrame(), await timeline.GetCurrentTimecode()];
    const fps = rate(fpsText), at = toFrames(tc, fps);
    return { id: uid, name, fps, start: +start || 0, length: Math.max(0, end - start), head: at == null ? 0 : Math.max(0, at - start) };
  }
  /** What the page shows. all: with markers, cuts and the songs that were put there. placed: what the extension remembers of them. */
  async function state({ all = true, sure = false, placed = {} } = {}) {
    const { project, timeline } = await open(sure), t = await basics(timeline), rel = (f) => (t.start && f >= t.start ? f - t.start : f); // marks count from the timeline's start; some versions give the absolute frame
    const out = { project: await project.GetName(), timeline: t };
    if (!all) return out;
    const marks = (await timeline.GetMarkInOut()) || {}, m = [marks.video, marks.audio, marks].find((x) => x && (x.in != null || x.out != null)) || {};
    t.in = m.in == null ? null : rel(+m.in); t.out = m.out == null ? null : rel(+m.out) + 1; // the frame the out point is on still belongs to it
    t.markers = Object.entries((await timeline.GetMarkers()) || {}).map(([f, x]) => ({ at: Math.round(+f), name: String(x.name || ''), color: String(x.color || '') })).filter((x) => Number.isFinite(x.at)).sort((a, b) => a.at - b.at);
    const cuts = new Set(); let seen = 0, heard = 0; // where the picture ends, and where the last sound does that isn't ours
    const ends = async (l) => (l.length ? (await l[l.length - 1].GetEnd()) - t.start : 0);
    for (let i = 1, n = await timeline.GetTrackCount('video'), left = 1500; i <= n; i++) {
      const l = list(await timeline.GetItemListInTrack('video', i)); seen = Math.max(seen, await ends(l));
      for (const x of l.slice(0, Math.max(0, left))) { left--; cuts.add(Math.round((await x.GetStart()) - t.start)); }
    }
    t.cuts = [...cuts].filter((f) => f > 0).sort((a, b) => a - b);
    // which of the songs we put here are still here
    const mine = placed[t.id] || [], found = new Map();
    for (let i = 1, n = await timeline.GetTrackCount('audio'); i <= n; i++) {
      const l = list(await timeline.GetItemListInTrack('audio', i)); if (!/^BGM( |$)/.test(await timeline.GetTrackName('audio', i))) heard = Math.max(heard, await ends(l));
      if (mine.length) for (const x of l) { const k = await x.GetUniqueId(); if (mine.some((p) => p.items.includes(k))) { const at = (await x.GetStart()) - t.start; found.set(k, { at, track: i, end: (await x.GetEnd()) - t.start, zero: at - Math.max(0, Math.round((await x.GetLeftOffset()) || 0)) }); } }
    }
    const own = seen * 2 >= heard ? seen : heard; if (own > 0) t.length = Math.min(t.length, Math.round(own)); // the edit ends where its picture ends, however long our music rings on; a timeline that is mostly sound ends with that
    out.placed = mine.map((p) => Object.assign({}, p, { items: p.items.filter((k) => found.has(k)) })).filter((p) => p.items.length).map((p) => Object.assign(p, { at: Math.min(...p.items.map((k) => found.get(k).at)), end: Math.max(...p.items.map((k) => found.get(k).end)), zero: found.get(p.items[0]).zero })); // zero: where the song itself begins, also if its start was cut off
    return out;
  }

  // ------------------------------------------------------------------ putting sounds on the timeline
  /** Files as clips in our own bin, or in one inside it. A file that is there already isn't imported twice. */
  async function clips(project, files, inside) {
    const pool = await project.GetMediaPool(), root = await pool.GetRootFolder(), was = await pool.GetCurrentFolder(), same = (a, b) => path.normalize(String(a)).toLowerCase() === path.normalize(b).toLowerCase(), out = new Map();
    let bin = null; for (const f of list(await root.GetSubFolderList())) if ((await f.GetName()) === BIN) { bin = f; break; }
    if (!bin) bin = await pool.AddSubFolder(root, BIN);
    if (bin && inside) { let sub = null; for (const f of list(await bin.GetSubFolderList())) if ((await f.GetName()) === inside) { sub = f; break; } bin = sub || (await pool.AddSubFolder(bin, inside)) || bin; }
    const here = async (items) => { for (const x of items) { const p = await x.GetClipProperty('File Path'), f = files.find((q) => same(p, q)); if (f && !out.has(f)) out.set(f, x); } };
    if (bin) { await here(list(await bin.GetClipList()).slice(-400)); await pool.SetCurrentFolder(bin); }
    try {
      const rest = files.filter((f) => !out.has(f)); if (rest.length) await here(list(await pool.ImportMedia(rest)));
      for (const f of files) if (!out.has(f)) { const x = list(await pool.ImportMedia([f]))[0]; if (!x) throw fail('IMPORT', `DaVinci Resolve could not import ${path.basename(f)}.`); out.set(f, x); }
    } finally { if (was) await pool.SetCurrentFolder(was); }
    return { pool, out };
  }
  /** Finds room for a sound: a track of that name, else an empty stereo track, else a new one. It never goes in between somebody's own clips. */
  async function tracks(timeline) {
    const rows = [], added = [];
    for (let i = 1, n = await timeline.GetTrackCount('audio'); i <= n; i++) {
      const row = { i, name: await timeline.GetTrackName('audio', i), stereo: (await timeline.GetTrackSubType('audio', i)) === 'stereo', locked: !!(await timeline.GetIsTrackLocked('audio', i)), used: [] };
      for (const x of list(await timeline.GetItemListInTrack('audio', i))) row.used.push([await x.GetStart(), await x.GetEnd()]);
      rows.push(row);
    }
    return { added, async room(name, a, b) {
      const free = (r) => !r.locked && r.stereo && r.used.every(([x, y]) => b <= x || a >= y);
      let row = rows.find((r) => r.name === name && free(r)) || rows.find((r) => !r.used.length && free(r) && /^audio \d+$/i.test(r.name));
      if (!row) {
        await timeline.AddTrack('audio', 'stereo'); const i = await timeline.GetTrackCount('audio'); // without "stereo" Resolve adds a mono one
        if (i <= rows.length) throw fail('TRACK', 'DaVinci Resolve could not add an audio track.');
        row = { i, name: '', stereo: true, locked: false, used: [] }; rows.push(row); added.push(i);
      }
      if (row.name !== name) { await timeline.SetTrackName('audio', row.i, name); row.name = name; }
      row.used.push([a, b]); return row;
    } };
  }
  async function find(timeline, ids) {
    const out = []; for (let i = 1, n = await timeline.GetTrackCount('audio'); i <= n; i++) for (const x of list(await timeline.GetItemListInTrack('audio', i))) if (ids.includes(await x.GetUniqueId())) out.push(x);
    return out;
  }
  /** Where clips are now, those that are still there: [[id, {at, end, left: frames cut off its start}]]. */
  async function there({ timeline: want, items }) {
    const { timeline } = await open(false), t = await basics(timeline), out = []; if (t.id !== want) throw fail('MOVED', 'Another timeline is open now.');
    for (const x of await find(timeline, items)) out.push([await x.GetUniqueId(), { at: (await x.GetStart()) - t.start, end: (await x.GetEnd()) - t.start, left: Math.max(0, Math.round((await x.GetLeftOffset()) || 0)) }]);
    return out;
  }
  /** sounds: [{file, seconds, at, track}], at = frames from the start of the timeline, negative when it starts before it. from, long: only this part of the file, in frames.
      timeline: the id it was meant for. swap: ids of clips it takes the place of. Gives {items, tracks, at, put: which of the sounds each item is}. */
  async function place({ timeline: want, sounds, swap = [] }) {
    const { project, timeline } = await open(true), t = await basics(timeline); if (want && t.id !== want) throw fail('MOVED', 'Another timeline is open now. The file is saved: go back to the first one, or press the button again to put it here.');
    const { pool, out } = await clips(project, [...new Set(sounds.map((s) => s.file))]), infos = [], put = [];
    const old = swap.length ? await find(timeline, swap) : [], back = []; let trim = null, place = null;
    for (const x of old) {
      const a = await x.GetStart(), info = { mediaPoolItem: await x.GetMediaPoolItem(), mediaType: 2, trackIndex: (await x.GetTrackTypeAndIndex())[1], recordFrame: a }, left = Math.max(0, Math.round((await x.GetLeftOffset()) || 0)), right = Math.max(0, Math.round((await x.GetRightOffset()) || 0));
      if (left > 0 || right > 1) { Object.assign(info, { startFrame: await x.GetSourceStartFrame(), endFrame: await x.GetSourceEndFrame() }); trim = trim || { left, long: (await x.GetEnd()) - a }; } // somebody shortened the old song: the new one is shortened the same way
      if (place == null || a < place) place = a; // where it is now, not where it was when the page last looked
      back.push(info);
    }
    if (old.length && !(await timeline.DeleteClips(old, false))) throw fail('SWAP', 'DaVinci Resolve could not take the old song off. Is its track locked?');
    const plan = await tracks(timeline);
    try {
      for (const s of sounds) {
        const clip = out.get(s.file), all = Math.ceil(s.seconds * t.fps - 1e-6), first = s.from > 0 ? Math.round(s.from) : 0, total = s.long > 0 ? Math.min(all, first + Math.round(s.long)) : all, skip = first + (place != null ? (trim ? trim.left : 0) : Math.max(0, -s.at)), at = place != null ? place : t.start + Math.max(0, s.at); if (skip >= total) continue;
        const long = Math.min(total - skip, trim ? trim.long : Infinity), row = await plan.room(s.track || TRACK, at, at + long), info = { mediaPoolItem: clip, mediaType: 2, trackIndex: row.i, recordFrame: at };
        if (skip || long < all) { const own = rate(await clip.GetClipProperty('FPS') || t.fps) / t.fps; Object.assign(info, { startFrame: Math.round(skip * own), endFrame: Math.round((skip + long) * own) - 1 }); } // a sound counts its frames at the project's rate, which the timeline may not share
        infos.push(info); put.push(sounds.indexOf(s));
      }
      const items = list(await pool.AppendToTimeline(infos)), ids = []; let first = null;
      for (const x of items) { ids.push(await x.GetUniqueId()); const a = (await x.GetStart()) - t.start; if (first == null || a < first) first = a; }
      if (ids.length < infos.length) { if (items.length) await timeline.DeleteClips(items, false); throw fail('PLACE', 'DaVinci Resolve imported the sound but didn’t put it on the timeline. You find it in the media pool, in the bin “BGM Studio”.'); }
      return { timeline: t.id, items: ids, put, tracks: plan.added, at: first, names: [...new Set(sounds.map((s) => s.track || TRACK))] };
    } catch (e) { // the old song goes back to where it was
      if (back.length) { const again = list(await pool.AppendToTimeline(back).catch(() => [])); e.back = []; for (const x of again) e.back.push(await x.GetUniqueId()); }
      await tidy(timeline, plan.added); throw e;
    }
  }
  /** Takes tracks away that were added for a sound, if nothing is on them. */
  async function tidy(timeline, added) { for (const i of added.slice().sort((a, b) => b - a)) if (i <= (await timeline.GetTrackCount('audio')) && !list(await timeline.GetItemListInTrack('audio', i)).length && /^BGM/.test(await timeline.GetTrackName('audio', i))) await timeline.DeleteTrack('audio', i); }
  /** Takes clips off again. */
  async function remove({ timeline: want, items, tracks: added = [] }) {
    const { timeline } = await open(true); if ((await timeline.GetUniqueId()) !== want) throw fail('MOVED', 'It was put on another timeline. Open that one first.');
    const l = await find(timeline, items); if (l.length && !(await timeline.DeleteClips(l, false))) throw fail('REMOVE', 'DaVinci Resolve could not take it off. Is its track locked?');
    await tidy(timeline, added); return l.length;
  }
  // ------------------------------------------------------------------ levels
  /** Every clip on the audio tracks: where it is, which part of which file it plays, how loud it is set, and why its level can't be set for it (if so). */
  async function sounds() {
    const t0 = Date.now(), said = await told(true).catch(() => null), t1 = Date.now(), { project, timeline } = await open(said ? said.id : true), t = await basics(timeline), mine = said && said.id === t.id, notes = mine ? read(said.text) : null, pool = new Map(), tracks = [];
    const all = mine && said.rows, out = async () => ({ project: await project.GetName(), timeline: t, tracks, took: { script: t1 - t0, rest: Date.now() - t1, way: all ? 'at once' : 'one by one' } });
    /** What the page needs to know about a clip, from what Resolve said about it. */
    const finish = (clip, note, left) => {
      const more = note && note.get(Math.round(clip.at)); if (more) Object.assign(clip, more, { known: true, also: more.why });
      if (!clip.file && clip.inner) { clip.why = 'compound'; clip.from = left / rate(t.fps); clip.until = clip.from + clip.long / rate(t.fps); } else if (!clip.file) clip.why = 'file'; else if (filmed(clip.file) || clip.linked) clip.why = 'film';
      return clip;
    };
    const noteOf = (i, n) => (notes && notes.length === n ? notes[i - 1] : null), blank = { file: '', from: 0, until: 0, volume: 0, fadeIn: 0, fadeOut: 0, known: false, why: '' };
    if (all) { // the script told everything in one go
      for (const r of all) tracks.push(Object.assign({}, r, { clips: r.clips.map((x) => { const fps = rate(x.fps || t.fps); return finish(Object.assign({}, blank, { id: x.id, name: x.name, at: x.start - t.start, long: x.end - x.start, on: x.on, linked: x.linked, file: x.file }, x.pooled ? { from: x.first / fps, until: (x.last + 1) / fps } : {}), noteOf(r.i, all.length), x.left); }).sort((a, b) => a.at - b.at) }));
      return out();
    }
    for (let i = 1, n = await timeline.GetTrackCount('audio'); i <= n; i++) { // question by question, where scripts are switched off
      const row = { i, name: await timeline.GetTrackName('audio', i), on: (await timeline.GetIsTrackEnabled('audio', i)) !== false, locked: !!(await timeline.GetIsTrackLocked('audio', i)), clips: [] }, note = noteOf(i, n);
      for (const x of list(await timeline.GetItemListInTrack('audio', i))) {
        const a = await x.GetStart(), clip = Object.assign({}, blank, { id: await x.GetUniqueId(), name: await x.GetName(), at: a - t.start, long: (await x.GetEnd()) - a, on: (await x.GetClipEnabled()) !== false }), m = await x.GetMediaPoolItem();
        if (m) { const k = await m.GetUniqueId(); if (!pool.has(k)) pool.set(k, { file: String((await m.GetClipProperty('File Path')) || ''), fps: rate((await m.GetClipProperty('FPS')) || t.fps) }); const f = pool.get(k); clip.file = f.file; clip.from = (+(await x.GetSourceStartFrame()) || 0) / f.fps; clip.until = ((+(await x.GetSourceEndFrame()) || 0) + 1) / f.fps; }
        clip.linked = list(await x.GetLinkedItems()).length > 0; row.clips.push(finish(clip, note, clip.file ? 0 : +(await x.GetLeftOffset()) || 0));
      }
      row.clips.sort((a, b) => a.at - b.at); tracks.push(row);
    }
    return out();
  }
  /** Puts other files in the place of some clips of the open timeline: same track, same frames.
      changes: [{track, at, long (frames), file, from (seconds into it), volume (what the clip is set to now)}]. Gives {timeline, items: [[the clip before, the clip now] or null], left: [those Resolve didn't take]}, items in the order of the changes. */
  async function level({ timeline: want, changes }) {
    const { project, timeline } = await open(true), t = await basics(timeline); if (want && t.id !== want) throw fail('MOVED', 'Another timeline is open now. Read it again first.');
    const jobs = [], locked = [], rows = new Map(), moved = () => fail('MOVED', 'The timeline changed in the meantime. Read it again and try once more.');
    for (const c of changes) {
      if (!rows.has(c.track)) { const row = new Map(); for (const x of list(await timeline.GetItemListInTrack('audio', c.track))) row.set((await x.GetStart()) - t.start, x); rows.set(c.track, row); }
      const x = rows.get(c.track).get(c.at); if (!x || (await x.GetEnd()) - t.start !== c.at + c.long) throw moved();
      const spot = { mediaType: 2, trackIndex: c.track, recordFrame: t.start + c.at };
      jobs.push({ c, x, id: await x.GetUniqueId(), name: await x.GetName(), old: Object.assign({ mediaPoolItem: await x.GetMediaPoolItem(), startFrame: await x.GetSourceStartFrame(), endFrame: await x.GetSourceEndFrame() }, spot), spot });
    }
    const { pool, out } = await clips(project, [...new Set(changes.map((c) => c.file))], 'Levels'); // the new sounds are in the media pool before anything is taken off
    for (const j of jobs) { const clip = out.get(j.c.file), own = rate((await clip.GetClipProperty('FPS')) || t.fps), a = Math.round(j.c.from * own); j.info = Object.assign({ mediaPoolItem: clip, startFrame: a, endFrame: a + Math.round((j.c.long / t.fps) * own) - 1 }, j.spot); }
    if ((await timeline.GetUniqueId()) !== t.id || (await (await project.GetCurrentTimeline()).GetUniqueId()) !== t.id) throw moved();
    /** Puts sounds on and looks whether each one is where it should be. Gives those that aren't. */
    const lay = async (some) => {
      const put = list(await pool.AppendToTimeline(some.map((j) => j.info)).catch(() => [])), bad = [], stray = new Set(put);
      for (const j of some) {
        let ok = false; for (const x of stray) if ((await x.GetStart()) === j.info.recordFrame && (await x.GetTrackTypeAndIndex())[1] === j.info.trackIndex) { const d = j.c.long - ((await x.GetEnd()) - j.info.recordFrame); if (!d) { stray.delete(x); j.now = await x.GetUniqueId(); ok = true; } else j.info.endFrame += d; break; } // a frame too short or too long is made up for the next time
        if (!ok) bad.push(j);
      }
      if (stray.size) await timeline.DeleteClips([...stray], false);
      return bad;
    };
    /** Swaps these clips. One that Resolve doesn't take gets a second try of its own, and then the old sound is put back. */
    const swap = async (some) => {
      if (!(await timeline.DeleteClips(some.map((j) => j.x), false))) throw fail('SWAP', 'DaVinci Resolve could not take the old sounds off. Is one of its own windows open?');
      for (const j of await lay(some)) if ((await lay([j])).length) { j.lost = !list(await pool.AppendToTimeline([j.old]).catch(() => [])).length; left.push(j); }
    };
    const left = [];
    try {
      for (const i of rows.keys()) if (await timeline.GetIsTrackLocked('audio', i)) { await timeline.SetTrackLock('audio', i, false); locked.push(i); }
      await swap(jobs.slice(0, 1)); if (jobs.length > 1 && !left.length) await swap(jobs.slice(1)); // one first: if Resolve doesn't want it, the rest is never touched
    } finally { for (const i of locked) await timeline.SetTrackLock('audio', i, true); }
    return { timeline: t.id, items: jobs.map((j) => (j.now ? [j.id, j.now] : null)), left: left.map((j) => ({ name: j.name, track: j.c.track, at: j.c.at, volume: j.c.volume, lost: j.lost })) }; // a clip that was put back has a volume of 0 in Resolve
  }
  /** The sounds in our bin “Levels” that no timeline of this project uses. toss: takes them out of the media pool, after looking at every timeline to be sure. */
  async function spare({ toss = false } = {}) {
    const { project } = await open(false), pool = await project.GetMediaPool(), out = { project: await project.GetName(), id: await project.GetUniqueId(), files: [] }; let bin = await pool.GetRootFolder();
    for (const n of [BIN, 'Levels']) { let sub = null; for (const f of list(await bin.GetSubFolderList())) if ((await f.GetName()) === n) { sub = f; break; } if (!sub) return out; bin = sub; }
    let idle = []; for (const x of list(await bin.GetClipList())) if (String(await x.GetClipProperty('Usage')) === '0') idle.push([x, String(await x.GetClipProperty('File Path'))]);
    if (toss && idle.length) {
      const used = new Set(); for (let i = 1, n = await project.GetTimelineCount(); i <= n; i++) { const t = await project.GetTimelineByIndex(i); for (let a = 1, m = await t.GetTrackCount('audio'); a <= m; a++) for (const x of list(await t.GetItemListInTrack('audio', a))) { const p = await x.GetMediaPoolItem(); if (p) used.add(await p.GetUniqueId()); } }
      const keep = []; for (const q of idle) if (!used.has(await q[0].GetUniqueId())) keep.push(q); idle = keep;
      if (idle.length && !(await pool.DeleteClips(idle.map((q) => q[0])))) throw fail('SPARE', 'DaVinci Resolve could not take them out of the media pool. Nothing was cleared.');
    }
    out.files = idle.map((q) => q[1]).filter(Boolean); return out;
  }
  // for the cursor
  let held = null; // the timeline the cursor works on, so it isn't looked up again for every clip
  /** Shows the Edit page (or `page`) and puts the playhead on a frame, if one is given. Gives where it was before, and how many audio tracks there are. */
  async function stand({ timeline: want, frame = null, page = 'edit' }) {
    const { resolve, timeline } = await open(false); if ((await timeline.GetUniqueId()) !== want) throw fail('MOVED', 'Another timeline is open now. Go back to the first one and try again.');
    const was = await resolve.GetCurrentPage(); if (page && was !== page && !(await resolve.OpenPage(page))) throw fail('PAGE', 'DaVinci Resolve could not open its Edit page.');
    const tc = String(await timeline.GetCurrentTimecode()), fps = rate(await timeline.GetSetting('timelineFrameRate')), start = +(await timeline.GetStartFrame()) || 0, now = toFrames(tc, fps);
    held = { timeline, fps, start, drop: /;/.test(tc) }; if (frame != null) await jump({ frame }); return { frame: now == null ? null : now - start, page: was, tracks: await timeline.GetTrackCount('audio') };
  }
  /** Only moves the playhead. */
  const jump = async ({ frame }) => { await held.timeline.SetCurrentTimecode(toTc(held.start + frame, held.fps, held.drop)); };
  /** Locks tracks, or opens those of them that are locked. Gives the ones it changed. */
  async function locks({ timeline: want, tracks, on }) {
    const { timeline } = await open(false), out = []; if ((await timeline.GetUniqueId()) !== want) return out; for (const i of tracks) if (!!(await timeline.GetIsTrackLocked('audio', i)) !== on && (await timeline.SetTrackLock('audio', i, on))) out.push(i); return out;
  }
  /** What is selected on the timeline: [{id, kind: audio | video, track}]. */
  async function chosen() {
    const out = []; for (const x of list(await held.timeline.GetSelectedClips())) { const [kind, track] = list(await x.GetTrackTypeAndIndex()); out.push({ id: await x.GetUniqueId(), kind, track: +track || 0 }); } return out;
  }
  let shelf = null; // our files in the media pool, from the last time it was looked through
  /** Which of our files the open project uses, by Resolve's own count: {id, name, used: Map(file → empty Set)}. On which timeline is not asked here: Resolve would have to load every one of them. */
  async function usage({ same, ours }) {
    const { project } = await open(false), pool = await project.GetMediaPool(), mine = new Map(), used = new Map(), id = await project.GetUniqueId();
    const walk = async (f) => { for (const x of list(await f.GetClipList())) { const p = await x.GetClipProperty('File Path'); if (p && ours(same(p))) { const k = same(p); if (!mine.has(k)) mine.set(k, []); mine.get(k).push(x); } } for (const s of list(await f.GetSubFolderList())) await walk(s); };
    await walk(await pool.GetRootFolder());
    for (const [f, l] of mine) for (const x of l) if (String(await x.GetClipProperty('Usage')) !== '0') { used.set(f, new Set()); break; }
    shelf = { id, mine }; return { id, name: await project.GetName(), used };
  }
  /** Takes files out of the media pool that nothing uses, so Resolve lets go of them. files: as they were called in usage. */
  async function forget({ files }) {
    const { project } = await open(false); if (!shelf || shelf.id !== (await project.GetUniqueId())) return 0;
    const l = []; for (const f of files) for (const x of shelf.mine.get(f) || []) if (String(await x.GetClipProperty('Usage')) === '0') l.push(x);
    if (l.length) await (await project.GetMediaPool()).DeleteClips(l); return l.length;
  }
  /** One thing at a time, and an answer even if Resolve is busy with a window of its own. */
  const turn = (fn, limit) => (arg) => {
    const job = last.then(() => fn(arg)); last = job.catch(() => {});
    let clock; const late = new Promise((_, no) => { clock = setTimeout(() => { last = Promise.resolve(); no(fail('BUSY', 'DaVinci Resolve isn’t answering. Is one of its own windows open, or is it rendering?')); }, limit); });
    return Promise.race([job, late]).finally(() => clearTimeout(clock));
  };
  return { state: turn(state, 20000), place: turn(place, 90000), remove: turn(remove, 30000), there: turn(there, 15000), sounds: turn(sounds, 60000), level: turn(level, 120000), spare: turn(spare, 60000), stand: turn(stand, 15000), jump: turn(jump, 15000), locks: turn(locks, 15000), chosen: turn(chosen, 15000), usage: turn(usage, 60000), forget: turn(forget, 15000), close() { try { if (link && !leaving) load().CleanUp(); } /* never when Resolve is closing too: each would wait for the other */ catch (e) { /* it's closing anyway */ } link = null; } };
};
Object.assign(module.exports, { rate, toFrames, toTc, list });
