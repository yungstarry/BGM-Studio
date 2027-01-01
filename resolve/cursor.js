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

/** Resolve's shortcuts for the volume of a clip, from the user's own list if there is one: {up1, down1, up3, down3}, each [s, c, a in any mix, character]. */
const PLAIN = { up1: ['ca', '='], down1: ['ca', '-'], up3: ['sa', '='], down3: ['sa', '-'] }, NAMES = { up1: 'clipAudioIncreaseAudioLevel1dB', down1: 'clipAudioDecreaseAudioLevel1dB', up3: 'clipAudioIncreaseAudioLevel3dB', down3: 'clipAudioDecreaseAudioLevel3dB' };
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
  /** The timeline as it is on the screen, once the playhead stands still: {x, top, end, rows: [[top, bottom] of every audio track that can be seen]}. */
  const look = async () => {
    let was = null; for (let i = 0; i < 14; i++) { const v = await h.ask('look').then((r) => r.map(Number), (e) => { if (e.stop !== 'line') throw e; return null; }); if (v && was && v.join() === was.join()) { const rows = []; for (let k = 3; k + 1 < v.length; k += 2) rows.push([v[k], v[k + 1]]); return { x: v[0], top: v[1], end: v[2], rows }; } was = v; await wait(i < 3 ? 25 : 90); }
    throw halt('line');
  };
  let last = []; // what was selected before
  /** Clicks, and waits until Resolve has a new selection: right after a click it can still tell the old one. */
  async function click(x, y, c) {
    await h.ask(`click ${Math.round(x)} ${Math.round(y)}`); clicks++; let l = []; const t0 = Date.now();
    for (let i = 0; Date.now() - t0 < 260; i++) { l = await bridge.chosen(); if (good(l, c)) break; if (!same(l, last) && i) break; await wait(15); }
    if (!good(l, c)) { await wait(120); l = await bridge.chosen(); } slow = Math.max(slow, Date.now() - t0); last = l; return l; // (before the next click it has to be sure that this one missed)
  }
  let first = 1, sureOf = false, proven = false, clicks = 0, tracks = 0, slow = 0, blind = 0; const lost = new Set(); // first: which of the tracks is the first one that can be seen. sureOf: it was scrolled to an end, or found. proven: a clip was found that way. lost: tracks that were looked for in vain. blind: clips that weren't found without seeing the tracks
  const halt = (k) => Object.assign(fail('STOP', STOP[k]), { stop: k }), middle = ([a, b]) => Math.round((a + b) / 2);
  /** Scrolls the audio tracks all the way up or down, and looks again. */
  async function scroll(seen, up) { await h.ask(`wheel ${seen.x} ${seen.rows.length ? middle(seen.rows[0]) : seen.end - 20} ${up ? 40 : -40}`); const now = await look(); first = up ? 1 : Math.max(1, tracks - now.rows.length + 1); sureOf = true; proven = false; return now; }
  /** Clicks the clip where the playhead stands on it. True if Resolve says it is the right one, and nothing else is. */
  async function choose(c) {
    const spots = [[0.5, 0.5], [0.5, 0.25], [0.3, 0.75], [0.7, 0.3], [0.85, 0.6]]; let at = null, seen = null;
    for (const [along, down] of spots) {
      const frame = Math.min(c.at + c.long - 1, c.at + Math.floor(c.long * along)); if (frame !== at) { await bridge.jump({ frame }); at = frame; seen = null; } if (!seen) seen = await look();
      if (!seen.rows.length) return hunt(c, seen); // (another version of Resolve may look different)
      if (seen.rows.length >= tracks) first = 1; else if (!sureOf) seen = await scroll(seen, true);
      let k = c.track - first; if (k < 0 || k >= seen.rows.length) { seen = await scroll(seen, k < 0); k = c.track - first; } if (k < 0 || k >= seen.rows.length) break; // it is somewhere in the middle
      const [y0, y1] = seen.rows[k], l = await click(seen.x, y0 + (y1 - y0) * down, c); if (good(l, c)) return (proven = true);
      const other = l.find((x) => x.kind === 'audio'); if (other && other.track !== c.track && l.length === 1) first = other.track - k; // the tracks were scrolled
    }
    return seen.rows.length < tracks && !proven && !lost.has(c.track) && climb(c, seen);
  }
  /** Not all tracks fit on the screen, and this one isn't where it should be: from the top down, a little at a time, until it is there. Once for each track. */
  async function climb(c, seen) {
    seen = await scroll(seen, true);
    for (let step = 0; step < tracks + 3 && seen.rows.length; step++) {
      for (const k of seen.rows.keys()) { const l = await click(seen.x, middle(seen.rows[k]), c); if (good(l, c)) { first = c.track - k; return (sureOf = proven = true); } const other = l.find((x) => x.kind === 'audio'); if (other && l.length === 1 && other.track - k + seen.rows.length <= c.track) break; } // (it is further down)
      await h.ask(`wheel ${seen.x} ${middle(seen.rows[0])} -1`); sureOf = false; seen = await look();
    }
    lost.add(c.track); return false;
  }
  /** Row by row from the bottom up: only where the tracks can't be told apart in the picture. What isn't found is looked for once more further down. After two that can't be found it ends: each of them takes long. */
  async function hunt(c, seen) {
    for (let way = 0; way < 2; way++) { const ys = Array.from({ length: Math.max(0, Math.floor((seen.end - seen.top - 55) / 12)) }, (_, i) => seen.end - 9 - i * 12); for (const y of rows.has(c.track) ? [rows.get(c.track), ...ys] : ys) { const l = await click(seen.x, y, c); if (good(l, c)) { rows.set(c.track, y); return true; } } if (!way) { rows.clear(); seen = await scroll(seen, false); if (seen.rows.length) break; } }
    if (++blind > 1) throw halt('tracks'); return false;
  }
  const press = async (c, by) => { const three = by > 0 ? keys.up3 : keys.down3, one = by > 0 ? keys.up1 : keys.down1, n = Math.abs(by), big = three ? Math.floor(n / 3) : 0; if (big) await h.ask(`keys ${three[0]} ${three[1]} ${big}`); if (n - big * 3) await h.ask(`keys ${one[0]} ${one[1]} ${n - big * 3}`); };
  try {
    locked = await bridge.locks({ timeline, tracks: [...new Set(list.map((c) => c.track))], on: false }); back = await bridge.stand({ timeline }); tracks = back.tracks; await h.ask('find'); await start(); await h.ask('front'); last = await bridge.chosen(); note(`ready: ${list.length} clips, ${tracks} audio tracks`);
    for (const c of list) {
      say(seen++, list.length); const n = clicks, ok = await choose(c); note(`A${c.track} at ${c.at}, ${c.long} long: ${ok ? 'found' : 'NOT found'} after ${clicks - n} clicks, first track in view A${first}${ok ? '' : `, selected: ${JSON.stringify(last)}`}`); if (!ok) { left.set(c.id, lost.has(c.track) ? 'it could not be clicked: it is very short, or its track is out of view' : 'it could not be clicked'); continue; }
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
  } finally { note(`end: ${done.size} set, ${left.size} not; ${clicks} clicks, the slowest answer took ${slow} ms`); keep(log.join('\n')); await h.ask('home').catch(() => {}); h.close(); if (locked.length) await bridge.locks({ timeline, tracks: locked, on: true }).catch(() => {}); if (back) await bridge.stand({ timeline, frame: back.frame, page: back.page }).catch(() => {}); }
  return { done: [...done], left: list.concat(others).filter((c) => left.has(c.id)).map((c) => ({ name: c.name, track: c.track, at: c.at, why: left.get(c.id) })), stopped };
}
module.exports = { turn, shortcuts, hands, can: process.platform === 'win32' };
