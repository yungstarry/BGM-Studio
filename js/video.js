/* Your own video in Create: it plays in step with the track, and its frames run along the score.
   The file never leaves the device; a copy is kept in this browser so a refresh doesn't lose it. */
(function () {
  'use strict';
  const MG = window.MG, M = MG.model, now = MG.now, player = now.player, ui = MG.ui, { esc, $ } = ui, { icon } = MG;
  const DB = ['bgm-files', 'files'], KEEP = 700e6, NOTE = 'bgm.video.v1'; // bytes worth keeping a copy of
  let el, box, S, v = null, url = '', name = '', film = 0, still = 0;

  const label = (text) => { const b = $('[data-vidadd]', el); if (b) b.lastChild.textContent = text; };
  const on = () => !!v && v.readyState > 0 && v.duration > 0;
  function add(file, o = {}) {
    if (!file) return;
    if (MG.blueprint.isPicture(file)) { MG.blueprint.open(file); return; }
    if (!/^video\//.test(file.type) && !/\.(mp4|mov|webm|mkv|m4v)$/i.test(file.name || '')) { ui.toast('That file isn’t a video this browser can play.'); return; }
    remove(true);
    url = URL.createObjectURL(file); name = file.name || 'Your video';
    box.hidden = false;
    box.innerHTML = `<div class="vid-f"><video playsinline preload="auto"></video></div><div class="vid-t"><b>${esc(name)}</b><p></p><label class="check"><input type="checkbox"${o.sound ? ' checked' : ''}><i></i><span>Play the video’s own sound too</span></label><div class="row-btns"><button class="btn" data-hit>${icon('flag')}Big moment here</button><button class="btn quiet" data-off>${icon('close')}Remove</button></div></div>`;
    v = $('video', box); v.muted = !o.sound; v.src = url;
    let known = false;
    const ready = () => {
      if (known || !v) return;
      if (!Number.isFinite(v.duration)) { v.currentTime = 1e7; return; } // screen recordings often don't store their length: jumping to the end reveals it
      known = true; v.currentTime = 0;
      const d = v.duration, fit = M.clamp(Math.round(d * 30) / 30, M.MIN, M.MAX);
      if (!o.quiet) {
        if (d < M.MIN || d > M.MAX) ui.toast(`Your video is ${M.fmt(d)}. Tracks can be 0:10 to 5:00, so the music is set to ${M.fmt(fit)}.`);
        if (Math.abs(S.duration() - fit) > 0.02) S.setLength(fit);
        if (file.size < KEEP) M.dbPut(...DB, 'video', file).then(() => M.store.set(NOTE, { name, sound: !v.muted })).catch(() => M.store.drop(NOTE)); else { M.store.drop(NOTE); M.dbPut(...DB, 'video', null).catch(() => {}); }
      }
      el.classList.add('has-video'); label('Change the video'); sync(); frames();
    };
    v.addEventListener('loadedmetadata', ready); v.addEventListener('durationchange', ready);
    v.addEventListener('error', () => { if (v && v.getAttribute('src')) { ui.toast('This browser can’t play that video. MP4 (H.264) works everywhere.'); remove(); } });
    v.addEventListener('click', () => { if (S.track()) S.play(); else if (v.paused) v.play(); else v.pause(); });
    $('input', box).addEventListener('change', (e) => { v.muted = !e.target.checked; const n = M.store.get(NOTE, null); if (n) M.store.set(NOTE, Object.assign(n, { sound: e.target.checked })); });
    $('[data-off]', box).addEventListener('click', () => remove());
    $('[data-hit]', box).addEventListener('click', () => { const t = v.currentTime, d = S.duration(); if (!S.track()) ui.toast('Compose a track first, then place its big moment.'); else if (t < 3 || t > d - 4) ui.toast(`The big moment can be anywhere from 0:03 to ${M.fmt(d - 4)}.`); else S.hit(Math.round(t * 10) / 10); });
  }
  function remove(quiet) {
    if (v) { v.pause(); v.removeAttribute('src'); v.load(); }
    if (url) URL.revokeObjectURL(url);
    v = null; url = ''; film++;
    if (!box) return;
    box.hidden = true; box.innerHTML = ''; el.classList.remove('has-video'); label('Add your video');
    const f = S.tl() && S.tl().film; if (f) { f.hidden = true; $('.film', f).innerHTML = ''; }
    if (!quiet) { M.dbPut(...DB, 'video', null).catch(() => {}); M.store.drop(NOTE); }
  }
  function sync() { // after the track changed
    if (!on()) return;
    const d = v.duration, t = S.duration();
    $('.vid-t p', box).textContent = Math.abs(d - t) < 0.1 ? `${M.fmt(d)}, same length as the music` : `${M.fmt(d)}. The music is ${M.fmt(t)} long.`;
    const f = S.tl().film; f.hidden = !S.track(); f.style.setProperty('--vw', Math.min(100, (d / t) * 100) + '%');
  }
  /** Stills from the video along the score, taken from a second, hidden copy. */
  async function frames() {
    const mine = ++film, x = document.createElement('video'), strip = $('.film', S.tl().film), n = Math.max(6, Math.min(16, Math.round((strip.clientWidth || 900) / 84)));
    x.muted = true; x.preload = 'auto'; x.src = url;
    strip.innerHTML = Array.from({ length: n }, () => '<canvas></canvas>').join('');
    try {
      await new Promise((ok, no) => { x.onloadeddata = ok; x.onerror = no; });
      const cs = strip.children, W = 160, H = Math.round((W * x.videoHeight) / x.videoWidth) || 90;
      for (let i = 0; i < n; i++) {
        await new Promise((ok) => { x.onseeked = ok; x.currentTime = ((i + 0.5) / n) * v.duration; setTimeout(ok, 1500); });
        if (mine !== film || !v) return;
        cs[i].width = W; cs[i].height = H; cs[i].getContext('2d').drawImage(x, 0, 0, W, H);
      }
    } catch (e) { /* the video still plays without its strip */ } finally { x.removeAttribute('src'); x.load(); }
  }
  /** Show a moment without moving the music (while dragging over the score). */
  function peek(s) { if (on() && !player.playing) { still = performance.now() + 700; v.currentTime = Math.min(s, v.duration - 0.05); } }
  const snap = (s, sec) => (S.live() && Math.abs(s - player.position()) < sec * 7 ? player.position() : s);
  /** The music leads and the picture follows. */
  function follow() {
    if (!on() || !box.offsetParent || !S.track() || !S.live()) { if (v && !v.paused && S && S.track()) v.pause(); return; }
    const t = Math.min(player.position(), v.duration), going = player.playing && !player.waiting && player.position() < v.duration - 0.05;
    if (going) { if (v.paused) v.play().catch(() => {}); if (Math.abs(v.currentTime - t) > 0.12) v.currentTime = t; } else { if (!v.paused) v.pause(); if (performance.now() > still && !v.seeking && Math.abs(v.currentTime - t) > 0.05) v.currentTime = t; }
  }
  function init(root, studio) {
    el = root; S = studio; box = $('.vid', el);
    const pick = document.createElement('input'); pick.type = 'file'; pick.accept = 'video/*'; pick.hidden = true; el.appendChild(pick);
    pick.addEventListener('change', () => { add(pick.files[0]); pick.value = ''; });
    el.addEventListener('click', (e) => { if (e.target.closest('[data-vidadd]')) pick.click(); });
    const zone = $('.dropzone', el), hasFile = (e) => [...e.dataTransfer.types].includes('Files');
    el.addEventListener('dragenter', (e) => { if (hasFile(e)) { e.preventDefault(); zone.hidden = false; } });
    el.addEventListener('dragover', (e) => { if (hasFile(e)) e.preventDefault(); });
    zone.addEventListener('dragleave', () => { zone.hidden = true; });
    el.addEventListener('drop', (e) => { zone.hidden = true; if (e.dataTransfer.files.length) { e.preventDefault(); add(e.dataTransfer.files[0]); } });
    ui.painters.add(follow); now.on('state', follow);
    const n = M.store.get(NOTE, null);
    if (n) M.dbGet(...DB, 'video').then((f) => { if (f && !v) add(f.name ? f : new File([f], n.name, { type: f.type }), { quiet: true, sound: n.sound }); }).catch(() => {});
  }
  MG.video = { init, sync, peek, snap, add, get on() { return on(); } };
})();
