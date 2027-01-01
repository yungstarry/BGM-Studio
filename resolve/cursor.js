/* The Levels page's second way: instead of copies of the sounds, it moves Resolve's own volume. The cursor clicks each clip,
   Resolve is asked whether the right one is chosen, and only then its own shortcuts turn it up or down. Afterwards the
   volumes are read back. Windows only. It runs in the extension's main process; hands.ps1 has the mouse and the keyboard. */
'use strict';
const fs = require('fs'), path = require('path'), { spawn } = require('child_process'), { read } = require('./sounds.js');
const fail = (code, text) => Object.assign(new Error(text), { code }), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const STOP = { // why the hands stopped, in words
  esc: 'You pressed Esc, so it stopped.', moved: 'The mouse was moved, so it stopped.', front: 'Another window came to the front, so it stopped.', dialog: 'DaVinci Resolve has a window of its own open. Close it and try again.', covered: 'Another window lies over the timeline. Move it away and try again.',
  window: 'DaVinci Resolve’s window can’t be found.', line: 'The playhead can’t be seen. Make the timeline bigger on the Edit page and try again.', picture: 'DaVinci Resolve’s window can’t be seen.', tracks: 'The audio tracks can’t be made out on your screen, so it stopped. Make the timeline taller on the Edit page and try again, or use “With copies”.', key: 'Your keyboard doesn’t have the keys for it.',
};

/** Resolve's shortcuts for the volume of a clip, and to zoom in and out, from the user's own list if there is one: {up1, down1, up3, down3, closer, wider}, each [s, c, a in any mix, character]. */
const PLAIN = { up1: ['ca', '='], down1: ['ca', '-'], up3: ['sa', '='], down3: ['sa', '-'], closer: ['c', '='], wider: ['c', '-'] }, NAMES = { up1: 'clipAudioIncreaseAudioLevel1dB', down1: 'clipAudioDecreaseAudioLevel1dB', up3: 'clipAudioIncreaseAudioLevel3dB', down3: 'clipAudioDecreaseAudioLevel3dB', closer: 'viewZoomSubZoomIn', wider: 'viewZoomSubZoomOut' };
const WIDE = 12, GOAL = 24; // points on the screen: a clip narrower than WIDE can't be clicked for certain, so the timeline is zoomed in until the shortest one has GOAL
function shortcuts(file = path.join(process.env.APPDATA || '', 'Blackmagic Design', 'DaVinci Resolve', 'Preferences', 'keyboard.preset.xml')) {
  const out = Object.assign({}, PLAIN); let b; try { b = Buffer.from(/<PresetListBA>([0-9a-fA-F]+)/.exec(fs.readFileSync(file, 'utf8'))[1], 'hex'); } catch (e) { return out; }
  for (const [k, name] of Object.entries(NAMES)) {
    const word = Buffer.from(name, 'utf16le').swap16(), at = b.indexOf(word); if (at < 0 || at + word.length + 12 > b.length || b.readUInt32BE(at + word.length) < 1) continue;
    const code = b.readUInt32BE(at + word.length + 8), key = code & 0x1ffffff; if (key < 33 || key > 126 || code >>> 28) { out[k] = null; continue; } // (it was taken away, or is a key that can't be pressed here)
    out[k] = [(code & 0x2000000 ? 's' : '') + (code & 0x4000000 ? 'c' : '') + (code & 0x8000000 ? 'a' : '') || '-', String.fromCharCode(key).toLowerCase()];
  }
  return out;
}

/** The process with the mouse and the keyboard: ask('click 10 20') gives the words after OK, or throws. */
function hands() {
  const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'hands.ps1')], { windowsHide: true }), lines = [], waiting = []; let text = '', gone = false;
  const give = (x) => { const w = waiting.shift(); if (w) w(x); else lines.push(x); }, end = () => { gone = true; while (waiting.length) waiting.shift()(null); };
  p.stdout.on('data', (d) => { text += d; for (let i; (i = text.indexOf('\n')) >= 0; text = text.slice(i + 1)) give(text.slice(0, i).trim()); }); p.on('error', end); p.on('close', end); p.stdin.on('error', () => {});
  const next = (ms) => new Promise((res) => { if (lines.length) return res(lines.shift()); if (gone) return res(null); const w = (x) => { clearTimeout(clock); res(x); }, clock = setTimeout(() => { waiting.splice(waiting.indexOf(w), 1); res(null); }, ms); waiting.push(w); }), ready = next(20000);
  return {
    async ask(line) { if ((await ready) !== 'READY') throw fail('HANDS', 'Windows didn’t allow the cursor to be moved. Use “With copies” instead.'); p.stdin.write(line + '\n'); const r = await next(15000); if (!r) throw fail('HANDS', 'The cursor stopped answering.'); const [ok, ...rest] = r.split(' '); if (ok !== 'OK') throw Object.assign(fail('STOP', STOP[rest[0]] || 'The cursor couldn’t go on.'), { stop: rest[0] }); return rest; },
    close() { try { p.stdin.end('end\n'); } catch (e) { /* it's gone */ } setTimeout(() => { if (!gone) p.kill(); }, 1500).unref(); },
  };
}

/** Sets the volume of clips on the open timeline with the cursor. changes: [{id, name, track, at, long (frames), now, to (dB)}]; every step is one whole dB.
    others: the clips that must stay as they are, [{id, name, track, at, long, now}]: if one of them was hit after all, it is put back. say(done, all): how far it is. keep(text): what happened, step by step. Gives {done: [id], left: [{name, track, at, why}], stopped: why it ended early, or ''}. */
async function turn({ bridge, told, timeline, changes, others = [], say = () => {}, start = async () => {}, make = hands, keys = shortcuts(), keep = () => {} }) {
  if (['up1', 'down1'].some((k) => !keys[k])) throw fail('KEYS', 'DaVinci Resolve has no shortcut for “Increase Audio Level 1dB” or “Decrease Audio Level 1dB”. Give it one under Keyboard Customization, or use “With copies”.');
  const list = changes.filter((c) => Math.round(c.to - c.now)).sort((a, b) => a.track - b.track || a.at - b.at), done = new Set(), left = new Map(), rows = new Map(), h = make(), t0 = Date.now(), log = [], note = (x) => log.push(`${((Date.now() - t0) / 1000).toFixed(2)} s  ${x}`); let stopped = '', back = null, locked = [], sure = false, seen = 0;
  /** What Resolve says the volumes are now, by the clip's place. */
  const volumes = async () => { const x = await told().catch(() => null); if (!x || x.id !== timeline) return null; const l = read(x.text); return (c) => { const y = l[c.track - 1] && l[c.track - 1].get(Math.round(c.at)); return y ? y.volume : null; }; };
  const good = (l, c) => l.some((x) => x.id === c.id) && l.every((x) => x.id === c.id || x.kind !== 'audio'), same = (p, q) => p.length === q.length && p.every((x, i) => x.id === q[i].id);
  const halt = (k) => Object.assign(fail('STOP', STOP[k]), { stop: k }), middle = ([a, b]) => Math.round((a + b) / 2), combo = ([mods, key], n) => h.ask(`keys ${mods} ${key} ${n}`);
  // ---- looking. rows: [top, bottom, name] of every audio track that can be seen; name: a number that stands for the picture of “A1”, “A2” ..., or 0 if it can't be read
  let view = null, tracks = 0, first = 0; const names = new Map(); // first: which track is the topmost one in view, 0: not known yet. names: which track a name belongs to
  const sameRows = (a, b) => a.length === b.length && a.every((r, i) => r.join() === b[i].join());
  /** The timeline as it is on the screen, once it stands still. far: the playhead must be somewhere else than before; Resolve sometimes draws it late. */
  let still = 0; async function look(far = false) {
    let was = null; const from = view && view.x, t0 = Date.now(); for (let i = 0; i < 16; i++) {
      const v = await h.ask('look').then((r) => r.map(Number), (e) => { if (e.stop !== 'line') throw e; return null; });
      if (v && was && v.join() === was.join()) { const late = far && v[0] === from; if (!late || still > 1 || Date.now() - t0 > 500) { if (late) still++; const rows = [], old = view; for (let k = 3; k + 2 < v.length; k += 3) rows.push([v[k], v[k + 1], v[k + 2]]); view = { x: v[0], top: v[1], end: v[2], rows }; first = which(old); learn(); return view; } }
      was = v; await wait(i < 3 ? 25 : 90);
    }
    throw halt('line');
  }
  const which = (old) => { if (view.rows.length >= tracks) return 1; for (const [k, r] of view.rows.entries()) if (r[2] && names.has(r[2])) return Math.max(0, names.get(r[2]) - k); return old && sameRows(old.rows, view.rows) ? first : 0; };
  /** Remembers the names in view, so each of them says where it is the next time. */
  const learn = () => { if (first) view.rows.forEach((r, k) => { if (r[2] && !names.has(r[2])) names.set(r[2], first + k); }); };
  /** Turns the wheel over the tracks, and waits until they have moved. False if they don't. size: 120 is a whole notch. */
  async function roll(n, ms, size = 120) { const was = view.rows; await h.ask(`wheel ${view.x} ${was.length ? middle(was[0]) : view.end - 20} ${n} ${size}`); for (const t = Date.now(); Date.now() - t < ms; await wait(40)) if (!sameRows((await look()).rows, was)) return true; return false; }
  /** All the way up or down. A long timeline takes its time, so it goes on until nothing moves any more. */
  async function scroll(up) { for (let i = 0; i < 15 && (await roll(up ? 10 : -10, 600)); i++); if (!first) { first = up ? 1 : Math.max(1, tracks - view.rows.length + 1); learn(); } }
  const lost = new Set(); let size = 40; // lost: tracks that can't be brought into view. size: of the steps, a third of a notch to begin with; not every Resolve takes that
  /** In which row the track of a clip is, after scrolling to it if it must be. The playhead stands on the clip. -1: it can't be brought into view. */
  async function rowOf(c) {
    const track = c.track, k = () => (first && track >= first && track - first < view.rows.length ? track - first : -1); if (k() >= 0) return k(); if (lost.has(track)) return -1;
    if (!first) await scroll(true); let up = track < first, steps = 0, turns = 0; // turns: how often it went past it
    for (let way = 0; way < 2 && turns < 4 && k() < 0; way++) { // past it, and nothing in view was known: once more, from the other end
      for (let n = 1, idle = 0; steps < 120 && idle < 7 && turns < 4 && k() < 0; steps++) { // in small steps, so there is always a track in view that is known
        const was = first; if (was && up !== track < was) { up = !up; turns++; } idle = (await roll(up ? n : -n, 250, size)) ? 0 : idle + 1; if (idle) { if (idle === 4) { size = 120; n = 1; } continue; }
        if (!first) await probe(c); if (first && was) n = first === was ? Math.min(size < 120 ? 3 : 2, n + 1) : Math.abs(first - was) > 1 ? 1 : n;
      }
      if (k() < 0) await scroll(up);
    }
    if (k() < 0) lost.add(track); note(`A${track} ${k() < 0 ? 'can’t be brought into view' : 'is in view'} after ${steps} steps of ${size}: ${view.rows.length} of ${tracks} tracks, from A${first}`); return k();
  }
  /** No track in view is known: what Resolve says about a click in each row tells which one it is. */
  async function probe(c) { for (const [k, r] of view.rows.entries()) { const l = (await click(view.x, middle(r), c)).filter((x) => x.kind === 'audio'); if (l.length === 1 && (click.fresh || l[0].id === c.id) && l[0].track > k) { first = l[0].track - k; learn(); return; } } }
  // ---- how close it is
  let zoomed = 0, scale = null, stood = null, follows = true; // zoomed: how many steps. scale: points on the screen for one frame, if it is known. stood: the frame the playhead was put on last. follows: the view goes along with the playhead
  /** Out and in again: that puts the playhead back into view. */
  async function around() { const n = zoomed; await combo(keys.wider, n); zoomed = 0; await wait(200 + n * 15); await look(); await combo(keys.closer, n); zoomed = n; await wait(200 + n * 15); }
  /** Puts the playhead on a frame and looks. */
  async function go(frame) {
    const far = scale && stood != null && Math.abs(frame - stood) * scale >= 2; await bridge.jump({ frame }); stood = frame; if (zoomed && !follows) await around();
    try { return await look(far); } catch (e) { if (e.stop !== 'line' || !zoomed) throw e; }
    if (follows) { follows = false; note('the view doesn’t follow the playhead: out and in again for every clip'); await around(); const v = await look().catch((e) => { if (e.stop !== 'line') throw e; return null; }); if (v) return v; }
    note('the playhead is lost when it is zoomed in: back to how it was'); await combo(keys.wider, zoomed); zoomed = 0; scale = null; await wait(200); return look();
  }
  /** How many points one frame takes at this place, or null if it can't be told. */
  async function measure(frame, end) {
    scale = null; const a = (await go(frame)).x; let d = 0, n = 0; for (const far of [4, 40, 400, 4000]) {
      let to = frame + far < end ? frame + far : frame - far; const most = to < 0; if (most) to = frame > end / 2 ? 0 : end - 1; // (no more than there is)
      await bridge.jump({ frame: to }); stood = to; await wait(150); n = Math.abs(to - frame); d = ((await look()).x - a) * (to > frame ? 1 : -1); if (d < 0 || !n) return null; if (d >= 12 || most) break;
    } return d ? d / n : null;
  }
  /** Zooms in until the shortest clip is wide enough to be clicked. */
  async function closer() {
    const c = list.reduce((a, b) => (b.long < a.long ? b : a)), at = c.at + Math.floor(c.long / 2), end = Math.max(...list.concat(others).map((x) => x.at + x.long)); scale = await measure(at, end); note(`the shortest clip has ${c.long} frames, ${scale ? (c.long * scale).toFixed(1) + ' points on the screen' : 'its width can’t be told'}`);
    if (!scale || c.long * scale >= WIDE || !keys.closer || !keys.wider) return; const v = await go(at), y = v.rows.length ? middle(v.rows[0]) : v.end - 20; await h.ask(`click ${v.x} ${y}`); await wait(200); // so the keys go to the timeline
    for (let round = 0, step = 0; round < 7 && c.long * scale < GOAL && zoomed < 60; round++) {
      const n = step ? Math.min(12, Math.max(1, Math.ceil(Math.log(GOAL / (c.long * scale)) / Math.log(step)))) : 2, was = scale; await combo(keys.closer, n); zoomed += n; await wait(250 + n * 30); const now = await measure(at, end);
      if (!now || now < was * 1.03) { if (!now || zoomed === n) { await combo(keys.wider, n); await wait(200); } zoomed -= n; scale = was; break; } // it can't go closer, or something else was zoomed
      step = Math.pow(now / was, 1 / n); scale = now;
    }
    last = await bridge.chosen(); note(`zoomed in by ${zoomed} steps: it has ${(c.long * scale).toFixed(1)} points now`);
  }
  // ---- clicking
  let last = [], clicks = 0, slow = 0, blind = 0; // last: what was selected before. blind: clips that weren't found without seeing the tracks
  /** Clicks, and waits until Resolve has a new selection: right after a click it can still tell the old one. */
  async function click(x, y, c) {
    await h.ask(`click ${Math.round(x)} ${Math.round(y)}`); clicks++; let l = []; const t0 = Date.now(), ms = () => Date.now() - t0;
    for (let i = 0; ms() < 260; i++) { l = await bridge.chosen(); if (good(l, c)) break; if (!same(l, last) && i) break; await wait(15); }
    if (!good(l, c)) { await wait(120); l = await bridge.chosen(); } while (!good(l, c) && l.length && same(l, last) && ms() < 800) { await wait(40); l = await bridge.chosen(); } // (before the next click it has to be sure that this one missed; a click always changes what is selected, unless Resolve is busy)
    slow = Math.max(slow, ms()); click.fresh = !same(l, last); last = l; return l;
  }
  /** Clicks the clip where the playhead stands on it. True if Resolve says it is the right one, and nothing else is. */
  async function choose(c) {
    let at = null; for (const [along, down] of [[0.5, 0.5], [0.5, 0.25], [0.3, 0.75], [0.7, 0.3], [0.85, 0.6]]) {
      const frame = Math.min(c.at + c.long - 1, c.at + Math.floor(c.long * along)); if (frame !== at) { await go(frame); at = frame; } if (!view.rows.length) return hunt(c); // (another version of Resolve may look different)
      const k = await rowOf(c); if (k < 0) return false; const [y0, y1] = view.rows[k], l = await click(view.x, y0 + (y1 - y0) * down, c); if (good(l, c)) return true;
      const other = l.find((x) => x.kind === 'audio'); if (other && l.length === 1 && click.fresh && other.track !== c.track) { names.clear(); first = Math.max(0, other.track - k); learn(); note(`the row of A${c.track} was A${other.track}`); } // what was clicked knows better
    }
    return false;
  }
  /** Row by row from the bottom up: only where the tracks can't be told apart in the picture. What isn't found is looked for once more further down. After two that can't be found it ends: each of them takes long. */
  async function hunt(c) {
    for (let way = 0; way < 2; way++) { const ys = Array.from({ length: Math.max(0, Math.floor((view.end - view.top - 55) / 12)) }, (_, i) => view.end - 9 - i * 12); for (const y of rows.has(c.track) ? [rows.get(c.track), ...ys] : ys) { const l = await click(view.x, y, c); if (good(l, c)) { rows.set(c.track, y); return true; } } if (!way) { rows.clear(); await h.ask(`wheel ${view.x} ${view.end - 20} -40`); await wait(300); await look(); } }
    if (++blind > 1) throw halt('tracks'); return false;
  }
  const press = async (c, by) => { const three = by > 0 ? keys.up3 : keys.down3, one = by > 0 ? keys.up1 : keys.down1, n = Math.abs(by), big = three ? Math.floor(n / 3) : 0; if (big) await h.ask(`keys ${three[0]} ${three[1]} ${big}`); if (n - big * 3) await h.ask(`keys ${one[0]} ${one[1]} ${n - big * 3}`); };
  try {
    locked = await bridge.locks({ timeline, tracks: [...new Set(list.map((c) => c.track))], on: false }); back = await bridge.stand({ timeline }); tracks = back.tracks; await h.ask('find'); await start(); await h.ask('front'); last = await bridge.chosen(); note(`ready: ${list.length} clips, ${tracks} audio tracks`); await closer();
    for (const c of list) {
      say(seen++, list.length); const n = clicks, ok = await choose(c); note(`A${c.track} at ${c.at}, ${c.long} long: ${ok ? 'found' : 'NOT found'} after ${clicks - n} clicks, first track in view A${first}${ok ? '' : `, selected: ${JSON.stringify(last)}`}`); if (!ok) { left.set(c.id, lost.has(c.track) ? 'its track can’t be brought into view: make the timeline taller and try again' : scale && c.long * scale < 4 ? 'it is too narrow to be clicked: zoom in on the timeline and try again' : 'it could not be clicked'); continue; }
      await press(c, Math.round(c.to - c.now)); done.add(c.id);
      if (!sure) { // the first one is looked at before anything else is touched
        await wait(150); const want = c.now + Math.round(c.to - c.now); let v = await volumes(), now = v && v(c); if (now != null && Math.abs(now - c.now) > 0.05 && Math.abs(now - want) > 0.2 && (now - c.now) * (want - now) > 0) { note(`it is at ${now}, not ${want}: once more`); await press(c, Math.round(want - now)); await wait(150); v = await volumes(); now = v && v(c); } if (now == null || Math.abs(now - want) > 0.2) { done.delete(c.id); if (now != null && Math.abs(now - c.now) < 0.05) throw fail('KEYS', 'DaVinci Resolve didn’t react to its own shortcut for the volume. Nothing was changed. Use “With copies” instead.'); throw fail('CHECK', `“${c.name}” isn’t at the level it should have (${now == null ? 'unknown' : now.toFixed(1)} dB). Undo it in DaVinci Resolve with Ctrl Z.`); } sure = true;
      }
    }
    say(list.length, list.length);
    for (let round = 0; round < 2; round++) { // what isn't right yet gets another try
      await wait(150); const v = await volumes(); if (!v) break; const off = list.filter((c) => done.has(c.id) && Math.abs((v(c) == null ? 999 : v(c)) - c.now - Math.round(c.to - c.now)) > 0.2); if (!off.length) break;
      for (const c of off) { const now = v(c); if (round || now == null || !(await choose(c))) { done.delete(c.id); left.set(c.id, now == null ? 'it could not be read again' : `it is at ${now.toFixed(1)} now`); } else await press(c, Math.round(c.to - now)); }
    }
    { const v = await volumes(); for (const c of v ? others : []) { const now = v(c); if (now == null || Math.abs(now - c.now) < 0.05) continue; note(`A${c.track} at ${c.at} was hit by mistake: ${c.now} -> ${now}`); if (await choose(c)) await press(c, Math.round(c.now - now)); const w = await volumes(), then = w && w(c); if (then == null || Math.abs(then - c.now) > 0.2) left.set(c.id, `it was changed by mistake, from ${c.now.toFixed(1)} to ${(then == null ? now : then).toFixed(1)}`); } }
  } catch (e) { note(`stopped: ${e.message}`); if (e.code !== 'STOP' || !seen) { if (!done.size) throw e; } stopped = e.message; // what was done until then is counted from what Resolve says
    const v = await volumes(); if (v) for (const c of others) { const now = v(c); if (now != null && Math.abs(now - c.now) > 0.05) left.set(c.id, `it was changed by mistake, from ${c.now.toFixed(1)} to ${now.toFixed(1)}`); } if (v) for (const c of list) { const now = v(c); if (now != null && Math.abs(now - c.now - Math.round(c.to - c.now)) <= 0.2) done.add(c.id); else { done.delete(c.id); left.set(c.id, now != null && Math.abs(now - c.now) > 0.05 ? `it is at ${now.toFixed(1)} now` : ''); } }
  } finally { note(`end: ${done.size} set, ${left.size} not; ${clicks} clicks, the slowest answer took ${slow} ms`); keep(log.join('\n')); if (zoomed) await combo(keys.wider, zoomed).catch(() => { if (stopped) stopped += ' The timeline is still zoomed in: press Shift Z to see all of it.'; }); await h.ask('home').catch(() => {}); h.close(); if (locked.length) await bridge.locks({ timeline, tracks: locked, on: true }).catch(() => {}); if (back) await bridge.stand({ timeline, frame: back.frame, page: back.page }).catch(() => {}); }
  return { done: [...done], left: list.concat(others).filter((c) => left.has(c.id)).map((c) => ({ name: c.name, track: c.track, at: c.at, why: left.get(c.id) })), stopped };
}
module.exports = { turn, shortcuts, hands, can: process.platform === 'win32' };
