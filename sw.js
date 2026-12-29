/* Offline support. The app itself is fetched fresh whenever there is a connection, so updates arrive on the next
   refresh, and comes from the cache when there isn't. The recorded instruments are big and never change, so once one
   has been downloaded it is kept in a cache of its own, which app updates leave alone. */
const APP = 'bgm-studio-v13', SOUNDS = 'bgm-sounds-v1';
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/fonts.css',
  'css/style.css',
  'css/effects.css',
  'js/core.js',
  'js/band-data.js',
  'js/styles.js',
  'js/sampler.js',
  'js/audio-out.js',
  'js/forms.js',
  'js/cine-layers.js',
  'js/cine-compose.js',
  'js/tone.js', 'js/band-compose.js',
  'js/names.js',
  'js/theme.js',
  'js/cine-synth.js',
  'js/cine-render.js',
  'js/fx-synth.js',
  'js/fx-shape.js',
  'js/fx-kinds.js',
  'js/fx-more.js',
  'js/fx-combo.js',
  'js/fx-drums.js',
  'js/fx-booms.js',
  'js/fx-looks.js',
  'js/fx-desk.js',
  'js/fx-song.js',
  'js/tape.js',
  'js/player.js',
  'js/icons.js',
  'js/covers.js',
  'js/describe.js',
  'js/catalog.js',
  'js/instruments.js',
  'js/model.js',
  'js/now.js',
  'js/shell.js',
  'js/rows.js',
  'js/discover.js',
  'js/library.js',
  'js/inst-panel.js',
  'js/energy.js',
  'js/fx-stage.js',
  'js/fx-stack.js',
  'js/effects.js',
  'js/fx-panel.js',
  'js/timeline.js',
  'js/order.js',
  'js/video.js',
  'js/picture.js',
  'js/blueprint.js',
  'js/studio.js',
  'icons/icon.svg',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(APP).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'no-cache' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('bgm-') && k !== APP && k !== SOUNDS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const store = (name, req, res) => { if (res.ok && res.status === 200) { const copy = res.clone(); caches.open(name).then((c) => c.put(req, copy)).catch(() => {}); } return res; };

self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.includes('/samples/')) { // an instrument: the copy we have, or download it once
    e.respondWith(caches.open(SOUNDS).then((c) => c.match(req, { ignoreSearch: true })).then((hit) => hit || fetch(req).then((res) => store(SOUNDS, req, res))));
    return;
  }
  e.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => store(APP, req, res))
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())))
  );
});
