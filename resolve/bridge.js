/* Everything that talks to DaVinci Resolve: reading the open timeline, putting sounds on it, and taking them off again.
   It runs in the extension's main process and uses Resolve's promise API. Frames are counted from the start of the timeline. */
'use strict';
const path = require('path');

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

/** load: gives Resolve's module; id: the plugin's id; current: asks for the id of the open timeline another way (or null); quit: called when Resolve closes. */
module.exports = function bridge({ load, id, current = async () => null, quit = () => {} }) {
  let link = null, last = Promise.resolve();
  async function connect() {
    if (link) { try { if (await link.GetProjectManager()) return link; } catch (e) { /* Resolve was restarted */ } link = null; }
    let module; try { module = load(); } catch (e) { throw fail('OFF', 'This window isn’t running inside DaVinci Resolve.'); }
    if (!(await module.InitializePromise(id))) throw fail('OFF', 'DaVinci Resolve didn’t accept the connection. Close this window and open it again from Workspace, Workflow Integrations.');
    link = await module.GetResolvePromise(); if (!link) throw fail('OFF', 'DaVinci Resolve didn’t answer.');
    try { module.RegisterCallback('ResolveQuit', quit); } catch (e) { /* the window then stays open until it is closed by hand */ }
    return link;
  }
  /** The open project and timeline. sure: checks that it really is the one on screen. */
  async function open(sure) {
    const resolve = await connect(), project = await (await resolve.GetProjectManager()).GetCurrentProject(); if (!project) throw fail('PROJECT', 'No project is open in DaVinci Resolve.');
    let timeline = await project.GetCurrentTimeline();
    if (sure) {
      const real = await current().catch(() => null);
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
      if (mine.length) for (const x of l) { const k = await x.GetUniqueId(); if (mine.some((p) => p.items.includes(k))) found.set(k, { at: (await x.GetStart()) - t.start, track: i }); }
    }
    const own = seen * 2 >= heard ? seen : heard; if (own > 0) t.length = Math.min(t.length, Math.round(own)); // the edit ends where its picture ends, however long our music rings on; a timeline that is mostly sound ends with that
    out.placed = mine.map((p) => Object.assign({}, p, { items: p.items.filter((k) => found.has(k)) })).filter((p) => p.items.length).map((p) => Object.assign(p, { at: Math.min(...p.items.map((k) => found.get(k).at)) }));
    return out;
  }

  // ------------------------------------------------------------------ putting sounds on the timeline
  /** Files as clips in our own bin. A file that is there already isn't imported twice. */
  async function clips(project, files) {
    const pool = await project.GetMediaPool(), root = await pool.GetRootFolder(), was = await pool.GetCurrentFolder(), same = (a, b) => path.normalize(String(a)).toLowerCase() === path.normalize(b).toLowerCase(), out = new Map();
    let bin = null; for (const f of list(await root.GetSubFolderList())) if ((await f.GetName()) === BIN) { bin = f; break; }
    if (!bin) bin = await pool.AddSubFolder(root, BIN);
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
  /** sounds: [{file, seconds, at, track}], at = frames from the start of the timeline, negative when it starts before it.
      timeline: the id it was meant for. swap: ids of clips it takes the place of. Gives {items, tracks, at}. */
  async function place({ timeline: want, sounds, swap = [] }) {
    const { project, timeline } = await open(true), t = await basics(timeline); if (want && t.id !== want) throw fail('MOVED', 'Another timeline is open now. The file is saved: go back to the first one, or press the button again to put it here.');
    const { pool, out } = await clips(project, [...new Set(sounds.map((s) => s.file))]), infos = [];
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
        const clip = out.get(s.file), total = Math.ceil(s.seconds * t.fps - 1e-6), skip = place != null ? (trim ? trim.left : 0) : Math.max(0, -s.at), at = place != null ? place : t.start + Math.max(0, s.at); if (skip >= total) continue;
        const long = Math.min(total - skip, trim ? trim.long : Infinity), row = await plan.room(s.track || TRACK, at, at + long), info = { mediaPoolItem: clip, mediaType: 2, trackIndex: row.i, recordFrame: at };
        if (skip || long < total) { const own = rate(await clip.GetClipProperty('FPS') || t.fps) / t.fps; Object.assign(info, { startFrame: Math.round(skip * own), endFrame: Math.round((skip + long) * own) - 1 }); } // a sound counts its frames at the project's rate, which the timeline may not share
        infos.push(info);
      }
      const items = list(await pool.AppendToTimeline(infos)), ids = []; let first = null;
      for (const x of items) { ids.push(await x.GetUniqueId()); const a = (await x.GetStart()) - t.start; if (first == null || a < first) first = a; }
      if (ids.length < infos.length) { if (items.length) await timeline.DeleteClips(items, false); throw fail('PLACE', 'DaVinci Resolve imported the sound but didn’t put it on the timeline. You find it in the media pool, in the bin “BGM Studio”.'); }
      return { timeline: t.id, items: ids, tracks: plan.added, at: first, names: [...new Set(sounds.map((s) => s.track || TRACK))] };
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
  /** One thing at a time, and an answer even if Resolve is busy with a window of its own. */
  const turn = (fn, limit) => (arg) => {
    const job = last.then(() => fn(arg)); last = job.catch(() => {});
    let clock; const late = new Promise((_, no) => { clock = setTimeout(() => { last = Promise.resolve(); no(fail('BUSY', 'DaVinci Resolve isn’t answering. Is one of its own windows open, or is it rendering?')); }, limit); });
    return Promise.race([job, late]).finally(() => clearTimeout(clock));
  };
  return { state: turn(state, 20000), place: turn(place, 90000), remove: turn(remove, 30000), close() { try { if (link) load().CleanUp(); } catch (e) { /* it's closing anyway */ } link = null; } };
};
Object.assign(module.exports, { rate, toFrames, list });
