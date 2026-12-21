/* UI: controls, generation, player, download/share, history & favorites. */
(function () {
  'use strict';
  const MG = window.MG;
  const $ = (id) => document.getElementById(id);
  const PARTS = ['drums', 'bass', 'chords', 'melody', 'extras'];
  const SECTION_LABEL = { intro: 'Intro', A: 'Verse', B: 'Chorus', C: 'Break', outro: 'Outro' };
  const ENERGY_WORDS = ['', 'Very calm', 'Calm', 'Relaxed', 'Easy', 'Balanced', 'Lively', 'Energetic', 'Driving', 'Powerful', 'Intense'];
  const LS_SETTINGS = 'bgm.settings.v1', LS_HISTORY = 'bgm.history.v1';
  const MAX_HISTORY = 150;

  // ------------------------------------------------------------ state
  const clampInt = (v, a, b, d) => { v = parseInt(v, 10); return Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d; };
  const randSeed = () => 100000 + Math.floor(Math.random() * 900000);
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage full or blocked */ } };

  const saved = load(LS_SETTINGS, {});
  const S = {
    style: MG.STYLES[saved.style] ? saved.style : 'upbeat',
    duration: clampInt(saved.duration, 10, 300, 60),
    bpm: clampInt(saved.bpm, 50, 180, 120),
    energy: clampInt(saved.energy, 1, 10, 6),
    parts: Object.assign({ drums: true, bass: true, chords: true, melody: true, extras: true }, saved.parts || {}),
    seed: randSeed(),
  };
  let history = load(LS_HISTORY, []);
  let current = null;
  let busy = false;
  let libFilter = 'all';

  // ------------------------------------------------------------ helpers
  const fmtTime = (s) => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const parseTime = (txt) => {
    txt = String(txt).trim();
    if (/^\d+:\d{1,2}$/.test(txt)) { const [m, s] = txt.split(':').map(Number); return m * 60 + s; }
    if (/^\d+$/.test(txt)) return Number(txt);
    return NaN;
  };
  const partsMask = (p) => PARTS.reduce((acc, k, i) => acc | (p[k] ? 1 << i : 0), 0);
  const maskParts = (m) => Object.fromEntries(PARTS.map((k, i) => [k, !!(m & (1 << i))]));
  const makeCode = (s) => `v${MG.ENGINE_VERSION}-${s.style}-${s.seed}-${s.bpm}-${s.energy}-${s.duration}-${partsMask(s.parts)}`;
  function parseCode(code) {
    const m = /^v(\d+)-([a-z]+)-(\d{1,9})-(\d{2,3})-(\d{1,2})-(\d{2,3})-(\d{1,2})$/i.exec(String(code).trim());
    if (!m || !MG.STYLES[m[2].toLowerCase()]) return null;
    return {
      version: +m[1], style: m[2].toLowerCase(), seed: +m[3],
      bpm: clampInt(m[4], 50, 180, 120), energy: clampInt(m[5], 1, 10, 6),
      duration: clampInt(m[6], 10, 300, 60), parts: maskParts(+m[7]),
    };
  }
  let toastTimer = null;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }
  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  const persist = () => save(LS_SETTINGS, { style: S.style, duration: S.duration, bpm: S.bpm, energy: S.energy, parts: S.parts });
  const safeName = (s) => s.replace(/[\\/:*?"<>|]+/g, '').trim();

  // ------------------------------------------------------------ controls
  function buildStyles() {
    const grid = $('styleGrid');
    grid.innerHTML = '';
    for (const key of MG.STYLE_ORDER) {
      const st = MG.STYLES[key];
      const b = document.createElement('button');
      b.className = 'style-card';
      b.dataset.style = key;
      b.style.setProperty('--c', st.color);
      b.innerHTML = `<span class="ico">${st.icon}</span><span class="nm">${st.name}</span><span class="bl">${st.blurb}</span>`;
      b.addEventListener('click', () => {
        S.style = key;
        S.bpm = st.def;
        syncControls();
        persist();
      });
      grid.appendChild(b);
    }
  }

  function syncControls() {
    document.querySelectorAll('.style-card').forEach((b) => b.classList.toggle('active', b.dataset.style === S.style));
    const color = MG.STYLES[S.style].color;
    document.documentElement.style.setProperty('--accent', color);
    $('len').value = S.duration;
    if (document.activeElement !== $('lenText')) $('lenText').value = fmtTime(S.duration);
    document.querySelectorAll('#lenChips button').forEach((b) => b.classList.toggle('active', +b.dataset.len === S.duration));
    $('bpm').value = S.bpm;
    $('bpmOut').textContent = S.bpm;
    $('energy').value = S.energy;
    $('energyOut').textContent = S.energy;
    $('energyWord').textContent = ENERGY_WORDS[S.energy];
    document.querySelectorAll('#parts .toggle').forEach((b) => {
      const on = !!S.parts[b.dataset.part];
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on);
    });
    if (document.activeElement !== $('seed')) $('seed').value = S.seed;
  }

  function bindControls() {
    $('len').addEventListener('input', (e) => { S.duration = +e.target.value; syncControls(); persist(); });
    $('lenText').addEventListener('change', (e) => {
      const v = parseTime(e.target.value);
      if (Number.isFinite(v)) S.duration = Math.max(10, Math.min(300, Math.round(v)));
      e.target.value = fmtTime(S.duration);
      syncControls(); persist();
    });
    $('lenChips').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      S.duration = +b.dataset.len;
      syncControls(); persist();
    });
    $('bpm').addEventListener('input', (e) => { S.bpm = +e.target.value; syncControls(); persist(); });
    $('bpmReset').addEventListener('click', () => { S.bpm = MG.STYLES[S.style].def; syncControls(); persist(); });
    $('energy').addEventListener('input', (e) => { S.energy = +e.target.value; syncControls(); persist(); });
    $('parts').addEventListener('click', (e) => {
      const b = e.target.closest('.toggle');
      if (!b) return;
      const k = b.dataset.part;
      S.parts[k] = !S.parts[k];
      if (!PARTS.some((p) => S.parts[p])) { S.parts[k] = true; toast('Keep at least one instrument on'); }
      syncControls(); persist();
    });
    $('seed').addEventListener('input', (e) => {
      e.target.value = e.target.value.replace(/\D/g, '').slice(0, 9);
      if (e.target.value) S.seed = +e.target.value;
    });
    $('seed').addEventListener('blur', syncControls);
    $('seedDice').addEventListener('click', () => { S.seed = randSeed(); syncControls(); });
    $('btnNew').addEventListener('click', () => { S.seed = randSeed(); syncControls(); generate(); });
    $('btnApply').addEventListener('click', () => {
      const v = parseInt($('seed').value, 10);
      if (Number.isFinite(v) && v >= 0) S.seed = v;
      generate();
    });

    document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => showView(t.dataset.view)));
    document.addEventListener('keydown', (e) => {
      if (e.target.matches('input[type=text], textarea')) return;
      if (e.code === 'Space' && current) { e.preventDefault(); togglePlay(); }
    });
  }

  function showView(v) {
    document.querySelectorAll('.tab').forEach((t) => {
      const on = t.dataset.view === v;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', on);
    });
    document.querySelectorAll('.view').forEach((s) => s.classList.toggle('active', s.id === 'view-' + v));
    if (v === 'library') renderLibrary();
    window.scrollTo({ top: 0 });
  }

  // ------------------------------------------------------------ generation
  function setProgress(text, frac) {
    $('progress').classList.remove('hidden');
    $('progressText').textContent = text;
    $('progressFill').style.width = Math.round(frac * 100) + '%';
  }

  async function generate(fromSettings) {
    if (busy) return;
    busy = true;
    const settings = fromSettings
      ? JSON.parse(JSON.stringify(fromSettings))
      : { style: S.style, seed: S.seed, bpm: S.bpm, energy: S.energy, duration: S.duration, parts: Object.assign({}, S.parts) };
    ['btnNew', 'btnApply', 'dlBtn', 'shareBtn', 'codeBtn'].forEach((id) => ($(id).disabled = true));
    audio.pause();
    $('playerEmpty').classList.add('hidden');
    $('playerBody').classList.remove('hidden');
    $('player').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    setProgress('Composing…', 0.02);
    const t0 = performance.now();
    try {
      await nextFrame();
      const song = MG.compose(settings);
      setProgress('Building instruments…', 0.06);
      await nextFrame();
      const buffer = await MG.render(song, (p) => setProgress('Playing the band…', 0.1 + 0.85 * p));
      setProgress('Saving audio…', 0.97);
      await nextFrame();
      const blob = MG.encodeWav(buffer);
      if (current && current.url) URL.revokeObjectURL(current.url);
      const code = makeCode(settings);
      current = {
        song, settings, code, blob, url: URL.createObjectURL(blob),
        peaks: MG.peaks(buffer, 1200), duration: buffer.duration, name: song.name,
      };
      audio.src = current.url;
      audio.load();
      addHistory(current);
      showTrack();
      console.info(`Rendered ${settings.duration}s in ${Math.round(performance.now() - t0)} ms`);
      audio.play().then(updatePlayBtn).catch(() => {});
    } catch (err) {
      console.error(err);
      toast('Sorry, something went wrong: ' + err.message);
    } finally {
      $('progress').classList.add('hidden');
      ['btnNew', 'btnApply', 'dlBtn', 'shareBtn', 'codeBtn'].forEach((id) => ($(id).disabled = false));
      busy = false;
    }
  }

  // ------------------------------------------------------------ player
  const audio = $('audio');
  const canvas = $('wave');

  function showTrack() {
    const c = current, st = MG.STYLES[c.settings.style];
    $('trackName').textContent = c.name;
    $('trackMeta').textContent = `${st.icon} ${st.name} · ${fmtTime(c.settings.duration)} · ${Math.round(c.song.bpm)} BPM · ${c.song.keyName} · #${c.settings.seed}`;
    $('codeText').textContent = c.code;
    $('tDur').textContent = fmtTime(c.duration);
    const file = new File([c.blob], fileName(), { type: 'audio/wav' });
    const canShare = navigator.canShare && navigator.canShare({ files: [file] });
    $('shareBtn').classList.toggle('hidden', !canShare);
    updateFav();
    drawWave();
  }

  function fileName() {
    const c = current;
    return safeName(`${c.name} - ${MG.STYLES[c.settings.style].name.split(' /')[0]} ${Math.round(c.song.bpm)}bpm ${fmtTime(c.settings.duration).replace(':', 'm')}s #${c.settings.seed}`) + '.wav';
  }

  function drawWave() {
    if (!current) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#f472b6';
    const pk = current.peaks;
    const bars = Math.max(40, Math.floor(w / 3));
    const prog = current.duration ? audio.currentTime / current.duration : 0;
    const top = 18, mid = top + (h - top) / 2, amp = (h - top) / 2 - 4;
    for (let i = 0; i < bars; i++) {
      const a = Math.floor((i / bars) * pk.length), b = Math.floor(((i + 1) / bars) * pk.length);
      let m = 0;
      for (let j = a; j < b; j++) m = Math.max(m, pk[j]);
      const bh = Math.max(1.5, Math.pow(m, 0.8) * amp);
      g.fillStyle = i / bars < prog ? accent : '#3a4058';
      g.fillRect(i * (w / bars), mid - bh, Math.max(1, w / bars - 1), bh * 2);
    }
    // section markers
    const song = current.song;
    g.font = '600 10px system-ui, sans-serif';
    g.textBaseline = 'top';
    for (const sec of song.sections) {
      const x = ((MG.OFFSET + sec.start * song.barSec) / current.duration) * w;
      g.fillStyle = 'rgba(255,255,255,.14)';
      g.fillRect(x, 0, 1, h);
      g.fillStyle = '#9aa1b9';
      g.fillText(SECTION_LABEL[sec.type] || sec.type, x + 4, 3);
    }
    g.fillStyle = '#fff';
    g.fillRect(prog * w - 1, 0, 2, h);
  }

  function updatePlayBtn() {
    const playing = !audio.paused;
    $('playBtn').textContent = playing ? '❚❚' : '▶';
    $('playBtn').setAttribute('aria-label', playing ? 'Pause' : 'Play');
  }
  function togglePlay() {
    if (!current) return;
    if (audio.paused) audio.play().catch(() => toast('Tap play again to start audio'));
    else audio.pause();
  }
  let raf = 0;
  function tick() {
    $('tCur').textContent = fmtTime(audio.currentTime);
    drawWave();
    if (!audio.paused) raf = requestAnimationFrame(tick);
  }
  function bindPlayer() {
    $('playBtn').addEventListener('click', togglePlay);
    audio.addEventListener('play', () => { updatePlayBtn(); cancelAnimationFrame(raf); tick(); });
    audio.addEventListener('pause', () => { updatePlayBtn(); tick(); });
    audio.addEventListener('ended', () => { updatePlayBtn(); tick(); });
    audio.addEventListener('seeked', tick);
    $('loopChk').addEventListener('change', (e) => { audio.loop = e.target.checked; });
    let dragging = false;
    const seek = (e) => {
      if (!current) return;
      const r = canvas.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      audio.currentTime = x * current.duration;
      tick();
    };
    canvas.addEventListener('pointerdown', (e) => { dragging = true; canvas.setPointerCapture(e.pointerId); seek(e); });
    canvas.addEventListener('pointermove', (e) => { if (dragging) seek(e); });
    canvas.addEventListener('pointerup', () => { dragging = false; });
    window.addEventListener('resize', drawWave);

    $('dlBtn').addEventListener('click', () => {
      if (!current) return;
      const a = document.createElement('a');
      a.href = current.url;
      a.download = fileName();
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast('Downloading ' + a.download);
    });
    $('shareBtn').addEventListener('click', async () => {
      if (!current) return;
      try {
        const file = new File([current.blob], fileName(), { type: 'audio/wav' });
        await navigator.share({ files: [file], title: current.name });
      } catch (e) { if (e.name !== 'AbortError') toast('Sharing failed. Try Download instead.'); }
    });
    $('codeBtn').addEventListener('click', () => copyText(current && current.code));
    $('favBtn').addEventListener('click', () => { if (current) toggleFav(current.code); });
  }

  async function copyText(txt) {
    if (!txt) return;
    try { await navigator.clipboard.writeText(txt); toast('Track code copied'); }
    catch (e) { prompt('Copy this track code:', txt); }
  }

  // ------------------------------------------------------------ history & favorites
  function addHistory(c) {
    const existing = history.find((h) => h.code === c.code);
    const entry = {
      code: c.code, name: c.name, style: c.settings.style, seed: c.settings.seed, bpm: c.settings.bpm,
      energy: c.settings.energy, duration: c.settings.duration, parts: c.settings.parts,
      key: c.song.keyName, fav: existing ? existing.fav : false, created: Date.now(),
    };
    history = [entry].concat(history.filter((h) => h.code !== c.code));
    // trim: never drop favorites
    let nonFav = 0;
    history = history.filter((h) => h.fav || ++nonFav <= MAX_HISTORY);
    save(LS_HISTORY, history);
    updateCount();
  }
  function toggleFav(code) {
    const h = history.find((x) => x.code === code);
    if (!h) return;
    h.fav = !h.fav;
    save(LS_HISTORY, history);
    toast(h.fav ? '★ Added to favorites' : 'Removed from favorites');
    updateFav();
    renderLibrary();
  }
  function updateFav() {
    if (!current) return;
    const h = history.find((x) => x.code === current.code);
    const fav = !!(h && h.fav);
    $('favBtn').textContent = fav ? '★' : '☆';
    $('favBtn').setAttribute('aria-pressed', fav);
    $('favBtn').title = fav ? 'Remove from favorites' : 'Add to favorites';
  }
  function updateCount() { $('libCount').textContent = history.length; }

  function timeAgo(ts) {
    const s = (Date.now() - ts) / 1000;
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' h ago';
    return new Date(ts).toLocaleDateString();
  }

  function renderLibrary() {
    const list = $('libList');
    list.innerHTML = '';
    const items = history.filter((h) => libFilter === 'all' || h.fav);
    $('libEmpty').classList.toggle('hidden', items.length > 0);
    $('libEmpty').textContent = libFilter === 'fav' ? 'No favorites yet. Tap ☆ on a track you like.' : 'No tracks yet. Generate one and it will show up here.';
    for (const h of items) {
      const st = MG.STYLES[h.style];
      if (!st) continue;
      const li = document.createElement('li');
      li.className = 'lib-item' + (current && current.code === h.code ? ' current' : '');
      const off = PARTS.filter((p) => !h.parts[p]);
      li.innerHTML = `
        <div class="lib-dot" style="background:${st.color}22">${st.icon}</div>
        <div class="lib-info">
          <div class="lib-title"></div>
          <div class="lib-sub"></div>
        </div>
        <button class="icon-btn" data-act="load" title="Open & play">▶</button>
        <button class="icon-btn fav" data-act="fav" title="Favorite">${h.fav ? '★' : '☆'}</button>
        <button class="icon-btn" data-act="code" title="Copy track code">🔗</button>
        <button class="icon-btn" data-act="del" title="Delete">🗑</button>`;
      li.querySelector('.lib-title').textContent = h.name;
      li.querySelector('.lib-sub').textContent =
        `${st.name} · ${fmtTime(h.duration)} · ${h.bpm} BPM · energy ${h.energy} · #${h.seed}` + (off.length ? ' · no ' + off.join('/') : '') + ' · ' + timeAgo(h.created);
      li.addEventListener('click', (e) => {
        const act = e.target.closest('button') ? e.target.closest('button').dataset.act : 'load';
        if (act === 'fav') return toggleFav(h.code);
        if (act === 'code') return copyText(h.code);
        if (act === 'del') {
          if (h.fav && !confirm('Delete this favorite?')) return;
          history = history.filter((x) => x.code !== h.code);
          save(LS_HISTORY, history);
          updateCount();
          return renderLibrary();
        }
        openEntry(h);
      });
      list.appendChild(li);
    }
  }

  function openEntry(h) {
    Object.assign(S, { style: h.style, seed: h.seed, bpm: h.bpm, energy: h.energy, duration: h.duration, parts: Object.assign({}, h.parts) });
    syncControls();
    persist();
    showView('create');
    if (current && current.code === h.code) { audio.play().catch(() => {}); return; }
    generate();
  }

  function bindLibrary() {
    document.querySelectorAll('.seg').forEach((b) => b.addEventListener('click', () => {
      libFilter = b.dataset.filter;
      document.querySelectorAll('.seg').forEach((x) => x.classList.toggle('active', x === b));
      renderLibrary();
    }));
    $('clearHist').addEventListener('click', () => {
      if (!confirm('Clear your track history? Favorites are kept.')) return;
      history = history.filter((h) => h.fav);
      save(LS_HISTORY, history);
      updateCount();
      renderLibrary();
    });
    const loadCode = () => {
      const p = parseCode($('codeInput').value);
      if (!p) return toast("That doesn't look like a track code");
      if (p.version !== MG.ENGINE_VERSION) toast('This code is from a different app version, so it may sound different');
      $('codeInput').value = '';
      openEntry(p);
    };
    $('codeLoad').addEventListener('click', loadCode);
    $('codeInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') loadCode(); });
  }

  // ------------------------------------------------------------ init
  buildStyles();
  bindControls();
  bindPlayer();
  bindLibrary();
  syncControls();
  updateCount();

  // allow sharing a link like  ...index.html#v1-chill-482913-80-6-60-31
  if (location.hash.length > 3) {
    const p = parseCode(decodeURIComponent(location.hash.slice(1)));
    if (p) Object.assign(S, p), syncControls();
  }

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
  MG.app = { generate, state: S, get current() { return current; }, parseCode, makeCode };
})();
