/* The Cleanup page of the DaVinci Resolve extension: every sound BGM Studio made on this computer, which project and
   timeline uses it, and which ones can go. */
(function () {
  'use strict';
  if (!window.bgmResolve) return;
  const MG = window.MG, M = MG.model, ui = MG.ui, host = MG.host, { esc, $ } = ui, { icon } = MG, KEEP = 'bgm.cleanup.v1';
  const KINDS = { music: 'Music', effects: 'Effects', copies: 'Copies with a new level' }, SHOW = { all: 'All', safe: 'Safe to delete', used: 'In use' }, BIN = /Mac/.test(navigator.platform) ? 'Trash' : 'Recycle Bin', MANY = 60;
  let el, D = null, off = null, busy = false, reading = false, show = M.store.get(KEEP, {}).show, picked = new Set(), open = new Set(), read = 0; if (!SHOW[show]) show = 'all';
  const size = (b) => (b < 1e6 ? `${Math.max(1, Math.round(b / 1e3))} KB` : b < 1e9 ? `${b < 1e7 ? (b / 1e6).toFixed(1) : Math.round(b / 1e6)} MB` : `${(b / 1e9).toFixed(1)} GB`), n = (x, one = 'file', many = 'files') => `${x} ${x === 1 ? one : many}`, sum = (l) => l.reduce((s, x) => s + x.size, 0);
  const state = (x) => (x.used.length ? 'used' : x.sure ? 'safe' : 'ask'), names = (l, most = 2) => l.slice(0, most).map((s) => `“${s}”`).join(', ') + (l.length > most ? ` and ${l.length - most} more` : '');
  /** Where a file is used, in words. */
  function where(x) {
    if (!x.used.length) return x.sure ? 'In no project' : 'In no project, but its name isn’t one BGM Studio gives. Check it first';
    return x.used.map((u) => { const at = u.spots.length ? `${u.copy ? '' : 'on '}${names(u.spots)}` : ''; return u.copy ? `Needed for its copy ${at ? `on ${at} ` : ''}in the project “${u.project}”` : `In the project “${u.project}”${at ? `, ${at}` : ''}`; }).join(' · ');
  }
  const seen = () => D.files.filter((x) => show === 'all' || state(x) === show);

  let job = null; const drawn = new WeakMap(), fill = (x, html) => { if (drawn.get(x) !== html) { drawn.set(x, html); x.innerHTML = html; return true; } return false; }; // what is the same stays as it is, so a click in that moment isn't lost
  /** Looks again. What is on the page stays usable meanwhile. fresh: also if it is looking already, because something was just changed. */
  function look(fresh) {
    if (job) return fresh ? job.then(() => look()) : job;
    job = (async () => {
      reading = true; draw();
      try { const x = await host.ask('cleanup'); D = x; off = null; const all = new Set(D.files.map((f) => f.file)); for (const f of [...picked]) if (!all.has(f)) picked.delete(f); D.files.sort((p, q) => (state(p) === 'used') - (state(q) === 'used') || q.size - p.size); read = Date.now(); } catch (e) { off = e; if (!e.code) console.error(e); if (D) ui.toast(host.said(e)); } finally { job = null; reading = false; draw(); }
    })(); return job;
  }
  /** Deletes files, after asking. */
  async function toss(list) {
    if (busy) { ui.toast('Still deleting. One moment.'); return; } if (!list.length) return; const used = list.filter((x) => state(x) === 'used'), ask = list.filter((x) => state(x) === 'ask'), one = list.length === 1, all = used.length === list.length;
    const text = [used.length ? `${one ? 'It is' : all ? 'They are' : `${n(used.length, 'of them is', 'of them are')}`} still needed: ${names([...new Set(used.flatMap((x) => x.used.flatMap((u) => (u.spots.length ? u.spots : [u.project]))))], 3)}. ${used.some((x) => x.used.some((u) => !u.copy)) ? 'Those clips go silent and DaVinci Resolve shows them as missing.' : ''}${used.some((x) => x.used.every((u) => u.copy)) ? ' Without the first sound, the old level of its copy can’t come back.' : ''}` : `No project on this computer uses ${one ? 'it' : 'them'}.`, ask.length ? `${one ? 'Its name isn’t' : `The names of ${ask.length} aren’t`} one BGM Studio gives, so make sure you don’t need ${one ? 'it' : 'them'}.` : '', `${one ? 'It goes' : 'They go'} to the ${BIN}, so you can still get ${one ? 'it' : 'them'} back.`].filter(Boolean).join(' ');
    if (!(await ui.confirm(one ? `Delete “${list[0].name}”?` : `Delete ${n(list.length)} (${size(sum(list))})?`, text, used.length ? 'Delete anyway' : 'Delete', !!used.length))) return;
    busy = true; draw(); const m = ui.toast(`Deleting ${n(list.length)}`, { stay: true });
    try {
      const r = await host.ask('toss', { files: list.map((x) => x.file), even: used.map((x) => x.file) }); picked.clear();
      m.done([r.count ? `${n(r.count)} deleted, ${size(r.bytes)} free${r.count ? ` once you empty the ${BIN}` : ''}.` : 'Nothing was deleted.', r.kept ? `${n(r.kept, 'file is', 'files are')} in use since then, so ${r.kept === 1 ? 'it' : 'they'} stayed.` : '', r.rest ? `DaVinci Resolve still has ${n(r.rest)} open. Try again in a moment.` : ''].filter(Boolean).join(' '));
    } catch (e) { if (!e.code) console.error(e); m.done(host.said(e)); } finally { busy = false; await look(true); }
  }

  // ------------------------------------------------------------------ the page
  const box = (on, some, label, attr) => `<label class="check cln-x"><input type="checkbox" ${attr}${on ? ' checked' : ''}${some ? ' data-some="1"' : ''} aria-label="${esc(label)}"><i></i></label>`;
  const STATE = { safe: 'Safe to delete', used: 'In use', ask: 'Not sure' };
  function row(x) {
    const s = state(x); return `<li class="cln-${s}" data-f="${esc(x.file)}">${box(picked.has(x.file), false, `Choose ${x.name}`, 'data-pick')}<span><b title="${esc(x.file)}">${esc(x.name)}</b><small>${esc(where(x))}</small></span><em>${STATE[s]}</em><data>${size(x.size)}</data><button class="ib" data-a="reveal" title="Show it in its folder" aria-label="Show ${esc(x.name)} in its folder">${icon('folder')}</button><button class="ib" data-a="one" title="Delete" aria-label="Delete ${esc(x.name)}">${icon('trash')}</button></li>`;
  }
  function group(kind) {
    const l = seen().filter((x) => x.kind === kind); if (!l.length) return ''; const on = l.filter((x) => picked.has(x.file)).length, part = open.has(kind) ? l : l.slice(0, MANY);
    return `<li class="cln-g"><div class="cln-h">${box(on === l.length, on > 0 && on < l.length, `Choose all ${KINDS[kind].toLowerCase()} below`, `data-all="${kind}"`)}<h2>${KINDS[kind]}<small>${n(l.length)}, ${size(sum(l))}</small></h2></div><ol>${part.map(row).join('')}</ol>${part.length < l.length ? `<button class="btn slim" data-more="${kind}">Show all ${l.length}</button>` : ''}</li>`;
  }
  function draw() {
    if (!el || el.hidden) return; const go = $('[data-a=go]', el), at = document.activeElement, k = at && el.contains(at) && at.closest('[data-f]') ? [at.closest('[data-f]').dataset.f, at.dataset.a || ''] : null;
    $('.cln-b', el).hidden = !D; const none = $('.cln-off', el); none.hidden = !!D && !(D && !D.files.length); go.hidden = !D || !D.files.length;
    if (!D) { $('.lib-h p', el).textContent = ''; none.innerHTML = off ? `<h2>That didn’t work</h2><p>${esc(host.said(off))}</p><button class="btn main" data-a="read">Try again</button>` : '<p>Looking for your sounds and where they are used…</p>'; return; }
    const all = D.files, safe = all.filter((x) => state(x) === 'safe'), used = all.filter((x) => state(x) === 'used'), mine = all.filter((x) => picked.has(x.file)), list = mine.length ? mine : safe;
    $('.cln-b', el).hidden = !all.length; if (!all.length) { $('.lib-h p', el).textContent = ''; none.innerHTML = '<h2>Nothing here</h2><p>BGM Studio has no sounds on this computer. As soon as you put one on a timeline or save it, it shows up here.</p>'; return; }
    $('.lib-h p', el).textContent = `${n(all.length)}, ${size(sum(all))} in all`; go.disabled = !!busy || !list.length; go.textContent = mine.length ? `Delete ${mine.length} chosen, ${size(sum(mine))}` : list.length ? `Delete ${n(list.length, 'safe file', 'safe files')}, ${size(sum(list))}` : 'Nothing to clean up'; const again = $('[data-a=read]', el); again.disabled = busy || reading; again.lastChild.textContent = reading ? 'Looking…' : 'Look again';
    const many = { all: all.length, safe: safe.length, used: used.length }; fill($('.cln-s', el), Object.entries(SHOW).map(([key, x]) => `<button role="tab" data-show="${key}" aria-selected="${key === show}">${x}<small>${many[key]}</small></button>`).join(''));
    fill($('.cln-d', el), D.folders.map((d) => `<button data-dir="${esc(d.dir)}" title="Open ${esc(d.dir)}">${icon('folder')}<span>${esc(d.name)}</span><small>${size(d.bytes)}</small></button>`).join(''));
    const miss = [D.mute ? 'DaVinci Resolve didn’t answer, so what you changed since you last saved isn’t in this list. Press Look again.' : '', D.server ? 'Projects on a server or in the cloud can’t be checked.' : '', D.blind.length ? `These projects couldn’t be read: ${names(D.blind, 5)}.` : ''].filter(Boolean).join(' '); $('.cln-w', el).hidden = !miss; $('.cln-w', el).textContent = miss ? `${miss}${D.server || D.blind.length ? ' A file they use may be called safe here.' : ''}` : '';
    $('.cln-c', el).textContent = `Checked against ${n(D.checked, 'project', 'projects')} on this computer${D.open ? `, and “${D.open}” as it is open now` : ''}.`;
    if (!fill($('.cln-l', el), Object.keys(KINDS).map(group).join('') || `<li class="hint">${show === 'safe' ? 'Nothing is safe to delete: every file is in use.' : 'None of them is in use.'}</li>`)) return; for (const i of el.querySelectorAll('[data-some]')) i.indeterminate = true;
    if (k) { const r = [...el.querySelectorAll('[data-f]')].find((x) => x.dataset.f === k[0]), b = r && $(k[1] ? `[data-a=${k[1]}]` : 'input', r); if (b) b.focus({ preventScroll: true }); }
  }
  const page = {
    title: 'Cleanup',
    init(x) {
      el = x;
      el.innerHTML = `<div class="wrap cln"><div class="lib-h"><div><h1>Cleanup</h1><p></p></div><div class="lib-a"><button class="btn" data-a="read">${icon('reset')}Look again</button><button class="btn main" data-a="go" hidden></button></div></div>
        <div class="none big cln-off"></div>
        <div class="cln-b" hidden><p class="cln-n">Every sound BGM Studio put on this computer, and the projects that use it. Your own sounds and videos aren’t in this list. What you delete goes to the ${BIN}.</p>
          <div class="cln-d" aria-label="Where they are"></div><p class="hint cln-w" hidden></p>
          <div class="cln-t"><div class="seg cln-s" role="tablist" aria-label="Which files"></div><p class="hint cln-c"></p></div><ol class="cln-l"></ol></div></div>`;
      const find = (b) => D.files.find((f) => f.file === b.closest('[data-f]').dataset.f), wrong = (e) => { if (!e.code) console.error(e); ui.toast(host.said(e)); };
      el.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
        if (d.a === 'read') look(); else if (d.a === 'go') toss(picked.size ? D.files.filter((f) => picked.has(f.file)) : D.files.filter((f) => state(f) === 'safe')); else if (d.a === 'one') toss([find(b)]); else if (d.a === 'reveal') host.ask('reveal', { file: find(b).file }).catch(wrong); else if (d.dir) host.ask('visit', { dir: d.dir }).catch(wrong); else if (d.more) { open.add(d.more); draw(); }
        else if (d.show) { show = d.show; M.store.set(KEEP, { show }); picked.clear(); draw(); const s = $(`[data-show=${show}]`, el); if (s) s.focus({ preventScroll: true }); }
      });
      el.addEventListener('change', (e) => {
        const i = e.target, all = i.dataset.all; if (all) for (const f of seen()) { if (f.kind === all) picked[i.checked ? 'add' : 'delete'](f.file); } else if ('pick' in i.dataset) picked[i.checked ? 'add' : 'delete'](i.closest('[data-f]').dataset.f); else return;
        draw(); if (all) { const a = $(`[data-all=${all}]`, el); if (a) a.focus({ preventScroll: true }); }
      });
      addEventListener('focus', () => { if (!el.hidden && !busy && D && Date.now() - read > 10000 && !document.querySelector('dialog[open]')) look(); }); // something may have changed in Resolve or in the folder
    },
    show(to, was) { draw(); if (!busy && (!D || !was || was.page !== 'cleanup')) look(); },
  };

  // a page of its own, below Library
  const BROOM = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5v6M8.3 9.5h7.4l.9 4H7.4zM7.4 13.5L5.5 20h13l-1.9-6.5M10 16.8V20M14 16.8V20"/></svg>';
  for (const [sel, inner] of [['.side nav [data-nav=library]', `${BROOM}<span>Cleanup</span>`], ['#tabs [data-nav=library]', `${BROOM}Cleanup`]]) { const a = document.createElement('a'); a.dataset.nav = 'cleanup'; a.href = '#/cleanup'; a.title = 'Cleanup'; a.setAttribute('aria-label', 'Cleanup'); a.innerHTML = inner; $(sel).after(a); }
  const sec = document.createElement('section'); sec.className = 'page'; sec.id = 'p-cleanup'; sec.setAttribute('aria-label', 'Cleanup'); sec.hidden = true; $('#main').append(sec);
  const start = MG.start; MG.start = (list) => start(Object.assign({}, list, { cleanup: page }));
  MG.cleanup = { get found() { return D; }, get busy() { return busy || reading; }, get picked() { return picked.size; }, state };
})();
