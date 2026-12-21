/* UI: compose controls, the track stage (waveform, sections, live stem mixer), library, downloads. */
(function () {
  'use strict';
  const MG = window.MG;
  const $ = (id) => document.getElementById(id);
  const PARTS = MG.STEMS; // drums, bass, chords, melody, extras
  const STEM_INFO = {
    drums: { name: 'Drums', icon: '🥁', c: '#f59e0b' },
    bass: { name: 'Bass', icon: '🎸', c: '#22d3ee' },
    chords: { name: 'Chords', icon: '🎹', c: '#a78bfa' },
    melody: { name: 'Melody', icon: '🎵', c: '#f472b6' },
    extras: { name: 'Extras', icon: '✨', c: '#34d399' },
  };
  const SECTION_NAMES = { intro: 'Intro', A: 'Verse', B: 'Chorus', C: 'Break', outro: 'Outro' };
  const SECTION_NAMES_LAUNCH = { intro: 'Intro', A: 'Build', B: 'Drop', C: 'Break', outro: 'Outro' };
  const SECTION_COLORS = { intro: '#7c8aa5', A: '#38bdf8', B: null /* mood color */, C: '#a78bfa', outro: '#7c8aa5' };
  const ENERGY_WORDS = ['', 'Very calm', 'Calm', 'Relaxed', 'Easy', 'Balanced', 'Lively', 'Energetic', 'Driving', 'Powerful', 'Intense'];
  const FRAME_RATES = [24, 25, 30, 50, 60];
  const LS_SETTINGS = 'bgm.settings.v2', LS_HISTORY = 'bgm.history.v2', LS_FOLDER = 'bgm.downloadFolderName.v1';
  const LS_SAVED_LENGTHS = 'bgm.savedLengths.v1';
  const LS_LAST_TRACK = 'bgm.lastTrack.v1', LS_WORKSPACE_RESET = 'bgm.workspaceReset.v1';
  const MAX_HISTORY = 150;
  const TOUCH = matchMedia('(pointer: coarse)').matches;
  // Live stems keep 5 copies of the audio in memory; phones get them for tracks up to 2:30.
  const LIVE_LIMIT = TOUCH ? 150 : 300;

  // ------------------------------------------------------------ small helpers
  const clampInt = (v, a, b, d) => { v = parseInt(v, 10); return Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d; };
  const validFrameRate = (v) => FRAME_RATES.includes(+v) ? +v : 30;
  const clampDuration = (v, fps, fallback) => {
    const n = Number(v);
    const bounded = Number.isFinite(n) ? Math.max(10, Math.min(300, n)) : fallback;
    return Math.round(bounded * fps) / fps;
  };
  const randSeed = () => 100000 + Math.floor(Math.random() * 900000);
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage full or blocked */ } };
  const fmtTime = (s) => { s = Math.max(0, Math.floor(s + 0.0001)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const fmtFrameTime = (s, fps) => {
    const frame = Math.max(0, Math.round(s * fps));
    const wholeSeconds = Math.floor(frame / fps);
    return `${Math.floor(wholeSeconds / 60)}:${String(wholeSeconds % 60).padStart(2, '0')}:${String(frame % fps).padStart(2, '0')}`;
  };
  const fmtTrackTime = (s, fps, frameAware) => {
    const showFrames = frameAware == null ? Math.abs(s - Math.round(s)) > 0.0001 : frameAware;
    return showFrames ? fmtFrameTime(s, fps) : fmtTime(s);
  };
  const normalizeExtensionChain = (chain, maxDuration) => {
    if (!Array.isArray(chain)) return [];
    const normalized = [];
    for (const step of chain) {
      if (!step || !Number.isFinite(+step.duration)) continue;
      const frameRate = validFrameRate(step.frameRate);
      const duration = clampDuration(step.duration, frameRate, 30);
      if (duration <= (normalized.length ? normalized[normalized.length - 1].duration : 0)) continue;
      if (Number.isFinite(maxDuration) && duration >= maxDuration) continue;
      normalized.push({ duration, frameRate });
    }
    return normalized;
  };
  const normalizeSavedLengths = (lengths) => Array.isArray(lengths) ? lengths
    .filter((length) => length && Number.isFinite(+length.duration))
    .map((length) => {
      const frameRate = validFrameRate(length.frameRate);
      return { duration: clampDuration(length.duration, frameRate, 30), frameRate };
    })
    .filter((length, index, list) => list.findIndex((other) => Math.abs(other.duration - length.duration) < 0.0001) === index)
    : [];
  const parseTime = (txt, fps) => {
    txt = String(txt).trim();
    if (/^\d+:\d{1,2}:\d{1,2}$/.test(txt)) {
      const [m, s, f] = txt.split(':').map(Number);
      return s < 60 && f < fps ? m * 60 + s + f / fps : NaN;
    }
    if (/^\d+:\d{1,2}$/.test(txt)) { const [m, s] = txt.split(':').map(Number); return s < 60 ? m * 60 + s : NaN; }
    if (/^\d+$/.test(txt)) return Number(txt);
    return NaN;
  };
  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  const safeName = (s) => s.replace(/[\\/:*?"<>|]+/g, '').trim();
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let toastTimer = null;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
  }
  function timeAgo(ts) {
    const s = (Date.now() - ts) / 1000;
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' h ago';
    if (s < 86400 * 7) return Math.floor(s / 86400) + ' d ago';
    return new Date(ts).toLocaleDateString();
  }
  const setFill = (input) => {
    const min = +input.min || 0, max = +input.max || 100;
    input.style.setProperty('--p', ((input.value - min) / (max - min)) * 100 + '%');
  };

  // ------------------------------------------------------------ mixer model
  const defaultMix = () => ({
    levels: Object.fromEntries(PARTS.map((p) => [p, 100])),
    muted: Object.fromEntries(PARTS.map((p) => [p, false])),
    solo: null,
  });
  const cleanMix = (m) => {
    const d = defaultMix();
    if (!m) return d;
    PARTS.forEach((p) => {
      if (m.levels && Number.isFinite(+m.levels[p])) d.levels[p] = Math.max(0, Math.min(120, +m.levels[p]));
      if (m.muted) d.muted[p] = !!m.muted[p];
    });
    d.solo = PARTS.includes(m.solo) ? m.solo : null;
    return d;
  };
  const audible = (mix, p) => (mix.solo ? mix.solo === p : !mix.muted[p]);
  const levelGain = (v) => Math.pow(v / 100, 2); // audio taper: 50% = -12 dB, 120% = +3 dB
  const gainFor = (mix, p) => (audible(mix, p) ? levelGain(mix.levels[p]) : 0);
  const maskOf = (mix) => PARTS.reduce((a, p, i) => a | (audible(mix, p) ? 1 << i : 0), 0);
  const mixFromMask = (mask) => {
    const m = defaultMix();
    PARTS.forEach((p, i) => { m.muted[p] = !(mask & (1 << i)); });
    return m;
  };

  // ------------------------------------------------------------ track codes
  // Track codes keep whole-second lengths compact; -t stores frame precision and -x stores extension steps.
  const SCALE_CH = { major: 'M', minor: 'm', dorian: 'd', mixolydian: 'y', lydian: 'l', phrygian: 'p' };
  const CH_SCALE = Object.fromEntries(Object.entries(SCALE_CH).map(([k, v]) => [v, k]));
  const B36 = '0123456789abcdefghijklmnopqrstuvwxyz';
  function codeOf(s, mask) {
    const durationSeconds = Math.floor(s.duration);
    const frameSuffix = Math.abs(s.duration - Math.round(s.duration)) > 0.0001
      ? `-t${validFrameRate(s.frameRate)}_${Math.round(s.duration * validFrameRate(s.frameRate))}` : '';
    const extensionSuffix = s.extensionChain && s.extensionChain.length
      ? `-x${s.extensionChain.map((step) => `${validFrameRate(step.frameRate)}_${Math.round(step.duration * validFrameRate(step.frameRate))}`).join('.')}` : '';
    let c = `v${MG.ENGINE_VERSION}-${s.style}-${s.seed}-${s.bpm}-${s.energy}-${durationSeconds}-${mask == null ? 31 : mask}`;
    if (s.key != null || s.scale) c += `-k${s.key != null ? s.key : 'x'}${SCALE_CH[s.scale] || 'x'}`;
    if (s.ending && s.ending !== 'auto') c += '-e' + s.ending[0];
    if (s.flavor) c += '-f' + s.flavor;
    if (s.intro != null) c += '-i' + s.intro;
    if (s.lift) c += '-l';
    if (s.reseed && PARTS.some((p) => s.reseed[p])) c += '-r' + PARTS.map((p) => B36[s.reseed[p] || 0]).join('');
    return c + frameSuffix + extensionSuffix;
  }
  function parseCode(code) {
    const m = /^v(\d+)-([a-z]+)-(\d{1,9})-(\d{2,3})-(\d{1,2})-(\d{2,3})-(\d{1,2})(?:-k(x|\d{1,2})([Mmxdylp]))?(?:-e([nfs]))?(?:-f(\d))?(?:-i(\d{1,2}))?(-l)?(?:-r([0-9a-z]{5}))?(?:-t(24|25|30|50|60)_(\d{1,6}))?(?:-x((?:24|25|30|50|60)_\d{1,6}(?:\.(?:24|25|30|50|60)_\d{1,6})*))?$/.exec(String(code).trim());
    if (!m || !MG.STYLES[m[2]]) return null;
    const key = m[8] && m[8] !== 'x' ? clampInt(m[8], 0, 11, null) : null;
    let reseed = null;
    if (m[14]) { reseed = {}; PARTS.forEach((p, i) => { const v = B36.indexOf(m[14][i]); if (v > 0) reseed[p] = v; }); }
    const extensionChain = m[17] ? m[17].split('.').map((step) => {
      const [frameRate, frames] = step.split('_').map(Number);
      return { duration: frames / frameRate, frameRate };
    }) : [];
    return {
      version: +m[1],
      settings: normSettings({
        style: m[2], seed: +m[3],
        bpm: clampInt(m[4], 50, 180, 120), energy: clampInt(m[5], 1, 10, 6),
        duration: m[15] && m[16] ? +m[16] / +m[15] : clampInt(m[6], 10, 300, 60),
        frameRate: m[15] ? +m[15] : 30,
        extensionChain,
        key, scale: CH_SCALE[m[9]] || null,
        ending: { n: 'natural', f: 'fade', s: 'stinger' }[m[10]] || 'auto',
        flavor: m[11] ? +m[11] : 0, intro: m[12] != null ? clampInt(m[12], 0, 20, null) : null, lift: !!m[13], reseed,
      }),
      mask: +m[7],
    };
  }
  /** Every field a track needs, from a history entry / code / partial object. */
  function normSettings(h) {
    const st = MG.STYLES[h.style] ? h.style : 'launch';
    const n = MG.STYLES[st].flavors.length;
    const frameRate = validFrameRate(h.frameRate);
    const duration = clampDuration(h.duration, frameRate, 30);
    const reseed = {};
    if (h.reseed) PARTS.forEach((p) => { const v = +h.reseed[p]; if (v > 0 && v < 36) reseed[p] = v; });
    return {
      style: st, seed: +h.seed || 1, bpm: clampInt(h.bpm, 50, 180, 110), energy: clampInt(h.energy, 1, 10, 6),
      duration,
      frameRate,
      extensionChain: normalizeExtensionChain(h.extensionChain, duration),
      key: Number.isInteger(h.key) && h.key >= 0 && h.key < 12 ? h.key : null,
      scale: SCALE_CH[h.scale] ? h.scale : null,
      ending: ['natural', 'fade', 'stinger'].includes(h.ending) ? h.ending : 'auto',
      flavor: Number.isInteger(h.flavor) && h.flavor > 0 && h.flavor < n ? h.flavor : 0,
      intro: Number.isFinite(h.intro) && h.intro >= 0 ? Math.min(20, Math.round(h.intro)) : null,
      lift: !!h.lift,
      reseed: Object.keys(reseed).length ? reseed : null,
    };
  }

  // ------------------------------------------------------------ state
  const savedS = load('bgm.settings.v3', null) || {};
  const initStyle = MG.STYLES[savedS.style] ? savedS.style : 'launch';
  const S = {
    style: initStyle,
    frameRate: validFrameRate(savedS.frameRate),
    duration: clampDuration(savedS.duration, validFrameRate(savedS.frameRate), 30),
    bpm: savedS.bpm == null ? null : clampInt(savedS.bpm, 50, 180, null), // null = Auto
    energy: clampInt(savedS.energy, 1, 10, MG.STYLES[initStyle].energy || 6),
    energyAuto: savedS.energyAuto !== false,
    seed: randSeed(),
    key: Number.isInteger(savedS.key) ? savedS.key : null,
    scale: SCALE_CH[savedS.scale] ? savedS.scale : null,
    ending: ['auto', 'natural', 'fade', 'stinger'].includes(savedS.ending) ? savedS.ending : 'auto',
    intro: Number.isFinite(savedS.intro) ? savedS.intro : null, // null = Auto
    lift: !!savedS.lift,
    flavorLock: Number.isInteger(savedS.flavorLock) && savedS.flavorLock < MG.STYLES[initStyle].flavors.length ? savedS.flavorLock : null,
    mix: savedS.mix ? cleanMix(savedS.mix) : defaultMix(),
  };
  const persist = () => save('bgm.settings.v3', {
    style: S.style, duration: S.duration, frameRate: S.frameRate, bpm: S.bpm, energy: S.energy, energyAuto: S.energyAuto, key: S.key, scale: S.scale,
    ending: S.ending, intro: S.intro, lift: S.lift, flavorLock: S.flavorLock, mix: S.mix,
  });
  const persistLastTrack = (track) => {
    save(LS_LAST_TRACK, { settings: track.settings, family: track.family, label: track.label || null, mix: S.mix });
    try { localStorage.removeItem(LS_WORKSPACE_RESET); } catch (e) { /* storage unavailable */ }
  };
  const styleDefaults = (style) => ({ energy: MG.STYLES[style].energy || 6 });
  const randIn = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

  // Each Generate takes the next style from a shuffled deck, so back-to-back tracks never share a style.
  const decks = {};
  function nextFlavor(style, avoid) {
    const n = MG.STYLES[style].flavors.length;
    if (n < 2) return 0;
    let deck = decks[style];
    if (!deck || !deck.length) {
      deck = decks[style] = [...Array(n).keys()].sort(() => Math.random() - 0.5);
      if (deck[deck.length - 1] === avoid) deck.unshift(deck.pop());
    }
    let f = deck.pop();
    if (f === avoid) { const g = deck.pop(); deck.unshift(f); f = g == null ? (avoid + 1) % n : g; }
    return f;
  }
  function pickBpm(style, flavor, avoid) {
    const [lo, hi] = MG.flavored(style, flavor).bpm;
    let b = randIn(lo, hi);
    for (let i = 0; i < 4 && avoid != null && Math.abs(b - avoid) < 4 && hi - lo > 8; i++) b = randIn(lo, hi);
    return b;
  }
  /** A completely new track from the controls. */
  function freshSettings() {
    const same = current && current.settings.style === S.style ? current.settings : null;
    const flavor = S.flavorLock != null ? S.flavorLock : nextFlavor(S.style, same ? same.flavor : null);
    return normSettings({
      style: S.style, seed: randSeed(), flavor,
      bpm: S.bpm != null ? S.bpm : pickBpm(S.style, flavor, same ? same.bpm : null),
      energy: S.energy, duration: S.duration, frameRate: S.frameRate, key: S.key, scale: S.scale, ending: S.ending, intro: S.intro, lift: S.lift,
    });
  }
  /** The loaded track with the controls' changes applied (same track number = same song). */
  function editedSettings() {
    const base = current ? current.settings : freshSettings();
    const sameStyle = base.style === S.style;
    const flavor = S.flavorLock != null ? S.flavorLock : sameStyle ? base.flavor : 0;
    const seedBox = parseInt($('seed').value, 10);
    return normSettings(Object.assign({}, base, {
      style: S.style, flavor, seed: Number.isFinite(seedBox) && seedBox >= 0 ? seedBox : base.seed,
      bpm: S.bpm != null ? S.bpm : sameStyle && flavor === base.flavor ? base.bpm : pickBpm(S.style, flavor),
      energy: S.energy, duration: S.duration, frameRate: S.frameRate, key: S.key, scale: S.scale, ending: S.ending, intro: S.intro, lift: S.lift,
    }));
  }

  let history = loadHistory();
  let savedLengths = normalizeSavedLengths(load(LS_SAVED_LENGTHS, []));
  let editingSavedLengthIndex = null;
  let current = null;
  let pendingLengthSettings = null;
  let busy = false;
  let downloadDirectory = null;
  const lib = { filter: 'all', mood: '', col: '', sort: 'new', q: '', open: null };
  const player = new MG.Player();
  player.volume = clampInt(localStorage.getItem('bgm.volume'), 0, 100, 80) / 100;
  let loopMode = 'off';

  function loadHistory() {
    let h = load(LS_HISTORY, null);
    if (Array.isArray(h)) return h;
    // migrate entries from the first version
    const old = load('bgm.history.v1', []);
    h = old.filter((e) => e && MG.STYLES[e.style]).map((e) => {
      const settings = normSettings({ style: e.style, seed: e.seed, bpm: e.bpm, energy: e.energy, duration: e.duration });
      const mix = defaultMix();
      if (e.parts) PARTS.forEach((p) => { mix.muted[p] = e.parts[p] === false; });
      return Object.assign(settings, { id: codeOf(settings), name: e.name, keyName: typeof e.key === 'string' ? e.key : '', fav: !!e.fav, created: e.created || Date.now(), plays: 0, dl: 0, wf: '', mix });
    });
    save(LS_HISTORY, h);
    return h;
  }
  const saveHistory = () => save(LS_HISTORY, history);
  const entryOf = (id) => history.find((h) => h.id === id);

  // ------------------------------------------------------------ downloads folder
  function openDownloadDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('bgm-download-directory', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('handles');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function getStoredDirectory() {
    const db = await openDownloadDb();
    return new Promise((resolve, reject) => {
      const req = db.transaction('handles', 'readonly').objectStore('handles').get('directory');
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }
  async function storeDirectory(handle) {
    const db = await openDownloadDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('handles', 'readwrite');
      tx.objectStore('handles').put(handle, 'directory');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
  function updateDownloadLocation() {
    const name = downloadDirectory ? downloadDirectory.name : 'Downloads';
    $('folderText').textContent = name;
    $('folderText2').textContent = name;
    $('folderBtn').title = downloadDirectory ? `Downloads are saved to "${name}". Click to change.` : 'Choose where downloads are saved';
  }
  async function chooseDownloadFolder() {
    if (!('showDirectoryPicker' in window)) {
      toast(TOUCH ? 'On phones, use Share to save into Files or your editing app.' : 'This browser can\'t pick a folder. Files go to your Downloads folder.');
      return;
    }
    try {
      const handle = await window.showDirectoryPicker({ id: 'bgm-downloads', mode: 'readwrite' });
      if ((await handle.queryPermission({ mode: 'readwrite' })) !== 'granted' && (await handle.requestPermission({ mode: 'readwrite' })) !== 'granted') throw new Error('permission was not granted');
      await storeDirectory(handle);
      downloadDirectory = handle;
      try { localStorage.setItem(LS_FOLDER, handle.name); } catch (e) { /* ignore */ }
      updateDownloadLocation();
      toast(`Downloads will be saved to "${handle.name}"`);
    } catch (err) {
      if (err.name !== 'AbortError') toast('Could not use that folder: ' + err.message);
    }
  }
  async function saveFiles(files) {
    if (downloadDirectory) {
      try {
        if ((await downloadDirectory.queryPermission({ mode: 'readwrite' })) !== 'granted' && (await downloadDirectory.requestPermission({ mode: 'readwrite' })) !== 'granted') throw new Error('no permission');
        for (const f of files) {
          const fh = await downloadDirectory.getFileHandle(f.name, { create: true });
          const w = await fh.createWritable();
          await w.write(f.blob);
          await w.close();
        }
        toast(files.length > 1 ? `Saved ${files.length} files to "${downloadDirectory.name}"` : `Saved to "${downloadDirectory.name}"`);
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
        toast('Could not save to your folder, using Downloads instead');
      }
    }
    for (const f of files) {
      const url = URL.createObjectURL(f.blob);
      const a = document.createElement('a');
      a.href = url; a.download = f.name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      if (files.length > 1) await new Promise((r) => setTimeout(r, 400));
    }
    toast(files.length > 1 ? `Downloading ${files.length} files` : 'Downloading ' + files[0].name);
  }

  // ------------------------------------------------------------ compose controls
  let group = MG.STYLES[S.style].group;
  function buildMoods() {
    const box = $('moods');
    box.innerHTML = '';
    for (const key of MG.STYLE_ORDER) {
      const st = MG.STYLES[key];
      const b = document.createElement('button');
      b.className = 'mood';
      b.dataset.style = key;
      b.dataset.group = st.group;
      b.setAttribute('role', 'radio');
      b.title = st.blurb;
      b.style.setProperty('--c', st.color);
      b.innerHTML = `<span class="dot">${st.icon}</span><span>${esc(st.name)}</span>`;
      b.addEventListener('click', () => {
        if (S.style === key) return;
        S.style = key; S.bpm = null; S.flavorLock = null;
        if (S.energyAuto) S.energy = styleDefaults(key).energy;
        syncControls(); persist();
      });
      box.appendChild(b);
    }
    const sel = $('libMood');
    for (const key of MG.STYLE_ORDER) {
      const o = document.createElement('option');
      o.value = key; o.textContent = MG.STYLES[key].icon + ' ' + MG.STYLES[key].name;
      sel.appendChild(o);
    }
    document.querySelectorAll('.cat-tabs .seg').forEach((b) => b.addEventListener('click', () => { group = b.dataset.group; syncControls(); }));
  }

  function buildFlavors() {
    const st = MG.STYLES[S.style];
    const box = $('flavors');
    if (box.dataset.style === S.style) return;
    box.dataset.style = S.style;
    box.innerHTML = '<span class="fl-label">Style</span>';
    const mk = (label, idx, title) => {
      const b = document.createElement('button');
      b.className = 'fl';
      b.dataset.flavor = idx == null ? '' : idx;
      b.setAttribute('role', 'radio');
      b.textContent = label;
      b.title = title;
      b.addEventListener('click', () => { S.flavorLock = idx; syncControls(); persist(); });
      box.appendChild(b);
    };
    mk('🎲 Mix it up', null, 'Every Generate picks a different style of this mood');
    st.flavors.forEach((f, i) => mk(f.fname || st.fname, i, 'Always use this style'));
  }

  function renderSavedLengths() {
    const list = $('savedLengthList');
    list.innerHTML = '';
    list.classList.toggle('hidden', !savedLengths.length);
    savedLengths.forEach((length, index) => {
      const label = fmtTrackTime(length.duration, length.frameRate);
      const item = document.createElement('span');
      item.className = 'saved-length';
      item.classList.toggle('active', Math.abs(length.duration - S.duration) < 0.0001 && length.frameRate === S.frameRate);

      const use = document.createElement('button');
      use.type = 'button';
      use.className = 'len-saved-use';
      use.dataset.useLength = index;
      use.textContent = label;
      use.title = `Use saved length ${label}`;

      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'len-saved-action';
      edit.dataset.editLength = index;
      edit.textContent = '✎';
      edit.title = `Edit saved length ${label}`;
      edit.setAttribute('aria-label', `Edit saved length ${label}`);

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'len-saved-action';
      remove.dataset.removeLength = index;
      remove.textContent = '×';
      remove.title = `Remove saved length ${label}`;
      remove.setAttribute('aria-label', `Remove saved length ${label}`);

      item.append(use, edit, remove);
      list.appendChild(item);
    });
    const editing = editingSavedLengthIndex != null;
    $('saveLengthBtn').textContent = editing ? 'Update saved length' : 'Save current length';
    $('saveLengthBtn').title = editing ? 'Update the saved length being edited' : 'Save this length as a reusable preset';
    $('cancelLengthEditBtn').classList.toggle('hidden', !editing);
  }

  function saveCurrentLength() {
    const length = { duration: S.duration, frameRate: S.frameRate };
    const duplicate = savedLengths.findIndex((saved, index) =>
      index !== editingSavedLengthIndex && Math.abs(saved.duration - length.duration) < 0.0001);
    if (duplicate >= 0) {
      toast('That length is already in your saved presets.');
      return;
    }

    if (editingSavedLengthIndex == null) {
      savedLengths.push(length);
      toast('Length saved for future use');
    } else {
      savedLengths[editingSavedLengthIndex] = length;
      editingSavedLengthIndex = null;
      toast('Saved length updated');
    }
    save(LS_SAVED_LENGTHS, savedLengths);
    renderSavedLengths();
  }

  const knobReset = (id, atDefault) => { $(id).disabled = atDefault; };
  function syncControls() {
    const st = MG.STYLES[S.style];
    document.querySelectorAll('.cat-tabs .seg').forEach((b) => b.classList.toggle('active', b.dataset.group === group));
    document.querySelectorAll('.mood').forEach((b) => {
      const on = b.dataset.style === S.style;
      b.classList.toggle('active', on);
      b.classList.toggle('hidden', b.dataset.group !== group);
      b.setAttribute('aria-checked', on);
    });
    $('catHint').textContent = st.group !== group ? `Selected: ${st.icon} ${st.name}` : st.blurb;
    buildFlavors();
    document.querySelectorAll('.fl').forEach((b) => {
      const on = b.dataset.flavor === (S.flavorLock == null ? '' : String(S.flavorLock));
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', on);
    });
    // the page tint follows the track that's loaded, otherwise the selected mood
    setAccent(MG.STYLES[current ? current.settings.style : S.style].color);
    let chip = false;
    document.querySelectorAll('#lenChips button').forEach((b) => {
      const on = Math.abs(+b.dataset.len - S.duration) < 0.0001;
      chip = chip || on;
      b.classList.toggle('active', on);
    });
    if (document.activeElement !== $('lenText')) $('lenText').value = chip ? '' : fmtFrameTime(S.duration, S.frameRate);
    $('frameRate').value = String(S.frameRate);
    $('lenText').classList.toggle('active', !chip);
    renderSavedLengths();
    // speed: Auto shows the range the next track will pick from
    const f = MG.flavored(S.style, S.flavorLock != null ? S.flavorLock : 0);
    const range = S.flavorLock != null ? f.bpm : st.flavors.reduce((a, x, i) => { const b = MG.flavored(S.style, i).bpm; return [Math.min(a[0], b[0]), Math.max(a[1], b[1])]; }, [999, 0]);
    $('bpm').value = S.bpm != null ? S.bpm : Math.round((range[0] + range[1]) / 2);
    $('bpmOut').innerHTML = S.bpm != null ? `${S.bpm} <small>BPM</small>` : `Auto <small>${range[0]}–${range[1]}</small>`;
    $('bpm').classList.toggle('auto', S.bpm == null);
    knobReset('bpmReset', S.bpm == null);
    setFill($('bpm'));
    $('energy').value = S.energy;
    $('energyOut').innerHTML = `${S.energy} <small>${ENERGY_WORDS[S.energy]}</small>`;
    knobReset('energyReset', S.energy === styleDefaults(S.style).energy);
    setFill($('energy'));
    $('intro').value = S.intro == null ? -1 : S.intro;
    $('introOut').innerHTML = S.intro == null ? 'Auto' : S.intro === 0 ? 'None' : `${S.intro} <small>sec</small>`;
    $('intro').classList.toggle('auto', S.intro == null);
    knobReset('introReset', S.intro == null);
    setFill($('intro'));
    $('keySel').value = S.key == null ? '' : String(S.key);
    $('scaleSel').value = S.scale || '';
    $('endSel').value = S.ending;
    $('liftSel').value = S.lift ? '1' : '';
    if (document.activeElement !== $('seed')) $('seed').value = current ? current.settings.seed : S.seed;
    $('btnNewText').textContent = current ? 'Regenerate' : 'Generate';
    syncPairs();
  }
  function setAccent(c) { document.documentElement.style.setProperty('--accent', c); }

  // keys that sit well next to the current one (for cutting several tracks together)
  function syncPairs() {
    const N = MG.T.NOTE_NAMES;
    const key = current ? current.song.keyPc : S.key;
    if (key == null) { $('pairs').textContent = ''; return; }
    const minor = current ? current.song.minor : S.scale === 'minor';
    const m12 = MG.T.mod12;
    const list = minor
      ? [N[m12(key + 3)] + ' major', N[m12(key + 7)] + ' minor', N[m12(key + 5)] + ' minor']
      : [N[m12(key + 9)] + ' minor', N[m12(key + 7)] + ' major', N[m12(key + 5)] + ' major'];
    $('pairs').textContent = `${current ? 'This track is in ' + current.song.keyName : 'In ' + N[key]}. Tracks in ${list.join(', ')} blend smoothly with it.`;
  }

  function bindControls() {
    $('lenChips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-len]');
      if (!b) return;
      editingSavedLengthIndex = null;
      S.duration = +b.dataset.len; syncControls(); persist();
    });
    $('savedLengthList').addEventListener('click', (e) => {
      const remove = e.target.closest('[data-remove-length]');
      if (remove) {
        const index = +remove.dataset.removeLength;
        savedLengths.splice(index, 1);
        if (editingSavedLengthIndex === index) editingSavedLengthIndex = null;
        else if (editingSavedLengthIndex != null && editingSavedLengthIndex > index) editingSavedLengthIndex--;
        save(LS_SAVED_LENGTHS, savedLengths);
        syncControls();
        return;
      }
      const edit = e.target.closest('[data-edit-length]');
      if (edit) {
        editingSavedLengthIndex = +edit.dataset.editLength;
        const length = savedLengths[editingSavedLengthIndex];
        S.duration = length.duration;
        S.frameRate = length.frameRate;
        syncControls(); persist();
        $('lenText').focus();
        return;
      }
      const use = e.target.closest('[data-use-length]');
      if (use) {
        const length = savedLengths[+use.dataset.useLength];
        if (!length) return;
        editingSavedLengthIndex = null;
        S.duration = length.duration;
        S.frameRate = length.frameRate;
        syncControls(); persist();
      }
    });
    $('saveLengthBtn').addEventListener('click', saveCurrentLength);
    $('cancelLengthEditBtn').addEventListener('click', () => {
      editingSavedLengthIndex = null;
      syncControls();
    });
    $('lenText').addEventListener('change', (e) => {
      const v = parseTime(e.target.value, S.frameRate);
      if (Number.isFinite(v) && v >= 10 && v <= 300) S.duration = clampDuration(v, S.frameRate, S.duration);
      else if (e.target.value.trim()) toast('Type mm:ss:frames (e.g. 2:12:23), mm:ss, or seconds. Length must be 0:10–5:00.');
      syncControls(); persist();
    });
    $('lenText').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
    $('frameRate').addEventListener('change', (e) => {
      S.frameRate = validFrameRate(e.target.value);
      S.duration = clampDuration(S.duration, S.frameRate, 30);
      syncControls(); persist();
    });
    $('bpm').addEventListener('input', (e) => { S.bpm = +e.target.value; syncControls(); persist(); });
    $('bpmReset').addEventListener('click', () => { S.bpm = null; syncControls(); persist(); });
    $('energy').addEventListener('input', (e) => { S.energy = +e.target.value; S.energyAuto = false; syncControls(); persist(); });
    $('energyReset').addEventListener('click', () => { S.energy = styleDefaults(S.style).energy; S.energyAuto = true; syncControls(); persist(); });
    $('intro').addEventListener('input', (e) => { const v = +e.target.value; S.intro = v < 0 ? null : v; syncControls(); persist(); });
    $('introReset').addEventListener('click', () => { S.intro = null; syncControls(); persist(); });
    $('keySel').addEventListener('change', (e) => { S.key = e.target.value === '' ? null : +e.target.value; persist(); syncPairs(); });
    $('scaleSel').addEventListener('change', (e) => { S.scale = e.target.value || null; persist(); });
    $('endSel').addEventListener('change', (e) => { S.ending = e.target.value; persist(); });
    $('liftSel').addEventListener('change', (e) => { S.lift = !!e.target.value; persist(); });
    $('moreBtn').addEventListener('click', () => {
      const open = $('more').classList.toggle('hidden') === false;
      $('moreBtn').setAttribute('aria-expanded', open);
    });
    $('seed').addEventListener('input', (e) => {
      e.target.value = e.target.value.replace(/\D/g, '').slice(0, 9);
    });
    $('seed').addEventListener('blur', syncControls);
    $('seedDice').addEventListener('click', () => { $('seed').value = randSeed(); });
    $('btnNew').addEventListener('click', () => {
      if (stageInLibrary()) parkStage();
      generate(freshSettings());
    });
    $('resetBtn').addEventListener('click', resetWorkspace);
    $('topResetBtn').addEventListener('click', resetWorkspace);
    $('btnApply').addEventListener('click', () => {
      const settings = editedSettings();
      if (current && settings.duration > current.duration + 0.0001) {
        pendingLengthSettings = settings;
        $('lengthChangeDialog').showModal();
        return;
      }
      settings.extensionChain = [];
      generate(settings, { family: current && current.family, label: current ? 'Edited' : null });
    });
    $('extendTrackBtn').addEventListener('click', () => {
      if (!current || !pendingLengthSettings) return;
      const settings = normSettings(Object.assign({}, current.settings, {
        duration: pendingLengthSettings.duration,
        frameRate: pendingLengthSettings.frameRate,
        extensionChain: normalizeExtensionChain(current.settings.extensionChain).concat([{
          duration: current.duration,
          frameRate: current.settings.frameRate,
        }]),
      }));
      const source = current;
      pendingLengthSettings = null;
      $('lengthChangeDialog').close();
      generate(settings, { family: source.family, label: 'Extended', extendFrom: source });
    });
    $('recomposeTrackBtn').addEventListener('click', () => {
      if (!pendingLengthSettings) return;
      const settings = Object.assign({}, pendingLengthSettings, { extensionChain: [] });
      pendingLengthSettings = null;
      $('lengthChangeDialog').close();
      generate(settings, { family: current && current.family, label: current ? 'Longer version' : null });
    });
    $('cancelLengthChangeBtn').addEventListener('click', () => {
      pendingLengthSettings = null;
      $('lengthChangeDialog').close();
    });
    $('lengthChangeDialog').addEventListener('close', () => { pendingLengthSettings = null; });
    $('btnPreview').addEventListener('click', previewChanges);
    document.querySelectorAll('[data-view]').forEach((t) => t.addEventListener('click', (e) => { e.preventDefault(); showView(t.dataset.view); }));
    document.addEventListener('keydown', (e) => {
      if (e.target.closest('input, select, textarea, button, dialog')) return;
      if (e.code === 'Space' && player.loaded) { e.preventDefault(); player.toggle(); }
    });
    $('aboutBtn').addEventListener('click', () => $('about').showModal());
  }

  function resetWorkspace() {
    if (busy) return;
    player.stopClip();
    player.pause();
    player.unload();
    current = null;
    cache.clear();
    sessionVersions.clear();
    try {
      localStorage.removeItem(LS_LAST_TRACK);
      localStorage.setItem(LS_WORKSPACE_RESET, '1');
    } catch (e) { /* storage unavailable */ }

    Object.assign(S, {
      style: 'launch', duration: 30, frameRate: 30, bpm: null,
      energy: styleDefaults('launch').energy, energyAuto: true, seed: randSeed(),
      key: null, scale: null, ending: 'auto', intro: null, lift: false,
      flavorLock: null, mix: defaultMix(),
    });
    editingSavedLengthIndex = null;
    group = MG.STYLES.launch.group;
    loopMode = 'off';
    lib.open = null;
    parkStage();
    $('stage').classList.add('empty');
    $('art').textContent = '♪';
    $('art').style.removeProperty('--c');
    $('trackName').textContent = 'Your next track';
    $('trackMeta').textContent = 'Pick a mood and press Generate';
    $('sections').innerHTML = '';
    $('more').classList.add('hidden');
    $('moreBtn').setAttribute('aria-expanded', 'false');
    $('btnNewText').textContent = 'Generate';
    $('playBtn').disabled = true;
    $('shareBtn').classList.add('hidden');
    $('dlStems').classList.add('hidden');
    $('nowSec').textContent = '';
    $('tDur').textContent = '0:00';
    persist();
    syncControls();
    syncMixer();
    updateFav();
    updateSaved();
    updateCol();
    renderVersions();
    applyLoopMode();
    refresh();
    updateMini();
    if (location.hash) window.history.replaceState(null, '', location.pathname + location.search);
    toast('Workspace reset. Saved Library tracks were kept.');
  }

  function showView(v) {
    document.querySelectorAll('.nav-btn').forEach((t) => {
      const on = t.dataset.view === v;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', on);
    });
    document.querySelectorAll('.view').forEach((s) => s.classList.toggle('active', s.id === 'view-' + v));
    if (v === 'library') renderLibrary();
    else { lib.open = null; parkStage(); }
    window.scrollTo({ top: 0 });
    updateMini();
  }

  // ------------------------------------------------------------ generation
  function setBusy(text, frac) {
    $('progress').classList.remove('hidden');
    $('progressText').textContent = text;
    $('progressFill').style.width = Math.round(frac * 100) + '%';
  }
  const composeSettings = (s) => ({
    style: s.style, seed: s.seed, bpm: s.bpm, energy: s.energy, duration: s.duration,
    key: s.key, scale: s.scale, ending: s.ending === 'auto' ? undefined : s.ending,
    flavor: s.flavor, intro: s.intro == null ? undefined : s.intro, lift: s.lift, reseed: s.reseed,
    parts: { drums: true, bass: true, chords: true, melody: true, extras: true },
  });

  // Recently recorded tracks stay in memory so switching between versions is instant.
  const cache = new Map();
  const sessionVersions = new Map();
  const CACHE_SECONDS = TOUCH ? 0 : 200;
  function remember(t) {
    if (!t.live || !CACHE_SECONDS) return;
    cache.delete(t.id);
    cache.set(t.id, t);
    let total = 0;
    for (const x of [...cache.values()].reverse()) {
      total += x.duration;
      if (total > CACHE_SECONDS && x !== t) cache.delete(x.id);
    }
  }
  function rememberVersion(t, label) {
    const family = t.family || t.id;
    const versions = sessionVersions.get(family) || [];
    const previous = versions.find((v) => v.id === t.id);
    const entry = Object.assign({}, t.settings, {
      id: t.id, family, label: label || t.label || null,
      mix: JSON.parse(JSON.stringify(S.mix)),
      born: previous ? previous.born : Date.now(),
      created: Date.now(),
    });
    const existing = versions.findIndex((v) => v.id === entry.id);
    if (existing >= 0) versions.splice(existing, 1);
    versions.push(entry);
    sessionVersions.set(family, versions.slice(-10));
  }

  function mixStemBuffers(stems) {
    const ctx = player.unlock();
    const first = stems.find(Boolean);
    if (!first) return null;
    const out = ctx.createBuffer(2, first.length, first.sampleRate);
    stems.forEach((buffer, i) => {
      if (!buffer) return;
      const gain = gainFor(S.mix, PARTS[i]);
      for (let channel = 0; channel < 2; channel++) {
        const source = buffer.getChannelData(channel), target = out.getChannelData(channel);
        for (let sample = 0; sample < Math.min(source.length, target.length); sample++) target[sample] += source[sample] * gain;
      }
    });
    return out;
  }

  function crossfadeBuffers(previous, next, boundarySeconds) {
    const ctx = player.unlock();
    const out = ctx.createBuffer(2, next.length, next.sampleRate);
    const boundary = Math.min(Math.round(boundarySeconds * next.sampleRate), next.length);
    const blendLength = Math.min(Math.round(Math.min(1.5, boundarySeconds / 4) * next.sampleRate), boundary, next.length - boundary);
    const blendStart = boundary - blendLength;
    for (let channel = 0; channel < 2; channel++) {
      const before = previous.getChannelData(channel), after = next.getChannelData(channel), target = out.getChannelData(channel);
      for (let sample = 0; sample < target.length; sample++) {
        if (sample < blendStart && sample < before.length) target[sample] = before[sample];
        else if (sample < boundary) {
          const progress = blendLength ? (sample - blendStart) / blendLength : 1;
          target[sample] = (sample < before.length ? before[sample] : 0) * (1 - progress) + after[sample] * progress;
        } else target[sample] = after[sample];
      }
    }
    return out;
  }

  function extendRecordedTrack(previous, nextStems, nextLive, duration) {
    const previousLive = previous.live;
    if (previousLive && nextLive) {
      const ctx = player.unlock();
      const stems = PARTS.map((part, i) => {
        const oldStem = previous.stems[i], newStem = nextStems[i];
        if (!oldStem) return newStem;
        const continuation = newStem || ctx.createBuffer(2, Math.ceil(duration * ctx.sampleRate), ctx.sampleRate);
        return crossfadeBuffers(oldStem, continuation, previous.duration);
      });
      return { stems, live: true };
    }

    const oldMix = previousLive ? mixStemBuffers(previous.stems) : previous.stems[0];
    const newMix = nextLive ? mixStemBuffers(nextStems) : nextStems[0];
    if (!oldMix || !newMix) throw new Error('Could not prepare the existing mix for extension.');
    return { stems: [crossfadeBuffers(oldMix, newMix, previous.duration)], live: false };
  }

  async function renderExtensionStage(settings) {
    const song = MG.compose(composeSettings(settings));
    try { await MG.loadPacks(MG.packsFor(song)); }
    catch (err) {
      console.warn(err);
      toast('Some instrument recordings could not load. Using built-in sounds for those.');
    }
    const live = settings.duration <= LIVE_LIMIT;
    const stems = live
      ? await MG.renderStems(song)
      : [await MG.render(song, null, { gains: Object.fromEntries(PARTS.map((p) => [p, gainFor(S.mix, p)])) })];
    return { stems, live, duration: song.duration };
  }

  /**
   * Compose + record a track.
   * opts.keepPos: continue from the same spot (re-render of the same track).
   * opts.family / opts.label: this is a variation of an earlier track (shown under "Variations").
   */
  async function generate(settings, opts = {}) {
    if (busy) { toast('Still recording the last one…'); return false; }
    settings = normSettings(settings);
    const id = codeOf(settings);
    player.unlock(); // inside the click, so the browser allows sound
    player.stopClip();
    const hit = !opts.keepPos && !opts.extendFrom && cache.get(id);
    if (hit) {
      if (player.playing) player.pause();
      current = hit;
      player.load(hit.stems, PARTS.map((p) => gainFor(S.mix, p)));
      rememberVersion(current, opts.label);
      persistLastTrack(current);
      showTrack(); applyLoopMode();
      if (!opts.restore) player.play();
      return true;
    }
    busy = true;
    const resume = opts.keepPos ? { pos: player.position(), playing: player.playing } : null;
    const stage = $('stage');
    stage.classList.remove('empty');
    setButtons(true);
    setBusy('Composing…', 0.02);
    const t0 = performance.now();
    try {
      await nextFrame();
      const song = MG.compose(composeSettings(settings));
      setBusy('Loading instruments…', 0.05);
      await nextFrame();
      try { await MG.loadPacks(MG.packsFor(song)); }
      catch (err) { console.warn(err); toast('Some instrument recordings could not load. Using built-in sounds for those.'); }
      let live = settings.duration <= LIVE_LIMIT;
      const say = (p) => setBusy('Recording the band…', 0.1 + 0.85 * p);
      say(0);
      let stems;
      if (live) stems = await MG.renderStems(song, say);
      else stems = [await MG.render(song, say, { gains: Object.fromEntries(PARTS.map((p) => [p, gainFor(S.mix, p)])) })];
      if (opts.extendFrom) {
        const extended = extendRecordedTrack(opts.extendFrom, stems, live, settings.duration);
        stems = extended.stems;
        live = extended.live;
      } else if (settings.extensionChain.length) {
        let previous = null;
        const chain = normalizeExtensionChain(settings.extensionChain, settings.duration);
        for (let i = 0; i < chain.length; i++) {
          setBusy(`Rebuilding extended source ${i + 1} of ${chain.length}…`, 0.96);
          const stageSettings = normSettings(Object.assign({}, settings, chain[i], { extensionChain: [] }));
          const stage = await renderExtensionStage(stageSettings);
          previous = previous
            ? Object.assign(extendRecordedTrack(previous, stage.stems, stage.live, stage.duration), { duration: stage.duration })
            : stage;
        }
        if (previous) {
          const extended = extendRecordedTrack(previous, stems, live, settings.duration);
          stems = extended.stems;
          live = extended.live;
        }
      }
      setBusy('Almost there…', 0.98);
      await nextFrame();
      if (player.playing) player.pause();
      const prevFamily = current && current.id === id ? current.family : null;
      current = {
        id, settings, song, stems, live,
        family: opts.family || prevFamily || id,
        label: opts.label || null,
        name: song.name, duration: song.duration, sections: sectionsOf(song),
      };
      current.env = MG.envelopes(stems, 1200);
      current.envMax = combinedMax(current.env);
      remember(current);
      player.load(stems, live ? PARTS.map((p) => gainFor(S.mix, p)) : [1]);
      rememberVersion(current, opts.label);
      persistLastTrack(current);
      showTrack();
      applyLoopMode();
      if (resume) player.seek(resume.pos);
      if ((!resume || resume.playing) && !opts.restore) player.play();
      console.info(`Rendered ${settings.duration}s (${live ? 'live stems' : 'mix'}) in ${Math.round(performance.now() - t0)} ms`);
      return true;
    } catch (err) {
      console.error(err);
      toast('Sorry, something went wrong: ' + err.message);
      if (!current) stage.classList.add('empty');
      return false;
    } finally {
      $('progress').classList.add('hidden');
      setButtons(false);
      busy = false;
      syncControls();
      if (lib.q || document.querySelector('#view-library.active')) renderLibrary();
    }
  }
  function setButtons(dis) {
    ['btnNew', 'btnApply', 'btnPreview', 'resetBtn', 'topResetBtn'].forEach((id) => ($(id).disabled = dis));
    $('saveBtn').disabled = dis || !current;
    document.querySelectorAll('.vbtn').forEach((b) => (b.disabled = dis));
  }

  /** "New drums", "New melody"... or another style of the same mood: a variation of the loaded track. */
  const VARY_LABEL = { drums: 'New drums', bass: 'New bass', chords: 'New chords', melody: 'New melody' };
  function vary(kind) {
    if (!current || busy) return;
    const s = Object.assign({}, current.settings);
    s.extensionChain = [];
    let label;
    if (kind === 'flavor') {
      s.flavor = nextFlavor(s.style, s.flavor);
      if (S.bpm == null) s.bpm = pickBpm(s.style, s.flavor, s.bpm);
      label = MG.flavored(s.style, s.flavor).fname;
    } else {
      s.reseed = Object.assign({}, s.reseed);
      // find a re-roll number not used yet in this family
      for (let k = 0; k < 35; k++) {
        s.reseed[kind] = ((s.reseed[kind] || 0) % 35) + 1;
        if (!entryOf(codeOf(s))) break;
      }
      label = VARY_LABEL[kind];
    }
    generate(s, { family: current.family, label });
  }

  /** Hear 10 seconds of the edited settings from the playhead, without replacing the track. */
  async function previewChanges() {
    if (busy) return;
    const settings = editedSettings();
    if (current && codeOf(settings) === current.id) { toast('Nothing changed yet. Move a control first.'); return; }
    busy = true;
    player.unlock();
    setButtons(true);
    $('btnPreview').textContent = 'Preparing…';
    try {
      const song = MG.compose(composeSettings(settings));
      await MG.loadPacks(MG.packsFor(song)).catch(() => {});
      const len = Math.min(10, song.duration);
      const at = Math.max(0, Math.min(current ? player.position() : 0, song.duration - len));
      const clip = await MG.render(MG.sliceSong(song, at, len), null, { gains: Object.fromEntries(PARTS.map((p) => [p, gainFor(S.mix, p)])) });
      player.playClip(clip);
      toast(`Previewing ${fmtTime(at)}–${fmtTime(at + len)} with your changes. Press "Update this track" to keep them.`);
    } catch (err) {
      console.error(err);
      toast('Preview failed: ' + err.message);
    } finally {
      $('btnPreview').textContent = '▶ Preview 10s';
      setButtons(false);
      busy = false;
    }
  }

  function sectionsOf(song) {
    const names = song.style.gap ? SECTION_NAMES_LAUNCH : SECTION_NAMES;
    const out = song.sections.map((sec, i) => ({
      type: sec.type, name: names[sec.type] || sec.type,
      start: i === 0 ? 0 : MG.OFFSET + sec.start * song.barSec,
      color: SECTION_COLORS[sec.type] || song.style.color,
    }));
    out.forEach((s, i) => { s.end = i + 1 < out.length ? out[i + 1].start : song.duration; });
    // merge repeated neighbours (e.g. two choruses in a row) into one block
    const merged = [];
    for (const s of out) {
      const prev = merged[merged.length - 1];
      if (prev && prev.type === s.type && !(song.lift && Math.abs(s.start - song.lift.t) < 0.1)) prev.end = s.end;
      else merged.push(Object.assign({}, s));
    }
    if (song.lift) {
      const sec = merged.find((x) => Math.abs(x.start - song.lift.t) < 0.1);
      if (sec) sec.name += ' ↑';
    }
    return merged;
  }
  const sectionAt = (t) => (current ? current.sections.find((s) => t >= s.start && t < s.end) || current.sections[current.sections.length - 1] : null);

  function combinedMax(env) {
    let mx = 1e-6;
    for (let c = 0; c < env[0].length; c++) {
      let s = 0;
      for (const e of env) s += e[c] * e[c];
      mx = Math.max(mx, Math.sqrt(s));
    }
    return mx;
  }

  // ------------------------------------------------------------ stage
  const canvas = $('wave');

  function showTrack() {
    const c = current, st = MG.STYLES[c.settings.style];
    setAccent(st.color);
    const art = $('art');
    art.textContent = st.icon;
    art.style.setProperty('--c', st.color);
    $('miniArt').textContent = st.icon;
    $('miniArt').style.setProperty('--c', st.color);
    $('trackName').textContent = c.name;
    $('miniTitle').textContent = c.name;
    const chips = [st.name, c.song.flavorName, Math.round(c.song.bpm) + ' BPM', c.song.keyName + (c.song.lift ? ' → ' + c.song.lift.keyName.split(' ')[0] : ''), fmtTrackTime(c.duration, c.settings.frameRate), '#' + c.settings.seed];
    $('trackMeta').innerHTML = chips.map((x, i) => `<span class="chip${i === 1 ? ' chip-fl' : ''}">${esc(x)}</span>`).join('');
    $('tDur').textContent = fmtTrackTime(c.duration, c.settings.frameRate);
    $('playBtn').disabled = false;
    $('dlStems').classList.toggle('hidden', !c.live);
    $('shareBtn').classList.toggle('hidden', !(navigator.canShare && navigator.canShare({ files: [new File([new Blob()], 'x.wav', { type: 'audio/wav' })] })));
    // sections
    const box = $('sections');
    box.innerHTML = '';
    const frameAware = Math.abs(c.duration - Math.round(c.duration)) > 0.0001;
    for (const s of c.sections) {
      const b = document.createElement('button');
      b.className = 'sec';
      b.style.left = (s.start / c.duration) * 100 + '%';
      b.style.width = ((s.end - s.start) / c.duration) * 100 + '%';
      b.style.setProperty('--c', s.color);
      b.textContent = s.name;
      b.title = `${s.name} · ${fmtTrackTime(s.start, c.settings.frameRate, frameAware)}–${fmtTrackTime(s.end, c.settings.frameRate, frameAware)}. Click to play from here. Section edges (dotted lines) are clean places to cut.`;
      b.addEventListener('click', () => {
        if (loopMode === 'section') player.setLoop({ start: s.start, end: s.end });
        player.seek(s.start);
        if (!player.playing) player.play();
        refresh();
      });
      s.el = b;
      box.appendChild(b);
    }
    syncMixer();
    updateFav();
    updateSaved();
    updateCol();
    renderVersions();
    drawLanes();
    updateMini();
    refresh();
  }

  // versions of this track (original + its variations), click to compare
  function renderVersions() {
    const box = $('versions');
    if (!current) { box.innerHTML = ''; return; }
    const family = current.family || current.id;
    const byId = new Map((sessionVersions.get(family) || []).map((v) => [v.id, v]));
    history.filter((h) => (h.family || h.id) === family).forEach((h) => byId.set(h.id, h));
    const fam = [...byId.values()].sort((a, b) => (a.born || a.created) - (b.born || b.created));
    if (fam.length < 2) { box.innerHTML = '<small>Not happy with one part? Re-roll just that part. You can compare all versions here.</small>'; return; }
    box.innerHTML = '';
    fam.slice(-10).forEach((h, i) => {
      const b = document.createElement('button');
      b.className = 'ver' + (h.id === current.id ? ' active' : '');
      b.innerHTML = `<b>${i + 1}</b> ${esc(h.label || 'Original')}`;
      b.title = h.id === current.id ? 'Playing now' : 'Switch to this version';
      b.addEventListener('click', () => { if (h.id !== current.id) { Object.assign(S, { mix: cleanMix(h.mix) }); syncMixer(); generate(h, { family: current.family, label: h.label }); } });
      box.appendChild(b);
    });
  }

  // waveform: loudness outline that follows the mixer, colored by section
  function drawWave() {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const step = TOUCH ? 4 : 3.5, bars = Math.floor(w / step), mid = h / 2;
    if (!current) {
      g.fillStyle = 'rgba(255,255,255,.07)';
      for (let i = 0; i < bars; i++) {
        const v = 0.15 + 0.12 * Math.abs(Math.sin(i * 0.21) * Math.cos(i * 0.057));
        const bh = v * h * 0.5;
        g.fillRect(i * step, mid - bh, step - 1.2, bh * 2);
      }
      return;
    }
    const env = current.env, cols = env[0].length;
    const gains = current.live ? PARTS.map((p) => gainFor(S.mix, p)) : [1];
    const pos = player.position(), dur = current.duration;
    const loop = player.loop;
    if (loop) {
      g.fillStyle = 'rgba(255,255,255,.05)';
      g.fillRect((loop.start / dur) * w, 0, ((loop.end - loop.start) / dur) * w, h);
    }
    let si = 0;
    const secs = current.sections;
    for (let i = 0; i < bars; i++) {
      const a = Math.floor((i / bars) * cols), b = Math.max(a + 1, Math.floor(((i + 1) / bars) * cols));
      let m = 0;
      for (let c = a; c < b; c++) {
        let s = 0;
        for (let k = 0; k < env.length; k++) { const x = env[k][c] * gains[k]; s += x * x; }
        if (s > m) m = s;
      }
      const v = Math.sqrt(m) / current.envMax;
      const bh = Math.max(1, Math.pow(Math.min(1, v), 0.7) * (mid - 6));
      const t = ((i + 0.5) / bars) * dur;
      while (si < secs.length - 1 && t >= secs[si].end) si++;
      g.globalAlpha = t <= pos ? 1 : 0.32;
      g.fillStyle = secs[si].color;
      g.fillRect(i * step, mid - bh, step - 1.2, bh * 2);
    }
    g.globalAlpha = 1;
    // section starts = clean places to cut or loop
    g.fillStyle = 'rgba(255,255,255,.22)';
    for (const sec of secs) if (sec.start > 0.5) for (let y = 0; y < h; y += 6) g.fillRect(Math.round((sec.start / dur) * w), y, 1, 3);
    const x = (pos / dur) * w;
    g.fillStyle = '#fff';
    g.fillRect(x - 1, 0, 2, h);
  }

  function refresh() {
    const pos = player.position();
    const fps = current ? current.settings.frameRate : S.frameRate;
    const frameAware = !!(current && Math.abs(current.duration - Math.round(current.duration)) > 0.0001);
    $('tCur').textContent = fmtTrackTime(pos, fps, frameAware);
    $('miniTime').textContent = fmtTrackTime(pos, fps, frameAware) + ' / ' + fmtTrackTime(current ? current.duration : 0, fps, frameAware);
    $('miniFill').style.width = current ? (pos / current.duration) * 100 + '%' : '0';
    const playing = player.playing;
    $('stage').classList.toggle('playing', playing);
    $('mini').classList.toggle('playing', playing);
    $('playBtn').setAttribute('aria-label', playing ? 'Pause' : 'Play');
    $('miniPlay').setAttribute('aria-label', playing ? 'Pause' : 'Play');
    if (current) {
      const sec = sectionAt(pos);
      $('nowSec').textContent = playing && sec ? sec.name : '';
      for (const s of current.sections) {
        if (!s.el) continue;
        s.el.classList.toggle('now', s === sec);
        s.el.classList.toggle('looping', !!(player.loop && loopMode === 'section' && Math.abs(player.loop.start - s.start) < 0.01));
      }
      if (performance.now() - lanesAt > 120) drawLanes();
      // level meters: loudness of each stem right now
      const col = Math.min(current.env[0].length - 1, Math.floor((pos / current.duration) * current.env[0].length));
      PARTS.forEach((p, k) => {
        const el = meterEls[p];
        if (!el) return;
        const v = current.live && playing ? (current.env[k][col] * gainFor(S.mix, p)) / current.envMax : 0;
        el.style.width = Math.min(100, Math.pow(v, 0.6) * 130) + '%';
      });
    }
    drawWave();
  }
  // a small waveform per instrument in its mixer strip
  let lanesAt = 0;
  function drawLanes() {
    lanesAt = performance.now();
    document.querySelectorAll('.strip').forEach((d) => {
      const cv = d.querySelector('.lane');
      const k = PARTS.indexOf(d.dataset.stem);
      const w = cv.clientWidth, h = cv.clientHeight;
      if (!w || !h) return;
      const dpr = window.devicePixelRatio || 1;
      if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      const g = cv.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      if (!current || !current.live || !current.stems[k]) return;
      const env = current.env[k], cols = env.length, n = Math.floor(w / 2);
      let mx = 1e-6;
      for (let c = 0; c < cols; c++) mx = Math.max(mx, env[c]);
      const pos = player.position() / current.duration;
      g.fillStyle = STEM_INFO[PARTS[k]].c;
      for (let i = 0; i < n; i++) {
        let v = 0;
        for (let c = Math.floor((i / n) * cols); c < Math.floor(((i + 1) / n) * cols); c++) v = Math.max(v, env[c]);
        const bh = Math.max(0.5, Math.pow(v / mx, 0.7) * (h / 2 - 1));
        g.globalAlpha = i / n <= pos ? 0.95 : 0.35;
        g.fillRect(i * 2, h / 2 - bh, 1.3, bh * 2);
      }
      g.globalAlpha = 1;
    });
  }
  let raf = 0;
  function loop() { refresh(); if (player.playing) raf = requestAnimationFrame(loop); }
  player.on('state', () => { cancelAnimationFrame(raf); loop(); });
  player.on('play', () => {
    if (!current) return;
    const h = entryOf(current.id);
    if (h && player.offset < 0.5) { h.plays = (h.plays || 0) + 1; saveHistory(); }
  });

  function applyLoopMode() {
    const labels = { off: 'Loop off', track: 'Loop track', section: 'Loop section' };
    $('loopText').textContent = labels[loopMode];
    $('loopBtn').classList.toggle('on', loopMode !== 'off');
    if (!current) return;
    if (loopMode === 'off') player.setLoop(null);
    else if (loopMode === 'track') player.setLoop({ start: 0, end: current.duration });
    else { const s = sectionAt(player.position()); player.setLoop({ start: s.start, end: s.end }); }
    refresh();
  }

  function bindStage() {
    $('playBtn').addEventListener('click', () => player.toggle());
    $('miniPlay').addEventListener('click', () => player.toggle());
    $('miniTitle').addEventListener('click', () => {
      if (!stageInLibrary() && !document.querySelector('#view-create.active')) showView('create');
      $('stage').scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    $('loopBtn').addEventListener('click', () => {
      loopMode = { off: 'track', track: 'section', section: 'off' }[loopMode];
      applyLoopMode();
      if (loopMode === 'section') toast('Looping the current section. Click a section below the waveform to loop that one.');
    });
    const vol = $('vol');
    const setVol = (v) => {
      vol.value = v; player.setVolume(v / 100); setFill(vol);
      $('volOut').textContent = v; $('volReset').disabled = +v === 80;
      try { localStorage.setItem('bgm.volume', v); } catch (e) { /* ignore */ }
    };
    setVol(Math.round(player.volume * 100));
    vol.addEventListener('input', () => setVol(+vol.value));
    $('volReset').addEventListener('click', (e) => { e.preventDefault(); setVol(80); });
    document.querySelectorAll('.vbtn').forEach((b) => b.addEventListener('click', () => vary(b.dataset.vary)));
    let dragging = false;
    const seek = (e) => {
      if (!current) return;
      const r = canvas.getBoundingClientRect();
      const t = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * current.duration;
      if (loopMode === 'section') { const s = sectionAt(t); player.setLoop({ start: s.start, end: s.end }); }
      player.seek(t);
      refresh();
    };
    canvas.addEventListener('pointerdown', (e) => { if (!current) return; dragging = true; canvas.setPointerCapture(e.pointerId); seek(e); });
    canvas.addEventListener('pointermove', (e) => { if (dragging) seek(e); });
    canvas.addEventListener('pointerup', () => { if (dragging && current && !player.playing) player.play(); dragging = false; });
    new ResizeObserver(() => drawWave()).observe(canvas);

    // download menu
    const menu = $('dlMenu');
    const closeMenu = () => { menu.classList.add('hidden'); $('dlMore').setAttribute('aria-expanded', 'false'); };
    $('dlMore').addEventListener('click', (e) => {
      e.stopPropagation();
      const open = menu.classList.toggle('hidden') === false;
      $('dlMore').setAttribute('aria-expanded', open);
    });
    document.addEventListener('click', (e) => { if (!e.target.closest('.dl')) { closeMenu(); closeCol(); } });
    // collections menu
    const colMenu = $('colMenu');
    const closeCol = () => { colMenu.classList.add('hidden'); $('colBtn').setAttribute('aria-expanded', 'false'); };
    $('colBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      closeMenu();
      if (!colMenu.classList.contains('hidden')) return closeCol();
      const h = current && entryOf(current.id);
      const cols = collections();
      colMenu.innerHTML = cols.map((c) => `<button role="menuitem" data-col="${esc(c)}"><b>${h && h.col === c ? '✓ ' : ''}${esc(c)}</b></button>`).join('')
        + (cols.length ? '<hr>' : '') + (h && h.col ? '<button role="menuitem" data-col=""><b>Remove from collection</b></button>' : '')
        + '<button role="menuitem" data-col="+"><b>+ New collection…</b><small>e.g. a client or project name</small></button>';
      colMenu.classList.remove('hidden');
      $('colBtn').setAttribute('aria-expanded', 'true');
    });
    colMenu.addEventListener('click', (e) => {
      const b = e.target.closest('[data-col]');
      if (!b || !current) return;
      closeCol();
      let name = b.dataset.col;
      if (name === '+') {
        name = (prompt('Name the collection (a client, project or video):') || '').trim().slice(0, 40);
        if (!name) return;
      }
      setCollection(current.id, name || null);
    });
    menu.addEventListener('click', (e) => {
      const b = e.target.closest('[data-dl]');
      if (!b) return;
      closeMenu();
      if (b.dataset.dl === 'folder') chooseDownloadFolder();
      else if (b.dataset.dl === 'cuts') downloadCuts();
      else download(b.dataset.dl);
    });
    $('dlBtn').addEventListener('click', () => download('mix'));
    $('folderBtn').addEventListener('click', chooseDownloadFolder);
    $('shareBtn').addEventListener('click', share);
    $('codeBtn').addEventListener('click', () => copyText(current && codeOf(current.settings, maskOf(S.mix))));
    $('favBtn').addEventListener('click', () => { if (current) toggleFav(current.id); });
    $('saveBtn').addEventListener('click', saveCurrent);
  }

  // ------------------------------------------------------------ mixer
  const meterEls = {};
  function buildMixer() {
    const box = $('strips');
    box.innerHTML = '';
    for (const p of PARTS) {
      const info = STEM_INFO[p];
      const d = document.createElement('div');
      d.className = 'strip';
      d.dataset.stem = p;
      d.style.setProperty('--c', info.c);
      d.innerHTML = `
        <div class="strip-top">
          <button class="stem-btn" aria-pressed="true" title="Mute / unmute ${info.name.toLowerCase()}"><span class="stem-ico">${info.icon}</span><span class="stem-name">${info.name}</span></button>
          <button class="solo" aria-pressed="false" title="Solo: hear only the ${info.name.toLowerCase()}">S</button>
        </div>
        <canvas class="lane" aria-hidden="true"></canvas>
        <div class="strip-lvl">
          <input type="range" min="0" max="120" step="1" value="100" aria-label="${info.name} level" title="Level">
          <output class="lvl">100</output>
          <button class="rst" title="Back to 100%" aria-label="Reset ${info.name.toLowerCase()} level"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5"/></svg></button>
        </div>
        <div class="meter"><div></div></div>`;
      meterEls[p] = d.querySelector('.meter div');
      d.querySelector('.stem-btn').addEventListener('click', () => {
        if (S.mix.solo) { S.mix.solo = null; S.mix.muted[p] = false; }
        else S.mix.muted[p] = !S.mix.muted[p];
        mixChanged();
      });
      d.querySelector('.solo').addEventListener('click', () => {
        S.mix.solo = S.mix.solo === p ? null : p;
        mixChanged();
      });
      const r = d.querySelector('input');
      r.addEventListener('input', () => {
        S.mix.levels[p] = +r.value;
        if (+r.value > 0 && S.mix.muted[p] && !S.mix.solo) S.mix.muted[p] = false;
        mixChanged(true);
      });
      r.addEventListener('dblclick', () => { S.mix.levels[p] = 100; mixChanged(); });
      d.querySelector('.rst').addEventListener('click', () => { S.mix.levels[p] = 100; mixChanged(); });
      box.appendChild(d);
    }
    $('mixReset').addEventListener('click', () => { S.mix = defaultMix(); mixChanged(); });
  }

  function syncMixer() {
    document.querySelectorAll('.strip').forEach((d) => {
      const p = d.dataset.stem, k = PARTS.indexOf(p);
      const na = !!(current && current.live && !current.stems[k]);
      const on = audible(S.mix, p);
      d.classList.toggle('off', !on && !na);
      d.classList.toggle('soloed', S.mix.solo === p);
      d.classList.toggle('na', na);
      d.title = na ? `This track has no ${STEM_INFO[p].name.toLowerCase()}` : '';
      d.querySelector('.stem-btn').setAttribute('aria-pressed', on);
      d.querySelector('.solo').setAttribute('aria-pressed', S.mix.solo === p);
      const r = d.querySelector('input');
      if (+r.value !== S.mix.levels[p]) r.value = S.mix.levels[p];
      setFill(r);
      d.querySelector('.lvl').textContent = S.mix.levels[p];
      d.querySelector('.rst').disabled = S.mix.levels[p] === 100;
    });
  }

  let rerenderTimer = 0, saveMixTimer = 0;
  function mixChanged(fromSlider) {
    syncMixer();
    persist();
    if (current) {
      persistLastTrack(current);
      if (current.live) PARTS.forEach((p, i) => player.setLevel(i, gainFor(S.mix, p)));
      else {
        // long track without live stems: re-record with the new mix, from the same spot
        clearTimeout(rerenderTimer);
        rerenderTimer = setTimeout(() => generate(current.settings, { keepPos: true }), fromSlider ? 900 : 350);
      }
      clearTimeout(saveMixTimer);
      saveMixTimer = setTimeout(() => {
        const h = entryOf(current.id);
        if (h) { h.mix = JSON.parse(JSON.stringify(S.mix)); saveHistory(); }
      }, 400);
    }
    refresh();
  }

  // ------------------------------------------------------------ download & share
  function baseName() {
    const c = current, st = MG.STYLES[c.settings.style];
    return `${c.name} - ${st.name.split(' /')[0]} ${Math.round(c.song.bpm)}bpm ${fmtTime(c.duration).replace(':', 'm')}s #${c.settings.seed}`;
  }
  function mixFileName() {
    const off = PARTS.filter((p) => !audible(S.mix, p) && (!current.live || current.stems[PARTS.indexOf(p)]));
    return safeName(baseName() + (off.length ? ' (no ' + off.join(', ') + ')' : '')) + '.wav';
  }
  function mixBlob() {
    const gains = current.live ? PARTS.map((p) => gainFor(S.mix, p)) : [1];
    if (!gains.some((g) => g > 0)) return null;
    return MG.encodeWav(MG.mixdown(current.stems, current.live ? gains : null));
  }
  async function download(kind) {
    if (!current) return;
    toast('Preparing your WAV…');
    await nextFrame();
    let files;
    if (kind === 'stems') {
      files = current.stems.map((b, i) => b && { name: safeName(`${baseName()} - ${STEM_INFO[PARTS[i]].name}`) + '.wav', blob: MG.encodeWav(b) }).filter(Boolean);
    } else {
      const blob = mixBlob();
      if (!blob) { toast('Every instrument is muted. Turn one on first.'); return; }
      files = [{ name: mixFileName(), blob }];
    }
    await saveFiles(files);
    const h = entryOf(current.id);
    if (h) { h.dl = Date.now(); saveHistory(); }
  }
  /** 0:15 / 0:30 / 1:00 versions of the same track: same key, style, instruments and melody, fitted to each length. */
  let cutting = false;
  async function downloadCuts() {
    if (!current || cutting || busy) return;
    cutting = true;
    const files = [];
    const gains = Object.fromEntries(PARTS.map((p) => [p, gainFor(S.mix, p)]));
    try {
      const lens = [15, 30, 60];
      for (let i = 0; i < lens.length; i++) {
        toast(`Making cut-down ${i + 1} of ${lens.length} (${fmtTime(lens[i])})…`);
        await nextFrame();
        const settings = Object.assign({}, current.settings, { duration: lens[i] });
        if (settings.intro != null) settings.intro = Math.min(settings.intro, Math.round(lens[i] / 4));
        const song = MG.compose(composeSettings(settings));
        await MG.loadPacks(MG.packsFor(song)).catch(() => {});
        const buf = await MG.render(song, null, { gains });
        files.push({ name: safeName(`${current.name} - ${fmtTime(lens[i]).replace(':', 'm')}s cut #${current.settings.seed}`) + '.wav', blob: MG.encodeWav(buf) });
      }
      await saveFiles(files);
      const h = entryOf(current.id);
      if (h) { h.dl = Date.now(); saveHistory(); }
    } catch (err) {
      console.error(err);
      toast('Could not make the cut-downs: ' + err.message);
    } finally { cutting = false; }
  }

  async function share() {
    if (!current) return;
    try {
      const blob = mixBlob();
      if (!blob) { toast('Every instrument is muted. Turn one on first.'); return; }
      await navigator.share({ files: [new File([blob], mixFileName(), { type: 'audio/wav' })], title: current.name });
      const h = entryOf(current.id);
      if (h) { h.dl = Date.now(); saveHistory(); }
    } catch (e) { if (e.name !== 'AbortError') toast('Sharing failed. Try Download instead.'); }
  }
  async function copyText(txt) {
    if (!txt) return;
    try { await navigator.clipboard.writeText(txt); toast('Track code copied'); }
    catch (e) { prompt('Copy this track code:', txt); }
  }

  // ------------------------------------------------------------ history & favorites
  function waveString(env, envMax, cols) {
    const chars = '0123456789abcdefghijklmnopqrstuvwxyz';
    let out = '';
    const n = env[0].length;
    for (let i = 0; i < cols; i++) {
      let m = 0;
      for (let c = Math.floor((i / cols) * n); c < Math.floor(((i + 1) / cols) * n); c++) {
        let s = 0;
        for (const e of env) s += e[c] * e[c];
        m = Math.max(m, Math.sqrt(s));
      }
      out += chars[Math.min(35, Math.round(Math.pow(m / envMax, 0.7) * 35))];
    }
    return out;
  }
  function addHistory(c, opts = {}) {
    const old = entryOf(c.id);
    const e = Object.assign({}, c.settings, {
      id: c.id, name: c.name, keyName: c.song.keyName, realBpm: Math.round(c.song.bpm), flavorName: c.song.flavorName,
      fav: old ? old.fav : false, plays: old ? old.plays || 0 : 0, dl: old ? old.dl || 0 : 0,
      col: old ? old.col || null : null,
      family: old ? old.family || c.family : c.family, label: old ? old.label : opts.label || null,
      born: old ? old.born || old.created : Date.now(),
      created: Date.now(), wf: waveString(c.env, c.envMax, 90), mix: JSON.parse(JSON.stringify(S.mix)),
    });
    history = [e].concat(history.filter((h) => h.id !== c.id));
    let nonFav = 0;
    history = history.filter((h) => h.fav || ++nonFav <= MAX_HISTORY);
    saveHistory();
    updateCount();
  }
  function toggleFav(id) {
    const h = entryOf(id);
    if (!h) return;
    h.fav = !h.fav;
    saveHistory();
    toast(h.fav ? '★ Added to favorites' : 'Removed from favorites');
    updateFav();
    if (document.querySelector('#view-library.active')) renderLibrary();
  }
  function updateFav() {
    const h = current && entryOf(current.id);
    const fav = !!(h && h.fav);
    $('favBtn').textContent = fav ? '★' : '☆';
    $('favBtn').setAttribute('aria-pressed', fav);
    $('favBtn').disabled = !h;
    $('favBtn').title = !h ? 'Save this track to the library before favoriting' : fav ? 'Remove from favorites' : 'Add to favorites';
  }
  function updateSaved() {
    const button = $('saveBtn');
    const saved = !!(current && entryOf(current.id));
    button.disabled = !current || busy;
    button.setAttribute('aria-pressed', saved);
    button.title = saved ? 'Already saved to library' : 'Save to library';
    button.setAttribute('aria-label', saved ? 'Saved to library' : 'Save to library');
    button.classList.toggle('saved', saved);
  }
  function saveCurrent() {
    if (!current) return;
    if (entryOf(current.id)) {
      toast('This track is already in your library');
      return;
    }
    addHistory(current, { family: current.family, label: current.label });
    updateSaved();
    updateFav();
    updateCol();
    renderVersions();
    if (document.querySelector('#view-library.active')) renderLibrary();
    toast('Track saved to your library');
  }
  function updateCount() { $('libCount').textContent = history.length; }

  // collections: group tracks per client / project
  const LS_COLS = 'bgm.collections.v1';
  function collections() {
    const names = new Set(load(LS_COLS, []));
    history.forEach((h) => h.col && names.add(h.col));
    return [...names].sort((a, b) => a.localeCompare(b));
  }
  function setCollection(id, name) {
    const h = entryOf(id);
    if (!h) return;
    h.col = name;
    if (name) save(LS_COLS, [...new Set(load(LS_COLS, []).concat([name]))]);
    saveHistory();
    toast(name ? `Added to "${name}"` : 'Removed from the collection');
    updateCol();
    syncColFilter();
    if (document.querySelector('#view-library.active')) renderLibrary();
  }
  function updateCol() {
    const h = current && entryOf(current.id);
    $('colText').textContent = h && h.col ? h.col : 'Collection';
    $('colBtn').classList.toggle('on', !!(h && h.col));
    $('colBtn').disabled = !h;
  }
  function syncColFilter() {
    const sel = $('libCol'), cols = collections();
    sel.innerHTML = '<option value="">All collections</option>' + cols.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
    if (!cols.includes(lib.col)) lib.col = '';
    sel.value = lib.col;
    sel.classList.toggle('hidden', !cols.length);
  }

  // ------------------------------------------------------------ library
  const stageInLibrary = () => !!$('stage').closest('#libList');
  function parkStage() {
    if (stageInLibrary()) $('stageHome').appendChild($('stage'));
  }

  function renderLibrary() {
    parkStage();
    const list = $('libList');
    list.innerHTML = '';
    const q = lib.q.trim().toLowerCase();
    let items = history.filter((h) => MG.STYLES[h.style]);
    if (lib.filter === 'fav') items = items.filter((h) => h.fav);
    if (lib.filter === 'dl') items = items.filter((h) => h.dl);
    if (lib.mood) items = items.filter((h) => h.style === lib.mood);
    if (lib.col) items = items.filter((h) => h.col === lib.col);
    if (q) items = items.filter((h) => [h.name, h.id, String(h.seed), MG.STYLES[h.style].name, h.flavorName, h.col, h.label, h.keyName].some((x) => x && x.toLowerCase().includes(q)));
    const by = {
      new: (a, b) => b.created - a.created,
      old: (a, b) => a.created - b.created,
      name: (a, b) => (a.name || '').localeCompare(b.name || ''),
      len: (a, b) => a.duration - b.duration,
      bpm: (a, b) => (a.realBpm || a.bpm) - (b.realBpm || b.bpm),
      plays: (a, b) => (b.plays || 0) - (a.plays || 0),
    }[lib.sort];
    if (lib.filter === 'dl' && lib.sort === 'new') items.sort((a, b) => b.dl - a.dl);
    else items.sort(by);

    // pasted a track code that isn't in the library yet
    const pc = q ? parseCode(lib.q) : null;
    if (pc && !entryOf(codeOf(pc.settings))) {
      const st = MG.STYLES[pc.settings.style];
      const li = document.createElement('li');
      li.className = 'trk code-hit';
      li.innerHTML = `<div class="trk-row"><div class="art" style="--c:${st.color}">${st.icon}</div>
        <div><div class="trk-name">Open this track code</div><div class="trk-sub">${esc(st.name)} · ${fmtTrackTime(pc.settings.duration, pc.settings.frameRate)} · #${pc.settings.seed}</div></div>
        <div></div><div></div><div></div><div class="trk-acts"><button class="go">Open</button></div></div>`;
      li.addEventListener('click', () => {
        if (pc.version !== MG.ENGINE_VERSION) toast('This code is from a different app version, so it may sound different');
        const entry = Object.assign({}, pc.settings, { id: codeOf(pc.settings), mix: mixFromMask(pc.mask) });
        lib.q = ''; $('libSearch').value = '';
        openEntry(entry);
      });
      list.appendChild(li);
    }

    for (const h of items) {
      const st = MG.STYLES[h.style];
      const li = document.createElement('li');
      const isCur = current && current.id === h.id;
      li.className = 'trk' + (isCur ? ' current' : '') + (lib.open === h.id ? ' open' : '');
      li.innerHTML = `
        <div class="trk-row">
          <div class="art" style="--c:${st.color}">${st.icon}<span class="ov" data-act="play"><svg viewBox="0 0 24 24">${isCur && player.playing ? '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/>' : '<path d="M8 5.5v13l11-6.5z"/>'}</svg></span></div>
          <div class="trk-text"><div class="trk-name">${esc(h.name || 'Untitled')}${h.label ? ` <span class="tag">${esc(h.label)}</span>` : ''}${h.col ? ` <span class="tag col">${esc(h.col)}</span>` : ''}</div><div class="trk-sub">${esc(st.name)}${h.flavorName && h.flavorName !== st.name ? ' · ' + esc(h.flavorName) : ''}${h.keyName ? ' · ' + esc(h.keyName) : ''} · ${timeAgo(h.created)}${h.plays ? ' · ▶ ' + h.plays : ''}</div></div>
          <canvas aria-hidden="true"></canvas>
          <div class="trk-num bpm">${h.realBpm || h.bpm} BPM</div>
          <div class="trk-num">${fmtTrackTime(h.duration, h.frameRate || 30)}</div>
          <div class="trk-acts">
            <button class="icon${h.fav ? ' fav-on' : ''}" data-act="fav" title="${h.fav ? 'Remove from favorites' : 'Add to favorites'}" aria-label="Favorite">${h.fav ? '★' : '☆'}</button>
            <button class="icon" data-act="code" title="Copy track code" aria-label="Copy track code"><svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg></button>
            <button class="icon" data-act="del" title="Delete" aria-label="Delete"><svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg></button>
          </div>
        </div>`;
      li.querySelector('.trk-row').addEventListener('click', (e) => {
        const actEl = e.target.closest('[data-act]');
        const act = actEl ? actEl.dataset.act : 'open';
        if (act === 'fav') return toggleFav(h.id);
        if (act === 'code') return copyText(codeOf(h, maskOf(cleanMix(h.mix))));
        if (act === 'del') {
          if (h.fav && !confirm('Delete this favorite?')) return;
          history = history.filter((x) => x.id !== h.id);
          if (lib.open === h.id) lib.open = null;
          saveHistory(); updateCount();
          return renderLibrary();
        }
        if (act === 'play' && isCur) { player.toggle(); return renderLibrary(); }
        if (lib.open === h.id && act === 'open') { lib.open = null; return renderLibrary(); }
        openEntry(h);
      });
      list.appendChild(li);
      drawMiniWave(li.querySelector('canvas'), h.wf, st.color);
      if (lib.open === h.id) {
        const slot = document.createElement('div');
        slot.className = 'trk-slot';
        slot.appendChild($('stage'));
        li.appendChild(slot);
      }
    }
    const empty = $('libEmpty');
    const none = !list.children.length;
    empty.classList.toggle('hidden', !none);
    if (none) {
      empty.innerHTML = !history.length
        ? 'Your tracks will show up here.<button class="go" id="libGo">Create your first track</button>'
        : lib.filter === 'fav' ? 'No favorites yet. Tap ☆ on a track you like.'
          : lib.filter === 'dl' ? 'Nothing downloaded yet.'
            : 'No tracks match.';
      const go = $('libGo');
      if (go) go.addEventListener('click', () => showView('create'));
    }
    $('clearHist').classList.toggle('hidden', !history.length);
    requestAnimationFrame(() => { drawWave(); updateMini(); });
  }

  function drawMiniWave(cv, wf, color) {
    if (!cv || !wf) return;
    const dpr = window.devicePixelRatio || 1;
    requestAnimationFrame(() => {
      const w = cv.clientWidth, h = cv.clientHeight;
      if (!w) return;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      const g = cv.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = color;
      g.globalAlpha = 0.6;
      const n = wf.length, step = w / n;
      for (let i = 0; i < n; i++) {
        const v = parseInt(wf[i], 36) / 35;
        const bh = Math.max(1, v * (h / 2 - 1));
        g.fillRect(i * step, h / 2 - bh, Math.max(1, step - 1), bh * 2);
      }
    });
  }

  /** Open a library entry: show its player in the row and play it (re-recording it if needed). */
  function openEntry(h) {
    const settings = normSettings(h);
    // the controls follow the opened track (Speed/Intro stay on Auto if they were)
    Object.assign(S, { style: settings.style, duration: settings.duration, frameRate: settings.frameRate, energy: settings.energy, key: settings.key, scale: settings.scale, ending: settings.ending, lift: settings.lift, mix: cleanMix(h.mix) });
    if (S.intro != null && settings.intro != null) S.intro = settings.intro;
    group = MG.STYLES[settings.style].group;
    syncControls(); syncMixer(); persist();
    lib.open = h.id;
    if (!document.querySelector('#view-library.active')) showView('library');
    else renderLibrary();
    if (current && current.id === h.id) {
      if (current.live) PARTS.forEach((p, i) => player.setLevel(i, gainFor(S.mix, p)));
      if (!player.playing) player.play();
      return;
    }
    generate(settings, { family: h.family, label: h.label });
  }

  function bindLibrary() {
    document.querySelectorAll('.seg').forEach((b) => b.addEventListener('click', () => {
      lib.filter = b.dataset.filter;
      document.querySelectorAll('.seg').forEach((x) => x.classList.toggle('active', x === b));
      renderLibrary();
    }));
    $('libMood').addEventListener('change', (e) => { lib.mood = e.target.value; renderLibrary(); });
    $('libCol').addEventListener('change', (e) => { lib.col = e.target.value; renderLibrary(); });
    $('libSort').addEventListener('change', (e) => { lib.sort = e.target.value; renderLibrary(); });
    let t = 0;
    $('libSearch').addEventListener('input', (e) => { lib.q = e.target.value; clearTimeout(t); t = setTimeout(renderLibrary, 120); });
    $('clearHist').addEventListener('click', () => {
      if (!confirm('Clear your track history? Favorites are kept.')) return;
      history = history.filter((h) => h.fav);
      saveHistory(); updateCount(); renderLibrary();
    });
  }

  // ------------------------------------------------------------ mini player
  let stageVisible = true;
  function updateMini() {
    const show = !!current && !stageVisible && !busy;
    $('mini').classList.toggle('hidden', !show);
  }
  new IntersectionObserver((entries) => {
    stageVisible = entries[0].isIntersecting;
    updateMini();
  }, { threshold: 0.15 }).observe($('stage'));

  // ------------------------------------------------------------ init
  buildMoods();
  buildMixer();
  syncColFilter();
  bindControls();
  bindStage();
  bindLibrary();
  syncControls();
  syncMixer();
  updateCount();
  applyLoopMode();
  refresh();
  updateDownloadLocation();
  if ('showDirectoryPicker' in window) {
    getStoredDirectory().then(async (handle) => {
      if (!handle) return;
      if ((await handle.queryPermission({ mode: 'readwrite' })) === 'granted') downloadDirectory = handle;
      else downloadDirectory = handle; // permission is asked again on the first save
      updateDownloadLocation();
    }).catch(() => {});
  }

  // a link like  ...index.html#v1-chill-482913-80-6-60-31  opens that track's settings
  let sharedCodeLoaded = false;
  if (location.hash.length > 3) {
    const p = parseCode(decodeURIComponent(location.hash.slice(1)));
    if (p) {
      const ps = p.settings;
      Object.assign(S, { style: ps.style, duration: ps.duration, bpm: ps.bpm, energy: ps.energy, energyAuto: false, key: ps.key, scale: ps.scale, ending: ps.ending, intro: ps.intro, lift: ps.lift, flavorLock: ps.flavor, mix: mixFromMask(p.mask) });
      group = MG.STYLES[ps.style].group;
      S.seed = ps.seed;
      syncControls(); syncMixer();
      $('more').classList.remove('hidden'); $('moreBtn').setAttribute('aria-expanded', 'true');
      toast('Track code loaded. Press "Update this track" to hear it.');
      sharedCodeLoaded = true;
    }
  }

  if (!sharedCodeLoaded) {
    let workspaceWasReset = false;
    try { workspaceWasReset = localStorage.getItem(LS_WORKSPACE_RESET) === '1'; } catch (e) { /* storage unavailable */ }
    const storedLast = load(LS_LAST_TRACK, null);
    const mostRecentSaved = !workspaceWasReset && history[0]
      ? { settings: history[0], family: history[0].family, label: history[0].label, mix: history[0].mix }
      : null;
    const last = storedLast || mostRecentSaved;
    if (last && last.settings && MG.STYLES[last.settings.style]) {
      const settings = normSettings(last.settings);
      if (last.mix) S.mix = cleanMix(last.mix);
      group = MG.STYLES[settings.style].group;
      syncControls(); syncMixer();
      generate(settings, { family: last.family || codeOf(settings), label: last.label || null, restore: true });
    }
  }

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
  MG.app = {
    generate: () => generate(freshSettings()), vary, state: S, player, parseCode, codeOf, history: () => history,
    get current() { return current; }, get busy() { return busy; },
  };
})();
